import type {
  AttributeDefinitionRow,
  PublicMediaRow,
  PublicProductRow,
  PublicStoreListRow,
  PublicStoreSearchRow,
  PublicStoreSummaryRow,
  PublicVariantRow,
} from './discovery.repository.ts'

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString()
}

const EXCERPT_LENGTH = 240

/** Plain-text excerpt: collapses whitespace and truncates on a word boundary. */
export function excerpt(text: string | null, max = EXCERPT_LENGTH): string | null {
  if (text === null) return null
  const collapsed = text.replace(/\s+/g, ' ').trim()
  if (collapsed === '') return null
  if (collapsed.length <= max) return collapsed
  const slice = collapsed.slice(0, max)
  const boundary = slice.lastIndexOf(' ')
  return `${(boundary > max * 0.6 ? slice.slice(0, boundary) : slice).trimEnd()}…`
}

export function productSharePath(slug: string): string {
  return `/product/${slug}`
}

export function storeSharePath(slug: string): string {
  return `/store/${slug}`
}

/** Rating aggregates are structural placeholders until the reviews capability
 * (T8 / social-engagement-and-reviews.md) lands — always null/0, never fake. */
export function ratingPlaceholder() {
  return { average: null, review_count: 0 }
}

export function publicProductListItemView(product: PublicProductRow) {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description_excerpt: excerpt(product.description),
    price: {
      amount_minor: product.price_minor_units,
      currency: product.currency,
    },
    currency: product.currency,
    availability: product.availability,
    image_url: product.image_url,
    category: product.category_slug === null
      ? null
      : { slug: product.category_slug, names: product.category_names ?? {} },
    store: product.store_slug === null
      ? null
      : {
          slug: product.store_slug,
          name: product.store_name,
          logo_url: product.store_logo_url,
        },
    rating: ratingPlaceholder(),
    engagement: { like_count: product.like_count, comment_count: product.comment_count },
    // Sponsored slots are reserved for the advertising wave (Wave N); every
    // organic item is explicitly flagged so clients can label placements.
    sponsored: false,
    share_url: productSharePath(product.slug),
    published_at: iso(product.published_at),
    created_at: iso(product.created_at),
  }
}

interface RenderedAttribute {
  key: string
  label: Record<string, unknown> | null
  type: string | null
  value: unknown
  unit: string | null
  value_label?: unknown
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Renders product.attributes against the effective category attribute
 * definitions (inherited defs already resolved nearest-wins by the
 * repository). Enum `allowed_values` may be primitives or `{value,label}`
 * objects; matching objects contribute a `value_label` for display.
 * Attribute keys without a definition are returned raw (defensive — writes
 * are validated upstream, but categories can change).
 */
export function renderPublicAttributes(
  attributes: Record<string, unknown>,
  definitions: AttributeDefinitionRow[],
): RenderedAttribute[] {
  const rendered: RenderedAttribute[] = []
  const seen = new Set<string>()

  for (const def of definitions) {
    if (!(def.key in attributes)) continue
    const value = attributes[def.key]
    if (value === null || value === undefined) continue
    seen.add(def.key)
    const entry: RenderedAttribute = {
      key: def.key,
      label: def.label,
      type: def.type,
      value,
      unit: def.unit,
    }
    if (def.type === 'enum' && Array.isArray(def.allowed_values)) {
      const match = def.allowed_values.find((allowed) =>
        isPlainObject(allowed) ? allowed.value === value : allowed === value,
      )
      if (isPlainObject(match) && 'label' in match) entry.value_label = match.label
    }
    rendered.push(entry)
  }

  for (const [key, value] of Object.entries(attributes)) {
    if (seen.has(key) || value === null || value === undefined) continue
    rendered.push({ key, label: null, type: null, value, unit: null })
  }
  return rendered
}

export function publicVariantView(variant: PublicVariantRow) {
  return {
    id: variant.id,
    sku: variant.sku,
    option_values: variant.option_values,
    price: variant.price_minor_units === null
      ? null
      : { amount_minor: variant.price_minor_units, currency: variant.currency },
    availability: variant.availability,
    sort_order: variant.sort_order,
  }
}

export function publicMediaView(media: PublicMediaRow) {
  return {
    id: media.id,
    media_id: media.media_id,
    provider: media.provider,
    url: media.secure_url,
    kind: media.kind,
    is_primary: media.is_primary,
    sort_order: media.sort_order,
  }
}

export function publicStoreSummaryView(store: PublicStoreSummaryRow) {
  return {
    slug: store.slug,
    name: store.name,
    logo_url: store.logo_url,
    // WhatsApp click-to-chat is a public contact channel per product scope
    // (DEC-0005); no other vendor contact fields are exposed here.
    whatsapp_e164: store.whatsapp_e164,
    location: {
      country: store.country,
      city: store.city,
      area: store.area,
    },
    // DEC-0007 / TP-0804: verification and certification stay separate.
    trust: {
      verification_status: store.verification_status,
      certification_status: store.certification_status,
    },
    share_url: storeSharePath(store.slug),
  }
}

export function publicProductDetailView(input: {
  product: PublicProductRow
  attributes: RenderedAttribute[]
  variants: PublicVariantRow[]
  media: PublicMediaRow[]
  store: PublicStoreSummaryRow | null
}) {
  const { product } = input
  return {
    ...publicProductListItemView(product),
    description: product.description,
    attributes: input.attributes,
    variants: input.variants.map(publicVariantView),
    media: input.media.map(publicMediaView),
    store: input.store === null ? null : publicStoreSummaryView(input.store),
    rating: ratingPlaceholder(),
    freshness: {
      published_at: iso(product.published_at),
      updated_at: iso(product.updated_at),
    },
    share_url: productSharePath(product.slug),
  }
}

export function publicStoreSearchItemView(store: PublicStoreSearchRow) {
  return {
    kind: 'store' as const,
    id: store.id,
    slug: store.slug,
    name: store.name,
    description: store.description,
    is_main: store.is_main,
    logo_url: store.logo_url,
    published_product_count: store.published_product_count,
    share_url: storeSharePath(store.slug),
  }
}

export function searchEnvelope<T>(items: T[], total: number, page: number, limit: number) {
  return {
    items,
    total,
    page,
    limit,
    total_pages: Math.ceil(total / limit),
    has_next: page * limit < total,
  }
}

export function collectionView(kind: 'new' | 'trending', items: ReturnType<typeof publicProductListItemView>[]) {
  return {
    collection: kind,
    // Honest ranking disclosure: 'new' = published_at desc; 'trending' =
    // 14-day engagement (likes + 2×saves + 2×comments) decayed by age in weeks.
    rule: kind === 'new'
      ? 'published_at_desc'
      : 'engagement_14d_decayed_by_age_then_recency',
    sponsored_slots_reserved: true,
    items,
  }
}

export function publicStoreListItemView(store: PublicStoreListRow) {
  return {
    ...publicStoreSearchItemView(store),
    follower_count: store.follower_count,
    city: store.city,
    area: store.area,
  }
}
