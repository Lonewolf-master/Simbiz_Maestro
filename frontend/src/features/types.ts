/**
 * Shared DTO types mirroring the implemented `/api/v1` contracts
 * (docs/03-interfaces/api.md implementation sections + module READMEs).
 * Field names are snake_case exactly as the API returns them.
 */

/* ---------- i18n names ---------- */

export type Names = Record<string, string | undefined> & { en?: string; fr?: string }

/** Picks a localized name; prefers `en`, then any non-empty value, then fallback. */
export function localizedName(names: Names | null | undefined, fallback = ''): string {
  if (!names) return fallback
  if (typeof names.en === 'string' && names.en.trim() !== '') return names.en
  for (const value of Object.values(names)) {
    if (typeof value === 'string' && value.trim() !== '') return value
  }
  return fallback
}

/* ---------- Pagination ---------- */

export interface Page<T> {
  items: T[]
  total: number
  page: number
  limit: number
  total_pages: number
  has_next: boolean
}

export interface SimplePage {
  page: number
  limit: number
  total: number
  has_next: boolean
}

/* ---------- Money ---------- */

export interface Money {
  amount_minor: number
  currency: string
}

/**
 * Formats integer minor units for display. XAF has no subunit (DEC-0017), so
 * minor units equal whole francs; other currencies are divided by 100.
 * Output style: "12 500 XAF" (space-separated, matching Cameroon convention).
 */
export function formatPrice(money: Money | null | undefined, fallback = '—'): string {
  if (!money) return fallback
  const exponent = money.currency === 'XAF' ? 1 : 100
  const major = money.amount_minor / exponent
  const formatted = new Intl.NumberFormat('en-US', { maximumFractionDigits: exponent === 1 ? 0 : 2 })
    .format(major)
    .replace(/,/g, ' ')
  return `${formatted} ${money.currency}`
}

/* ---------- Availability ---------- */

export type Availability =
  | 'available'
  | 'out_of_stock'
  | 'temporarily_unavailable'
  | 'discontinued'
  | 'made_to_order'

export const AVAILABILITY_LABELS: Record<Availability, string> = {
  available: 'Available',
  out_of_stock: 'Out of stock',
  temporarily_unavailable: 'Temporarily unavailable',
  discontinued: 'Discontinued',
  made_to_order: 'Made to order',
}

/* ---------- Categories ---------- */

export interface CategoryNode {
  id: string
  parent_id: string | null
  slug: string
  names: Names
  description: string | null
  sort_order: number
  is_active: boolean
  is_physical_goods: boolean
  allows_services: boolean
  children: CategoryNode[]
}

export interface AttributeDefinition {
  id: string
  category_id: string
  key: string
  label: Names | null
  type: string
  required: boolean
  allowed_values: unknown[] | null
  unit: string | null
  sort_order: number
  is_filterable: boolean
  validation: Record<string, unknown> | null
}

export interface CategoryDetail extends Omit<CategoryNode, 'children'> {
  attribute_definitions: AttributeDefinition[]
  filterable_attributes: AttributeDefinition[]
  children: Omit<CategoryNode, 'children'>[]
}

/* ---------- Products ---------- */

export interface ProductCategoryRef {
  slug: string
  names: Names
}

export interface ProductStoreRef {
  slug: string
  name: string
  logo_url: string | null
}

export interface ProductRating {
  average: number | null
  review_count: number
}

export interface ProductListItem {
  id: string
  slug: string
  name: string
  description_excerpt: string | null
  price: Money
  currency: string
  availability: Availability
  image_url: string | null
  category: ProductCategoryRef | null
  store: ProductStoreRef | null
  rating: ProductRating
  sponsored: boolean
  share_url: string
  published_at: string | null
  created_at: string | null
}

export interface RenderedAttribute {
  key: string
  label: Names | null
  type: string | null
  value: unknown
  unit: string | null
  value_label?: unknown
}

export interface ProductVariant {
  id: string
  sku: string | null
  option_values: Record<string, unknown> | null
  price: Money | null
  availability: Availability
  sort_order: number
}

export interface ProductMedia {
  id: string
  media_id: string
  provider: string
  url: string
  kind: string
  is_primary: boolean
  sort_order: number
}

export interface StoreSummary {
  slug: string
  name: string
  logo_url: string | null
  whatsapp_e164: string | null
  location: { country: string | null; city: string | null; area: string | null }
  share_url: string
}

export interface ProductDetail extends ProductListItem {
  description: string | null
  attributes: RenderedAttribute[]
  variants: ProductVariant[]
  media: ProductMedia[]
  store: StoreSummary | null
  freshness: { published_at: string | null; updated_at: string | null }
}

export interface StoreSearchItem {
  slug: string
  name: string
  description: string | null
  is_main: boolean
  logo_url: string | null
  published_product_count: number
  share_url: string
}

/* ---------- Stores ---------- */

export interface PublicStore {
  id: string
  name: string
  slug: string
  description: string | null
  is_main: boolean
  status: string
  category: { id: string; slug: string | null; names: Names } | null
  location: {
    country: string | null
    city: string | null
    area: string | null
    latitude: number | null
    longitude: number | null
  }
  branding: { logo_url: string | null; banner_url: string | null }
  contact: { whatsapp_e164: string | null }
  vendor: { business_name: string | null }
  published_product_count: number
}

/* ---------- Collections & search ---------- */

export interface Collection {
  collection: 'new' | 'trending'
  rule: string
  sponsored_slots_reserved: boolean
  items: ProductListItem[]
}

export interface SearchAllResult {
  products: Page<ProductListItem>
  stores: Page<StoreSearchItem>
}

/* ---------- Saved ---------- */

export interface SavedItem {
  id: string
  target_type: string
  target_id: string
  folder: string | null
  created_at: string
  product: {
    slug: string
    name: string
    store_slug: string | null
    store_name: string | null
  } | null
}

export interface SavedPage {
  items: SavedItem[]
  pagination: SimplePage
}
