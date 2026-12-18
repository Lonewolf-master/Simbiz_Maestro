import { useState } from 'react'
import { Icon } from './icons.tsx'
import type { IconName } from './icons.tsx'

export interface RatingStarsProps {
  /** Current value 0–5. Supports halves visually only via rounding; keep it simple. */
  value?: number
  count?: number
  size?: number
  /** When provided, stars become interactive buttons. */
  onChange?: (value: number) => void
  label?: string
}

export function RatingStars({ value = 0, count, size = 16, onChange, label }: RatingStarsProps) {
  const [hover, setHover] = useState<number | null>(null)
  const display = hover ?? value
  const interactive = Boolean(onChange)

  const stars = Array.from({ length: 5 }, (_, i) => i + 1)

  return (
    <span className={`rating${interactive ? ' rating--interactive' : ''}`} role={interactive ? 'radiogroup' : undefined} aria-label={label ?? `Rating ${value} out of 5`}>
      {stars.map((star) => {
        const filled = star <= Math.round(display)
        const icon = (
          <Icon name="star" size={size} fill={filled ? 'currentColor' : 'none'} />
        )
        if (!interactive) {
          return (
            <span key={star} className={`rating__star${filled ? '' : ' rating__star--empty'}`} aria-hidden="true">
              {icon}
            </span>
          )
        }
        return (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={star === value}
            aria-label={`${star} star${star === 1 ? '' : 's'}`}
            className={`rating__star${filled ? '' : ' rating__star--empty'}`}
            onClick={() => onChange?.(star)}
            onMouseEnter={() => setHover(star)}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover(star)}
            onBlur={() => setHover(null)}
            style={{ border: 'none', background: 'none', padding: 0, color: 'inherit', cursor: 'pointer' }}
          >
            {icon}
          </button>
        )
      })}
      {count !== undefined ? <span className="rating__count">({count})</span> : null}
    </span>
  )
}

/** Small helper: renders a named icon inside a colored badge context. */
export function IconBadge({ icon, variant = 'primary' }: { icon: IconName; variant?: 'primary' | 'accent' | 'neutral' }) {
  return (
    <span className={`badge badge--${variant}`} style={{ padding: '0.3rem' }}>
      <Icon name={icon} size={14} />
    </span>
  )
}
