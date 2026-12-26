/**
 * Product media section (TP-0503/TP-0702 frontend slice): lists linked media,
 * uploads new images through the signed provider flow
 * (POST /media/upload-url → provider → POST /media/confirm), and links
 * *approved* assets via PUT /vendor/products/:id/media.
 *
 * Honest states: freshly uploaded assets are `pending` moderation and cannot
 * be linked until approved (backend enforces); `MEDIA_AUTO_APPROVE=true`
 * development configs approve immediately. Video is not supported yet
 * (FR-MEDIA-002 deferred).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../../components/Button.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import {
  listMyMedia,
  replaceVendorProductMedia,
  uploadProductImage,
} from '../api.ts'
import type { MediaAsset, VendorProductMedia } from '../types.ts'

const COPY = {
  title: 'Photos',
  hint: 'Products need at least one approved photo before they can be published.',
  upload: 'Upload photo',
  uploading: 'Uploading…',
  linkExisting: 'Link an approved photo',
  noApproved: 'No approved photos available — upload one first.',
  empty: 'No photos yet.',
  pendingNote: 'Pending photos are reviewed by our team before they can be used.',
  approved: 'Approved',
  pending: 'Pending review',
  rejected: 'Rejected',
  removed: 'Removed',
  primary: 'Primary',
  setPrimary: 'Set as primary',
  unlink: 'Remove',
  mockNote: 'Development media provider: uploads are registered without a real file transfer.',
  errorGeneric: 'Something went wrong. Please try again.',
  uploadFailed: 'Upload failed. Check the file type/size and try again.',
} as const

const ACCEPTED_TYPES = 'image/jpeg,image/png,image/webp,image/gif'
const MAX_BYTES = 10 * 1024 * 1024

export function ProductMediaSection({
  productId,
  storeId,
  media,
  onChanged,
}: {
  productId: string
  storeId: string
  media: VendorProductMedia[]
  onChanged: () => void
}) {
  const { toast } = useToast()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [myMedia, setMyMedia] = useState<MediaAsset[] | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const linkedIds = new Set(media.map((m) => m.media_id))
  const approvedUnlinked = (myMedia ?? []).filter((a) => a.status === 'approved' && !linkedIds.has(a.id))

  const loadMyMedia = useCallback(() => {
    listMyMedia()
      .then((res) => setMyMedia(res.items))
      .catch(() => setMyMedia([]))
  }, [])

  useEffect(() => {
    if (pickerOpen && myMedia === null) loadMyMedia()
  }, [pickerOpen, myMedia, loadMyMedia])

  const saveLinks = async (items: { media_id: string; sort_order: number; is_primary: boolean }[]) => {
    setBusy(true)
    try {
      await replaceVendorProductMedia(productId, items)
      onChanged()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.errorGeneric, 'error')
    } finally {
      setBusy(false)
    }
  }

  const itemsFromMedia = (list: VendorProductMedia[]) =>
    [...list]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((m, index) => ({ media_id: m.media_id, sort_order: m.sort_order ?? index, is_primary: m.is_primary }))

  const handleFiles = async (files: FileList | null) => {
    if (files === null || files.length === 0) return
    setUploading(true)
    // Accumulate links locally so multi-file batches don't clobber each other
    // while the parent reload is still in flight.
    let pendingLinks = itemsFromMedia(media)
    try {
      for (const file of Array.from(files)) {
        if (!ACCEPTED_TYPES.split(',').includes(file.type)) {
          toast(`${file.name}: unsupported type.`, 'error')
          continue
        }
        if (file.size > MAX_BYTES) {
          toast(`${file.name}: exceeds 10 MB.`, 'error')
          continue
        }
        const asset = await uploadProductImage(file, storeId)
        if (asset.status === 'approved') {
          const hasPrimary = pendingLinks.some((i) => i.is_primary)
          pendingLinks = [...pendingLinks, { media_id: asset.id, sort_order: pendingLinks.length, is_primary: !hasPrimary && pendingLinks.length === 0 }]
          await saveLinks(pendingLinks)
        } else {
          toast(COPY.pendingNote, 'success')
        }
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.uploadFailed, 'error')
    } finally {
      setUploading(false)
      if (fileInputRef.current !== null) fileInputRef.current.value = ''
    }
  }

  const statusLabel = (status: string) =>
    status === 'approved' ? COPY.approved : status === 'pending' ? COPY.pending : status === 'rejected' ? COPY.rejected : COPY.removed

  return (
    <section aria-labelledby="media-title" className="media-manager">
      <div className="studio-card__head">
        <div>
          <h2 id="media-title">{COPY.title}</h2>
          <p className="text-muted text-sm">{COPY.hint}</p>
        </div>
        <div className="media-manager__actions">
          <Button variant="secondary" size="sm" loading={uploading} onClick={() => fileInputRef.current?.click()}>
            <Icon name="upload" size={14} /> {uploading ? COPY.uploading : COPY.upload}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setPickerOpen((v) => !v)} aria-expanded={pickerOpen}>
            <Icon name="layers" size={14} /> Library
          </Button>
        </div>
        <input ref={fileInputRef} type="file" accept={ACCEPTED_TYPES} multiple hidden onChange={(e) => void handleFiles(e.target.files)} />
      </div>

      {media.length === 0 ? (
        <button type="button" className="media-manager__empty" onClick={() => fileInputRef.current?.click()}>
          <Icon name="image" size={26} />
          <span>{COPY.empty} Upload your first photo.</span>
        </button>
      ) : (
        <ul className="media-grid">
          {[...media].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order).map((link) => {
            const asset = link.media
            const url = asset?.secure_url ?? asset?.url ?? null
            return (
              <li key={link.id} className={`media-tile${link.is_primary ? ' media-tile--primary' : ''}`}>
                {url !== null ? <img src={url} alt="" loading="lazy" /> : <span className="media-tile__blank"><Icon name="image" size={20} /></span>}
                <div className="media-tile__badges">
                  {link.is_primary ? <span className="chip chip--published">{COPY.primary}</span> : null}
                  {asset !== null && asset.status !== 'approved' ? <span className={`chip chip--${asset.status === 'pending' ? 'pending_review' : 'rejected'}`}>{statusLabel(asset.status)}</span> : null}
                </div>
                <div className="media-tile__actions">
                  {asset?.status === 'approved' && !link.is_primary ? (
                    <button type="button" disabled={busy} onClick={() => void saveLinks(itemsFromMedia(media).map((i) => ({ ...i, is_primary: i.media_id === link.media_id })))} aria-label={COPY.setPrimary} title={COPY.setPrimary}>
                      <Icon name="star" size={14} />
                    </button>
                  ) : null}
                  <button type="button" disabled={busy} onClick={() => void saveLinks(itemsFromMedia(media).filter((i) => i.media_id !== link.media_id))} aria-label={COPY.unlink} title={COPY.unlink}>
                    <Icon name="trash" size={14} />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {pickerOpen ? (
        <div className="media-library">
          <strong className="text-sm">{COPY.linkExisting}</strong>
          {myMedia === null ? (
            <LoadingBlock label="Loading your photos…" />
          ) : approvedUnlinked.length === 0 ? (
            <p className="text-muted text-sm">{COPY.noApproved}</p>
          ) : (
            <ul className="media-grid media-grid--small">
              {approvedUnlinked.map((asset) => (
                <li key={asset.id} className="media-tile">
                  {asset.secure_url !== null ? <img src={asset.secure_url} alt="" loading="lazy" /> : <span className="media-tile__blank"><Icon name="image" size={18} /></span>}
                  <button
                    type="button"
                    className="media-tile__link"
                    disabled={busy}
                    onClick={() => {
                      const current = itemsFromMedia(media)
                      const hasPrimary = current.some((i) => i.is_primary)
                      void saveLinks([...current, { media_id: asset.id, sort_order: current.length, is_primary: !hasPrimary && current.length === 0 }])
                    }}
                  >
                    <Icon name="plus" size={14} /> Add
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(myMedia ?? []).some((a) => a.status === 'pending') ? <p className="form-note"><Icon name="clock" size={14} /> {COPY.pendingNote}</p> : null}
        </div>
      ) : null}

      {media.some((m) => m.media?.provider === 'mock') ? <p className="form-note">{COPY.mockNote}</p> : null}
    </section>
  )
}
