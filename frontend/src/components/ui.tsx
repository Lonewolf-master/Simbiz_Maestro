/**
 * Small presentational building blocks shared by the redesigned screens.
 * Token-driven (styles/app.css); no data fetching here.
 */

import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, type IconName } from './icons.tsx'
import { initialsOf } from './format.ts'

export function Avatar({
  name,
  src,
  size = 40,
  ring,
  className = '',
}: {
  name: string | null | undefined
  src?: string | null
  size?: number
  /** Status ring: 'unseen' (gradient) | 'seen' (grey) | undefined (none). */
  ring?: 'unseen' | 'seen'
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const inner = (
    <span
      className={`ava ${className}`}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
      aria-hidden="true"
    >
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : initialsOf(name)}
    </span>
  )
  if (ring === undefined) return inner
  return <span className={`ava-ring${ring === 'unseen' ? ' ava-ring--unseen' : ''}`}>{inner}</span>
}

export function SectionHead({
  title,
  subtitle,
  to,
  linkLabel = 'See all',
  action,
  id,
}: {
  title: string
  subtitle?: string
  to?: string
  linkLabel?: string
  action?: ReactNode
  id?: string
}) {
  return (
    <div className="section-head">
      <div>
        <h2 id={id}>{title}</h2>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {action ?? (to ? (
        <Link to={to} className="section-link">
          {linkLabel} <Icon name="chevron-right" size={16} />
        </Link>
      ) : null)}
    </div>
  )
}

export function EmptyBlock({
  icon = 'package',
  title,
  body,
  action,
}: {
  icon?: IconName
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <div className="empty" role="status">
      <span className="empty__icon"><Icon name={icon} size={24} /></span>
      <h3>{title}</h3>
      {body ? <p>{body}</p> : null}
      {action}
    </div>
  )
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="empty" role="alert">
      <span className="empty__icon"><Icon name="circle-alert" size={24} /></span>
      <h3>Something went wrong</h3>
      <p>{message}</p>
      {onRetry ? <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>Try again</button> : null}
    </div>
  )
}

export function ProductCardSkeleton() {
  return (
    <div className="pcard pcard-skeleton" aria-hidden="true">
      <div className="pcard__media shimmer" />
      <div className="pcard__body">
        <div className="shimmer" style={{ height: 12, width: '92%' }} />
        <div className="shimmer" style={{ height: 12, width: '64%' }} />
        <div className="shimmer" style={{ height: 14, width: '40%', marginTop: 6 }} />
      </div>
    </div>
  )
}

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="product-grid" role="status" aria-label="Loading products">
      {Array.from({ length: count }, (_, index) => <ProductCardSkeleton key={index} />)}
    </div>
  )
}
