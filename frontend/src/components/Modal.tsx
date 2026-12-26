import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './Button.tsx'
import { Icon } from './icons.tsx'

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'

function useDialogBehavior(open: boolean, onClose: () => void, panelRef: RefObject<HTMLElement | null>) {
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusables = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    // Move focus into the dialog on open.
    const panel = panelRef.current
    const target = panel?.querySelector<HTMLElement>(FOCUSABLE) ?? panel
    target?.focus()

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus?.()
    }
  }, [open, panelRef])
}

export interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}

export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  useDialogBehavior(open, onClose, panelRef)

  if (!open) return null
  return createPortal(
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div
        ref={panelRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="modal__header">
          <h2 className="modal__title" id={titleId}>{title}</h2>
          <IconButton icon={<Icon name="x" size={18} />} aria-label="Close dialog" onClick={onClose} />
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}

export interface DrawerProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  /**
   * 'bottom' renders a mobile-style bottom sheet; 'right' a side panel;
   * 'responsive' is a bottom sheet on phones and a full-height panel that
   * slides in from the right on desktop (comments, reviews).
   */
  side?: 'bottom' | 'right' | 'responsive'
  className?: string
}

/** Matches the longest drawer exit animation in CSS (plus a small margin). */
const DRAWER_EXIT_MS = 300

export function Drawer({ open, onClose, title, children, side = 'bottom', className = '' }: DrawerProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  useDialogBehavior(open, onClose, panelRef)

  // Stay mounted while the exit animation plays, so closing is as smooth as
  // opening. `mounted` follows `open` immediately when opening (adjusting
  // state during render) and is cleared after the exit animation.
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)
  const closing = mounted && !open

  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => setMounted(false), DRAWER_EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [closing])

  if (!mounted) return null
  return createPortal(
    <div
      className={`overlay overlay--drawer${closing ? ' is-closing' : ''}`}
      onMouseDown={(e) => { if (!closing && e.target === e.currentTarget) onClose() }}
    >
      <div
        ref={panelRef}
        className={`drawer drawer--${side}${closing ? ' is-closing' : ''}${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        {side !== 'right' ? <div className="drawer__handle" aria-hidden="true" /> : null}
        <div className="drawer__header">
          <h2 className="drawer__title" id={titleId}>{title}</h2>
          <IconButton icon={<Icon name="x" size={18} />} aria-label="Close panel" onClick={onClose} />
        </div>
        <div className="drawer__body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
