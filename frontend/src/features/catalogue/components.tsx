/**
 * Shared catalogue building blocks: trust badges, product/store grids and the
 * retryable error block. All data comes from the public API.
 */

import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { Avatar } from '../../components/ui.tsx'
import type { ProductListItem, StoreSearchItem, TrustStatus } from '../types.ts'
import { ApiError } from '../../app/api.ts'
import { ProductGrid as DiscoveryProductGrid } from '../discovery/ProductCard.tsx'

const COPY = {
  loadErrorTitle: 'Something went wrong',
  loadErrorDescription: 'We could not load this content. Check your connection and try again.',
  retry: 'Try again',
  verifiedBusiness: 'Verified business',
  certifiedVendor: 'Certified vendor',
  trustDisclaimer: 'Badges reflect platform checks only — they do not guarantee product quality, fulfilment or payment protection.',
} as const

/**
 * DEC-0007 / TP-0804: "Verified business" (identity verification) and
 * "Certified vendor" (training certification) are separate badges with
 * separate labels. Neither implies product quality or fulfilment; the
 * disclaimer is available on hover/focus and to screen readers.
 */
export function TrustBadges({ trust }: { trust: TrustStatus | null | undefined }) {
  const verified = trust?.verification_status === 'verified'
  const certified = trust?.certification_status === 'certified'
  if (!verified && !certified) return null
  return (
    <span className="trust" title={COPY.trustDisclaimer}>
      {verified ? <span className="trust__badge"><Icon name="check-circle" size={13} /> {COPY.verifiedBusiness}</span> : null}
      {certified ? <span className="trust__badge"><Icon name="star" size={13} /> {COPY.certifiedVendor}</span> : null}
      <span className="sr-only">{COPY.trustDisclaimer}</span>
    </span>
  )
}

export function ProductGrid({ items }: { items: ProductListItem[] }) {
  return <DiscoveryProductGrid items={items} />
}

export function StoreGrid({ items }: { items: StoreSearchItem[] }) {
  return (
    <ul className="settings-list">
      {items.map((item) => (
        <li key={item.slug}>
          <Link to={`/store/${item.slug}`} className="settings-row">
            <Avatar name={item.name} src={item.logo_url} size={44} />
            <span className="settings-row__text">
              <strong>{item.name}{item.is_main ? null : <span className="text-faint"> · Branch</span>}</strong>
              <small>{item.published_product_count} {item.published_product_count === 1 ? 'product' : 'products'}</small>
            </span>
            <Icon name="chevron-right" size={18} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const message = error instanceof ApiError && error.message !== '' ? error.message : COPY.loadErrorDescription
  return (
    <div className="empty" role="alert">
      <span className="empty__icon"><Icon name="wifi-off" size={24} /></span>
      <h3>{COPY.loadErrorTitle}</h3>
      <p>{message}</p>
      <button type="button" className="btn btn--secondary btn--sm" onClick={onRetry}>{COPY.retry}</button>
    </div>
  )
}
