import { Link } from 'react-router-dom'
import { Icon } from '@simbiz/ui-theme/icons-outlined'
import { formatNumber, percentChange } from '../lib/format.ts'
import { Sparkline } from './charts.tsx'

export interface StatTileProps {
  label: string
  value: number
  previous?: number
  /** Whether a rise is good (signups) or bad (failed sign-ins). */
  goodWhen?: 'up' | 'down'
  trend?: number[]
  slot?: number
  hint?: string
  to?: string
}

/** Hero number with its change against the previous period. */
export function StatTile({ label, value, previous, goodWhen = 'up', trend, slot = 0, hint, to }: StatTileProps) {
  const change = previous === undefined ? undefined : percentChange(value, previous)
  let delta = null
  if (change !== undefined) {
    if (change === null) {
      delta = <span className="delta delta--neutral">New this period</span>
    } else {
      const rounded = Math.round(change)
      const direction = rounded > 0 ? 'up' : rounded < 0 ? 'down' : 'flat'
      const tone = direction === 'flat' ? 'neutral' : direction === goodWhen ? 'good' : 'bad'
      delta = (
        <span className={`delta delta--${tone}`}>
          {direction !== 'flat' && <Icon name={direction === 'up' ? 'trending' : 'chevron-down'} size={14} />}
          {direction === 'flat' ? 'No change' : `${rounded > 0 ? '+' : ''}${rounded}%`}
          <span className="delta__base"> vs previous {formatNumber(previous ?? 0)}</span>
        </span>
      )
    }
  }
  const body = (
    <>
      <p className="stat__label" title={hint}>{label}</p>
      <p className="stat__value">{formatNumber(value)}</p>
      {delta}
      {trend !== undefined && <Sparkline values={trend} slot={slot} />}
    </>
  )
  return to !== undefined ? <Link to={to} className="stat stat--link">{body}</Link> : <div className="stat">{body}</div>
}
