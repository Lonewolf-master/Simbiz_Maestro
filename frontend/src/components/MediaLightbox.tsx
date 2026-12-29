/**
 * Full-screen viewer for post and product media. Shows the whole photo or
 * video (never cropped) on a dark backdrop. The close (X) button sits at the
 * top left; Escape also closes. With several items: arrows, the ← and → keys
 * and swiping move between them, and a counter shows the position.
 */

import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { useDialogBehavior } from './dialog-behavior.ts'
import { Icon } from './icons.tsx'

export interface LightboxItem {
  kind: 'image' | 'video'
  url: string
  alt?: string
}

export interface MediaLightboxProps {
  open: boolean
  items: readonly LightboxItem[]
  index: number
  onIndexChange: (index: number) => void
  onClose: () => void
  /** Accessible name, for example the product or store name. */
  label: string
}

const SWIPE_PX = 50

export function MediaLightbox({ open, items, index, onIndexChange, onClose, label }: MediaLightboxProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const swipeStart = useRef<number | null>(null)
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  useDialogBehavior(open, onClose, panelRef)

  const count = items.length
  const current = items[Math.min(Math.max(index, 0), count - 1)]
  const canPrev = index > 0
  const canNext = index < count - 1

  const onIndexChangeRef = useRef(onIndexChange)
  useEffect(() => {
    onIndexChangeRef.current = onIndexChange
  }, [onIndexChange])

  // Arrow keys move between items.
  useEffect(() => {
    if (!open || count < 2) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft' && index > 0) onIndexChangeRef.current(index - 1)
      if (event.key === 'ArrowRight' && index < count - 1) onIndexChangeRef.current(index + 1)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, index, count])

  // The page behind does not scroll while the viewer is open.
  useEffect(() => {
    if (!open) return
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous
    }
  }, [open])

  if (!open || current === undefined) return null

  const onPointerDown = (event: PointerEvent) => {
    swipeStart.current = event.pointerType === 'mouse' ? null : event.clientX
  }
  const onPointerUp = (event: PointerEvent) => {
    if (swipeStart.current === null) return
    const delta = event.clientX - swipeStart.current
    swipeStart.current = null
    if (delta > SWIPE_PX && canPrev) onIndexChange(index - 1)
    if (delta < -SWIPE_PX && canNext) onIndexChange(index + 1)
  }

  return createPortal(
    <div ref={panelRef} className="lightbox" role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
      <button type="button" className="lightbox__btn lightbox__close" aria-label="Close full view" onClick={onClose}>
        <Icon name="x" size={22} />
      </button>
      {count > 1 ? (
        <span className="lightbox__count nums" aria-live="polite">{index + 1} / {count}</span>
      ) : null}

      <div
        className="lightbox__stage"
        onClick={(event) => { if (event.target === event.currentTarget) onClose() }}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
      >
        {failedUrl === current.url ? (
          <p className="lightbox__error">
            <Icon name="image" size={40} />
            {current.kind === 'video' ? 'This video could not be loaded.' : 'This photo could not be loaded.'}
          </p>
        ) : current.kind === 'video' ? (
          <video key={current.url} className="lightbox__media" src={current.url} controls autoPlay playsInline onError={() => setFailedUrl(current.url)} />
        ) : (
          <img key={current.url} className="lightbox__media" src={current.url} alt={current.alt ?? ''} draggable={false} onError={() => setFailedUrl(current.url)} />
        )}
      </div>

      {count > 1 ? (
        <>
          <button type="button" className="lightbox__btn lightbox__nav lightbox__nav--prev" aria-label="Previous" disabled={!canPrev} onClick={() => onIndexChange(index - 1)}>
            <Icon name="chevron-left" size={24} />
          </button>
          <button type="button" className="lightbox__btn lightbox__nav lightbox__nav--next" aria-label="Next" disabled={!canNext} onClick={() => onIndexChange(index + 1)}>
            <Icon name="chevron-right" size={24} />
          </button>
        </>
      ) : null}
    </div>,
    document.body,
  )
}
