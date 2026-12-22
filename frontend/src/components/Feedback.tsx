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

/** Skeleton grid mimicking maestro product cards while real data loads. */
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="product-grid" role="status" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="product-card">
          <Skeleton style={{ aspectRatio: '0.84', borderRadius: 0 }} />
          <div style={{ padding: '9px 9px 10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <Skeleton className="skeleton--title" />
            <Skeleton className="skeleton--text" style={{ width: '45%' }} />
          </div>
        </div>
      ))}
      <span className="visually-hidden">Loading products…</span>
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
    <div className="empty-state">
      <Icon name={icon} size={22} />
      <p><strong>{title}</strong></p>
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
