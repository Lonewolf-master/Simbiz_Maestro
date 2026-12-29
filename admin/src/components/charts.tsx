/**
 * Charts for the admin portal (dataviz method):
 * - Categorical colours come from a validated eight-slot palette with selected
 *   light and dark steps (checked with the dataviz validator against every
 *   theme surface). A series keeps its slot whatever else is shown, so colour
 *   follows the metric, never its rank.
 * - Light-theme slots 2–5 sit below 3:1 against the surface, so every
 *   multi-series chart has a legend, a hover tooltip and a table view.
 * - One y-axis per chart; thin 2px lines; bars with 4px rounded data ends.
 * - Axes, grid and text use the theme's text and border tokens (see styles.css).
 */

import { useId, useMemo, useState, type ReactNode } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useSeriesColors } from './palette.ts'
import { formatAxisBucket, formatBucket, formatCompact, formatNumber } from '../lib/format.ts'
import { Card, Segmented } from './ui.tsx'

export interface SeriesSpec {
  key: string
  label: string
  /** Fixed palette slot (0–7) for this metric. */
  slot: number
  values: number[]
  /** Override (status charts). */
  color?: string
}

type Granularity = 'day' | 'week' | 'month'

function Legend({ series, colors, totals }: { series: SeriesSpec[]; colors: readonly string[]; totals: boolean }) {
  return (
    <ul className="legend" aria-label="Legend">
      {series.map((item) => (
        <li key={item.key}>
          <span className="legend__swatch" style={{ background: item.color ?? colors[item.slot % 8] }} aria-hidden="true" />
          <span className="legend__label">{item.label}</span>
          {totals && <span className="legend__value">{formatNumber(item.values.reduce((sum, value) => sum + value, 0))}</span>}
        </li>
      ))}
    </ul>
  )
}

interface TooltipRow {
  dataKey?: string | number
  value?: number | string
  color?: string
}

function ChartTooltip({ active, payload, label, granularity, labels }: {
  active?: boolean
  payload?: TooltipRow[]
  label?: string
  granularity: Granularity
  labels: Record<string, string>
}) {
  if (active !== true || payload === undefined || payload.length === 0 || label === undefined) return null
  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip__title">{formatBucket(String(label), granularity)}</p>
      <ul>
        {payload.map((row) => (
          <li key={String(row.dataKey)}>
            <span className="legend__swatch" style={{ background: row.color }} aria-hidden="true" />
            <span>{labels[String(row.dataKey)] ?? String(row.dataKey)}</span>
            <strong>{formatNumber(Number(row.value ?? 0))}</strong>
          </li>
        ))}
      </ul>
    </div>
  )
}

function DataTable({ buckets, series, granularity, caption }: { buckets: string[]; series: SeriesSpec[]; granularity: Granularity; caption: string }) {
  return (
    <div className="table-wrap table-wrap--chart">
      <table className="table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Period (UTC)</th>
            {series.map((item) => <th key={item.key} scope="col" className="num">{item.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {buckets.map((bucket, index) => (
            <tr key={bucket}>
              <th scope="row">{formatBucket(bucket, granularity)}</th>
              {series.map((item) => <td key={item.key} className="num">{formatNumber(item.values[index] ?? 0)}</td>)}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {series.map((item) => <td key={item.key} className="num">{formatNumber(item.values.reduce((sum, value) => sum + value, 0))}</td>)}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

export interface TrendChartProps {
  title: ReactNode
  subtitle?: ReactNode
  buckets: string[]
  granularity: Granularity
  series: SeriesSpec[]
  kind?: 'line' | 'area' | 'bars' | 'stacked'
  height?: number
  /** Totals in the legend are wrong for non-additive series (distinct accounts). */
  legendTotals?: boolean
  footnote?: ReactNode
  className?: string
}

/** Time series card with chart/table toggle, legend and hover tooltip. */
export function TrendChart({ title, subtitle, buckets, granularity, series, kind = 'line', height = 280, legendTotals = true, footnote, className }: TrendChartProps) {
  const colors = useSeriesColors()
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const gradientId = useId().replace(/:/g, '')
  const data = useMemo(
    () => buckets.map((bucket, index) => Object.fromEntries([['bucket', bucket], ...series.map((item) => [item.key, item.values[index] ?? 0])])),
    [buckets, series],
  )
  const labels = useMemo(() => Object.fromEntries(series.map((item) => [item.key, item.label])), [series])
  const colorOf = (item: SeriesSpec) => item.color ?? colors[item.slot % 8] ?? colors[0]
  const empty = series.every((item) => item.values.every((value) => value === 0))
  const caption = typeof title === 'string' ? title : 'Chart data'

  const axes = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis
        dataKey="bucket"
        tickFormatter={(value: string) => formatAxisBucket(value, granularity)}
        tickLine={false}
        axisLine={false}
        minTickGap={24}
        tickMargin={8}
      />
      <YAxis tickFormatter={(value: number) => formatCompact(value)} tickLine={false} axisLine={false} width={44} allowDecimals={false} />
      <Tooltip
        content={<ChartTooltip granularity={granularity} labels={labels} />}
        cursor={kind === 'bars' || kind === 'stacked' ? { className: 'chart-cursor-band' } : { className: 'chart-cursor-line' }}
        isAnimationActive={false}
      />
    </>
  )

  let chart: ReactNode
  if (kind === 'bars' || kind === 'stacked') {
    chart = (
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="18%">
        {axes}
        {series.map((item, index) => (
          <Bar
            key={item.key}
            dataKey={item.key}
            name={item.label}
            fill={colorOf(item)}
            {...(kind === 'stacked' ? { stackId: 'stack' } : {})}
            radius={kind === 'stacked' ? (index === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]) : [4, 4, 0, 0]}
            stroke="var(--color-surface)"
            strokeWidth={kind === 'stacked' ? 1 : 0}
            maxBarSize={36}
            isAnimationActive={false}
          />
        ))}
      </BarChart>
    )
  } else if (kind === 'area') {
    chart = (
      <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <defs>
          {series.map((item) => (
            <linearGradient key={item.key} id={`${gradientId}-${item.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colorOf(item)} stopOpacity={0.28} />
              <stop offset="100%" stopColor={colorOf(item)} stopOpacity={0.02} />
            </linearGradient>
          ))}
        </defs>
        {axes}
        {series.map((item) => (
          <Area
            key={item.key}
            type="monotone"
            dataKey={item.key}
            name={item.label}
            stroke={colorOf(item)}
            strokeWidth={2}
            fill={`url(#${gradientId}-${item.key})`}
            dot={false}
            activeDot={{ r: 5, strokeWidth: 2, className: 'chart-active-dot' }}
            isAnimationActive={false}
          />
        ))}
      </AreaChart>
    )
  } else {
    chart = (
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        {axes}
        {series.map((item) => (
          <Line
            key={item.key}
            type="monotone"
            dataKey={item.key}
            name={item.label}
            stroke={colorOf(item)}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 5, strokeWidth: 2, className: 'chart-active-dot' }}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    )
  }

  return (
    <Card
      title={title}
      subtitle={subtitle}
      className={['chart-card', className ?? ''].join(' ')}
      actions={
        <Segmented
          label="Show as"
          value={view}
          onChange={setView}
          options={[{ value: 'chart', label: 'Chart' }, { value: 'table', label: 'Table' }]}
        />
      }
    >
      {series.length > 1 && <Legend series={series} colors={colors} totals={legendTotals} />}
      {view === 'table' ? (
        <DataTable buckets={buckets} series={series} granularity={granularity} caption={caption} />
      ) : (
        <div className="chart" style={{ height }} role="img" aria-label={`${caption}. Switch to Table for the values.`}>
          {empty && <p className="chart__empty">No activity in this period.</p>}
          <ResponsiveContainer width="100%" height="100%">{chart}</ResponsiveContainer>
        </div>
      )}
      {footnote !== undefined && <p className="chart-footnote">{footnote}</p>}
    </Card>
  )
}

/** Horizontal magnitude bars, every value labelled (no table needed). */
export function BarList({ items, slot = 0, format = formatNumber, empty = 'Nothing to show yet.' }: {
  items: { key: string; label: string; value: number; hint?: string }[]
  slot?: number
  format?: (value: number) => string
  empty?: string
}) {
  const colors = useSeriesColors()
  const max = Math.max(1, ...items.map((item) => item.value))
  if (items.length === 0) return <p className="muted small">{empty}</p>
  return (
    <ul className="bar-list">
      {items.map((item) => (
        <li key={item.key}>
          <div className="bar-list__text">
            <span className="bar-list__label" title={item.hint}>{item.label}</span>
            <span className="bar-list__value">{format(item.value)}</span>
          </div>
          <div className="bar-list__track" aria-hidden="true">
            <div className="bar-list__bar" style={{ width: `${Math.max(1.5, (item.value / max) * 100)}%`, background: colors[slot % 8] }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Tiny trend line for stat tiles; decorative (the number beside it carries the value). */
export function Sparkline({ values, slot = 0 }: { values: number[]; slot?: number }) {
  const colors = useSeriesColors()
  const data = useMemo(() => values.map((value, index) => ({ index, value })), [values])
  if (values.length < 2) return null
  return (
    <div className="sparkline" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 2, right: 2, bottom: 2, left: 2 }}>
          <Line type="monotone" dataKey="value" stroke={colors[slot % 8]} strokeWidth={2} dot={false} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
