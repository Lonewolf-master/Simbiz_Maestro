import { useState, type FormEvent } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import { deleteMedia, listMedia, moderateMedia, type MediaAsset } from '../lib/endpoints.ts'
import { formatDateTime } from '../lib/format.ts'
import { Badge, Button, Card, Dialog, Empty, ErrorNote, Loading, Note, PageHeader, Pager, Segmented, StatusBadge, TextArea, Toolbar } from '../components/ui.tsx'
import { usePageSize } from '../components/use-page-size.ts'
import { useToast } from '../components/toast-context.ts'
import { BulkDeleteDialog, SelectBox, SelectionBar, type BulkItem } from '../components/BulkDelete.tsx'
import { allMatchingOf, useRowSelection } from '../components/use-row-selection.ts'

const NOUN = { one: 'file', many: 'files' }

function sizeLabel(bytes: number | null): string {
  if (bytes === null) return ''
  return bytes > 1_048_576 ? `${(bytes / 1_048_576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`
}

export default function MediaPage() {
  const toast = useToast()
  const client = useQueryClient()
  const [status, setStatus] = useState<'pending' | 'approved' | 'rejected'>('pending')
  const [rejecting, setRejecting] = useState<MediaAsset | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize()

  const query = useQuery({
    queryKey: ['media', status, page, pageSize],
    queryFn: () => listMedia(status, (page - 1) * pageSize, pageSize),
    placeholderData: keepPreviousData,
  })
  const items = query.data?.items ?? []
  const total = query.data?.total ?? 0

  // Bulk delete (DEC-0055): press and hold a file, or use "Select".
  // "Select all N" covers every page of this status (DEC-0060).
  const filters = { status }
  const selection = useRowSelection(items.map((asset) => asset.id), undefined, undefined, { total, scope: status })
  const [deleting, setDeleting] = useState<BulkItem[] | null>(null)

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
      <PageHeader title="Media review" description="Images and videos that need a decision before they show publicly. Press and hold a file to select several and delete them." />
      <Toolbar>
        <Segmented label="Status" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={[{ value: 'pending', label: 'Waiting' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }]} />
        {!selection.active && items.length > 0 && (
          <Button size="sm" variant="ghost" icon="check" className="toolbar__end" onClick={() => selection.start()} title="Or press and hold a file">Select</Button>
        )}
      </Toolbar>
      <SelectionBar
        selection={selection}
        noun={NOUN}
        onDelete={() => setDeleting(selection.allMatching ? [] : items.filter((asset) => selection.selected.includes(asset.id)).map((asset) => ({ id: asset.id, name: `${asset.kind === 'video' ? 'Video' : 'Image'} from ${formatDateTime(asset.created_at)}` })))}
      />
      {query.isError ? (
        <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data === undefined ? (
        <Loading rows={6} />
      ) : items.length === 0 ? (
        <Card><Empty icon="image" title={status === 'pending' ? 'Nothing waiting for review' : 'Nothing here'} /></Card>
      ) : (
        <>
          <div className="media-grid">
            {items.map((asset) => {
              const src = asset.secure_url ?? asset.url
              return (
                <article key={asset.id} className="media-card" {...selection.rowProps(asset.id)}>
                  {selection.active && (
                    <span className="media-card__select">
                      <SelectBox checked={selection.isSelected(asset.id)} label="Select this file" onChange={() => selection.toggle(asset.id)} />
                    </span>
                  )}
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
                    {asset.status === 'pending' && !selection.active && (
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
          <Card padded={false}>
            <Pager page={page} totalPages={Math.max(1, Math.ceil(total / pageSize))} total={total} noun="files" onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />
          </Card>
        </>
      )}
      <RejectDialog asset={rejecting} onClose={() => setRejecting(null)} />
      <BulkDeleteDialog
        open={deleting !== null}
        items={deleting ?? []}
        all={allMatchingOf(selection, filters)}
        noun={NOUN}
        warning={<>The files are removed from SiMBBiZ and from storage. Products and posts that show them lose those images or videos.</>}
        reasonHint="Kept in the audit log."
        run={deleteMedia}
        onClose={() => setDeleting(null)}
        onDone={() => {
          selection.stop()
          void client.invalidateQueries({ queryKey: ['media'] })
          void client.invalidateQueries({ queryKey: ['overview'] })
        }}
      />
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
