import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchSecurityEvents, fetchSecuritySummary, type SecuritySummary } from '../lib/endpoints.ts'
import { describeAgent, formatDateTime, formatNumber, formatRelative, humanize } from '../lib/format.ts'
import { Card, Empty, ErrorNote, FilterSelect, Loading, Note, PageHeader, Pager, Segmented, StatusBadge, Toolbar } from '../components/ui.tsx'
import { usePageSize } from '../components/use-page-size.ts'
import { TrendChart } from '../components/charts.tsx'
import { STATUS_COLORS } from '../components/palette.ts'
import { AuthenticatorCard } from './AuthenticatorCard.tsx'

const OUTCOMES = [
  { key: 'success', label: 'Successful', color: STATUS_COLORS.good },
  { key: 'failure', label: 'Failed', color: STATUS_COLORS.critical },
  { key: 'locked', label: 'Locked out', color: STATUS_COLORS.serious },
  { key: 'blocked', label: 'Blocked (suspended)', color: STATUS_COLORS.warning },
] as const

function dailySeries(summary: SecuritySummary) {
  const buckets: string[] = []
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z').getTime()
  for (let index = summary.days - 1; index >= 0; index--) buckets.push(new Date(today - index * 86_400_000).toISOString().slice(0, 10))
  const position = new Map(buckets.map((bucket, index) => [bucket, index]))
  const values: Record<string, number[]> = Object.fromEntries(OUTCOMES.map((outcome) => [outcome.key, buckets.map(() => 0)]))
  for (const row of summary.daily) {
    const index = position.get(row.day)
    const list = values[row.outcome]
    if (index !== undefined && list !== undefined) list[index] = (list[index] ?? 0) + row.count
  }
  return { buckets, values }
}

export default function SecurityPage() {
  const [days, setDays] = useState<'7' | '30' | '90'>('7')
  const summary = useQuery({ queryKey: ['security-summary', days], queryFn: () => fetchSecuritySummary(Number(days)), placeholderData: keepPreviousData })
  const daily = useMemo(() => (summary.data === undefined ? null : dailySeries(summary.data)), [summary.data])

  const total = (outcome: string) => (summary.data?.totals ?? []).filter((row) => row.outcome === outcome).reduce((sum, row) => sum + row.count, 0)

  return (
    <div className="page">
      <PageHeader title="Security" description="Sign-ins across the web app and this portal. IP addresses and devices are kept for 180 days for security only." />
      <AuthenticatorCard />
      <Toolbar>
        <Segmented label="Period" value={days} onChange={setDays} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
      </Toolbar>
      {summary.isError && <ErrorNote error={summary.error} onRetry={() => void summary.refetch()} />}
      {summary.data === undefined || daily === null ? (
        summary.isPending ? <Loading rows={8} /> : null
      ) : (
        <>
          {summary.data.token_reuse_detections > 0 && (
            <Note tone="danger">
              Stolen-session alarm raised {summary.data.token_reuse_detections} time{summary.data.token_reuse_detections === 1 ? '' : 's'}: an old sign-in token was used again, so those sessions were ended. Check the audit log for “Stolen-session alarm”.
            </Note>
          )}
          <div className="stat-grid">
            {OUTCOMES.map((outcome) => (
              <div className="stat" key={outcome.key}>
                <p className="stat__label"><span className="legend__swatch" style={{ background: outcome.color }} aria-hidden="true" /> {outcome.label}</p>
                <p className="stat__value">{formatNumber(total(outcome.key))}</p>
              </div>
            ))}
          </div>

          <TrendChart
            title="Sign-in attempts per day"
            subtitle="All surfaces, UTC days"
            buckets={daily.buckets}
            granularity="day"
            kind="stacked"
            series={OUTCOMES.map((outcome, index) => ({ key: outcome.key, label: outcome.label, slot: index, color: outcome.color, values: daily.values[outcome.key] ?? [] }))}
          />

          <div className="grid-3">
            <Card title="Most failures by IP address" padded={false}>
              {summary.data.top_ips.length === 0 ? <p className="muted small pad">No failed sign-ins.</p> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th scope="col">IP address</th><th scope="col" className="num">Failures</th><th scope="col" className="num">Accounts tried</th></tr></thead>
                    <tbody>
                      {summary.data.top_ips.map((row) => (
                        <tr key={row.ip}>
                          <th scope="row" className="mono">{row.ip}<span className="cell-sub">{formatRelative(row.last_seen)}</span></th>
                          <td className="num">{formatNumber(row.failures)}</td>
                          <td className="num">{formatNumber(row.accounts)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="Most failures by account" padded={false}>
              {summary.data.top_accounts.length === 0 ? <p className="muted small pad">No failed sign-ins on known accounts.</p> : (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th scope="col">Account</th><th scope="col" className="num">Failures</th></tr></thead>
                    <tbody>
                      {summary.data.top_accounts.map((row) => (
                        <tr key={row.user_id}>
                          <th scope="row"><Link to={`/users/${row.user_id}`} className="cell-link"><span className="cell-title">{row.display_name}</span><span className="cell-sub">{formatRelative(row.last_seen)}</span></Link></th>
                          <td className="num">{formatNumber(row.failures)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="Locked accounts" subtitle="Locked after too many wrong passwords" padded={false}>
              {summary.data.locked_accounts.length === 0 ? <p className="muted small pad">No account is locked.</p> : (
                <ul className="plain-list pad">
                  {summary.data.locked_accounts.map((row) => (
                    <li key={row.id}>
                      <Link to={`/users/${row.id}`}>{row.display_name}</Link>
                      <span className="muted small">until {formatDateTime(row.locked_until)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}
      <EventsCard />
    </div>
  )
}

function EventsCard() {
  const [outcome, setOutcome] = useState('')
  const [surface, setSurface] = useState('')
  const [method, setMethod] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize()
  const query = useQuery({
    queryKey: ['security-events', { outcome, surface, method, page, pageSize }],
    queryFn: () => fetchSecurityEvents({ outcome, surface, method, page, limit: pageSize }),
    placeholderData: keepPreviousData,
  })
  const reset = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setPage(1)
  }
  return (
    <Card
      title="Sign-in log"
      padded={false}
      actions={
        <span className="row">
          <FilterSelect label="Result" value={outcome} onChange={reset(setOutcome)} options={[{ value: '', label: 'Any result' }, ...OUTCOMES.map((item) => ({ value: item.key, label: item.label }))]} />
          <FilterSelect label="Where" value={surface} onChange={reset(setSurface)} options={[{ value: '', label: 'Anywhere' }, { value: 'web', label: 'Web app' }, { value: 'admin', label: 'Admin portal' }]} />
          <FilterSelect label="Method" value={method} onChange={reset(setMethod)} options={[{ value: '', label: 'Any method' }, { value: 'password', label: 'Password' }, { value: 'totp', label: 'Authenticator' }, { value: 'recovery_code', label: 'Recovery code' }, { value: 'google', label: 'Google' }]} />
        </span>
      }
    >
      {query.isError ? <div className="pad"><ErrorNote error={query.error} /></div> : query.data === undefined ? <div className="pad"><Loading /></div> : query.data.items.length === 0 ? <Empty title="No sign-ins match" /> : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Account</th>
                <th scope="col">Result</th>
                <th scope="col">Where</th>
                <th scope="col">Method</th>
                <th scope="col">Device</th>
                <th scope="col">IP address</th>
              </tr>
            </thead>
            <tbody>
              {query.data.items.map((event) => (
                <tr key={event.id}>
                  <td className="nowrap">{formatDateTime(event.created_at)}</td>
                  <td>{event.user_id !== null ? <Link to={`/users/${event.user_id}`}>{event.display_name ?? 'Account'}</Link> : <span className="muted">Unknown account</span>}</td>
                  <td><StatusBadge status={event.outcome} />{event.reason !== null && <span className="cell-sub">{humanize(event.reason)}</span>}</td>
                  <td>{event.surface === 'admin' ? 'Admin portal' : 'Web app'}</td>
                  <td>{event.method === 'totp' ? 'Authenticator' : humanize(event.method)}</td>
                  <td>{describeAgent(event.user_agent)}</td>
                  <td className="mono">{event.ip ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {query.data !== undefined && <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="sign-ins" onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />}
    </Card>
  )
}
