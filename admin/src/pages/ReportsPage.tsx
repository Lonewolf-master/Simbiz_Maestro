import { useState, type FormEvent } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import { deleteReports, listReports, updateReport, type ReportRow } from '../lib/endpoints.ts'
import { formatDateTime, formatRelative, humanize } from '../lib/format.ts'
import { Badge, Button, Card, Dialog, Empty, ErrorNote, FilterSelect, Loading, Note, PageHeader, Pager, Segmented, StatusBadge, TextArea, Toolbar } from '../components/ui.tsx'
import { usePageSize } from '../components/use-page-size.ts'
import { useToast } from '../components/toast-context.ts'
import { BulkDeleteDialog, SelectBox, SelectionBar, type BulkItem } from '../components/BulkDelete.tsx'
import { allMatchingOf, useRowSelection } from '../components/use-row-selection.ts'

const TARGET_LABELS: Record<string, string> = {
  comment: 'Comment',
  product_review: 'Product review',
  store_review: 'Store review',
  product: 'Product',
}

const NOUN = { one: 'report', many: 'reports' }

type Decision = { report: ReportRow; status: 'resolved' | 'dismissed'; action: 'none' | 'hide' | 'remove' } | null

export default function ReportsPage() {
  const toast = useToast()
  const client = useQueryClient()
  const [status, setStatus] = useState<'open' | 'in_review' | 'resolved' | 'dismissed' | 'all'>('open')
  const [target, setTarget] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize()
  const [decision, setDecision] = useState<Decision>(null)

  const query = useQuery({
    queryKey: ['reports', { status, target, page, pageSize }],
    queryFn: () => listReports({ status: status === 'all' ? '' : status, target_type: target, page, limit: pageSize }),
    placeholderData: keepPreviousData,
  })
  const counts = query.data?.counts ?? {}
  const items = query.data?.items ?? []

  // Bulk delete (DEC-0061): press and hold a report, or use "Select".
  // "Select all N" covers every page of the current status and content type (DEC-0060).
  const filters = { status: status === 'all' ? '' : status, target_type: target }
  const selection = useRowSelection(items.map((report) => report.id), undefined, undefined, { total: query.data?.total ?? 0, scope: JSON.stringify(filters) })
  const [deleting, setDeleting] = useState<BulkItem[] | null>(null)

  const startReview = useMutation({
    mutationFn: (id: string) => updateReport(id, { status: 'in_review', action: 'none' }),
    onSuccess: () => {
      toast.show('Marked as in review.')
      void client.invalidateQueries({ queryKey: ['reports'] })
    },
    onError: (error) => toast.show(errorMessage(error), 'error'),
  })

  const statusOptions = (['open', 'in_review', 'resolved', 'dismissed'] as const).map((value) => ({
    value,
    label: `${humanize(value)}${counts[value] ? ` (${counts[value]})` : ''}`,
  }))

  return (
    <div className="page">
      <PageHeader title="Reports" description="Content people reported. Hiding keeps the content for appeal; removing takes it down for good. Every decision is recorded. Press and hold a report to select several and delete them." />
      <Toolbar>
        <Segmented label="Status" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={[...statusOptions, { value: 'all', label: 'All' }]} />
        <FilterSelect label="Content type" value={target} onChange={(value) => { setTarget(value); setPage(1) }} options={[{ value: '', label: 'All content' }, ...Object.entries(TARGET_LABELS).map(([value, label]) => ({ value, label }))]} />
        {!selection.active && items.length > 0 && (
          <Button size="sm" variant="ghost" icon="check" className="toolbar__end" onClick={() => selection.start()} title="Or press and hold a report">Select</Button>
        )}
      </Toolbar>
      <SelectionBar
        selection={selection}
        noun={NOUN}
        onDelete={() => setDeleting(selection.allMatching ? [] : items.filter((report) => selection.selected.includes(report.id)).map((report) => ({ id: report.id, name: `${TARGET_LABELS[report.target_type] ?? humanize(report.target_type)} reported for ${humanize(report.reason).toLowerCase()} by ${report.reporter_name}` })))}
      />

      {query.isError ? (
        <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data === undefined ? (
        <Loading rows={6} />
      ) : query.data.items.length === 0 ? (
        <Card><Empty icon="check" title={status === 'open' ? 'No open reports' : 'Nothing here'}>{status === 'open' ? 'Everything reported has been handled.' : undefined}</Empty></Card>
      ) : (
        <div className="report-list">
          {query.data.items.map((report) => {
            const open = report.status === 'open' || report.status === 'in_review'
            return (
              <div key={report.id} className="report-item" {...selection.rowProps(report.id)}>
                <Card className="report">
                  <div className="report__head">
                    <span className="badges">
                      {selection.active && <SelectBox checked={selection.isSelected(report.id)} label="Select this report" onChange={() => selection.toggle(report.id)} />}
                      <StatusBadge status={report.status} />
                      <Badge>{TARGET_LABELS[report.target_type] ?? humanize(report.target_type)}</Badge>
                      <Badge tone="warning">{humanize(report.reason)}</Badge>
                      {report.reports_on_target > 1 && <Badge tone="danger">{report.reports_on_target} reports on this</Badge>}
                    </span>
                    <span className="muted small"><time dateTime={report.created_at} title={formatDateTime(report.created_at)}>{formatRelative(report.created_at)}</time> · reported by {report.reporter_name}</span>
                  </div>
                  <blockquote className="report__content">
                    {report.target_title !== null && <p className="report__title">{report.target_title}</p>}
                    {report.target_body !== null && <p>{report.target_body}</p>}
                    {report.target_rating !== null && <p className="muted small">Rating: {report.target_rating} / 5</p>}
                    {report.target_title === null && report.target_body === null && <p className="muted">This content no longer exists.</p>}
                    {report.target_status !== null && report.target_status !== 'visible' && report.target_status !== 'published' && <p className="muted small">Content status: {humanize(report.target_status)}</p>}
                  </blockquote>
                  {report.details !== null && report.details !== '' && <p className="report__details"><strong>Reporter’s note:</strong> {report.details}</p>}
                  {!open && (
                    <p className="muted small">
                      {humanize(report.status)} {formatRelative(report.resolved_at)}{report.assigned_name !== null ? ` by ${report.assigned_name}` : ''}
                      {report.resolution_action !== null && report.resolution_action !== 'none' ? ` · content ${report.resolution_action === 'hide' ? 'hidden' : 'removed'}` : ''}
                      {report.resolution_notes !== null ? ` · “${report.resolution_notes}”` : ''}
                    </p>
                  )}
                  {open && !selection.active && (
                    <div className="row report__actions">
                      {report.status === 'open' && <Button size="sm" busy={startReview.isPending && startReview.variables === report.id} onClick={() => startReview.mutate(report.id)}>Start review</Button>}
                      <Button size="sm" variant="ghost" onClick={() => setDecision({ report, status: 'dismissed', action: 'none' })}>Dismiss</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDecision({ report, status: 'resolved', action: 'none' })}>Resolve, keep content</Button>
                      <Button size="sm" variant="danger" onClick={() => setDecision({ report, status: 'resolved', action: 'hide' })}>Hide content</Button>
                      <Button size="sm" variant="danger" onClick={() => setDecision({ report, status: 'resolved', action: 'remove' })}>Remove content</Button>
                    </div>
                  )}
                </Card>
              </div>
            )
          })}
          <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="reports" onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />
        </div>
      )}

      <DecisionDialog decision={decision} onClose={() => setDecision(null)} />
      <BulkDeleteDialog
        open={deleting !== null}
        items={deleting ?? []}
        all={allMatchingOf(selection, filters)}
        noun={NOUN}
        warning={<>The reports leave this list and its counts. The reported content stays as it is: to hide or remove it, decide on the report instead. Deleted reports are kept in the moderation history.</>}
        reasonHint="Kept with the report and in the audit log."
        run={deleteReports}
        onClose={() => setDeleting(null)}
        onDone={() => {
          selection.stop()
          void client.invalidateQueries({ queryKey: ['reports'] })
          void client.invalidateQueries({ queryKey: ['overview'] })
        }}
      />
    </div>
  )
}

function DecisionDialog({ decision, onClose }: { decision: Decision; onClose: () => void }) {
  const toast = useToast()
  const client = useQueryClient()
  const [note, setNote] = useState('')
  const mutation = useMutation({
    mutationFn: (input: NonNullable<Decision>) => updateReport(input.report.id, { status: input.status, action: input.action, ...(note.trim() !== '' ? { note: note.trim() } : {}) }),
    onSuccess: (result) => {
      toast.show(result.action === 'none' ? `Report ${result.status}.` : result.content_updated ? `Report resolved; content ${result.action === 'hide' ? 'hidden' : 'removed'}.` : 'Report resolved. The content was already gone.')
      void client.invalidateQueries({ queryKey: ['reports'] })
      void client.invalidateQueries({ queryKey: ['overview'] })
      setNote('')
      onClose()
    },
  })
  const needsNote = decision !== null && decision.action !== 'none'
  const title = decision === null ? '' : decision.status === 'dismissed' ? 'Dismiss report' : decision.action === 'hide' ? 'Hide content' : decision.action === 'remove' ? 'Remove content' : 'Resolve report'

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (decision !== null) mutation.mutate(decision)
  }

  return (
    <Dialog open={decision !== null} title={title} onClose={() => { mutation.reset(); onClose() }}>
      <form className="stack" onSubmit={submit}>
        {decision?.action === 'hide' && <p>The content is hidden from everyone but kept, so the decision can be reviewed.</p>}
        {decision?.action === 'remove' && <p>The content is taken down for good. {decision.report.target_type === 'product' ? 'The vendor sees the product as removed.' : ''}</p>}
        {decision?.status === 'dismissed' && <p>The report is closed and the content stays as it is.</p>}
        <TextArea
          label={needsNote ? 'Why (required)' : 'Note (optional)'}
          hint="Kept with the case and in the audit log."
          value={note}
          maxLength={1000}
          rows={3}
          onChange={(event) => setNote(event.target.value)}
          required={needsNote}
        />
        {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
        <div className="row row--end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={needsNote ? 'danger' : 'primary'} busy={mutation.isPending} disabled={needsNote && note.trim() === ''}>{title}</Button>
        </div>
      </form>
    </Dialog>
  )
}
