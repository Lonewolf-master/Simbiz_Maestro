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
import { Badge } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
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

function statusBadgeVariant(status: string): 'primary' | 'accent' | 'neutral' | 'danger' {
  if (status === 'approved') return 'primary'
  if (status === 'pending') return 'accent'
  return 'danger'
}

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

  return (
    <section aria-label={COPY.title} className="stack" style={{ gap: '0.75rem' }}>
      <div className="row row--between row--wrap" style={{ gap: '0.5rem' }}>
        <div>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>{COPY.title}</h2>
          <p className="muted small" style={{ marginTop: '0.25rem' }}>{COPY.hint}</p>
        </div>
        <div className="row" style={{ gap: '0.5rem' }}>
          <Button variant="secondary" size="sm" loading={uploading} onClick={() => fileInputRef.current?.click()}>
            {uploading ? COPY.uploading : COPY.upload}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setPickerOpen((v) => !v)}>
            {COPY.linkExisting}
          </Button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          hidden
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </div>

      {media.length === 0 ? (
        <p className="muted small">{COPY.empty}</p>
      ) : (
        <ul className="stack" style={{ gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0 }}>
          {media.map((link) => {
            const asset = link.media
            const url = asset?.secure_url ?? asset?.url ?? null
            return (
              <li key={link.id} className="row row--between" style={{ gap: '0.75rem' }}>
                <div className="row" style={{ gap: '0.75rem', alignItems: 'center', minWidth: 0 }}>
                  {url !== null ? (
                    <img src={url} alt="" style={{ width: '3rem', height: '3rem', objectFit: 'cover', borderRadius: 'var(--radius-sm, 6px)' }} />
                  ) : (
                    <div style={{ width: '3rem', height: '3rem', borderRadius: 'var(--radius-sm, 6px)', background: 'var(--color-surface-alt, #eee)' }} />
                  )}
                  <div>
                    <div className="row" style={{ gap: '0.5rem', alignItems: 'center' }}>
                      {link.is_primary ? <Badge variant="primary">{COPY.primary}</Badge> : null}
                      {asset !== null ? (
                        <Badge variant={statusBadgeVariant(asset.status)}>
                          {asset.status === 'approved' ? COPY.approved : asset.status === 'pending' ? COPY.pending : asset.status === 'rejected' ? COPY.rejected : COPY.removed}
                        </Badge>
                      ) : null}
                      {asset?.provider === 'mock' ? <Badge variant="neutral">mock</Badge> : null}
                    </div>
                    <p className="muted small" style={{ marginTop: '0.125rem' }}>{asset?.kind ?? link.media_id.slice(0, 8)}</p>
                  </div>
                </div>
                <div className="row" style={{ gap: '0.25rem' }}>
                  {asset?.status === 'approved' && !link.is_primary ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void saveLinks(itemsFromMedia(media).map((i) => ({ ...i, is_primary: i.media_id === link.media_id })))}
                    >
                      {COPY.setPrimary}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    onClick={() => void saveLinks(itemsFromMedia(media).filter((i) => i.media_id !== link.media_id))}
                  >
                    {COPY.unlink}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {pickerOpen ? (
        <div className="card">
          <div className="card__body stack" style={{ gap: '0.75rem' }}>
            <strong className="small">{COPY.linkExisting}</strong>
            {myMedia === null ? (
              <LoadingBlock label="Loading your photos…" />
            ) : approvedUnlinked.length === 0 ? (
              <p className="muted small">{COPY.noApproved}</p>
            ) : (
              <ul className="stack" style={{ gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0 }}>
                {approvedUnlinked.map((asset) => (
                  <li key={asset.id} className="row row--between" style={{ gap: '0.75rem' }}>
                    <div className="row" style={{ gap: '0.75rem', alignItems: 'center' }}>
                      {asset.secure_url !== null ? (
                        <img src={asset.secure_url} alt="" style={{ width: '2.5rem', height: '2.5rem', objectFit: 'cover', borderRadius: 'var(--radius-sm, 6px)' }} />
                      ) : null}
                      <span className="small">{asset.mime_type ?? asset.id.slice(0, 8)}</span>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        const current = itemsFromMedia(media)
                        const hasPrimary = current.some((i) => i.is_primary)
                        void saveLinks([...current, { media_id: asset.id, sort_order: current.length, is_primary: !hasPrimary && current.length === 0 }])
                      }}
                    >
                      Link
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {media.some((m) => m.media?.provider === 'mock') ? (
        <p className="muted small">{COPY.mockNote}</p>
      ) : null}
    </section>
  )
}
