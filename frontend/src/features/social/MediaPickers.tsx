/** Upload UI shared by composers and the product editor. */

import { useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Icon } from '../../components/icons.tsx'
import type { UploadItem } from './use-media-uploads.ts'

export function UploadTile({ item, onRemove, onRetry }: { item: UploadItem; onRemove: () => void; onRetry: () => void }) {
  const uploadingLabel = item.progress !== undefined && item.progress > 0 && item.progress < 1
    ? `Uploading ${Math.round(item.progress * 100)}%`
    : 'Uploading…'
  const label = { uploading: uploadingLabel, approved: 'Ready', pending: 'Awaiting review', failed: item.error ?? 'Failed' }[item.state]
  return (
    <figure className={`upload-tile upload-tile--${item.state}`}>
      {item.kind === 'video' ? <video src={item.preview} muted playsInline preload="metadata" /> : <img src={item.preview} alt="" />}
      <figcaption>
        {item.state === 'uploading' ? <span className="spinner spinner--sm" aria-hidden="true" /> : null}
        {item.state === 'approved' ? <Icon name="check" size={13} /> : null}
        {item.state === 'pending' ? <Icon name="clock" size={13} /> : null}
        {item.state === 'failed' ? <Icon name="circle-alert" size={13} /> : null}
        <span title={label}>{label}</span>
      </figcaption>
      {item.kind === 'video' ? <span className="upload-tile__kind"><Icon name="video" size={14} /></span> : null}
      <div className="upload-tile__actions">
        {item.state === 'failed' ? (
          <button type="button" onClick={onRetry} aria-label="Retry upload"><Icon name="refresh" size={14} /></button>
        ) : null}
        <button type="button" onClick={onRemove} aria-label="Remove"><Icon name="x" size={14} /></button>
      </div>
    </figure>
  )
}

export function DropZone({ onFiles, accept, compact, children }: { onFiles: (files: FileList) => void; accept: string; compact?: boolean; children?: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const onDrop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    if (event.dataTransfer.files.length > 0) onFiles(event.dataTransfer.files)
  }
  return (
    <div
      className={`dropzone${over ? ' dropzone--over' : ''}${compact ? ' dropzone--compact' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
    >
      <input ref={input} type="file" accept={accept} multiple hidden onChange={(event) => { if (event.target.files) onFiles(event.target.files); event.target.value = '' }} />
      <button type="button" className="dropzone__btn" onClick={() => input.current?.click()}>
        <span className="dropzone__icon"><Icon name="upload" size={compact ? 20 : 26} /></span>
        {children ?? (
          <span className="dropzone__text">
            <strong>{compact ? 'Add more' : 'Add photos or videos'}</strong>
            {!compact ? <small>Drag and drop or browse · JPG, PNG, WebP up to 10 MB · MP4, WebM or MOV videos up to 30 seconds and 100 MB</small> : null}
          </span>
        )}
      </button>
    </div>
  )
}
