/**
 * Typed wrappers for the implemented public `/api/v1` endpoints consumed by
 * the public app (T11). Contracts verified against
 * backend module route files (discovery/catalogue/vendor/social/contact)
 * and `docs/03-interfaces/api.md` implementation sections.
 */

import { apiDelete, apiFetch, apiGet, apiPatch, apiPost, apiPut, qs, type TokenPair } from '../app/api.ts'
import type {
  VendorInsights,
  VendorProductAnalyticsRow,
  AdminCategory,
  AdminCategoryDetail,
  AttributeDefinition,
  Availability,
  CategoryDetail,
  CategoryNode,
  Collection,
  DeviceSession,
  EngagementState,
  EngagementSummary,
  FollowingPage,
  MediaAsset,
  MediaUploadTicket,
  NotificationsPage,
  Page,
  Post,
  PostCommentsPage,
  PostPlacement,
  PostsPage,
  ProductAuditEntry,
  ProductDetail,
  ProductListItem,
  ProductStatus,
  PublicStore,
  SavedPage,
  SearchAllResult,
  SocialComment,
  SocialCommentsPage,
  SocialReview,
  SocialReviewsPage,
  StatusGroup,
  StoreListItem,
  StoreSearchItem,
  StoreVisibility,
  VendorDashboard,
  VendorProduct,
  VendorProductDetail,
  VendorProductMedia,
  VendorStore,
  VendorVariant,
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

/** Direct attribute definitions for one category (ancestors are merged client-side). */
export function getCategoryAttributes(slug: string): Promise<{ items: AttributeDefinition[] }> {
  return apiGet(`/categories/${encodeURIComponent(slug)}/attributes`)
}

/* ---------- Discovery: products ---------- */

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'popular'

export interface ProductQuery {
  category?: string
  include_subcategories?: boolean
  store?: string
  min_price?: number
  max_price?: number
  currency?: string
  availability?: Availability
  q?: string
  /** Attribute-equality filters (TP-0603): serialized as attr[key]=value. */
  attributes?: Record<string, string>
  sort?: ProductSort
  page?: number
  limit?: number
}

/** Serializes a product query; `attributes` become repeated attr[key]=value params. */
function productQueryString(query: ProductQuery): string {
  const { attributes, ...rest } = query
  const search = new URLSearchParams(qs({ ...rest }).replace(/^\?/, ''))
  if (attributes !== undefined) {
    for (const [key, value] of Object.entries(attributes)) {
      if (value !== '') search.append(`attr[${key}]`, value)
    }
  }
  const text = search.toString()
  return text === '' ? '' : `?${text}`
}

export function listProducts(query: ProductQuery = {}): Promise<Page<ProductListItem>> {
  return apiGet(`/products${productQueryString(query)}`)
}

export function getProduct(slugOrId: string): Promise<ProductDetail> {
  return apiGet(`/products/${encodeURIComponent(slugOrId)}`)
}

export function listStoreProducts(storeSlug: string, query: Omit<ProductQuery, 'store'> = {}): Promise<Page<ProductListItem>> {
  return apiGet(`/stores/${encodeURIComponent(storeSlug)}/products${productQueryString(query)}`)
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

/* ---------- Social: follows, likes, comments, reviews ---------- */

export function followStore(storeId: string): Promise<{ following: boolean; store_id: string }> {
  return apiPut(`/stores/${encodeURIComponent(storeId)}/follow`)
}

export function unfollowStore(storeId: string): Promise<{ following: boolean; store_id: string }> {
  return apiFetch(`/stores/${encodeURIComponent(storeId)}/follow`, { method: 'DELETE' })
}

export function listMyFollowing(page = 1, limit = 20): Promise<FollowingPage> {
  return apiGet(`/users/me/following${qs({ page, limit })}`)
}

export function likeProduct(productId: string): Promise<{ liked: boolean; target_type: string; target_id: string }> {
  return apiPost('/likes', { target_type: 'product', target_id: productId })
}

/** DELETE /likes reads its target from the JSON body (same as POST /likes). */
export function unlikeProduct(productId: string): Promise<{ liked: boolean; target_type: string; target_id: string }> {
  return apiFetch('/likes', {
    method: 'DELETE',
    body: { target_type: 'product', target_id: productId },
  })
}

export function getProductEngagement(productId: string): Promise<EngagementSummary> {
  return apiGet(`/products/${encodeURIComponent(productId)}/engagement`)
}

export function getStoreEngagement(storeId: string): Promise<EngagementSummary> {
  return apiGet(`/stores/${encodeURIComponent(storeId)}/engagement`)
}

export function listProductComments(
  productId: string,
  params: { page?: number; limit?: number } = {},
): Promise<SocialCommentsPage> {
  return apiGet(`/products/${encodeURIComponent(productId)}/comments${qs(params)}`)
}

export function createProductComment(productId: string, body: string): Promise<SocialComment> {
  return apiPost(`/products/${encodeURIComponent(productId)}/comments`, { body })
}

export function updateProductComment(commentId: string, body: string): Promise<SocialComment> {
  return apiPatch(`/comments/${encodeURIComponent(commentId)}`, { body })
}

export function deleteProductComment(commentId: string): Promise<{ deleted: boolean; comment_id: string }> {
  return apiDelete(`/comments/${encodeURIComponent(commentId)}`)
}

/** Replies of a comment's thread, oldest first (product and post comments). */
export function listCommentReplies(commentId: string, page = 1, limit = 20): Promise<SocialCommentsPage> {
  return apiGet(`/comments/${encodeURIComponent(commentId)}/replies${qs({ page, limit })}`)
}

/** Replies to any comment; replies to a reply join the same top-level thread. */
export function createCommentReply(commentId: string, body: string): Promise<SocialComment> {
  return apiPost(`/comments/${encodeURIComponent(commentId)}/replies`, { body })
}

export interface ReviewInput {
  rating: number
  title?: string | null
  body?: string | null
}

export function listProductReviews(
  productId: string,
  params: { page?: number; limit?: number; min_rating?: number } = {},
): Promise<SocialReviewsPage> {
  return apiGet(`/products/${encodeURIComponent(productId)}/reviews${qs(params)}`)
}

export function createProductReview(productId: string, input: ReviewInput): Promise<SocialReview> {
  return apiPost(`/products/${encodeURIComponent(productId)}/reviews`, input)
}

export function updateProductReview(productId: string, reviewId: string, input: ReviewInput): Promise<SocialReview> {
  return apiPut(`/products/${encodeURIComponent(productId)}/reviews/${encodeURIComponent(reviewId)}`, input)
}

export function deleteProductReview(productId: string, reviewId: string): Promise<{ deleted: boolean; review_id: string }> {
  return apiDelete(`/products/${encodeURIComponent(productId)}/reviews/${encodeURIComponent(reviewId)}`)
}

export function listStoreReviews(
  storeId: string,
  params: { page?: number; limit?: number; min_rating?: number } = {},
): Promise<SocialReviewsPage> {
  return apiGet(`/stores/${encodeURIComponent(storeId)}/reviews${qs(params)}`)
}

export function createStoreReview(storeId: string, input: ReviewInput): Promise<SocialReview> {
  return apiPost(`/stores/${encodeURIComponent(storeId)}/reviews`, input)
}

export function updateStoreReview(storeId: string, reviewId: string, input: ReviewInput): Promise<SocialReview> {
  return apiPut(`/stores/${encodeURIComponent(storeId)}/reviews/${encodeURIComponent(reviewId)}`, input)
}

export function deleteStoreReview(storeId: string, reviewId: string): Promise<{ deleted: boolean; review_id: string }> {
  return apiDelete(`/stores/${encodeURIComponent(storeId)}/reviews/${encodeURIComponent(reviewId)}`)
}

/* ---------- Moderation ---------- */

export type SocialReportTargetType = 'comment' | 'product_review' | 'store_review'

export function reportSocialContent(
  targetType: SocialReportTargetType,
  targetId: string,
  reason: string,
  details?: string,
): Promise<{ id: string; target_type: SocialReportTargetType; target_id: string; status: 'open' }> {
  return apiPost('/reports', {
    target_type: targetType,
    target_id: targetId,
    reason,
    ...(details ? { details } : {}),
  })
}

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

/* ---------- Vendor studio: dashboard & stores ---------- */

/** PATCH /vendor/me — the signed-in vendor's business profile. */
export function updateVendorProfile(patch: { business_name?: string; business_description?: string | null }): Promise<unknown> {
  return apiPatch('/vendor/me', patch)
}

export function getVendorDashboard(): Promise<VendorDashboard> {
  return apiGet('/vendor/dashboard')
}

export function listVendorStores(): Promise<{ items: VendorStore[] }> {
  return apiGet('/vendor/stores')
}

export function getVendorStore(storeId: string): Promise<VendorStore> {
  return apiGet(`/vendor/stores/${encodeURIComponent(storeId)}`)
}

export interface VendorStorePatch {
  name?: string
  slug?: string
  description?: string | null
  category_id?: string | null
  /** Show (published) or hide (draft) an approved store. Status is admin-only. */
  visibility?: StoreVisibility
  whatsapp_e164?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  country?: string | null
  city?: string | null
  area?: string | null
  opening_hours?: string | null
  logo_media_id?: string | null
  banner_media_id?: string | null
}

export function updateVendorStore(storeId: string, patch: VendorStorePatch): Promise<VendorStore> {
  return apiPatch(`/vendor/stores/${encodeURIComponent(storeId)}`, patch)
}

/** Deletes an owned store and its products; confirmName must equal the store name. */
export function deleteVendorStore(storeId: string, confirmName: string): Promise<{ id: string; deleted: true; products_removed: number }> {
  return apiFetch(`/vendor/stores/${encodeURIComponent(storeId)}`, { method: 'DELETE', body: { confirm_name: confirmName } })
}

/* ---------- Vendor studio: products ---------- */

export interface VendorProductQuery {
  status?: ProductStatus
  page?: number
  limit?: number
}

export function listVendorProducts(storeId: string, query: VendorProductQuery = {}): Promise<Page<VendorProduct>> {
  return apiGet(`/vendor/stores/${encodeURIComponent(storeId)}/products${qs({ ...query })}`)
}

export function getVendorProduct(productId: string): Promise<VendorProductDetail> {
  return apiGet(`/vendor/products/${encodeURIComponent(productId)}`)
}

export interface VendorProductInput {
  name: string
  description: string
  price_minor_units: number
  currency?: string
  category_id: string
  slug?: string
  attributes?: Record<string, unknown>
  availability?: Availability
}

export type VendorProductPatch = Partial<Omit<VendorProductInput, 'category_id'>> & {
  category_id?: string | null
}

export function createVendorProduct(storeId: string, input: VendorProductInput): Promise<VendorProduct> {
  return apiPost(`/vendor/stores/${encodeURIComponent(storeId)}/products`, input)
}

export function updateVendorProduct(productId: string, patch: VendorProductPatch): Promise<VendorProduct> {
  return apiPatch(`/vendor/products/${encodeURIComponent(productId)}`, patch)
}

export function deleteVendorProduct(productId: string): Promise<{ id: string; deleted: boolean }> {
  return apiDelete(`/vendor/products/${encodeURIComponent(productId)}`)
}

export function setVendorProductAvailability(productId: string, availability: Availability): Promise<VendorProduct> {
  return apiPost(`/vendor/products/${encodeURIComponent(productId)}/availability`, { availability })
}

export function publishVendorProduct(productId: string): Promise<VendorProduct> {
  return apiPost(`/vendor/products/${encodeURIComponent(productId)}/publish`)
}

export function unpublishVendorProduct(productId: string): Promise<VendorProduct> {
  return apiPost(`/vendor/products/${encodeURIComponent(productId)}/unpublish`)
}

export function getVendorProductHistory(productId: string): Promise<{ items: ProductAuditEntry[] }> {
  return apiGet(`/vendor/products/${encodeURIComponent(productId)}/history`)
}

/* ---------- Vendor studio: variants ---------- */

export interface VendorVariantInput {
  sku?: string | null
  option_values?: Record<string, unknown>
  price_minor_units?: number | null
  currency?: string | null
  attributes?: Record<string, unknown>
  availability?: Availability
  sort_order?: number
}

export function createVendorVariant(productId: string, input: VendorVariantInput): Promise<VendorVariant> {
  return apiPost(`/vendor/products/${encodeURIComponent(productId)}/variants`, input)
}

export function updateVendorVariant(productId: string, variantId: string, patch: VendorVariantInput): Promise<VendorVariant> {
  return apiPatch(`/vendor/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`, patch)
}

export function deleteVendorVariant(productId: string, variantId: string): Promise<{ id: string; deleted: boolean }> {
  return apiDelete(`/vendor/products/${encodeURIComponent(productId)}/variants/${encodeURIComponent(variantId)}`)
}

/* ---------- Vendor studio: product media ---------- */

export function replaceVendorProductMedia(
  productId: string,
  items: { media_id: string; sort_order?: number; is_primary?: boolean }[],
): Promise<{ items: VendorProductMedia[] }> {
  return apiPut(`/vendor/products/${encodeURIComponent(productId)}/media`, { items })
}

/* ---------- Media uploads (T10 pipeline) ---------- */

export function requestMediaUploadTicket(input: {
  filename: string
  content_type: string
  bytes: number
  kind?: 'image' | 'video'
  /** Video length measured in the browser; lets the API refuse a long video before upload. */
  duration_sec?: number | null
}): Promise<MediaUploadTicket> {
  return apiPost('/media/upload-url', {
    kind: input.kind ?? 'image',
    filename: input.filename,
    content_type: input.content_type,
    bytes: input.bytes,
    ...(input.duration_sec !== undefined && input.duration_sec !== null ? { duration_sec: input.duration_sec } : {}),
    rights_confirmed: true,
  })
}

export function confirmMediaUpload(publicId: string, storeId?: string, kind: 'image' | 'video' = 'image'): Promise<{ media: MediaAsset }> {
  return apiPost('/media/confirm', {
    public_id: publicId,
    kind,
    ...(storeId ? { store_id: storeId } : {}),
  })
}

export function listMyMedia(): Promise<{ items: MediaAsset[] }> {
  return apiGet('/media/mine?limit=50')
}

export function deleteMyMedia(mediaId: string): Promise<{ media: MediaAsset }> {
  return apiDelete(`/media/${encodeURIComponent(mediaId)}`)
}

/**
 * Uploads one image through the signed provider flow:
 * ticket → (cloudinary only) binary POST to upload_url → confirm → media row.
 * Returns the confirmed asset. The mock provider skips the binary step
 * (upload_url is null) exactly as its contract specifies.
 */
export async function uploadProductImage(file: File, storeId: string): Promise<MediaAsset> {
  return uploadMediaFile(file, storeId)
}

export interface UploadMediaOptions {
  /** Video length measured in the browser, if known. */
  durationSec?: number | null
  /** Upload progress from 0 to 1 while the file is sent to the provider. */
  onProgress?: (fraction: number) => void
}

/**
 * Sends the file straight to the provider with the signed ticket fields.
 * XMLHttpRequest rather than fetch, because only XHR reports upload progress.
 * Cloudinary answers errors as `{ error: { message } }`; that text is shown.
 */
function postToProvider(url: string, params: Record<string, string>, file: File, onProgress?: (fraction: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    for (const [key, value] of Object.entries(params)) form.append(key, value)
    form.append('file', file)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.responseType = 'json'
    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total)
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1)
        resolve()
        return
      }
      const body = xhr.response as { error?: { message?: unknown } } | null
      const detail = typeof body?.error?.message === 'string' ? body.error.message : `status ${xhr.status}`
      reject(new Error(`Upload failed: ${detail}.`))
    }
    xhr.onerror = () => reject(new Error('Upload failed: check your connection and try again.'))
    xhr.onabort = () => reject(new Error('Upload cancelled.'))
    xhr.send(form)
  })
}

/**
 * Uploads one media file (image or video) through the signed provider flow:
 * ticket → (cloudinary only) binary POST to upload_url → confirm → media row.
 * Returns the confirmed asset. The mock provider skips the binary step
 * (upload_url is null) exactly as its contract specifies.
 */
export async function uploadMediaFile(
  file: File,
  storeId: string,
  kind: 'image' | 'video' = 'image',
  options: UploadMediaOptions = {},
): Promise<MediaAsset> {
  const ticket = await requestMediaUploadTicket({
    filename: file.name,
    content_type: file.type,
    bytes: file.size,
    kind,
    duration_sec: kind === 'video' ? options.durationSec ?? null : null,
  })
  if (ticket.upload_url !== null) {
    await postToProvider(ticket.upload_url, ticket.params, file, options.onProgress)
  }
  const confirmed = await confirmMediaUpload(ticket.public_id, storeId, kind)
  return confirmed.media
}

/* ---------- Admin taxonomy (TP-0501; permission: admin.catalogue_manage) ---------- */

/** Flat list of ALL categories including inactive ones (admin only). */
export function adminListCategories(): Promise<{ items: AdminCategory[] }> {
  return apiGet('/admin/categories')
}

export function adminGetCategory(id: string): Promise<AdminCategoryDetail> {
  return apiGet(`/admin/categories/${encodeURIComponent(id)}`)
}

export interface AdminCategoryInput {
  names?: { en: string; fr: string }
  slug?: string
  description?: string | null
  parent_id?: string | null
  sort_order?: number
  is_active?: boolean
  is_physical_goods?: boolean
  allows_services?: boolean
}

export function adminCreateCategory(input: AdminCategoryInput): Promise<AdminCategory> {
  return apiPost('/admin/categories', input)
}

export function adminUpdateCategory(id: string, patch: AdminCategoryInput): Promise<AdminCategory> {
  return apiPatch(`/admin/categories/${encodeURIComponent(id)}`, patch)
}

export interface AdminAttributeInput {
  key?: string
  label?: { en: string; fr: string }
  type?: 'string' | 'integer' | 'decimal' | 'boolean' | 'enum' | 'list'
  required?: boolean
  allowed_values?: unknown[] | null
  unit?: string | null
  sort_order?: number
  is_filterable?: boolean
  validation?: Record<string, unknown>
}

export function adminCreateAttribute(categoryId: string, input: AdminAttributeInput): Promise<AttributeDefinition> {
  return apiPost(`/admin/categories/${encodeURIComponent(categoryId)}/attributes`, input)
}

export function adminUpdateAttribute(
  categoryId: string,
  attributeId: string,
  patch: AdminAttributeInput,
): Promise<AttributeDefinition> {
  return apiPatch(
    `/admin/categories/${encodeURIComponent(categoryId)}/attributes/${encodeURIComponent(attributeId)}`,
    patch,
  )
}

export function adminDeleteAttribute(categoryId: string, attributeId: string): Promise<{ id: string; deleted: boolean }> {
  return apiDelete(
    `/admin/categories/${encodeURIComponent(categoryId)}/attributes/${encodeURIComponent(attributeId)}`,
  )
}

/* ---------- Posts / reels (posts module) ---------- */

export interface PostQuery {
  store_id?: string
  media?: 'image' | 'video'
  placement?: PostPlacement
  page?: number
  limit?: number
}

export function listPosts(query: PostQuery = {}): Promise<PostsPage> {
  return apiGet(`/posts${qs({ ...query })}`)
}

export function listReels(page = 1, limit = 20): Promise<PostsPage> {
  return apiGet(`/posts/reels${qs({ page, limit })}`)
}

export function getPost(id: string): Promise<{ post: Post }> {
  return apiGet(`/posts/${encodeURIComponent(id)}`)
}

export function listPostComments(postId: string, page = 1, limit = 20): Promise<PostCommentsPage> {
  return apiGet(`/posts/${encodeURIComponent(postId)}/comments${qs({ page, limit })}`)
}

export function createPostComment(postId: string, body: string): Promise<{ comment: import('./types.ts').PostComment }> {
  return apiPost(`/posts/${encodeURIComponent(postId)}/comments`, { body })
}

export function likePost(postId: string): Promise<{ liked: boolean; like_count?: number }> {
  return apiPost('/likes', { target_type: 'post', target_id: postId })
}

export function unlikePost(postId: string): Promise<{ liked: boolean }> {
  return apiFetch('/likes', {
    method: 'DELETE',
    body: { target_type: 'post', target_id: postId },
  })
}

export function savePost(postId: string, folder?: string): Promise<{ saved: boolean }> {
  return apiPut('/saves', { target_type: 'post', target_id: postId, ...(folder ? { folder } : {}) })
}

export function unsavePost(postId: string): Promise<{ saved: boolean }> {
  return apiFetch('/saves', {
    method: 'DELETE',
    body: { target_type: 'post', target_id: postId },
  })
}

/* ---------- Vendor posts ---------- */

export function listVendorPosts(
  storeId: string,
  page = 1,
  limit = 20,
  filter: { placement?: PostPlacement; active?: boolean } = {},
): Promise<PostsPage> {
  return apiGet(`/vendor/stores/${encodeURIComponent(storeId)}/posts${qs({ page, limit, placement: filter.placement, active: filter.active ? 'true' : undefined })}`)
}

export interface VendorPostInput {
  body?: string
  media_ids?: string[]
  placements?: PostPlacement[]
  background?: string | null
}

export function createVendorPost(storeId: string, input: VendorPostInput): Promise<{ post: Post }> {
  return apiPost(`/vendor/stores/${encodeURIComponent(storeId)}/posts`, input)
}

export function setVendorPostStatus(storeId: string, postId: string, status: 'published' | 'hidden'): Promise<{ post_id: string; status: string }> {
  return apiPost(`/vendor/stores/${encodeURIComponent(storeId)}/posts/${encodeURIComponent(postId)}/status`, { status })
}

export function updateVendorPost(
  storeId: string,
  postId: string,
  input: VendorPostInput,
): Promise<{ post: Post }> {
  return apiPatch(`/vendor/stores/${encodeURIComponent(storeId)}/posts/${encodeURIComponent(postId)}`, input)
}

export function deleteVendorPost(storeId: string, postId: string): Promise<{ deleted: boolean }> {
  return apiDelete(`/vendor/stores/${encodeURIComponent(storeId)}/posts/${encodeURIComponent(postId)}`)
}

/* ---------- Vendor insights (analytics module) ---------- */

export function getVendorInsights(days: number, storeId?: string | null): Promise<VendorInsights> {
  return apiGet(`/vendor/analytics/insights${qs({ days, store_id: storeId ?? undefined })}`)
}

export function listVendorProductAnalytics(days: number): Promise<{ window_days: number; items: VendorProductAnalyticsRow[] }> {
  return apiGet(`/vendor/analytics/products${qs({ days })}`)
}

/* ---------- Notifications (analytics module) ---------- */

export function listNotifications(page = 1, limit = 30): Promise<NotificationsPage> {
  return apiGet(`/notifications${qs({ page, limit })}`)
}

export function markNotificationRead(id: string): Promise<{ id: string; read: boolean }> {
  return apiPost(`/notifications/${encodeURIComponent(id)}/read`, {})
}

export function markAllNotificationsRead(): Promise<{ read_all: boolean }> {
  return apiPost('/notifications/read-all', {})
}

/* ---------- Statuses & following feeds ---------- */

export function listFollowingStatuses(): Promise<{ groups: StatusGroup[] }> {
  return apiGet('/users/me/statuses')
}

export function listStoreStatuses(storeId: string): Promise<{ items: Post[] }> {
  return apiGet(`/statuses${qs({ store_id: storeId })}`)
}

export function markStatusViewed(postId: string): Promise<{ post_id: string; seen: boolean }> {
  return apiPost(`/statuses/${encodeURIComponent(postId)}/view`, {})
}

export function listFollowingPosts(page = 1, limit = 10): Promise<PostsPage> {
  return apiGet(`/users/me/feed/posts${qs({ page, limit })}`)
}

export function listFollowingProducts(page = 1, limit = 12): Promise<Page<ProductListItem>> {
  return apiGet(`/users/me/feed/products${qs({ page, limit })}`)
}

/* ---------- Store directory ---------- */

export function listStores(sort: 'popular' | 'new' = 'popular', page = 1, limit = 12): Promise<Page<StoreListItem>> {
  return apiGet(`/stores${qs({ sort, page, limit })}`)
}

/* ---------- Viewer engagement state (batch) ---------- */

export function getEngagementState(ids: { products?: string[]; posts?: string[]; stores?: string[] }): Promise<EngagementState> {
  return apiGet(`/users/me/engagement-state${qs({
    products: ids.products?.join(',') || undefined,
    posts: ids.posts?.join(',') || undefined,
    stores: ids.stores?.join(',') || undefined,
  })}`)
}

/* ---------- Account security ---------- */

export function changePassword(currentPassword: string, newPassword: string): Promise<{ tokens: TokenPair }> {
  return apiPost('/users/me/password', { current_password: currentPassword, new_password: newPassword })
}

export function listSessions(currentRefreshToken: string | null): Promise<{ items: DeviceSession[] }> {
  return apiGet('/users/me/sessions', currentRefreshToken ? { headers: { 'x-session-token': currentRefreshToken } } : {})
}

export function revokeOtherSessions(refreshToken: string): Promise<{ revoked: number }> {
  return apiPost('/users/me/sessions/revoke-others', { refresh_token: refreshToken })
}

export function revokeSession(sessionId: string): Promise<{ revoked: boolean }> {
  return apiDelete(`/users/me/sessions/${encodeURIComponent(sessionId)}`)
}

export function setAvatar(mediaId: string | null): Promise<unknown> {
  return apiPatch('/users/me', { avatar_media_id: mediaId })
}
