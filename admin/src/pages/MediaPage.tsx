import { useState, type FormEvent } from 'react'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import { listMedia, moderateMedia, type MediaAsset } from '../lib/endpoints.ts'
import { formatDateTime } from '../lib/format.ts'
import { Badge, Button, Card, Dialog, Empty, ErrorNote, Loading, Note, PageHeader, Segmented, StatusBadge, TextArea, Toolbar } from '../components/ui.tsx'
import { useToast } from '../components/toast-context.ts'

const LIMIT = 24

function sizeLabel(bytes: number | null): string {
  if (bytes === null) return ''
  return bytes > 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`
}

export default function MediaPage() {
  const toast = useToast()
  const client = useQueryClient()
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected'>('pending')
  const [rejecting, setRejecting] = useState<MediaAsset | null>(null)

  const query = useInfiniteQuery({
    queryKey: ['media', status],
    queryFn: ({ pageParam }) => listMedia(status, pageParam, LIMIT),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => (last.items.length < LIMIT ? undefined : pages.length * LIMIT),
  })
  const items = query.data?.pages.flatMap((page) => page.items) ?? []

  const approve = useMutation({
    mutationFn: (id: string) => moderateMedia(id, 'approve'),
    onSuccess: () => {
      toast.show('Approved.')
      void client.invalidateQueries({ queryKey: ['media'] })
      void client.invalidateQueries({ queryKey: ['overview'] })
    },
    onError: (error) => toast.show(errorMessage(error), 'error'),
  })

  return (
    <div className="page">
      <PageHeader title="Media review" description="Images and videos that need a decision before they show publicly." />
      <Toolbar>
        <Segmented label="Status" value={status} onChange={setStatus} options={[{ value: 'pending', label: 'Waiting' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} />
      </Toolbar>
      {query.isError ? (
        <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
      ) : query.isPending ? (
        <Loading rows={6} />
      ) : items.length === 0 ? (
        <Card><Empty icon="image" title={status === 'pending' ? 'Nothing waiting for review' : 'Nothing here'} /></Card>
      ) : (
        <>
          <div className="media-grid">
            {items.map((asset) => {
              const src = asset.secure_url ?? asset.url
              return (
                <article key={asset.id} className="media-card">
                  <div className="media-card__preview">
                    <MediaPreview asset={asset} src={src} />
                  </div>
                  <div className="media-card__body">
                    <span className="badges">
                      <StatusBadge status={asset.status} />
                      <Badge>{asset.kind === 'video' ? 'Video' : 'Image'}</Badge>
                      {!asset.rights_attested && <Badge tone="warning">Rights not confirmed</Badge>}
                    </span>
                    <p className="muted small">
                      {formatDateTime(asset.created_at)}
                      {asset.width_px !== null && asset.height_px !== null && ` · ${asset.width_px}×${asset.height_px}`}
                      {asset.file_size_bytes !== null && ` · ${sizeLabel(asset.file_size_bytes)}`}
                    </p>
                    {asset.moderation_reason !== null && <p className="small">Reason: {asset.moderation_reason}</p>}
                    {asset.status === 'pending' && (
                      <div className="row">
                        <Button size="sm" variant="primary" icon="check" busy={approve.isPending && approve.variables === asset.id} onClick={() => approve.mutate(asset.id)}>Approve</Button>
                        <Button size="sm" variant="danger" onClick={() => setRejecting(asset)}>Reject</Button>
                      </div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
          {query.hasNextPage && (
            <div className="row row--center">
              <Button busy={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>Load more</Button>
            </div>
          )}
        </>
      )}
      <RejectDialog asset={rejecting} onClose={() => setRejecting(null)} />
    </div>
  )
}

function MediaPreview({ asset, src }: { asset: MediaAsset; src: string | null }) {
  const [failed, setFailed] = useState(false)
  if (src === null || failed) return <span className="muted small">Preview unavailable</span>
  if (asset.kind === 'video') return <video src={src} controls muted preload="metadata" playsInline onError={() => setFailed(true)} />
  return <img src={src} alt="Uploaded media waiting for review" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
}

function RejectDialog({ asset, onClose }: { asset: MediaAsset | null; onClose: () => void }) {
  const toast = useToast()
  const client = useQueryClient()
  const [reason, setReason] = useState('')
  const mutation = useMutation({
    mutationFn: (id: string) => moderateMedia(id, 'reject', reason.trim()),
    onSuccess: () => {
      toast.show('Rejected. The uploader sees the reason.')
      void client.invalidateQueries({ queryKey: ['media'] })
      void client.invalidateQueries({ queryKey: ['overview'] })
      setReason('')
      onClose()
    },
  })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (asset !== null) mutation.mutate(asset.id)
  }
  return (
    <Dialog open={asset !== null} title="Reject media" size="sm" onClose={() => { mutation.reset(); onClose() }}>
      <form className="stack" onSubmit={submit}>
        <TextArea label="Reason" hint="Shown to the uploader. Up to 500 characters." value={reason} maxLength={500} rows={3} onChange={(event) => setReason(event.target.value)} required />
        {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
        <div className="row row--end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" busy={mutation.isPending} disabled={reason.trim() === ''}>Reject</Button>
        </div>
      </form>
    </Dialog>
  )
}
