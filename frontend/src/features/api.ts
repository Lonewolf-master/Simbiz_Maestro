/**
 * Typed wrappers for the implemented public `/api/v1` endpoints consumed by
 * the public app (T11). Contracts verified against
 * backend module route files (discovery/catalogue/vendor/social/contact)
 * and `docs/03-interfaces/api.md` implementation sections.
 */

import { apiFetch, apiGet, apiPost, apiPut, qs } from '../app/api.ts'
import type {
  Availability,
  CategoryDetail,
  CategoryNode,
  Collection,
  Page,
  ProductDetail,
  ProductListItem,
  PublicStore,
  SavedPage,
  SearchAllResult,
  StoreSearchItem,
} from './types.ts'

/* ---------- Anonymous session id (contact clicks require one) ---------- */

const ANON_SESSION_KEY = 'lgp_anon_session'

/** Stable per-tab anonymous session id, sent with contact clicks. */
export function anonymousSessionId(): string {
  let id = window.sessionStorage.getItem(ANON_SESSION_KEY)
  if (id === null || id === '') {
    id = crypto.randomUUID()
    window.sessionStorage.setItem(ANON_SESSION_KEY, id)
  }
  return id
}

/* ---------- Catalogue taxonomy ---------- */

export function listCategories(): Promise<{ items: CategoryNode[] }> {
  return apiGet('/categories')
}

export function getCategory(slug: string): Promise<CategoryDetail> {
  return apiGet(`/categories/${encodeURIComponent(slug)}`)
}

/* ---------- Discovery: products ---------- */

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'popular_placeholder'

export interface ProductQuery {
  category?: string
  include_subcategories?: boolean
  store?: string
  min_price?: number
  max_price?: number
  currency?: string
  availability?: Availability
  q?: string
  sort?: ProductSort
  page?: number
  limit?: number
}

export function listProducts(query: ProductQuery = {}): Promise<Page<ProductListItem>> {
  return apiGet(`/products${qs({ ...query })}`)
}

export function getProduct(slugOrId: string): Promise<ProductDetail> {
  return apiGet(`/products/${encodeURIComponent(slugOrId)}`)
}

export function listStoreProducts(storeSlug: string, query: Omit<ProductQuery, 'store'> = {}): Promise<Page<ProductListItem>> {
  return apiGet(`/stores/${encodeURIComponent(storeSlug)}/products${qs({ ...query })}`)
}

export function listCollection(kind: 'new' | 'trending', limit = 12): Promise<Collection> {
  return apiGet(`/collections/${kind}${qs({ limit })}`)
}

/* ---------- Search ---------- */

export function searchAll(q: string, page = 1, limit = 20): Promise<SearchAllResult> {
  return apiGet(`/search${qs({ q, type: 'all', page, limit })}`)
}

export function searchProducts(q: string, page = 1, limit = 20): Promise<Page<ProductListItem>> {
  return apiGet(`/search${qs({ q, type: 'products', page, limit })}`)
}

export function searchStores(q: string, page = 1, limit = 20): Promise<Page<StoreSearchItem>> {
  return apiGet(`/search${qs({ q, type: 'stores', page, limit })}`)
}

/* ---------- Stores ---------- */

export function getPublicStore(slug: string): Promise<PublicStore> {
  return apiGet(`/stores/${encodeURIComponent(slug)}`)
}

/* ---------- Contact (WhatsApp click-to-chat) ---------- */

export interface ContactClickResult {
  click_id: string
  deduplicated: boolean
  /** wa.me URL with a prefilled context message — open this client-side. */
  contact_url: string
  store: { slug: string; name: string }
}

/**
 * Records a WhatsApp contact click (analytics only — never creates an
 * inquiry or sale, DEC-0005) and returns the wa.me URL to open.
 */
export function recordContactClick(input: {
  target_type: 'product' | 'store'
  target_id: string
  client_event_id?: string
}): Promise<ContactClickResult> {
  return apiPost('/contact/click', {
    target_type: input.target_type,
    target_id: input.target_id,
    anonymous_session_id: anonymousSessionId(),
    ...(input.client_event_id !== undefined ? { client_event_id: input.client_event_id } : {}),
  })
}

/* ---------- Social: saves ---------- */

export function saveProduct(productId: string, folder?: string): Promise<{ saved: boolean; target_type: string; target_id: string }> {
  return apiPut('/saves', { target_type: 'product', target_id: productId, ...(folder ? { folder } : {}) })
}

/** DELETE /saves reads its target from the JSON body (same as PUT /saves). */
export function unsaveProduct(productId: string): Promise<{ saved: boolean; target_type: string; target_id: string }> {
  return apiFetch('/saves', {
    method: 'DELETE',
    body: { target_type: 'product', target_id: productId },
  })
}

export function listSaved(page = 1, limit = 20): Promise<SavedPage> {
  return apiGet(`/users/me/saved${qs({ page, limit })}`)
}

/* ---------- Moderation ---------- */

export function reportProduct(productId: string, reason: string, details?: string): Promise<{ id: string; target_type: string; target_id: string; status: string }> {
  return apiPost(`/products/${encodeURIComponent(productId)}/report`, {
    reason,
    ...(details ? { details } : {}),
  })
}

/* ---------- Vendor onboarding (public CTA target) ---------- */

export interface OnboardingResult {
  vendor: { id: string; status: string; business_name: string }
  main_store: { id: string; name: string; slug: string; is_main: boolean; status: string }
}

export interface OnboardingStatus {
  vendor_id: string
  status: string
  verification_status: string
  certification_status: string
  submitted_at: string
}

export function submitVendorOnboarding(input: {
  business_name: string
  business_description?: string
  contact?: { whatsapp_e164?: string; phone?: string; email?: string; website?: string }
  location?: { country?: string; city?: string; area?: string }
  consents: { terms_accepted: true }
}): Promise<OnboardingResult> {
  return apiPost('/vendor/onboarding', input)
}

export function getOnboardingStatus(): Promise<OnboardingStatus> {
  return apiGet('/vendor/onboarding/status')
}
