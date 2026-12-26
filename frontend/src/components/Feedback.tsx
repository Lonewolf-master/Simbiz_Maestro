import type { CSSProperties, ReactNode } from 'react'
import { Icon } from './icons.tsx'
import type { IconName } from './icons.tsx'
import { Button } from './Button.tsx'

export function Spinner({ size = 'md', label = 'Loading' }: { size?: 'sm' | 'md'; label?: string }) {
  return (
    <span className={`spinner spinner--${size}`} role="status" aria-label={label}>
      <span className="visually-hidden">{label}…</span>
    </span>
  )
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading-block" role="status">
      <Spinner />
      <span className="small">{label}</span>
    </div>
  )
}

export function Skeleton({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <div className={`skeleton ${className}`} style={style} aria-hidden="true" />
}

/** Skeleton grid matching the product cards while real data loads. */
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="product-grid" role="status" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="pcard pcard-skeleton" aria-hidden="true">
          <div className="pcard__media shimmer" />
          <div className="pcard__body">
            <div className="shimmer" style={{ height: 12, width: '92%' }} />
            <div className="shimmer" style={{ height: 14, width: '45%', marginTop: 6 }} />
          </div>
        </div>
      ))}
    </div>
  )
}

export interface EmptyStateProps {
  icon?: IconName
  title: string
  description?: string
  action?: ReactNode
}

export function EmptyState({ icon = 'package', title, description, action }: EmptyStateProps) {
  return (
    <div className="empty" role="status">
      <span className="empty__icon"><Icon name={icon} size={24} /></span>
      <h3>{title}</h3>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  )
}

export function OfflineBanner() {
  return (
    <div className="offline-banner" role="status">
      <span className="offline-banner__icon" aria-hidden="true">
        <Icon name="wifi-off" size={16} />
      </span>
      You are offline — browsing may be limited.
    </div>
  )
}

export function ConnectivityIndicator() {
  const online = typeof navigator === 'undefined' ? true : navigator.onLine
  return (
    <span className={`connectivity-dot${online ? '' : ' connectivity-dot--offline'}`} role="status">
      {online ? 'Online' : 'Offline'}
    </span>
  )
}

/** Reusable "feature in progress" state used by placeholder routes. */
export function ComingSoonState({
  icon = 'compass',
  title,
  description,
}: {
  icon?: IconName
  title: string
  description: string
}) {
  return (
    <EmptyState
      icon={icon}
      title={title}
      description={description}
      action={
        <Button variant="secondary" onClick={() => window.history.back()}>
          Go back
        </Button>
      }
    />
  )
}
