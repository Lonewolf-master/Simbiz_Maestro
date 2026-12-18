import { useState, type HTMLAttributes, type ReactNode } from 'react'
import { Icon } from './icons.tsx'
import type { IconName } from './icons.tsx'

export interface CardProps extends HTMLAttributes<HTMLElement> {
  interactive?: boolean
}

export function Card({ interactive = false, className = '', children, ...rest }: CardProps) {
  return (
    <article className={`card${interactive ? ' card--interactive' : ''}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
    </article>
  )
}

export type BadgeVariant = 'primary' | 'accent' | 'neutral' | 'outline' | 'danger'

export function Badge({ variant = 'neutral', className = '', children }: { variant?: BadgeVariant; className?: string; children: ReactNode }) {
  return <span className={`badge badge--${variant}${className ? ` ${className}` : ''}`}>{children}</span>
}

export function Chip({ active = false, className = '', children, ...rest }: HTMLAttributes<HTMLButtonElement> & { active?: boolean }) {
  return (
    <button type="button" className={`chip${active ? ' chip--active' : ''}${className ? ` ${className}` : ''}`} {...rest}>
      {children}
    </button>
  )
}

export interface AvatarProps {
  name: string
  src?: string
  size?: number
}

/** Derives initials from a display name. */
export function Avatar({ name, src, size = 40 }: AvatarProps) {
  const [failed, setFailed] = useState(false)
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden="true">
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : initials || <Icon name="user" size={size * 0.55} />}
    </span>
  )
}

/** Shared media placeholder used by product/store cards until real imagery exists. */
export function MediaPlaceholder({ icon = 'package', label }: { icon?: IconName; label?: string }) {
  return (
    <div className="card__media" role="img" aria-label={label ?? 'Image placeholder'}>
      <Icon name={icon} size={40} strokeWidth={1.4} />
    </div>
  )
}

export interface ProductCardProps {
  title: string
  price?: string
  storeName?: string
  rating?: number
  ratingCount?: number
  badges?: ReactNode
  imageSrc?: string
  /** Set false on truly static contexts; default enables hover lift + link affordance. */
  interactive?: boolean
}

export function ProductCard({ title, price, storeName, rating, ratingCount, badges, imageSrc, interactive = true }: ProductCardProps) {
  // Remote catalogue media may 404 (mock/stale Cloudinary URLs) — fall back to
  // the placeholder glyph instead of a broken image.
  const [imageFailed, setImageFailed] = useState(false)
  const showImage = Boolean(imageSrc) && !imageFailed
  return (
    <Card interactive={interactive}>
      <div className="card__media">
        {showImage ? (
          <img src={imageSrc} alt="" loading="lazy" onError={() => setImageFailed(true)} />
        ) : (
          <Icon name="package" size={40} strokeWidth={1.4} />
        )}
        {badges ? <div className="card__badge-row">{badges}</div> : null}
      </div>
      <div className="card__body">
        <h3 className="card__title">{title}</h3>
        {storeName ? <p className="card__subtitle">{storeName}</p> : null}
        <div className="card__footer">
          <strong>{price ?? '—'}</strong>
          {rating !== undefined ? (
            <span className="rating" aria-label={`Rated ${rating} out of 5`}>
              <Icon name="star" size={14} />
              <span className="rating__count">
                {rating.toFixed(1)}
                {ratingCount !== undefined ? ` (${ratingCount})` : ''}
              </span>
            </span>
          ) : null}
        </div>
      </div>
    </Card>
  )
}

export interface StoreCardProps {
  name: string
  location?: string
  rating?: number
  productCount?: number
  badges?: ReactNode
  avatarSrc?: string
  interactive?: boolean
}

export function StoreCard({ name, location, rating, productCount, badges, avatarSrc, interactive = true }: StoreCardProps) {
  return (
    <Card interactive={interactive}>
      <div className="card__body row" style={{ gap: '0.875rem' }}>
        <Avatar name={name} src={avatarSrc} size={52} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3 className="card__title" style={{ marginTop: 0 }}>{name}</h3>
          {location ? (
            <p className="card__subtitle row" style={{ gap: '0.25rem' }}>
              <Icon name="map-pin" size={14} /> {location}
            </p>
          ) : null}
          {badges ? <div className="row row--wrap" style={{ marginTop: '0.375rem' }}>{badges}</div> : null}
        </div>
        {rating !== undefined ? (
          <span className="rating" aria-label={`Rated ${rating} out of 5`}>
            <Icon name="star" size={16} />
            <span className="rating__count">{rating.toFixed(1)}</span>
          </span>
        ) : null}
      </div>
      {productCount !== undefined ? (
        <div className="card__body" style={{ paddingTop: 0 }}>
          <p className="card__subtitle small">
            {productCount} {productCount === 1 ? 'product' : 'products'} listed
          </p>
        </div>
      ) : null}
    </Card>
  )
}
