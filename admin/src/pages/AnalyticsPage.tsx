import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchAnalytics, type Analytics, type KeyCount } from '../lib/endpoints.ts'
import { formatNumber, humanize } from '../lib/format.ts'
import { Button, Card, ErrorNote, FilterSelect, Loading, Note, PageHeader, Segmented, Toolbar } from '../components/ui.tsx'
import { BarList, TrendChart, type SeriesSpec } from '../components/charts.tsx'

type Preset = '7' | '30' | '90' | '180' | '365' | 'custom'

const PRESETS: { value: Preset; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '180', label: '6 months' },
  { value: '365', label: '12 months' },
  { value: 'custom', label: 'Custom' },
]

const today = () => new Date().toISOString().slice(0, 10)

function csvFor(data: Analytics): string {
  const keys = Object.keys(data.series.series)
  const rows = [['period_start_utc', ...keys].join(',')]
  data.series.buckets.forEach((bucket, index) => rows.push([bucket, ...keys.map((key) => String(data.series.series[key]?.[index] ?? 0))].join(',')))
  return `${rows.join('\r\n')}\r\n`
}

function toItems(rows: KeyCount[]) {
  return rows.map((row) => ({ key: row.key, label: row.label ?? humanize(row.key), value: row.count }))
}

export default function AnalyticsPage() {
  const [preset, setPreset] = useState<Preset>('30')
  const [from, setFrom] = useState(() => new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10))
  const [to, setTo] = useState(today)
  const [granularity, setGranularity] = useState<'auto' | 'day' | 'week' | 'month'>('auto')

  const params = useMemo(() => {
    const base = preset === 'custom' ? { from, to } : { days: Number(preset) }
    return granularity === 'auto' ? base : { ...base, granularity }
  }, [preset, from, to, granularity])

  const query = useQuery({ queryKey: ['analytics', params], queryFn: () => fetchAnalytics(params), placeholderData: keepPreviousData })

  const download = () => {
    if (query.data === undefined) return
    const url = URL.createObjectURL(new Blob([csvFor(query.data)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `simbiz-analytics-${query.data.range.from}-to-${query.data.range.to}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const data = query.data
  const s = (key: string) => data?.series.series[key] ?? []
  const spec = (key: string, label: string, slot: number): SeriesSpec => ({ key, label, slot, values: s(key) })

  return (
    <div className="page">
      <PageHeader
        title="Analytics"
        description="Platform activity over time. Counts are aggregates; no personal data is shown. Periods are UTC."
        actions={<Button icon="external" size="sm" onClick={download} disabled={data === undefined}>Download CSV</Button>}
      />

      <Toolbar>
        <Segmented label="Period" value={preset} onChange={setPreset} options={PRESETS} />
        {preset === 'custom' && (
          <span className="date-range">
            <label>
              <span className="visually-hidden">From</span>
              <input type="date" className="input input--sm" value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
            </label>
            <span aria-hidden="true">to</span>
            <label>
              <span className="visually-hidden">To</span>
              <input type="date" className="input input--sm" value={to} min={from} max={today()} onChange={(event) => setTo(event.target.value)} />
            </label>
          </span>
        )}
        <FilterSelect
          label="Group by"
          value={granularity}
          onChange={(value) => setGranularity(value as typeof granularity)}
          options={[
            { value: 'auto', label: 'Group: automatic' },
            { value: 'day', label: 'By day' },
            { value: 'week', label: 'By week' },
            { value: 'month', label: 'By month' },
          ]}
        />
        {query.isFetching && data !== undefined && <span className="muted small" role="status">Updating…</span>}
      </Toolbar>

      {query.isError && <ErrorNote error={query.error} onRetry={() => void query.refetch()} />}
      {data === undefined ? (
        query.isPending ? <Loading rows={10} /> : null
      ) : (
        <>
          <p className="muted small range-note">
            {data.range.from} to {data.range.to} · grouped by {data.range.granularity} · {data.range.timezone}
          </p>
          <div className="stat-grid stat-grid--compact">
            {[
              ['signups', 'New accounts'],
              ['active_accounts', 'Active accounts'],
              ['vendors_onboarded', 'New vendors'],
              ['stores_created', 'New stores'],
              ['products_published', 'Products published'],
              ['contact_clicks', 'Contact clicks'],
            ].map(([key, label]) => (
              <div className="stat" key={key}>
                <p className="stat__label" title={data.definitions[key ?? '']}>{label}</p>
                <p className="stat__value">{formatNumber(data.totals[key ?? ''] ?? 0)}</p>
              </div>
            ))}
          </div>

          <TrendChart
            title="Marketplace growth"
            subtitle="New accounts, vendors, stores and published products"
            buckets={data.series.buckets}
            granularity={data.range.granularity}
            height={320}
            series={[spec('signups', 'New accounts', 0), spec('vendors_onboarded', 'New vendors', 1), spec('stores_created', 'New stores', 2), spec('products_published', 'Products published', 3)]}
            footnote={data.definitions.products_published}
          />

          <div className="grid-2">
            <TrendChart
              title="Engagement"
              subtitle="What people did with stores, products and posts"
              buckets={data.series.buckets}
              granularity={data.range.granularity}
              kind="stacked"
              series={[spec('likes', 'Likes', 0), spec('comments', 'Comments', 1), spec('follows', 'Follows', 2), spec('saves', 'Saves', 3), spec('reviews', 'Reviews', 4)]}
            />
            <TrendChart
              title="Contact clicks"
              subtitle="Clicks on a vendor’s WhatsApp or call button"
              buckets={data.series.buckets}
              granularity={data.range.granularity}
              kind="bars"
              series={[spec('contact_clicks', 'Contact clicks', 1)]}
              footnote={data.definitions.contact_clicks}
            />
          </div>

          <div className="grid-2">
            <TrendChart
              title="Sign-ins"
              subtitle="Successful and failed sign-ins (web app and portal)"
              buckets={data.series.buckets}
              granularity={data.range.granularity}
              series={[spec('sign_ins', 'Successful', 5), spec('failed_sign_ins', 'Failed', 7)]}
              footnote={data.definitions.failed_sign_ins}
            />
            <TrendChart
              title="Active accounts"
              subtitle="Distinct accounts with a successful sign-in"
              buckets={data.series.buckets}
              granularity={data.range.granularity}
              kind="area"
              legendTotals={false}
              series={[spec('active_accounts', 'Active accounts', 6)]}
              footnote="An account active on several days counts once per period; periods do not add up."
            />
          </div>

          <div className="grid-2">
            <TrendChart
              title="Posts"
              subtitle="Status, reel and feed posts from vendors"
              buckets={data.series.buckets}
              granularity={data.range.granularity}
              kind="bars"
              series={[spec('posts', 'Posts', 2)]}
            />
            <TrendChart
              title="Reports"
              subtitle="Content reported by users"
              buckets={data.series.buckets}
              granularity={data.range.granularity}
              kind="bars"
              series={[spec('reports', 'Reports', 7)]}
            />
          </div>

          <div className="grid-3">
            <Card title="Top categories" subtitle="Published products per category">
              <BarList items={toItems(data.breakdowns.top_categories)} slot={0} />
            </Card>
            <Card title="Accounts by role" subtitle="Current roles (an account can hold several)">
              <BarList items={toItems(data.breakdowns.accounts_by_role)} slot={6} />
            </Card>
            <Card title="Accounts by status">
              <BarList items={toItems(data.breakdowns.users_by_status)} slot={2} />
            </Card>
            <Card title="Stores by status">
              <BarList items={toItems(data.breakdowns.stores_by_status)} slot={1} />
            </Card>
            <Card title="Products by status">
              <BarList items={toItems(data.breakdowns.products_by_status)} slot={3} />
            </Card>
            <Card title="Contact clicks by source" subtitle="All time">
              <BarList items={toItems(data.breakdowns.contact_clicks_by_target)} slot={1} />
            </Card>
          </div>

          <div className="grid-2">
            {data.search_demand.length > 0 ? (
              <TrendChart
                title="Search demand"
                subtitle="Searches per day and searches with no results"
                buckets={data.search_demand.map((row) => row.day)}
                granularity="day"
                series={[
                  { key: 'requests', label: 'Searches', slot: 0, values: data.search_demand.map((row) => row.requests) },
                  { key: 'no_result', label: 'No results', slot: 1, values: data.search_demand.map((row) => row.no_result) },
                ]}
                footnote={data.definitions.search_demand}
              />
            ) : (
              <Card title="Search demand">
                <Note>No search data in this period. {data.definitions.search_demand}</Note>
              </Card>
            )}
            <Card title="Most followed stores" subtitle="New follows and contact clicks in the period" padded={false}>
              {data.top_stores.length === 0 ? (
                <p className="muted small pad">No approved stores yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Store</th>
                        <th scope="col" className="num">New follows</th>
                        <th scope="col" className="num">Contact clicks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.top_stores.map((store) => (
                        <tr key={store.id}>
                          <th scope="row">{store.name}</th>
                          <td className="num">{formatNumber(store.follows)}</td>
                          <td className="num">{formatNumber(store.contact_clicks)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
