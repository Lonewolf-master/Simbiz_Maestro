/**
 * Chart primitives for Studio insights — plain SVG, no chart library.
 *
 * Follows the project's data-viz rules: thin marks (2px lines, bars ≤ 24px
 * with 4px rounded data ends), hairline grid in theme tokens, text always in
 * text tokens (never the series colour), a legend for two or more series,
 * selective direct labels, a crosshair tooltip on line charts and per-mark
 * tooltips on bars, keyboard access to the same values, and a table view for
 * every chart. Series colours come from `--viz-1…4`, validated per theme in
 * app.css.
 */

import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { formatDay, formatPercent, formatValue } from './format.ts'

/** Round up to a clean axis maximum (1, 2, 2.5, 5 × 10^n) with `ticks` steps. */
function niceScale(max: number, ticks = 4): { max: number; step: number } {
  if (max <= 0) return { max: ticks, step: 1 }
  const raw = max / ticks
  const magnitude = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((candidate) => candidate >= raw) ?? 10 * magnitude
  const cleanStep = step < 1 ? 1 : step
  return { max: cleanStep * ticks, step: cleanStep }
}

/* ---------- layout helpers ---------- */

function useMeasuredWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const element = ref.current
    if (element === null) return
    setWidth(element.clientWidth)
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) setWidth(Math.round(entry.contentRect.width))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/* ---------- legend & table ---------- */

export interface LegendItem {
  label: string
  color: string
  value?: string
  shape?: 'line' | 'rect'
}

export function Legend({ items }: { items: LegendItem[] }) {
  return (
    <ul className="viz-legend">
      {items.map((item) => (
        <li key={item.label}>
          <span className={`viz-key viz-key--${item.shape ?? 'rect'}`} style={{ background: item.color }} aria-hidden="true" />
          <span className="viz-legend__label">{item.label}</span>
          {item.value !== undefined ? <strong className="viz-legend__value">{item.value}</strong> : null}
        </li>
      ))}
    </ul>
  )
}

export interface TableColumn {
  key: string
  label: string
  numeric?: boolean
}

export function DataTable({ caption, columns, rows }: { caption: string; columns: TableColumn[]; rows: Record<string, ReactNode>[] }) {
  return (
    <div className="viz-table-wrap">
      <table className="viz-table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>{columns.map((column) => <th key={column.key} scope="col" className={column.numeric ? 'num' : undefined}>{column.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map((column, columnIndex) => (
                columnIndex === 0
                  ? <th key={column.key} scope="row">{row[column.key]}</th>
                  : <td key={column.key} className={column.numeric ? 'num' : undefined}>{row[column.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Card with title, subtitle, optional badge, and a Chart / Table switch.
 * Every chart passes its table twin so no value depends on hovering.
 */
export function ChartCard({
  title,
  subtitle,
  badge,
  actions,
  table,
  children,
  className = '',
}: {
  title: string
  subtitle?: ReactNode
  badge?: ReactNode
  actions?: ReactNode
  table?: { caption: string; columns: TableColumn[]; rows: Record<string, ReactNode>[] }
  children: ReactNode
  className?: string
}) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const titleId = useId()
  return (
    <section className={`studio-card viz-card ${className}`} aria-labelledby={titleId}>
      <div className="viz-card__head">
        <div>
          <h3 id={titleId} className="viz-card__title">{title}{badge}</h3>
          {subtitle ? <p className="viz-card__subtitle">{subtitle}</p> : null}
        </div>
        <div className="viz-card__actions">
          {actions}
          {table ? (
            <div className="viz-switch" role="group" aria-label={`${title} view`}>
              <button type="button" aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Chart</button>
              <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</button>
            </div>
          ) : null}
        </div>
      </div>
      {view === 'table' && table ? <DataTable {...table} /> : children}
    </section>
  )
}

/* ---------- sparkline ---------- */

/** De-emphasised trend line with the latest point in the accent colour. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  const width = 120
  const height = 32
  if (values.length < 2) return null
  const max = Math.max(...values, 1)
  const x = (index: number) => 2 + (index / (values.length - 1)) * (width - 6)
  const y = (value: number) => height - 3 - (value / max) * (height - 8)
  const path = values.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join('')
  const last = values.length - 1
  return (
    <svg className="viz-spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label} preserveAspectRatio="none">
      <path d={path} fill="none" stroke="var(--color-border-strong)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={x(last)} cy={y(values[last] ?? 0)} r={3} fill="var(--viz-1)" stroke="var(--color-surface)" strokeWidth={2} />
    </svg>
  )
}

/* ---------- line / area chart ---------- */

export interface LineSeries {
  id: string
  label: string
  color: string
  values: number[]
}

export function LineChart({
  labels,
  series,
  height = 220,
  area = false,
  emptyMessage,
  valueLabel = (value: number) => formatValue(value),
}: {
  /** One UTC day key per point. */
  labels: string[]
  series: LineSeries[]
  height?: number
  area?: boolean
  emptyMessage?: string
  valueLabel?: (value: number) => string
}) {
  const [wrapRef, width] = useMeasuredWidth<HTMLDivElement>()
  const [active, setActive] = useState<number | null>(null)
  const gradientId = useId().replace(/:/g, '')
  const padding = { top: 12, right: 14, bottom: 28, left: 40 }
  const plotWidth = Math.max(0, width - padding.left - padding.right)
  const plotHeight = height - padding.top - padding.bottom
  const count = labels.length
  const dataMax = Math.max(0, ...series.flatMap((item) => item.values))
  const scale = niceScale(dataMax)
  const isEmpty = dataMax === 0

  const x = (index: number) => padding.left + (count <= 1 ? plotWidth / 2 : (index / (count - 1)) * plotWidth)
  const y = (value: number) => padding.top + plotHeight - (value / scale.max) * plotHeight

  const ticks = useMemo(() => Array.from({ length: Math.round(scale.max / scale.step) + 1 }, (_, index) => index * scale.step), [scale.max, scale.step])
  const xTicks = useMemo(() => {
    if (count === 0) return []
    const wanted = Math.max(2, Math.min(6, Math.floor(plotWidth / 90)))
    const step = Math.max(1, Math.round((count - 1) / (wanted - 1)))
    const result: number[] = []
    for (let index = 0; index < count; index += step) result.push(index)
    if (result[result.length - 1] !== count - 1) {
      // Keep the last day; drop a neighbour that would collide with it.
      if (count - 1 - (result[result.length - 1] ?? 0) < step / 2) result.pop()
      result.push(count - 1)
    }
    return result
  }, [count, plotWidth])

  const pointerToIndex = (clientX: number, rect: DOMRect) => {
    const ratio = (clientX - rect.left) / rect.width
    const localX = ratio * width
    const raw = count <= 1 ? 0 : ((localX - padding.left) / plotWidth) * (count - 1)
    return Math.max(0, Math.min(count - 1, Math.round(raw)))
  }

  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    if (count === 0) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const current = active ?? count - 1
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : current + (event.key === 'ArrowLeft' ? -1 : 1)
      setActive(Math.max(0, Math.min(count - 1, next)))
    }
  }

  const tooltipLeft = active === null ? 0 : x(active)
  const flip = active !== null && tooltipLeft > width * 0.6

  return (
    <div className="viz-line" ref={wrapRef} style={{ height }}>
      {width > 0 ? (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${series.map((item) => item.label).join(' and ')} per day. Use the left and right arrow keys to read each day.`}
          tabIndex={0}
          onKeyDown={onKey}
          onFocus={() => setActive((value) => value ?? count - 1)}
          onBlur={() => setActive(null)}
          onPointerMove={(event) => setActive(pointerToIndex(event.clientX, event.currentTarget.getBoundingClientRect()))}
          onPointerLeave={() => setActive(null)}
        >
          {area && series[0] ? (
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={series[0].color} stopOpacity={0.16} />
                <stop offset="100%" stopColor={series[0].color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
          ) : null}
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={padding.left} x2={width - padding.right} y1={y(tick)} y2={y(tick)} className={tick === 0 ? 'viz-axis' : 'viz-grid'} />
              <text x={padding.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="viz-tick">{formatValue(tick)}</text>
            </g>
          ))}
          {xTicks.map((index) => (
            <text
              key={index}
              x={x(index)}
              y={height - 8}
              textAnchor={index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'}
              className="viz-tick"
            >
              {formatDay(labels[index] ?? '')}
            </text>
          ))}
          {series.map((item, seriesIndex) => {
            const path = item.values.map((value, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join('')
            return (
              <g key={item.id}>
                {area && seriesIndex === 0 ? (
                  <path d={`${path}L${x(count - 1).toFixed(1)},${y(0)}L${x(0).toFixed(1)},${y(0)}Z`} fill={`url(#${gradientId})`} />
                ) : null}
                <path d={path} fill="none" stroke={item.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {count > 0 ? (
                  <circle cx={x(count - 1)} cy={y(item.values[count - 1] ?? 0)} r={4} fill={item.color} stroke="var(--color-surface)" strokeWidth={2} />
                ) : null}
              </g>
            )
          })}
          {active !== null ? (
            <g pointerEvents="none">
              <line x1={x(active)} x2={x(active)} y1={padding.top} y2={padding.top + plotHeight} className="viz-crosshair" />
              {series.map((item) => (
                <circle key={item.id} cx={x(active)} cy={y(item.values[active] ?? 0)} r={4} fill={item.color} stroke="var(--color-surface)" strokeWidth={2} />
              ))}
            </g>
          ) : null}
        </svg>
      ) : null}
      {isEmpty && emptyMessage ? <p className="viz-empty">{emptyMessage}</p> : null}
      {active !== null && width > 0 ? (
        <div
          className="viz-tooltip"
          role="status"
          style={{ left: tooltipLeft, top: padding.top, transform: flip ? 'translateX(calc(-100% - 12px))' : 'translateX(12px)' }}
        >
          <p className="viz-tooltip__title">{formatDay(labels[active] ?? '', true)}</p>
          {series.map((item) => (
            <p key={item.id} className="viz-tooltip__row">
              <span className="viz-key viz-key--line" style={{ background: item.color }} aria-hidden="true" />
              <strong>{valueLabel(item.values[active] ?? 0)}</strong>
              <span>{item.label}</span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  )
}

/* ---------- ranked horizontal bars ---------- */

export interface BarDatum {
  label: string
  value: number
  /** Optional second line under the label (e.g. a conversion rate). */
  note?: string
  /** Text shown at the bar tip; defaults to the formatted value. */
  display?: string
}

export function BarList({ data, color = 'var(--viz-1)', max, ariaLabel }: { data: BarDatum[]; color?: string; max?: number; ariaLabel: string }) {
  const top = max ?? Math.max(1, ...data.map((item) => item.value))
  return (
    <ul className="viz-bars" aria-label={ariaLabel}>
      {data.map((item) => {
        const share = top === 0 ? 0 : item.value / top
        return (
          <li key={item.label} className="viz-bars__row" tabIndex={0} aria-label={`${item.label}: ${item.display ?? formatValue(item.value)}${item.note ? `, ${item.note}` : ''}`}>
            <span className="viz-bars__label">
              <span>{item.label}</span>
              {item.note ? <small>{item.note}</small> : null}
            </span>
            <span className="viz-bars__track">
              <span
                className="viz-bars__bar"
                style={{ width: item.value > 0 ? `max(3px, calc(${(share * 100).toFixed(2)}% - 48px))` : 0, background: color }}
              />
              <span className="viz-bars__value">{item.display ?? formatValue(item.value)}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------- tall segmented bar (one whole, split into parts) ---------- */

export interface Segment {
  label: string
  value: number
  color: string
  /** Label ink inside the fill: white, or near-black on light fills (yellow). */
  ink?: string
}

export function SegmentedBar({ segments, ariaLabel }: { segments: Segment[]; ariaLabel: string }) {
  const total = segments.reduce((sum, item) => sum + item.value, 0)
  const [active, setActive] = useState<number | null>(null)
  if (total === 0) return null
  return (
    <div className="viz-seg" role="img" aria-label={`${ariaLabel}: ${segments.map((item) => `${item.label} ${item.value} (${formatPercent(item.value / total)})`).join(', ')}`}>
      <div className="viz-seg__bar">
        {segments.filter((item) => item.value > 0).map((item, index) => {
          const share = item.value / total
          return (
            <span
              key={item.label}
              className="viz-seg__part"
              style={{ flexGrow: item.value, background: item.color }}
              onPointerEnter={() => setActive(index)}
              onPointerLeave={() => setActive(null)}
              title={`${item.label}: ${formatValue(item.value)} (${formatPercent(share)})`}
            >
              {share >= 0.12 ? <span className="viz-seg__label" style={{ color: item.ink ?? '#ffffff' }}>{formatPercent(share)}</span> : null}
            </span>
          )
        })}
      </div>
      {active !== null ? <span className="sr-only">{segments[active]?.label}</span> : null}
    </div>
  )
}

/* ---------- meter with a target ---------- */

export function Meter({ label, value, total, target, hint }: { label: string; value: number; total: number; target: number; hint?: string }) {
  const share = total === 0 ? 0 : value / total
  const meets = total > 0 && share >= target
  const tone = total === 0 ? 'idle' : meets ? 'good' : 'low'
  return (
    <div className={`viz-meter viz-meter--${tone}`}>
      <div className="viz-meter__head">
        <span className="viz-meter__label">{label}</span>
        <strong className="viz-meter__value">{total === 0 ? '—' : formatPercent(share)}</strong>
      </div>
      <div
        className="viz-meter__track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={total === 0 ? 'No products yet' : `${formatPercent(share)} (${value} of ${total}), target ${formatPercent(target)}`}
      >
        <span className="viz-meter__fill" style={{ width: `${Math.min(100, share * 100)}%` }} />
        <span className="viz-meter__target" style={{ left: `${target * 100}%` }} aria-hidden="true" />
      </div>
      <p className="viz-meter__note">
        {total === 0 ? 'No products yet' : `${value} of ${total} · target ${formatPercent(target)} · ${meets ? 'on target' : 'below target'}`}
        {hint ? <> · {hint}</> : null}
      </p>
    </div>
  )
}
