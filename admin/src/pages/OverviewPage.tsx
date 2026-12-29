import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Icon, type IconName } from '@simbiz/ui-theme/icons-outlined'
import { fetchOverview } from '../lib/endpoints.ts'
import { formatDateTime, formatNumber, formatRelative } from '../lib/format.ts'
import { PERMISSIONS, useCan } from '../lib/session.ts'
import { Button, Card, ErrorNote, Loading, PageHeader } from '../components/ui.tsx'
import { StatTile } from '../components/StatTile.tsx'
import { TrendChart } from '../components/charts.tsx'
import { describeAudit } from './audit-text.ts'

const QUEUES: { key: string; label: string; icon: IconName; to: string; permission: string }[] = [
  { key: 'pending_stores', label: 'Stores waiting for approval', icon: 'store', to: '/stores?status=pending', permission: PERMISSIONS.stores },
  { key: 'open_reports', label: 'Open reports', icon: 'alert', to: '/reports', permission: PERMISSIONS.moderation },
  { key: 'pending_media', label: 'Media to review', icon: 'image', to: '/media', permission: PERMISSIONS.media },
  { key: 'locked_accounts', label: 'Locked accounts', icon: 'lock', to: '/security', permission: PERMISSIONS.security },
  { key: 'failed_sign_ins_24h', label: 'Failed sign-ins (24\u00a0h)', icon: 'shield', to: '/security', permission: PERMISSIONS.security },
  { key: 'pending_activations', label: 'Staff not yet activated', icon: 'shield-check', to: '/staff', permission: PERMISSIONS.staff },
]

export default function OverviewPage() {
  const can = useCan()
  const query = useQuery({ queryKey: ['overview'], queryFn: fetchOverview })

  if (query.isPending) return <Loading rows={8} />
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
  const data = query.data
  const now = data.last_30_days
  const before = data.previous_30_days
  const trend = data.trend
  const series = (key: string) => trend.series[key] ?? []

  return (
    <div className="page">
      <PageHeader
        title="Overview"
        description={`Last 30 days (${data.window.from} to ${data.window.to}, UTC), compared with the 30 days before.`}
        actions={<Button icon="refresh" size="sm" busy={query.isFetching} onClick={() => void query.refetch()}>Refresh</Button>}
      />

      <div className="stat-grid">
        <StatTile label="New accounts" value={now.signups ?? 0} previous={before.signups ?? 0} trend={series('signups')} slot={0} to="/users" />
        <StatTile label="Active accounts" value={now.active_accounts ?? 0} previous={before.active_accounts ?? 0} trend={series('active_accounts')} slot={6} hint="Distinct accounts that signed in during the period." />
        <StatTile label="Products published" value={now.products_published ?? 0} previous={before.products_published ?? 0} trend={series('products_published')} slot={2} />
        <StatTile label="Contact clicks" value={now.contact_clicks ?? 0} previous={before.contact_clicks ?? 0} trend={series('contact_clicks')} slot={1} hint="Clicks on a vendor’s WhatsApp or call button. Not sales." />
      </div>

      <div className="queue-grid">
        {QUEUES.filter((item) => can(item.permission)).map((item) => {
          const count = data.queues[item.key] ?? 0
          return (
            <Link key={item.key} to={item.to} className={`queue${count > 0 ? ' queue--attention' : ''}`}>
              <Icon name={item.icon} size={20} />
              <span className="queue__count">{formatNumber(count)}</span>
              <span className="queue__label">{item.label}</span>
            </Link>
          )
        })}
      </div>

      <div className="grid-2">
        <TrendChart
          title="Accounts"
          subtitle="New accounts and accounts that signed in, per day"
          buckets={trend.buckets}
          granularity="day"
          kind="area"
          legendTotals={false}
          series={[
            { key: 'signups', label: 'New accounts', slot: 0, values: series('signups') },
            { key: 'active_accounts', label: 'Active accounts', slot: 6, values: series('active_accounts') },
          ]}
        />
        <TrendChart
          title="Engagement"
          subtitle="Likes, comments and follows per day"
          buckets={trend.buckets}
          granularity="day"
          kind="stacked"
          series={[
            { key: 'likes', label: 'Likes', slot: 0, values: series('likes') },
            { key: 'comments', label: 'Comments', slot: 1, values: series('comments') },
            { key: 'follows', label: 'Follows', slot: 2, values: series('follows') },
          ]}
        />
      </div>

      <div className="grid-2">
        <Card title="Platform totals" subtitle="Everything on the platform today">
          <dl className="totals">
            {[
              ['users', 'Accounts'],
              ['active_users', 'Active accounts'],
              ['suspended_users', 'Suspended accounts'],
              ['vendors', 'Vendors'],
              ['stores', 'Stores'],
              ['active_stores', 'Approved stores'],
              ['products_published', 'Published products'],
              ['posts', 'Posts'],
              ['follows', 'Follows'],
              ['contact_clicks', 'Contact clicks'],
            ].map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{formatNumber(data.totals[key ?? ''] ?? 0)}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card
          title="Recent activity"
          subtitle={`Updated ${formatRelative(data.generated_at)}`}
          actions={can(PERMISSIONS.audit) ? <Link to="/audit" className="small">Open the audit log</Link> : undefined}
        >
          {data.recent_activity.length === 0 ? (
            <p className="muted small">No activity recorded yet.</p>
          ) : (
            <ul className="activity">
              {data.recent_activity.map((entry) => (
                <li key={entry.id}>
                  <span className="activity__dot" aria-hidden="true" />
                  <div>
                    <p>{describeAudit(entry)}</p>
                    <p className="muted small"><time dateTime={entry.created_at} title={formatDateTime(entry.created_at)}>{formatRelative(entry.created_at)}</time> · {entry.actor_name ?? 'System'}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
