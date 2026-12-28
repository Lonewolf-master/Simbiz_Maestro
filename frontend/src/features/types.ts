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

/* ---------- Admin taxonomy (TP-0501; requires `admin.catalogue_manage`) ---------- */

/** Flat category row returned by the admin endpoints (no children array). */
export type AdminCategory = Omit<CategoryNode, 'children'>

export interface AdminCategoryDetail extends AdminCategory {
  attribute_definitions: AttributeDefinition[]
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
  /** Public counters (likes, visible comments); absent on older payloads. */
  engagement?: { like_count: number; comment_count: number }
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
  /** DEC-0007: business verification and training certification are distinct. */
  trust: TrustStatus
  share_url: string
}

export interface TrustStatus {
  /** 'unverified' | 'pending' | 'verified' | 'rejected' — business identity. */
  verification_status: string
  /** 'none' | 'in_progress' | 'certified' | 'expired' — training certification. */
  certification_status: string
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
  trust: TrustStatus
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
    price_minor_units?: number | null
    currency?: string | null
    availability?: Availability | null
    image_url?: string | null
    /** False once the product is unpublished — shown as "No longer listed". */
    listed?: boolean
  } | null
}

export interface SavedPage {
  items: SavedItem[]
  pagination: SimplePage
}

/* ---------- Social engagement (Wave H / T13) ---------- */

export interface SocialAuthor {
  user_id: string
  display_name: string
}

export interface SocialComment {
  id: string
  author: SocialAuthor
  target_type: string
  target_id: string
  body: string
  status: string
  /** Top-level comment this reply belongs to; null for top-level comments. */
  parent_id: string | null
  /** Visible replies under a top-level comment. */
  reply_count: number
  created_at: string
  updated_at: string
}

export interface SocialReview {
  id: string
  author: SocialAuthor
  rating: number
  title: string | null
  body: string | null
  status: string
  edited_at: string | null
  created_at: string
  updated_at: string
}

export interface ReviewAggregate {
  review_count: number
  review_average: number | null
  rating_visible: boolean
}

export interface EngagementSummary {
  kind: 'product' | 'store'
  id: string
  like_count: number
  save_count: number
  comment_count: number
  follower_count: number
  review_count: number
  review_average: number | null
  rating_visible: boolean
}

export interface FollowedStore {
  store_id: string
  slug: string
  name: string
  logo_url: string | null
  followed_at: string
}

export interface SocialCommentsPage {
  items: SocialComment[]
  pagination: SimplePage
}

export interface SocialReviewsPage {
  items: SocialReview[]
  aggregate: ReviewAggregate
  pagination: SimplePage
}

export interface FollowingPage {
  items: FollowedStore[]
  pagination: SimplePage
}

/* ---------- Vendor studio (authenticated /vendor/*) ---------- */

export type ProductStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'rejected'
  | 'archived'
  | 'removed'
  | 'suspended'

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  draft: 'Draft',
  pending_review: 'Pending review',
  published: 'Published',
  rejected: 'Rejected',
  archived: 'Archived',
  removed: 'Removed',
  suspended: 'Suspended',
}

/** Set by platform administrators only (DEC-0034). */
export type StoreStatus = 'pending' | 'active' | 'suspended' | 'closed'
/** Set by the vendor: whether an active store is shown to the public. */
export type StoreVisibility = 'draft' | 'published'

export const STORE_STATUS_LABELS: Record<StoreStatus, string> = {
  pending: 'Awaiting approval',
  active: 'Approved',
  suspended: 'Suspended',
  closed: 'Closed',
}

export const STORE_VISIBILITY_LABELS: Record<StoreVisibility, string> = {
  draft: 'Draft (hidden)',
  published: 'Published',
}

/** One short label for a store's state as the owner sees it. */
export function storeStateLabel(store: Pick<VendorStore, 'status' | 'visibility'>): string {
  if (store.status === 'active') return store.visibility === 'published' ? 'Live' : 'Hidden (draft)'
  return STORE_STATUS_LABELS[store.status] ?? store.status
}

/** CSS modifier for the status dot: live, hidden, pending, suspended or closed. */
export function storeStateTone(store: Pick<VendorStore, 'status' | 'visibility'>): string {
  if (store.status === 'active') return store.visibility === 'published' ? 'active' : 'hidden'
  return store.status
}

export interface VendorProfile {
  id: string
  status: string
  business_name: string
  business_description: string | null
  verification_status: string
  certification_status: string
  created_at: string
  updated_at: string
}

export interface VendorStore {
  id: string
  vendor_id: string
  parent_store_id: string | null
  is_main: boolean
  name: string
  slug: string
  description: string | null
  category_id: string | null
  status: StoreStatus
  visibility: StoreVisibility
  /** Approved and published: shown to the public. */
  is_public: boolean
  suspended_at: string | null
  suspended_until: string | null
  closed_at: string | null
  /** Administrator's reason for the current suspension or closure. */
  status_reason: string | null
  whatsapp_e164: string | null
  phone: string | null
  email: string | null
  website: string | null
  country: string | null
  city: string | null
  area: string | null
  latitude: number | null
  longitude: number | null
  logo_media_id: string | null
  banner_media_id: string | null
  opening_hours: string | null
  logo_url?: string | null
  banner_url?: string | null
  created_at: string
  updated_at: string
  published_product_count?: number
  child_store_count?: number
  follower_count?: number
  total_product_count?: number
  draft_product_count?: number
  pending_product_count?: number
}

export interface VendorDashboard {
  vendor: VendorProfile
  stores: VendorStore[]
  totals: {
    stores: number
    main_stores: number
    sub_stores: number
    published_products: number
    products?: number
    draft_products?: number
    pending_products?: number
    followers?: number
  }
}

export interface VendorProduct {
  id: string
  store_id: string
  category_id: string | null
  name: string
  slug: string
  description: string | null
  price_minor_units: number
  currency: string
  status: ProductStatus
  availability: Availability
  attributes: Record<string, unknown>
  published_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
  /** Studio list only: primary image and its moderation state. */
  image_url?: string | null
  image_status?: string | null
}

export interface VendorVariant {
  id: string
  product_id: string
  sku: string | null
  option_values: Record<string, unknown> | null
  price_minor_units: number | null
  currency: string | null
  attributes: Record<string, unknown> | null
  availability: Availability
  sort_order: number
  created_at: string | null
  updated_at: string | null
  deleted_at: string | null
}

export interface VendorProductMedia {
  id: string
  product_id: string
  media_id: string
  sort_order: number
  is_primary: boolean
  created_at: string | null
  media: {
    provider: string
    url: string | null
    secure_url: string | null
    kind: string
    status: string
  } | null
}

export interface VendorProductDetail extends VendorProduct {
  variants: VendorVariant[]
  media: VendorProductMedia[]
}

export interface ProductAuditEntry {
  id: string
  actor_user_id: string | null
  action: string
  target_type: string
  target_id: string
  metadata: Record<string, unknown> | null
  created_at: string
}

/* ---------- Media assets (authenticated) ---------- */

export interface MediaAsset {
  id: string
  provider: string
  kind: string
  status: 'pending' | 'approved' | 'rejected' | 'removed'
  url: string | null
  secure_url: string | null
  mime_type: string | null
  width_px: number | null
  height_px: number | null
  file_size_bytes: number | null
  owner_user_id: string
  store_id: string | null
  rights_attested: boolean
  rights_attested_at: string | null
  moderation_reason: string | null
  created_at: string | null
  updated_at: string | null
}

export interface MediaUploadTicket {
  provider: 'cloudinary' | 'mock'
  public_id: string
  upload_url: string | null
  params: Record<string, string>
  expires_at: string
  kind: 'image' | 'video'
  content_type: string
  max_bytes: number
  /** Longest accepted video in seconds (video tickets only). */
  max_duration_sec?: number
}

/** Converts a major-unit decimal string/number to API minor units. */
export function priceToMinorUnits(value: string, currency: string): number | null {
  const parsed = Number(value)
  if (value.trim() === '' || !Number.isFinite(parsed) || parsed < 0) return null
  const minor = currency === 'XAF' ? Math.round(parsed) : Math.round(parsed * 100)
  return Number.isSafeInteger(minor) ? minor : null
}

/** Formats minor units as a plain major-unit string for form inputs. */
export function minorUnitsToPriceInput(minor: number, currency: string): string {
  const major = currency === 'XAF' ? minor : minor / 100
  return String(major)
}

/* ---------- Posts / reels / notifications (posts module + analytics) ---------- */

export type PostMediaKind = 'image' | 'video' | 'other'

export interface PostMedia {
  id: string
  kind: PostMediaKind
  url: string | null
  secure_url: string
  mime_type: string | null
  width_px: number | null
  height_px: number | null
  duration_sec: number | null
  is_primary: boolean
}

export interface PostStoreRef {
  id: string
  slug: string | null
  name: string | null
  logo_url: string | null
}

export interface PostEngagement {
  like_count: number
  save_count: number
  comment_count: number
}

export type PostPlacement = 'community' | 'reels' | 'status'

export const PLACEMENT_LABELS: Record<PostPlacement, string> = {
  community: 'Community feed',
  reels: 'Reels',
  status: 'Status (24 h)',
}

export const STATUS_BACKGROUNDS = ['violet', 'midnight', 'ocean', 'forest', 'sunset', 'rose', 'graphite'] as const
export type StatusBackground = (typeof STATUS_BACKGROUNDS)[number]

export interface Post {
  id: string
  store: PostStoreRef
  body: string
  status: 'published' | 'hidden' | 'removed'
  placements?: PostPlacement[]
  status_expires_at?: string | null
  background?: string | null
  /** Aggregate status views (vendor-scoped reads only). */
  view_count?: number
  /** Whether the viewer has seen this status (rail reads only). */
  seen?: boolean
  media: PostMedia[]
  engagement: PostEngagement
  created_at: string
  updated_at: string
}

export interface PostComment {
  id: string
  author: { user_id: string; display_name: string | null }
  body: string
  status: string
  parent_id: string | null
  reply_count: number
  created_at: string
  updated_at: string
}

export interface PostsPage {
  items: Post[]
  pagination: SimplePage
}

export interface PostCommentsPage {
  items: PostComment[]
  pagination: SimplePage
}

export interface AppNotification {
  id: string
  type: string
  title: Record<string, string>
  body: Record<string, string>
  link: string | null
  read_at: string | null
  created_at: string
}

export interface NotificationsPage {
  items: AppNotification[]
  unread_count: number
  pagination: SimplePage
}

/* ---------- Statuses, feeds, directory ---------- */

export interface StatusGroup {
  store: PostStoreRef
  has_unseen: boolean
  latest_at: string
  items: Post[]
}

export interface StoreListItem extends StoreSearchItem {
  follower_count: number
  city: string | null
  area: string | null
}

export interface EngagementState {
  liked_products: string[]
  liked_posts: string[]
  saved_products: string[]
  saved_posts: string[]
  following_stores: string[]
}

export interface DeviceSession {
  id: string
  user_agent: string | null
  created_at: string
  expires_at: string
  current: boolean
}

/* ---------- Vendor insights (analytics module, GET /vendor/analytics/insights) ---------- */

export interface InsightsTotals {
  store_views: number
  product_views: number
  contact_clicks: number
  likes: number
  saves: number
  comments: number
  reviews: number
  inquiries: number
  new_followers: number
  lost_followers: number
}

export interface InsightsDay extends InsightsTotals {
  /** UTC day, YYYY-MM-DD. */
  day: string
  /** Active followers at the end of the day. */
  followers: number
}

export interface VendorInsights {
  window_days: number
  store_id: string | null
  window_start: string
  generated_at: string
  series: InsightsDay[]
  totals: InsightsTotals
  previous: InsightsTotals
  followers: { total: number; at_window_start: number }
  funnel: { views: number; contact_clicks: number; inquiries: number; confirmed_sales: number }
  inquiries_by_status: Record<string, number>
  ratings: { count: number; average: number | null; distribution: Record<'1' | '2' | '3' | '4' | '5', number> }
  catalogue: {
    total: number
    published: number
    draft: number
    pending_review: number
    other: number
    available: number
    with_three_images: number
    with_long_description: number
    with_variants: number
  }
}

export interface VendorProductAnalyticsRow {
  product_id: string
  slug: string
  name: string
  status: string
  store_id: string
  store_slug: string | null
  views: number
  contact_clicks: number
  inquiries: number
  confirmed_sales: number
  review_count: number
  review_average: number | null
}
