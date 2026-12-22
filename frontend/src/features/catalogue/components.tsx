/**
 * Shared catalogue/discovery building blocks: product & store cards that link
 * to detail pages, image fallback handling, and product grid states.
 * All data comes from the public API — no fixture content.
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, MediaPlaceholder, ProductCard, StoreCard } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Icon } from '../../components/icons.tsx'
import type { IconName } from '../../components/icons.tsx'
import type { ProductListItem, StoreSearchItem, TrustStatus } from '../types.ts'
import { AVAILABILITY_LABELS, formatPrice, localizedName } from '../types.ts'
import { ApiError } from '../../app/api.ts'
import { MaestroProductGrid, StoreAvatar } from '../discovery/maestro.tsx'

/* ---------- Copy (extracted per AGENTS i18n rule; T14 owns full i18n) ---------- */

const COPY = {
  loadErrorTitle: 'Something went wrong',
  loadErrorDescription: 'We could not load this content. Check your connection and try again.',
  retry: 'Try again',
  verifiedBusiness: 'Verified business',
  certifiedVendor: 'Certified vendor',
  trustDisclaimer: 'Trust badges reflect platform checks only — they do not guarantee product quality, fulfilment, or payment protection.',
} as const

/**
 * DEC-0007 / TP-0804: "Verified business" (identity verification) and
 * "Certified vendor" (training certification) are separate badges with
 * separate labels. Neither implies product quality or fulfilment; the
 * disclaimer renders alongside whenever any badge is shown.
 */
export function TrustBadges({ trust }: { trust: TrustStatus | null | undefined }) {
  const verified = trust?.verification_status === 'verified'
  const certified = trust?.certification_status === 'certified'
  if (!verified && !certified) return null
  return (
    <span className="row row--wrap" style={{ gap: '0.375rem' }}>
      {verified ? <Badge variant="primary">{COPY.verifiedBusiness}</Badge> : null}
      {certified ? <Badge variant="accent">{COPY.certifiedVendor}</Badge> : null}
      <span className="small faint" style={{ flexBasis: '100%' }}>{COPY.trustDisclaimer}</span>
    </span>
  )
}

/* ---------- Image with graceful fallback ---------- */

export function CatalogueImage({
  src,
  alt,
  icon = 'package',
}: {
  src: string | null | undefined
  alt: string
  icon?: IconName
}) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return <MediaPlaceholder icon={icon} label={alt} />
  }
  return (
    <div style={{ aspectRatio: '4 / 3', overflow: 'hidden' }}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        onError={() => setFailed(true)}
      />
    </div>
  )
}

/* ---------- Cards ---------- */

export function ProductCardLink({ item }: { item: ProductListItem }) {
  const categoryName = item.category ? localizedName(item.category.names) : undefined
  return (
    <Link to={item.share_url || `/product/${item.slug}`} className="card-link" aria-label={item.name}>
      <ProductCard
        title={item.name}
        price={formatPrice(item.price)}
        storeName={item.store?.name}
        rating={item.rating.average ?? undefined}
        ratingCount={item.rating.review_count > 0 ? item.rating.review_count : undefined}
        imageSrc={item.image_url ?? undefined}
        badges={
          <>
            {item.availability !== 'available' ? (
              <Badge variant="neutral">{AVAILABILITY_LABELS[item.availability] ?? item.availability}</Badge>
            ) : null}
            {categoryName ? <Badge variant="outline">{categoryName}</Badge> : null}
          </>
        }
      />
    </Link>
  )
}

export function StoreCardLink({ item }: { item: StoreSearchItem }) {
  return (
    <Link to={`/store/${item.slug}`} className="card-link" aria-label={item.name}>
      <StoreCard
        name={item.name}
        productCount={item.published_product_count}
        avatarSrc={item.logo_url ?? undefined}
        badges={item.is_main ? undefined : <Badge variant="outline">Branch</Badge>}
      />
    </Link>
  )
}

/* ---------- Grids ---------- */

export function ProductGrid({ items }: { items: ProductListItem[] }) {
  return <MaestroProductGrid items={items} />
}

export function StoreGrid({ items }: { items: StoreSearchItem[] }) {
  return (
    <div className="updates-list">
      {items.map((item) => (
        <Link key={item.slug} to={`/store/${item.slug}`} className="update-row" style={{ textDecoration: 'none' }}>
          <span className="update-avatar">
            <StoreAvatar name={item.name} logoUrl={item.logo_url} />
          </span>
          <span className="update-copy">
            <strong>
              {item.name}
              {item.is_main ? null : <span style={{ color: '#8e8799', fontWeight: 500 }}> · Branch</span>}
            </strong>
            <span>{item.published_product_count} {item.published_product_count === 1 ? 'product' : 'products'}</span>
          </span>
          <Icon name="chevron-right" size={19} className="update-chevron" />
        </Link>
      ))}
    </div>
  )
}

/* ---------- Error block with retry ---------- */

export function ErrorBlock({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const message = error instanceof ApiError && error.message !== '' ? error.message : COPY.loadErrorDescription
  return (
    <Card>
      <div className="card__body stack" style={{ gap: '0.75rem', alignItems: 'center', textAlign: 'center' }}>
        <Icon name="wifi-off" size={28} />
        <h3 className="card__title" style={{ marginTop: 0 }}>{COPY.loadErrorTitle}</h3>
        <p className="card__subtitle">{message}</p>
        <Button variant="secondary" onClick={onRetry}>
          {COPY.retry}
        </Button>
      </div>
    </Card>
  )
}
