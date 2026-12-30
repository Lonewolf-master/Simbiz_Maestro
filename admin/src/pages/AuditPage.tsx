import { useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { download, errorMessage, qs } from '../lib/api.ts'
import { auditFacets, listAudit, type AuditEntry, type AuditFilters } from '../lib/endpoints.ts'
import { formatDateTime, humanize } from '../lib/format.ts'
import { Button, Card, Dialog, Empty, ErrorNote, FilterSelect, Loading, PageHeader, Pager, Toolbar } from '../components/ui.tsx'
import { usePageSize } from '../components/use-page-size.ts'
import { useToast } from '../components/toast-context.ts'
import { describeAction, describeAudit } from './audit-text.ts'

export default function AuditPage() {
  const toast = useToast()
  const [filters, setFilters] = useState<AuditFilters>({})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize()
  const [exporting, setExporting] = useState(false)
  const [open, setOpen] = useState<AuditEntry | null>(null)
  const facets = useQuery({ queryKey: ['audit-facets'], queryFn: auditFacets, staleTime: 5 * 60_000 })
  const query = useQuery({ queryKey: ['audit', filters, page, pageSize], queryFn: () => listAudit({ ...filters, page, limit: pageSize }), placeholderData: keepPreviousData })

  const set = (key: keyof AuditFilters) => (value: string) => {
    setFilters((current) => ({ ...current, [key]: value === '' ? undefined : value }))
    setPage(1)
  }

  const exportCsv = async () => {
    setExporting(true)
    try {
      await download(`/admin/audit/export${qs({ ...filters })}`, 'simbiz-audit.csv')
      toast.show('Exported. The export itself is recorded in the audit log.')
    } catch (error) {
      toast.show(errorMessage(error), 'error')
    } finally {
      setExporting(false)
    }
  }

  const prefixes = Array.from(new Set((facets.data?.actions ?? []).map((item) => item.action.split('.')[0] ?? item.action))).sort()

  return (
    <div className="page">
      <PageHeader
        title="Audit log"
        description="Every sensitive action, who did it and when. Entries cannot be changed or deleted from the portal."
        actions={<Button icon="external" size="sm" busy={exporting} onClick={() => void exportCsv()}>Export CSV</Button>}
      />
      <Toolbar>
        <FilterSelect
          label="Action"
          value={filters.action ?? ''}
          onChange={set('action')}
          options={[
            { value: '', label: 'All actions' },
            ...prefixes.map((prefix) => ({ value: `${prefix}.`, label: `${humanize(prefix)}: all` })),
            ...(facets.data?.actions ?? []).map((item) => ({ value: item.action, label: `${describeAction(item.action)} (${item.count})` })),
          ]}
        />
        <FilterSelect label="Target" value={filters.target_type ?? ''} onChange={set('target_type')} options={[{ value: '', label: 'All targets' }, ...(facets.data?.target_types ?? []).map((type) => ({ value: type, label: humanize(type) }))]} />
        <span className="date-range">
          <label>
            <span className="visually-hidden">From</span>
            <input type="date" className="input input--sm" value={filters.from ?? ''} max={filters.to} onChange={(event) => set('from')(event.target.value)} />
          </label>
          <span aria-hidden="true">to</span>
          <label>
            <span className="visually-hidden">To</span>
            <input type="date" className="input input--sm" value={filters.to ?? ''} min={filters.from} onChange={(event) => set('to')(event.target.value)} />
          </label>
        </span>
        {(filters.actor_id !== undefined || filters.target_id !== undefined) && (
          <Button size="sm" variant="ghost" icon="x" onClick={() => { setFilters((current) => ({ ...current, actor_id: undefined, target_id: undefined })); setPage(1) }}>Clear person filter</Button>
        )}
      </Toolbar>
      <Card padded={false}>
        {query.isError ? (
          <div className="pad"><ErrorNote error={query.error} onRetry={() => void query.refetch()} /></div>
        ) : query.data === undefined ? (
          <div className="pad"><Loading rows={10} /></div>
        ) : query.data.items.length === 0 ? (
          <Empty icon="list" title="No entries match" />
        ) : (
          <div className="table-wrap">
            <table className="table table--rows">
              <thead>
                <tr>
                  <th scope="col">When (your time)</th>
                  <th scope="col">Who</th>
                  <th scope="col">What</th>
                  <th scope="col">Target</th>
                  <th scope="col"><span className="visually-hidden">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((entry) => (
                  <tr key={entry.id}>
                    <td className="nowrap">{formatDateTime(entry.created_at)}</td>
                    <td>
                      {entry.actor_user_id ? (
                        <button type="button" className="link-btn" onClick={() => { setFilters((current) => ({ ...current, actor_id: entry.actor_user_id ?? undefined })); setPage(1) }} title="Show only this person’s actions">
                          {entry.actor_name ?? 'Account'}
                        </button>
                      ) : <span className="muted">System</span>}
                    </td>
                    <td>{describeAudit(entry)}</td>
                    <td>
                      {entry.target_type === 'user' && entry.target_id !== null ? <Link to={`/users/${entry.target_id}`}>Account</Link> : humanize(entry.target_type)}
                    </td>
                    <td className="actions-cell"><Button size="sm" variant="ghost" onClick={() => setOpen(entry)}>Details</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {query.data !== undefined && <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="entries" onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />}
      </Card>
      <Dialog open={open !== null} title={open === null ? '' : describeAction(open.action)} onClose={() => setOpen(null)}>
        {open !== null && (
          <dl className="kv">
            <div className="kv__row"><dt>When</dt><dd>{formatDateTime(open.created_at)} ({open.created_at})</dd></div>
            <div className="kv__row"><dt>Who</dt><dd>{open.actor_name ?? 'System'}{open.actor_email ? ` · ${open.actor_email}` : ''}</dd></div>
            <div className="kv__row"><dt>Action key</dt><dd className="mono">{open.action}</dd></div>
            <div className="kv__row"><dt>Target</dt><dd className="mono">{open.target_type}{open.target_id !== null ? ` · ${open.target_id}` : ''}</dd></div>
            <div className="kv__row"><dt>Details</dt><dd><pre className="json">{JSON.stringify(open.metadata ?? {}, null, 2)}</pre></dd></div>
          </dl>
        )}
      </Dialog>
    </div>
  )
}
