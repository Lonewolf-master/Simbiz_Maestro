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
import type { ProductListItem, StoreSearchItem } from '../types.ts'
import { AVAILABILITY_LABELS, formatPrice, localizedName } from '../types.ts'
import { ApiError } from '../../app/api.ts'

/* ---------- Copy (extracted per AGENTS i18n rule; T14 owns full i18n) ---------- */

export const COPY = {
  loadErrorTitle: 'Something went wrong',
  loadErrorDescription: 'We could not load this content. Check your connection and try again.',
  retry: 'Try again',
} as const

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
  return (
    <div className="grid grid--3">
      {items.map((item) => (
        <ProductCardLink key={item.id} item={item} />
      ))}
    </div>
  )
}

export function StoreGrid({ items }: { items: StoreSearchItem[] }) {
  return (
    <div className="grid grid--2">
      {items.map((item) => (
        <StoreCardLink key={item.slug} item={item} />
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
