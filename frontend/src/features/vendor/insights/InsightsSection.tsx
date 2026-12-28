/**
 * Studio insights — the analytics part of the overview (`/vendor`).
 *
 * One filter row (store, period) scopes everything below it. Figures come from
 * `GET /vendor/analytics/insights` and `GET /vendor/analytics/products`, both
 * tenant-scoped on the server (SRS §13.3: vendors see only their own data).
 * Metric meanings follow the analytics module's metric dictionary: a WhatsApp
 * chat is a click, never an inquiry or a sale, and confirmed sales are
 * vendor-attested (DEC-0005). Days are UTC days.
 *
 * "How people found you" is SAMPLE data: follow sources are not tracked yet,
 * so the card says so on its face and shows shares only, never counts.
 */

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Icon, type IconName } from '../../../components/icons.tsx'
import { useVendor } from '../../../app/vendor-context.ts'
import { getVendorInsights, listVendorProductAnalytics } from '../../api.ts'
import type { InsightsTotals, VendorInsights, VendorProductAnalyticsRow } from '../../types.ts'
import {
  BarList,
  ChartCard,
  Legend,
  LineChart,
  Meter,
  SegmentedBar,
  Sparkline,
} from './charts.tsx'
import { formatDay, formatPercent, formatValue } from './format.ts'

const PERIODS = [7, 30, 90] as const
type Period = typeof PERIODS[number]

/** Illustrative follow-source split until source tracking ships (Sample). */
const SAMPLE_FOLLOW_SOURCES = [
  { label: 'WhatsApp link', share: 0.46, icon: 'chat' as IconName },
  { label: 'Browsing SiMBBiZ', share: 0.31, icon: 'compass' as IconName },
  { label: 'Shared store link', share: 0.15, icon: 'share' as IconName },
  { label: 'Other', share: 0.08, icon: 'more' as IconName },
]

function delta(current: number, previous: number): { text: string; direction: 'up' | 'down' | 'flat' } {
  if (current === previous) return { text: 'No change', direction: 'flat' }
  if (previous === 0) return { text: `+${formatValue(current)} new`, direction: 'up' }
  const change = (current - previous) / previous
  const sign = change > 0 ? '+' : '−'
  return { text: `${sign}${Math.abs(change * 100).toFixed(Math.abs(change) < 0.1 ? 1 : 0)}%`, direction: change > 0 ? 'up' : 'down' }
}

function StatTile({
  label,
  value,
  current,
  previous,
  trend,
  icon,
  periodLabel,
  hint,
  change: override,
}: {
  label: string
  value: number
  current: number
  previous: number
  trend: number[]
  icon: IconName
  periodLabel: string
  hint?: string
  /** Replaces the period-over-period comparison (e.g. a net change). */
  change?: { text: string; direction: 'up' | 'down' | 'flat'; vs: string }
}) {
  const change = override ?? { ...delta(current, previous), vs: `vs previous ${periodLabel}` }
  return (
    <div className="stat-tile">
      <div className="stat-tile__top">
        <span className="stat-tile__label"><Icon name={icon} size={15} /> {label}</span>
        <Sparkline values={trend} label={`${label} trend`} />
      </div>
      <strong className="stat-tile__value">{formatValue(value)}</strong>
      <span className={`stat-tile__delta stat-tile__delta--${change.direction}`}>
        {change.direction === 'flat' ? null : <Icon name={change.direction === 'up' ? 'chevron-up' : 'chevron-down'} size={14} />}
        {change.text}
        <span className="stat-tile__vs">{change.vs}</span>
      </span>
      {hint ? <span className="stat-tile__hint">{hint}</span> : null}
    </div>
  )
}

function sumOf(totals: InsightsTotals, keys: (keyof InsightsTotals)[]): number {
  return keys.reduce((sum, key) => sum + totals[key], 0)
}

export function InsightsSection() {
  const vendor = useVendor()
  const [period, setPeriod] = useState<Period>(30)
  const [storeFilter, setStoreFilter] = useState<string>('all')
  const storeId = storeFilter === 'all' ? null : storeFilter

  const insights = useQuery({
    queryKey: ['vendor', 'insights', period, storeId ?? 'all'],
    queryFn: () => getVendorInsights(period, storeId),
    placeholderData: keepPreviousData,
    enabled: vendor.stores.length > 0,
  })
  const products = useQuery({
    queryKey: ['vendor', 'analytics-products', period],
    queryFn: () => listVendorProductAnalytics(period),
    placeholderData: keepPreviousData,
    enabled: vendor.stores.length > 0,
  })

  const periodLabel = `${period} days`

  return (
    <section className="insights" aria-labelledby="insights-title">
      <div className="insights__head">
        <div>
          <h2 id="insights-title">Performance</h2>
          <p className="text-muted text-sm">
            How shoppers find and engage with {storeId ? vendor.stores.find((store) => store.id === storeId)?.name ?? 'this store' : vendor.stores.length > 1 ? 'your stores' : 'your store'}.
            {insights.data ? <> Updated {new Date(insights.data.generated_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}.</> : null}
          </p>
        </div>
        <div className="insights__filters">
          {vendor.stores.length > 1 ? (
            <label className="insights__select">
              <span className="sr-only">Store</span>
              <Icon name="store" size={15} />
              <select value={storeFilter} onChange={(event) => setStoreFilter(event.target.value)}>
                <option value="all">All stores</option>
                {vendor.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}
              </select>
            </label>
          ) : null}
          <div className="viz-switch viz-switch--period" role="group" aria-label="Period">
            {PERIODS.map((value) => (
              <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
                {value === 7 ? '7 days' : value === 30 ? '30 days' : '90 days'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {insights.isError ? (
        <div className="studio-card insights__error" role="alert">
          <Icon name="alert" size={18} />
          <p>Could not load your insights.</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => void insights.refetch()}>Try again</button>
        </div>
      ) : insights.data === undefined ? (
        <div className="insights__grid">
          {Array.from({ length: 4 }, (_, index) => <div key={index} className="stat-tile shimmer" style={{ height: 128 }} />)}
        </div>
      ) : (
        <div className={`insights__body${insights.isFetching ? ' is-refreshing' : ''}`} aria-busy={insights.isFetching}>
          <InsightsBody data={insights.data} periodLabel={periodLabel} productRows={(products.data?.items ?? []).filter((row) => storeId === null || row.store_id === storeId)} />
        </div>
      )}
    </section>
  )
}

function InsightsBody({ data, periodLabel, productRows }: { data: VendorInsights; periodLabel: string; productRows: VendorProductAnalyticsRow[] }) {
  const days = data.series.map((row) => row.day)
  const views = data.series.map((row) => row.store_views + row.product_views)
  const engagementKeys: (keyof InsightsTotals)[] = ['likes', 'saves', 'comments', 'reviews']
  const totalViews = data.totals.store_views + data.totals.product_views
  const previousViews = data.previous.store_views + data.previous.product_views
  const engagement = sumOf(data.totals, engagementKeys)
  const followerNet = data.totals.new_followers - data.totals.lost_followers

  const funnel = data.funnel
  const rate = (part: number, whole: number) => (whole === 0 ? '—' : formatPercent(part / whole, part / whole < 0.1 ? 1 : 0))

  const topProducts = useMemo(
    () => [...productRows].sort((a, b) => b.views - a.views || b.contact_clicks - a.contact_clicks).slice(0, 5),
    [productRows],
  )

  const reachSeries = [
    { id: 'store', label: 'Store visits', color: 'var(--viz-1)', values: data.series.map((row) => row.store_views) },
    { id: 'product', label: 'Product views', color: 'var(--viz-2)', values: data.series.map((row) => row.product_views) },
  ]
  const engagementSegments = [
    { label: 'Likes', value: data.totals.likes, color: 'var(--viz-1)' },
    { label: 'Saves', value: data.totals.saves, color: 'var(--viz-2)' },
    { label: 'Comments', value: data.totals.comments, color: 'var(--viz-3)' },
    { label: 'Reviews', value: data.totals.reviews, color: 'var(--viz-4)', ink: '#0b0b0b' },
  ]
  const ratingRows = (['5', '4', '3', '2', '1'] as const).map((star) => ({ label: `${star} star${star === '1' ? '' : 's'}`, value: data.ratings.distribution[star] }))
  const catalogue = data.catalogue

  return (
    <>
      <div className="insights__grid">
        <StatTile label="Views" icon="eye" value={totalViews} current={totalViews} previous={previousViews} trend={views} periodLabel={periodLabel} hint="Store visits + product views" />
        <StatTile label="WhatsApp chats" icon="chat" value={data.totals.contact_clicks} current={data.totals.contact_clicks} previous={data.previous.contact_clicks} trend={data.series.map((row) => row.contact_clicks)} periodLabel={periodLabel} hint="Taps on Chat on WhatsApp" />
        <StatTile label="Engagement" icon="heart" value={engagement} current={engagement} previous={sumOf(data.previous, engagementKeys)} trend={data.series.map((row) => row.likes + row.saves + row.comments + row.reviews)} periodLabel={periodLabel} hint="Likes, saves, comments, reviews" />
        <StatTile
          label="Followers"
          icon="users"
          value={data.followers.total}
          current={data.totals.new_followers}
          previous={data.previous.new_followers}
          trend={data.series.map((row) => row.followers)}
          periodLabel={periodLabel}
          change={{
            text: followerNet === 0 ? 'No change' : `${followerNet > 0 ? '+' : '−'}${formatValue(Math.abs(followerNet))} net`,
            direction: followerNet > 0 ? 'up' : followerNet < 0 ? 'down' : 'flat',
            vs: `in the last ${periodLabel}`,
          }}
          hint={`${formatValue(data.totals.new_followers)} new · ${formatValue(data.totals.lost_followers)} unfollowed`}
        />
      </div>

      <ChartCard
        title="Reach over time"
        subtitle={`Daily store visits and product views, last ${periodLabel} (UTC days).`}
        className="insights__wide"
        table={{
          caption: 'Daily store visits and product views',
          columns: [{ key: 'day', label: 'Day' }, { key: 'store', label: 'Store visits', numeric: true }, { key: 'product', label: 'Product views', numeric: true }],
          rows: [...data.series].reverse().map((row) => ({ day: formatDay(row.day, true), store: formatValue(row.store_views), product: formatValue(row.product_views) })),
        }}
      >
        <Legend items={[
          { label: 'Store visits', color: 'var(--viz-1)', value: formatValue(data.totals.store_views), shape: 'line' },
          { label: 'Product views', color: 'var(--viz-2)', value: formatValue(data.totals.product_views), shape: 'line' },
        ]}
        />
        <LineChart labels={days} series={reachSeries} emptyMessage="No visits in this period yet. Share your store link to get started." />
      </ChartCard>

      <div className="insights__pair">
        <ChartCard
          title="From views to sales"
          subtitle="Each step as a share of the step before it."
          table={{
            caption: 'Conversion funnel',
            columns: [{ key: 'stage', label: 'Stage' }, { key: 'count', label: 'Count', numeric: true }, { key: 'rate', label: 'Rate', numeric: true }],
            rows: [
              { stage: 'Views', count: formatValue(funnel.views), rate: '—' },
              { stage: 'WhatsApp chats', count: formatValue(funnel.contact_clicks), rate: rate(funnel.contact_clicks, funnel.views) },
              { stage: 'Inquiries', count: formatValue(funnel.inquiries), rate: rate(funnel.inquiries, funnel.contact_clicks) },
              { stage: 'Confirmed sales', count: formatValue(funnel.confirmed_sales), rate: rate(funnel.confirmed_sales, funnel.inquiries) },
            ],
          }}
        >
          <BarList
            ariaLabel="Conversion funnel"
            data={[
              { label: 'Views', value: funnel.views },
              { label: 'WhatsApp chats', value: funnel.contact_clicks, note: `${rate(funnel.contact_clicks, funnel.views)} of views` },
              { label: 'Inquiries', value: funnel.inquiries, note: `${rate(funnel.inquiries, funnel.contact_clicks)} of chats` },
              { label: 'Confirmed sales', value: funnel.confirmed_sales, note: `${rate(funnel.confirmed_sales, funnel.inquiries)} of inquiries` },
            ]}
          />
          <p className="viz-footnote"><Icon name="info" size={13} /> Sales happen on WhatsApp, outside SiMBBiZ. Confirmed sales are the ones you mark as sold.</p>
        </ChartCard>

        <ChartCard
          title="Engagement mix"
          subtitle={`What shoppers did with your products and posts, last ${periodLabel}.`}
          table={{
            caption: 'Engagement by type',
            columns: [{ key: 'type', label: 'Type' }, { key: 'count', label: 'Count', numeric: true }, { key: 'share', label: 'Share', numeric: true }],
            rows: engagementSegments.map((item) => ({ type: item.label, count: formatValue(item.value), share: engagement === 0 ? '—' : formatPercent(item.value / engagement) })),
          }}
        >
          {engagement === 0 ? (
            <p className="viz-empty viz-empty--inline">No likes, saves, comments or reviews in this period yet.</p>
          ) : (
            <SegmentedBar segments={engagementSegments} ariaLabel="Engagement mix" />
          )}
          <Legend items={engagementSegments.map((item) => ({ label: item.label, color: item.color, value: formatValue(item.value) }))} />
        </ChartCard>
      </div>

      <div className="insights__pair">
        <ChartCard
          title="Followers"
          subtitle={`Total followers at the end of each day. ${formatValue(data.totals.new_followers)} new, ${formatValue(data.totals.lost_followers)} unfollowed in the last ${periodLabel}.`}
          table={{
            caption: 'Followers per day',
            columns: [{ key: 'day', label: 'Day' }, { key: 'total', label: 'Followers', numeric: true }, { key: 'gained', label: 'New', numeric: true }, { key: 'lost', label: 'Unfollowed', numeric: true }],
            rows: [...data.series].reverse().map((row) => ({ day: formatDay(row.day, true), total: formatValue(row.followers), gained: formatValue(row.new_followers), lost: formatValue(row.lost_followers) })),
          }}
        >
          <div className="followers-hero">
            <strong>{formatValue(data.followers.total)}</strong>
            <span>followers · {followerNet >= 0 ? '+' : '−'}{formatValue(Math.abs(followerNet))} since {formatDay(days[0] ?? '')}</span>
          </div>
          <LineChart labels={days} series={[{ id: 'followers', label: 'Followers', color: 'var(--viz-1)', values: data.series.map((row) => row.followers) }]} area height={180} emptyMessage="No followers yet." />
        </ChartCard>

        <ChartCard
          title="How people found you"
          badge={<span className="sample-badge">Sample data</span>}
          subtitle="Where new followers came from, including your WhatsApp store link."
          table={{
            caption: 'Follower sources (sample data)',
            columns: [{ key: 'source', label: 'Source' }, { key: 'share', label: 'Share (sample)', numeric: true }],
            rows: SAMPLE_FOLLOW_SOURCES.map((item) => ({ source: item.label, share: formatPercent(item.share) })),
          }}
        >
          <BarList
            ariaLabel="Follower sources, sample data"
            max={1}
            data={SAMPLE_FOLLOW_SOURCES.map((item) => ({ label: item.label, value: item.share, display: formatPercent(item.share) }))}
          />
          <p className="viz-footnote viz-footnote--sample">
            <Icon name="info" size={13} /> Illustrative only — these shares are not your followers. Source tracking for WhatsApp and shared links is being built; real figures will replace this card.
          </p>
        </ChartCard>
      </div>

      <div className="insights__pair">
        <ChartCard
          title="Ratings"
          subtitle="All visible reviews of your stores and products."
          table={{
            caption: 'Ratings distribution',
            columns: [{ key: 'stars', label: 'Rating' }, { key: 'count', label: 'Reviews', numeric: true }],
            rows: ratingRows.map((row) => ({ stars: row.label, count: formatValue(row.value) })),
          }}
        >
          <div className="followers-hero">
            <strong>{data.ratings.average === null ? '—' : data.ratings.average.toFixed(1)}</strong>
            <span>{data.ratings.count === 0 ? 'No reviews yet' : `average from ${formatValue(data.ratings.count)} review${data.ratings.count === 1 ? '' : 's'}`}</span>
          </div>
          <BarList ariaLabel="Reviews by rating" data={ratingRows} color="var(--viz-4)" max={Math.max(1, ...ratingRows.map((row) => row.value))} />
        </ChartCard>

        <ChartCard
          title="Catalogue health"
          subtitle={`${formatValue(catalogue.published)} published · ${formatValue(catalogue.draft)} draft · ${formatValue(catalogue.pending_review)} in review`}
          actions={<Link to="/vendor/products" className="section-link">Products <Icon name="chevron-right" size={14} /></Link>}
        >
          <div className="viz-meters">
            <Meter label="Photos (3 or more)" value={catalogue.with_three_images} total={catalogue.total} target={0.8} />
            <Meter label="Descriptions (100+ characters)" value={catalogue.with_long_description} total={catalogue.total} target={0.9} />
            <Meter label="Options or variants" value={catalogue.with_variants} total={catalogue.total} target={0.6} />
            <Meter label="Published and available" value={catalogue.available} total={catalogue.published} target={0.9} />
          </div>
        </ChartCard>
      </div>

      <ChartCard
        title="Top products"
        subtitle={`Most viewed in the last ${periodLabel}.`}
        className="insights__wide"
        actions={<Link to="/vendor/products" className="section-link">All products <Icon name="chevron-right" size={14} /></Link>}
      >
        {topProducts.length === 0 ? (
          <p className="viz-empty viz-empty--inline">No product activity in this period yet.</p>
        ) : (
          <div className="viz-table-wrap">
            <table className="viz-table">
              <caption className="sr-only">Top products</caption>
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col" className="num">Views</th>
                  <th scope="col" className="num">WhatsApp chats</th>
                  <th scope="col" className="num">Inquiries</th>
                  <th scope="col" className="num">Rating</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.map((row) => (
                  <tr key={row.product_id}>
                    <th scope="row"><Link to={`/vendor/products/${row.product_id}`}>{row.name}</Link></th>
                    <td className="num">{formatValue(row.views)}</td>
                    <td className="num">{formatValue(row.contact_clicks)}</td>
                    <td className="num">{formatValue(row.inquiries)}</td>
                    <td className="num">{row.review_average === null ? '—' : `${row.review_average.toFixed(1)} (${row.review_count})`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>
    </>
  )
}
