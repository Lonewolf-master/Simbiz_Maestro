/**
 * Runtime OpenAPI catalogue for the implemented HTTP surface. The detailed
 * request/response contracts remain in docs/03-interfaces/api.md; this
 * document makes every mounted endpoint discoverable and executable in Swagger
 * UI without duplicating business logic in route handlers.
 */

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'
type Endpoint = readonly [path: string, method: Method, summary: string, tag: string, secured?: boolean]
type Schema = Record<string, unknown>

const str = { type: 'string' }
const uuid = { type: 'string', format: 'uuid' }
const strList = { type: 'array', items: str }
const bool = { type: 'boolean' }
const int = { type: 'integer' }
const obj = (properties: Record<string, Schema>, required: string[] = []): Schema => ({
  type: 'object',
  properties,
  ...(required.length > 0 ? { required } : {}),
  additionalProperties: false,
})
/** Truly open-ended JSON objects (dynamic keys). */
const free = { type: 'object', additionalProperties: true }
const strMap = { type: 'object', additionalProperties: str }

const contactFields = {
  whatsapp_e164: str, phone: str, email: str, website: str,
}
const locationFields = {
  country: str, city: str, area: str, latitude: { type: 'number' }, longitude: { type: 'number' },
}
const storeProfileFields = {
  name: str,
  description: str,
  category_id: uuid,
  slug: str,
  logo_media_id: uuid,
  banner_media_id: uuid,
  opening_hours: { type: 'object', additionalProperties: true },
  whatsapp_e164: str, phone: str, email: str, website: str,
  ...locationFields,
}
const storeStatus = { type: 'string', enum: ['pending', 'active', 'suspended', 'closed'] }
const storeVisibility = { type: 'string', enum: ['draft', 'published'] }
const productWriteFields = {
  name: str,
  description: str,
  price_minor_units: int,
  currency: str,
  category_id: uuid,
  sku: str,
  availability: { type: 'string', enum: ['available', 'on_request', 'out_of_stock', 'discontinued'] },
  attributes: free,
  media: { type: 'array', items: obj({ media_id: uuid, sort_order: int, is_primary: bool }, ['media_id']) },
}

const postWriteFields = {
  body: str,
  media_ids: { type: 'array', items: uuid },
  /** Where the post appears; status posts expire after 24 hours. */
  placements: { type: 'array', items: { type: 'string', enum: ['community', 'reels', 'status'] } },
  /** Background for text-only statuses. */
  background: str,
}

/** Request body schemas keyed by `METHOD /path`. Unmapped body endpoints get a free-form object. */
const bodies: Record<string, Schema> = {
  'POST /auth/register': obj({
    email: str, password: str, display_name: str, full_name: str, phone: str, locale: str, preferred_language: str,
  }, ['email', 'password']),
  'POST /auth/login': obj({ identifier: str, email: str, password: str }, ['password']),
  'POST /auth/refresh': obj({ refresh_token: str }, ['refresh_token']),
  'POST /auth/logout': obj({ refresh_token: str }),
  'POST /auth/forgot-password': obj({ identifier: str, email: str, channel: str }),
  'POST /admin/auth/mfa/setup': obj({ current_password: str }, ['current_password']),
  'POST /admin/auth/mfa/setup/confirm': obj({ code: str }, ['code']),
  'POST /auth/google': obj({ id_token: str, intent: str, locale: str }),
  'POST /auth/reset-password': obj({ token: str, password: str, new_password: str }, ['token']),
  'POST /users/me/password': obj({ current_password: str, new_password: str }, ['current_password', 'new_password']),
  'PATCH /users/me': obj({
    display_name: str, locale: str, preferred_currency: str, privacy: free,
  }),
  'PUT /users/me/notification-preferences': obj({
    in_app: bool, disabled_types: strList, preferences: free,
  }),

  'POST /vendor/onboarding': obj({
    business_name: str,
    business_description: str,
    category_id: uuid,
    consents: obj({ terms_accepted: bool }, ['terms_accepted']),
    contact: obj(contactFields),
    location: obj(locationFields),
  }, ['business_name', 'consents']),
  'PATCH /vendor/me': obj({
    business_name: str,
    business_description: str,
    description: str,
  }),
  'POST /vendor/stores': obj({
    parent_id: uuid, parent_store_id: uuid, ...storeProfileFields,
  }, ['name']),
  'PATCH /vendor/stores/{id}': obj({
    ...storeProfileFields,
    visibility: { ...storeVisibility, description: 'Show (published) or hide (draft) the store. Only while the store is active.' },
  }),
  'DELETE /vendor/stores/{id}': obj({
    confirm_name: { type: 'string', description: 'The exact store name, typed by the owner to confirm.' },
  }, ['confirm_name']),
  'PATCH /admin/stores/{id}': obj({
    status: { type: 'string', enum: ['active', 'suspended', 'closed'], description: 'active approves or reopens; suspended needs a duration; closed closes down without deleting.' },
    reason: { type: 'string', maxLength: 500 },
    duration_days: { type: 'integer', minimum: 1, maximum: 365, description: 'Suspension length; or give suspended_until.' },
    suspended_until: { type: 'string', format: 'date-time', description: 'Suspension end (within 365 days); or give duration_days.' },
  }, ['status']),
  'PUT /vendor/contact': obj(contactFields),

  'POST /admin/categories': obj({
    slug: str,
    names: strMap,
    name_i18n: strMap,
    parent_id: uuid,
    is_physical_goods: bool,
    allows_services: bool,
    sort_order: int,
  }),
  'PATCH /admin/categories/{id}': obj({
    slug: str,
    names: strMap,
    name_i18n: strMap,
    parent_id: uuid,
    is_physical_goods: bool,
    allows_services: bool,
    sort_order: int,
  }),
  'POST /admin/categories/{id}/attributes': obj({
    key: str,
    label: { type: 'object', additionalProperties: str },
    labels: { type: 'object', additionalProperties: str },
    type: { type: 'string', enum: ['string', 'enum', 'integer', 'decimal', 'boolean', 'list'] },
    required: bool,
    allowed_values: strList,
    unit: str,
    sort_order: int,
    is_filterable: bool,
    validation: free,
  }, ['key', 'type']),
  'PATCH /admin/categories/{id}/attributes/{attributeId}': obj({
    label: { type: 'object', additionalProperties: str },
    labels: { type: 'object', additionalProperties: str },
    type: { type: 'string', enum: ['string', 'enum', 'integer', 'decimal', 'boolean', 'list'] },
    required: bool,
    allowed_values: strList,
    unit: str,
    sort_order: int,
    is_filterable: bool,
    validation: free,
  }),
  'PATCH /admin/media/{id}': obj({
    action: { type: 'string', enum: ['approve', 'reject'] },
    status: { type: 'string', enum: ['approved', 'rejected'] },
    reason: str,
  }),

  'POST /vendor/stores/{storeId}/products': obj(productWriteFields, ['name', 'description', 'price_minor_units', 'category_id']),
  'PATCH /vendor/products/{id}': obj(productWriteFields),
  'POST /vendor/products/{id}/availability': obj({
    availability: { type: 'string', enum: ['available', 'on_request', 'out_of_stock', 'discontinued'] },
  }, ['availability']),
  'POST /vendor/products/{id}/variants': obj({
    name: str, sku: str, price_minor_units: int, currency: str,
    option_values: strMap,
    attributes: free,
    is_active: bool,
  }),
  'PATCH /vendor/products/{id}/variants/{variantId}': obj({
    name: str, sku: str, price_minor_units: int, currency: str,
    option_values: strMap,
    attributes: free,
    is_active: bool,
  }),
  'PUT /vendor/products/{id}/media': obj({
    items: {
      type: 'array',
      items: obj({ media_id: uuid, sort_order: int, is_primary: bool }, ['media_id']),
    },
  }, ['items']),
  'POST /products/{id}/report': obj({ reason: str, details: str }, ['reason']),

  'POST /likes': obj({
    target_type: { type: 'string', enum: ['product', 'store', 'post'] },
    target_id: uuid,
  }, ['target_type', 'target_id']),
  'DELETE /likes': obj({
    target_type: { type: 'string', enum: ['product', 'store', 'post'] },
    target_id: uuid,
  }, ['target_type', 'target_id']),
  'PUT /saves': obj({
    target_type: { type: 'string', enum: ['product', 'store', 'post'] },
    target_id: uuid,
    folder: str,
  }, ['target_type', 'target_id']),
  'DELETE /saves': obj({
    target_type: { type: 'string', enum: ['product', 'store', 'post'] },
    target_id: uuid,
  }, ['target_type', 'target_id']),
  'POST /reports': obj({
    target_type: str, target_id: uuid, reason: str, details: str,
  }, ['target_type', 'target_id', 'reason']),
  'POST /products/{id}/comments': obj({ body: str }, ['body']),
  'PATCH /comments/{id}': obj({ body: str }, ['body']),
  'POST /products/{id}/reviews': obj({ rating: int, title: str, body: str }, ['rating']),
  'PUT /products/{id}/reviews/{reviewId}': obj({ rating: int, title: str, body: str }),
  'POST /stores/{id}/reviews': obj({ rating: int, title: str, body: str }, ['rating']),
  'PUT /stores/{id}/reviews/{reviewId}': obj({ rating: int, title: str, body: str }),

  'POST /comments/{id}/replies': obj({ body: str }, ['body']),

  'POST /posts/{id}/comments': obj({ body: str }, ['body']),
  'POST /vendor/stores/{storeId}/posts': obj(postWriteFields),
  'PATCH /vendor/stores/{storeId}/posts/{postId}': obj(postWriteFields),
  'POST /vendor/stores/{storeId}/posts/{postId}/status': obj({
    status: { type: 'string', enum: ['published', 'hidden'] },
  }, ['status']),

  'POST /events/ingest': obj({
    event_name: str,
    event_version: int,
    occurred_at: str,
    anonymous_session_id: str,
    target_type: str,
    target_id: uuid,
    vendor_id: uuid,
    store_id: uuid,
    source_surface: str,
    properties: free,
  }, ['event_name']),

  'POST /contact/click': obj({
    target_type: { type: 'string', enum: ['product', 'store'] },
    target_id: uuid,
    anonymous_session_id: str,
    client_event_id: str,
  }, ['target_type', 'target_id']),
  'POST /vendor/inquiries': obj({
    store_id: uuid,
    product_id: uuid,
    customer_user_id: uuid,
    source_contact_click_id: uuid,
    notes: str,
  }, ['store_id']),
  'PATCH /vendor/inquiries/{id}': obj({ status: str, notes: str }),

  'POST /media/upload-url': obj({
    kind: { type: 'string', enum: ['image', 'video'] },
    content_type: { type: 'string', description: 'image/jpeg, image/png, image/webp, image/gif; video/mp4, video/webm, video/quicktime.' },
    filename: str,
    bytes: { type: 'integer', description: 'File size. Images up to MEDIA_MAX_UPLOAD_BYTES (10 MB default); videos up to 100 MB.' },
    duration_sec: { type: 'number', description: 'Optional video length measured by the client. Over the limit returns 400 VIDEO_TOO_LONG before any upload; confirm re-checks the length the provider measured.' },
    rights_confirmed: { type: 'boolean', description: 'Must be true: the uploader holds the rights to the media.' },
  }, ['kind', 'content_type', 'filename', 'bytes', 'rights_confirmed']),
  'POST /media/confirm': obj({
    public_id: str,
    kind: { type: 'string', enum: ['image', 'video'] },
    store_id: uuid,
  }, ['public_id']),
}

const q = (name: string, schema: Schema, description?: string, required = false): Schema => ({
  name, in: 'query', required, schema, ...(description !== undefined ? { description } : {}),
})
const paging = [q('page', int), q('limit', int)]
const idList = (description: string) => ({ type: 'string', description })

/** Query parameters keyed by `METHOD /path` (endpoints not listed take none or only paging). */
const queries: Record<string, Schema[]> = {
  'GET /stores': [q('sort', { type: 'string', enum: ['popular', 'new'] }), ...paging],
  'GET /users/me/feed/products': [q('sort', str), q('availability', str), q('min_price', int), q('max_price', int), ...paging],
  'GET /users/me/feed/posts': paging,
  'GET /users/me/statuses': paging,
  'GET /statuses': [q('store_id', uuid, 'Store whose active statuses to list', true)],
  'GET /users/me/engagement-state': [
    q('products', idList('Comma-separated product ids')),
    q('posts', idList('Comma-separated post ids')),
    q('stores', idList('Comma-separated store ids')),
  ],
  'GET /comments/{id}/replies': paging,
  'GET /products/{id}/comments': paging,
  'GET /posts/{id}/comments': paging,
  'GET /posts': [q('store_id', uuid), q('placement', { type: 'string', enum: ['community', 'reels', 'status'] }), q('media', { type: 'string', enum: ['image', 'video'] }), ...paging],
  'GET /posts/reels': paging,
  'GET /products/{id}/reviews': [q('min_rating', int), ...paging],
  'GET /stores/{id}/reviews': [q('min_rating', int), ...paging],
  'GET /notifications': paging,
  'GET /vendor/analytics/insights': [
    q('days', int, 'Window in UTC days, 1-180 (default 30); the comparison window is the same length just before it'),
    q('store_id', uuid, 'One owned store; omit for all owned stores (404 for any other store)'),
  ],
  'GET /vendor/analytics/overview': [q('days', int, 'Window in days, 1-365 (default 30)')],
  'GET /vendor/analytics/products': [q('days', int, 'Window in days, 1-365 (default 30)')],
  'GET /vendor/analytics/stores': [q('days', int, 'Window in days, 1-365 (default 30)')],
  'GET /admin/stores': [
    q('status', storeStatus),
    q('visibility', storeVisibility),
    q('q', str, 'Matches store name, slug, business name or owner email'),
    ...paging,
  ],
}

/** Operation descriptions for endpoints whose rules are not obvious from the summary. */
const descriptions: Record<string, string> = {
  'POST /vendor/stores/{storeId}/posts/{postId}/repost': 'Shares an expired status again as a new status with the same caption, background and media, open for 24 hours. The expired status is kept. 400 NOT_A_STATUS when the post is not a status; 409 STATUS_STILL_LIVE while it is still live; 409 STORE_NOT_ACTIVE when the store is not approved; Files deleted since are left out; 409 NOTHING_TO_REPOST when that leaves no caption and no media. Returns 201 with the new post and `reposted_from`.',
  'POST /vendor/onboarding': 'Creates an active vendor account and its main store. The store starts as pending until a super admin approves it (DEC-0034).',
  'POST /vendor/stores': 'Creates a store in pending status; a super admin must approve it before it can be used.',
  'PATCH /vendor/stores/{id}': 'Updates the store profile and visibility. Vendors cannot change status (403 STORE_STATUS_ADMIN_ONLY); visibility can change only while the store is active (409 STORE_NOT_ACTIVE).',
  'POST /media/upload-url': 'Issues a signed upload ticket. With Cloudinary the client POSTs the file with `params` to `upload_url` (the signature also fixes the allowed formats); with the mock provider `upload_url` is null and no upload happens. Video tickets carry `max_duration_sec` (30 by default, MEDIA_MAX_VIDEO_SECONDS). 400 VIDEO_TOO_LONG when a declared duration_sec is over the limit (DEC-0037).',
  'POST /media/confirm': 'Registers an uploaded asset after verifying it with the provider (Cloudinary signed `explicit` call, which also measures video length). Only public ids issued by this API are accepted (404 UPLOAD_NOT_FOUND otherwise). A video longer than the limit is deleted from the provider and refused with 400 VIDEO_TOO_LONG; a Cloudinary video whose length cannot be read is refused with 400 VIDEO_DURATION_UNKNOWN. The asset is stored pending, or approved when MEDIA_AUTO_APPROVE=true (development only).',
  'DELETE /vendor/stores/{id}': 'Soft-deletes the store and its products once confirm_name matches the store name. Posts and statuses disappear with it. Cannot be undone from the app.',
  'GET /vendor/analytics/insights': 'Studio dashboard data: a zero-filled daily series (store visits, product views, WhatsApp chats, likes, saves, comments, reviews, inquiries, new and lost followers, follower total), totals for this and the previous window, the views → chats → inquiries → confirmed sales funnel, the ratings distribution and catalogue health. Tenant-scoped; requires analytics.own_view.',
  'PUT /stores/{id}/follow': 'Follow a public store. The owner of the store cannot follow it (403 FOLLOW_NOT_ALLOWED).',
  'GET /admin/stores': 'Every store, pending first, with owner and counts. Requires admin.stores_manage (super admin).',
  'GET /admin/stores/{id}': 'One store with owner and counts. Requires admin.stores_manage (super admin).',
  'PATCH /admin/stores/{id}': 'Approve (pending -> active), suspend for a duration, close down or reopen a store. Never deletes. Requires admin.stores_manage (super admin).',
  'POST /vendor/products/{id}/publish': 'Requires the store to be active (409 STORE_NOT_ACTIVE while it awaits approval or is suspended or closed).',
  'POST /vendor/stores/{storeId}/posts': 'Requires the store to be active (409 STORE_NOT_ACTIVE).',
  'POST /auth/google': 'intent is sign_in or sign_up. A linked Google account, or one whose verified email matches an account, signs in (200; an unverified-email account loses its password). Unknown accounts: 404 ACCOUNT_NOT_FOUND for sign_in; 202 confirmation_required with a second-device challenge for sign_up.',
  'POST /auth/google/challenges/{id}/complete': 'Body: token (from the 202 answer) and optional skip=true ("I only have this device", logged). 201 with a session once the other device approved, or when skipped.',
  'GET /webhooks/whatsapp': 'Answers hub.challenge as text/plain when hub.mode=subscribe and hub.verify_token matches WHATSAPP_WEBHOOK_VERIFY_TOKEN; 403 otherwise.',
  'POST /webhooks/whatsapp': 'Raw-body endpoint for Meta. 401 without a valid HMAC signature. Records only delivery statuses for code messages; message content is never stored.',
}

const endpoints: readonly Endpoint[] = [
  ['/live', 'get', 'Liveness probe', 'Health'], ['/health', 'get', 'Readiness probe', 'Health'],
  ['/webhooks/whatsapp', 'get', 'WhatsApp webhook handshake (Meta calls it; exists only when WhatsApp is configured)', 'Webhooks'], ['/webhooks/whatsapp', 'post', 'WhatsApp delivery statuses; requires a valid X-Hub-Signature-256 (Meta calls it)', 'Webhooks'],
  ['/auth/register', 'post', 'Register an account (201 with a session, or 202 verification_required with a number when email verification is on)', 'Identity'], ['/auth/login', 'post', 'Sign in (202 verification_required when the email is not confirmed yet)', 'Identity'], ['/auth/refresh', 'post', 'Rotate a refresh token', 'Identity'], ['/auth/logout', 'post', 'End a session', 'Identity'], ['/auth/recovery-options', 'get', 'Which code channels (email, SMS, WhatsApp) are switched on', 'Identity'], ['/auth/forgot-password', 'post', 'Send an 8-digit password reset code (email, or SMS / WhatsApp to a confirmed phone number)', 'Identity'], ['/auth/reset-password/verify', 'post', 'Exchange a reset code for a 10-minute reset token', 'Identity'], ['/auth/whatsapp-requests/{id}', 'get', 'Watch a WhatsApp code request (x-request-token header): waiting, answered, expired or replaced', 'Identity'], ['/auth/reset-password', 'post', 'Set a new password with a reset token', 'Identity'], ['/auth/activate', 'post', 'Activate a staff or ambassador account with the emailed code', 'Identity'], ['/auth/google', 'post', 'Sign in or sign up with Google (Firebase ID token)', 'Identity'], ['/auth/google/challenges/{id}', 'get', 'Second-device check status (x-challenge-token header)', 'Identity'], ['/auth/google/challenges/{id}/complete', 'post', 'Finish a Google sign-up after the check, or skip it', 'Identity'], ['/auth/google/challenges/{id}/choices', 'post', 'Other device: get the three numbers', 'Identity'], ['/auth/google/challenges/{id}/confirm', 'post', 'Other device: pick the number shown on the new device', 'Identity'], ['/auth/email-verifications/{id}', 'get', 'Email verification status (x-verification-token header)', 'Identity'], ['/auth/email-verifications/{id}/complete', 'post', 'Sign-up screen: sign in once the right number was picked', 'Identity'], ['/auth/email-verifications/{id}/resend', 'post', 'Sign-up screen: email a new link (the old one stops working)', 'Identity'], ['/auth/email-verifications/{id}/choices', 'post', 'Emailed link: get the three numbers', 'Identity'], ['/auth/email-verifications/{id}/confirm', 'post', 'Emailed link: pick the number shown on the sign-up screen (one try)', 'Identity'], ['/brand/email/{file}', 'get', 'SiMBBiZ wordmark PNG for emails (wordmark-light.png, wordmark-dark.png)', 'Identity'], ['/auth/me', 'get', 'Get current account', 'Identity', true],
  ['/users/me', 'patch', 'Update current account', 'Identity', true], ['/users/me/password', 'post', 'Change password', 'Identity', true], ['/users/me/sessions', 'get', 'List active sessions', 'Identity', true], ['/users/me/sessions/revoke-others', 'post', 'Sign out all other sessions', 'Identity', true], ['/users/me/sessions/{id}', 'delete', 'Revoke a session', 'Identity', true], ['/users/me/deactivate', 'post', 'Deactivate current account', 'Identity', true], ['/users/me/delete-request', 'post', 'Request account deletion', 'Identity', true], ['/users/{id}/public', 'get', 'Get public profile', 'Identity'],
  ['/vendor/onboarding', 'post', 'Start vendor onboarding', 'Vendor', true], ['/vendor/onboarding/status', 'get', 'Get vendor onboarding status', 'Vendor', true], ['/vendor/me', 'get', 'Get vendor profile', 'Vendor', true], ['/vendor/me', 'patch', 'Update vendor profile', 'Vendor', true], ['/vendor/dashboard', 'get', 'Get vendor dashboard', 'Vendor', true],
  ['/vendor/stores', 'post', 'Create a store', 'Vendor', true], ['/vendor/stores', 'get', 'List owned stores', 'Vendor', true], ['/vendor/stores/{id}', 'get', 'Get owned store', 'Vendor', true], ['/vendor/stores/{id}', 'patch', 'Update owned store', 'Vendor', true], ['/vendor/stores/{id}', 'delete', 'Delete owned store (typed name confirmation)', 'Vendor', true], ['/stores/{slug}', 'get', 'Get public store', 'Discovery'], ['/stores', 'get', 'List public stores (popular or new)', 'Discovery'], ['/users/me/feed/products', 'get', 'New products from followed stores', 'Discovery', true],
  ['/categories', 'get', 'List categories', 'Catalogue'], ['/categories/{slug}', 'get', 'Get category', 'Catalogue'], ['/categories/{slug}/attributes', 'get', 'Get category attributes', 'Catalogue'],
  ['/admin/categories', 'get', 'List categories for administration', 'Admin', true], ['/admin/categories/{id}', 'get', 'Get category for administration', 'Admin', true], ['/admin/categories/delete', 'post', 'Delete several categories ({ ids, reason }), or all of them ({ all: true, expected, reason }); used categories and parents of kept subcategories are skipped', 'Admin', true], ['/admin/categories', 'post', 'Create category', 'Admin', true], ['/admin/categories/{id}', 'patch', 'Update category', 'Admin', true], ['/admin/categories/{id}/attributes', 'post', 'Create category attribute', 'Admin', true], ['/admin/categories/{id}/attributes/{attributeId}', 'patch', 'Update category attribute', 'Admin', true], ['/admin/categories/{id}/attributes/{attributeId}', 'delete', 'Delete category attribute', 'Admin', true],
  ['/vendor/stores/{storeId}/products', 'post', 'Create product', 'Vendor catalogue', true], ['/vendor/stores/{storeId}/products', 'get', 'List store products', 'Vendor catalogue', true], ['/vendor/products/{id}', 'get', 'Get owned product', 'Vendor catalogue', true], ['/vendor/products/{id}', 'patch', 'Update owned product', 'Vendor catalogue', true], ['/vendor/products/{id}', 'delete', 'Archive owned product', 'Vendor catalogue', true], ['/vendor/products/{id}/availability', 'post', 'Set product availability', 'Vendor catalogue', true], ['/vendor/products/{id}/publish', 'post', 'Publish product', 'Vendor catalogue', true], ['/vendor/products/{id}/unpublish', 'post', 'Unpublish product', 'Vendor catalogue', true], ['/vendor/products/{id}/history', 'get', 'Get product history', 'Vendor catalogue', true], ['/vendor/products/{id}/variants', 'post', 'Create product variant', 'Vendor catalogue', true], ['/vendor/products/{id}/variants/{variantId}', 'patch', 'Update product variant', 'Vendor catalogue', true], ['/vendor/products/{id}/variants/{variantId}', 'delete', 'Delete product variant', 'Vendor catalogue', true], ['/vendor/products/{id}/media', 'put', 'Replace product media', 'Vendor catalogue', true], ['/products/{id}/report', 'post', 'Report a product', 'Safety', true],
  ['/products', 'get', 'List public products', 'Discovery'], ['/products/{slugOrId}', 'get', 'Get public product', 'Discovery'], ['/search', 'get', 'Search products and stores', 'Discovery'], ['/stores/{slug}/products', 'get', 'List public store products', 'Discovery'], ['/collections/{kind}', 'get', 'Get collection', 'Discovery'], ['/link-preview', 'get', 'Link preview for a shared product or store (?path=/product/{slug} or /store/{slug}): title, description and image', 'Discovery'],
  ['/stores/{id}/follow', 'put', 'Follow store', 'Social', true], ['/stores/{id}/follow', 'delete', 'Unfollow store', 'Social', true], ['/users/me/following', 'get', 'List followed stores', 'Social', true], ['/likes', 'post', 'Like target', 'Social', true], ['/likes', 'delete', 'Remove like', 'Social', true], ['/saves', 'put', 'Save target', 'Social', true], ['/saves', 'delete', 'Remove saved target', 'Social', true], ['/users/me/saved', 'get', 'List saved products', 'Social', true], ['/reports', 'post', 'Report social content', 'Safety', true],
  ['/products/{id}/comments', 'get', 'List product comments', 'Social'], ['/products/{id}/comments', 'post', 'Create product comment', 'Social', true], ['/comments/{id}', 'patch', 'Update comment', 'Social', true], ['/comments/{id}', 'delete', 'Delete comment (and its replies)', 'Social', true], ['/comments/{id}/replies', 'get', 'List replies in a comment thread', 'Social'], ['/comments/{id}/replies', 'post', 'Reply to a comment', 'Social', true], ['/users/me/engagement-state', 'get', 'My likes, saves and follows for given ids', 'Social', true], ['/products/{id}/reviews', 'get', 'List product reviews', 'Social'], ['/products/{id}/reviews', 'post', 'Create product review', 'Social', true], ['/products/{id}/reviews/{reviewId}', 'put', 'Update product review', 'Social', true], ['/products/{id}/reviews/{reviewId}', 'delete', 'Delete product review', 'Social', true], ['/stores/{id}/reviews', 'get', 'List store reviews', 'Social'], ['/stores/{id}/reviews', 'post', 'Create store review', 'Social', true], ['/stores/{id}/reviews/{reviewId}', 'put', 'Update store review', 'Social', true], ['/stores/{id}/reviews/{reviewId}', 'delete', 'Delete store review', 'Social', true], ['/products/{id}/engagement', 'get', 'Get product engagement', 'Social'], ['/stores/{id}/engagement', 'get', 'Get store engagement', 'Social'],
  ['/posts/reels', 'get', 'List reels', 'Posts'], ['/posts', 'get', 'List posts', 'Posts'], ['/posts/{id}', 'get', 'Get post', 'Posts'], ['/posts/{id}/comments', 'get', 'List post comments', 'Posts'], ['/posts/{id}/comments', 'post', 'Create post comment', 'Posts', true], ['/vendor/stores/{storeId}/posts', 'get', 'List vendor posts', 'Posts', true], ['/vendor/stores/{storeId}/posts', 'post', 'Create post', 'Posts', true], ['/vendor/stores/{storeId}/posts/{postId}', 'patch', 'Update post', 'Posts', true], ['/vendor/stores/{storeId}/posts/{postId}/status', 'post', 'Set post status', 'Posts', true], ['/vendor/stores/{storeId}/posts/{postId}/repost', 'post', 'Repost an expired status', 'Posts', true], ['/vendor/stores/{storeId}/posts/{postId}', 'delete', 'Delete post', 'Posts', true], ['/users/me/feed/posts', 'get', 'Posts from followed stores', 'Posts', true], ['/statuses', 'get', 'List a store\'s active statuses', 'Posts'], ['/users/me/statuses', 'get', 'Statuses from followed stores', 'Posts', true], ['/statuses/{id}/view', 'post', 'Mark a status as viewed', 'Posts', true],
  ['/events/ingest', 'post', 'Ingest analytics events', 'Analytics'], ['/vendor/analytics/overview', 'get', 'Get vendor analytics overview', 'Analytics', true], ['/vendor/analytics/products', 'get', 'Get vendor product analytics', 'Analytics', true], ['/vendor/analytics/stores', 'get', 'Get vendor store analytics', 'Analytics', true], ['/vendor/analytics/insights', 'get', 'Get vendor insights dashboard data', 'Analytics', true], ['/admin/analytics/platform', 'get', 'Get aggregate platform analytics', 'Admin', true], ['/notifications', 'get', 'List notifications', 'Notifications', true], ['/notifications/read-all', 'post', 'Mark all notifications read', 'Notifications', true], ['/notifications/{id}/read', 'post', 'Mark notification read', 'Notifications', true], ['/users/me/notification-preferences', 'get', 'Get notification preferences', 'Notifications', true], ['/users/me/notification-preferences', 'put', 'Update notification preferences', 'Notifications', true],
  ['/vendor/contact', 'put', 'Update vendor contact details', 'Contact', true], ['/contact/click', 'post', 'Record vendor contact click', 'Contact'], ['/vendor/inquiries', 'get', 'List vendor inquiries', 'Contact', true], ['/vendor/inquiries', 'post', 'Create vendor inquiry', 'Contact', true], ['/vendor/inquiries/{id}', 'patch', 'Update vendor inquiry', 'Contact', true], ['/vendor/analytics/contact', 'get', 'Get contact analytics', 'Contact', true],
  ['/media/upload-url', 'post', 'Create media upload ticket', 'Media', true], ['/media/confirm', 'post', 'Confirm media upload', 'Media', true], ['/media/mine', 'get', 'List my media', 'Media', true], ['/media/{id}', 'get', 'Get public media', 'Media'], ['/media/{id}', 'delete', 'Delete own media', 'Media', true], ['/admin/media/delete', 'post', 'Delete several media files ({ ids, reason }), or every file the review list shows ({ all: true, filters: { status }, expected, reason })', 'Admin portal', true], ['/admin/media', 'get', 'List media for moderation', 'Admin', true], ['/admin/media/{id}', 'patch', 'Moderate media', 'Admin', true],
  ['/admin/auth/login', 'post', 'Admin portal: check the password; a session, or an MFA ticket when the authenticator app is on', 'Admin auth'], ['/admin/auth/mfa/enroll', 'post', 'Admin portal: start authenticator-app set-up', 'Admin auth'], ['/admin/auth/mfa/activate', 'post', 'Admin portal: confirm the authenticator app, get recovery codes and a session', 'Admin auth'], ['/admin/auth/mfa/verify', 'post', 'Admin portal: authenticator or recovery code, get a session', 'Admin auth'], ['/admin/auth/mfa/setup', 'post', 'Admin portal: start turning on the authenticator app (current password)', 'Admin auth', true], ['/admin/auth/mfa/setup/confirm', 'post', 'Admin portal: confirm the authenticator app, get recovery codes', 'Admin auth', true], ['/admin/auth/refresh', 'post', 'Admin portal: renew the session (HttpOnly cookie)', 'Admin auth'], ['/admin/auth/logout', 'post', 'Admin portal: sign out', 'Admin auth'], ['/admin/auth/me', 'get', 'Admin portal: current staff member', 'Admin auth', true], ['/admin/auth/password', 'post', 'Admin portal: change password', 'Admin auth', true],
  ['/admin/staff', 'get', 'List staff and ambassadors (super admin)', 'Admin', true], ['/admin/staff', 'post', 'Create a staff or ambassador account (super admin)', 'Admin', true], ['/admin/staff/{id}/resend-activation', 'post', 'Resend the activation code (super admin)', 'Admin', true], ['/admin/staff/{id}/roles', 'post', 'Grant or revoke a staff role (super admin)', 'Admin', true], ['/admin/staff/{id}/mfa/reset', 'post', 'Remove a staff member\'s authenticator (super admin)', 'Admin', true],
  ['/admin/overview', 'get', 'Admin portal overview: totals, queues, 30-day trends and recent activity', 'Admin portal', true], ['/admin/analytics/timeseries', 'get', 'Platform analytics by day, week or month (aggregates only)', 'Admin portal', true],
  ['/admin/users', 'get', 'Search and filter accounts', 'Admin portal', true], ['/admin/users/{id}', 'get', 'Account details (the view is audited)', 'Admin portal', true], ['/admin/users/{id}/activity', 'get', 'Audit trail for an account', 'Admin portal', true], ['/admin/users/{id}/sign-ins', 'get', 'Sign-in history for an account', 'Admin portal', true], ['/admin/users/{id}/sessions', 'get', 'Active sessions for an account', 'Admin portal', true], ['/admin/users/{id}/suspend', 'post', 'Suspend an account (temporary or permanent, with reason)', 'Admin portal', true], ['/admin/users/{id}/reactivate', 'post', 'Reactivate an account (with reason)', 'Admin portal', true], ['/admin/users/{id}/sessions/revoke', 'post', 'Sign an account out everywhere (with reason)', 'Admin portal', true], ['/admin/users/{id}/unlock', 'post', 'Clear a sign-in lockout', 'Admin portal', true], ['/admin/users/delete', 'post', 'Delete several accounts ({ ids, reason }), or every account the list shows ({ all: true, filters: { q, status, role, scope }, expected, reason }); a vendor account takes its stores and products with it', 'Admin portal', true],
  ['/admin/security/summary', 'get', 'Sign-in monitoring summary', 'Admin portal', true], ['/admin/security/events', 'get', 'Sign-in events', 'Admin portal', true],
  ['/admin/audit', 'get', 'Search the audit log', 'Admin portal', true], ['/admin/audit/facets', 'get', 'Audit actions and target types', 'Admin portal', true], ['/admin/audit/export', 'get', 'Export the audit log as CSV (the export is audited)', 'Admin portal', true],
  ['/admin/reports', 'get', 'Report queue', 'Admin portal', true], ['/admin/reports/{id}', 'patch', 'Review, resolve or dismiss a report; hide or remove content', 'Admin portal', true], ['/admin/reports/delete', 'post', 'Delete several reports ({ ids, reason }), or every report the list shows ({ all: true, filters: { status, target_type }, expected, reason }); a soft delete that leaves the reported content as it is', 'Admin portal', true],
  ['/admin/settings', 'get', 'Platform settings the portal can change', 'Admin portal', true], ['/admin/settings/{key}', 'patch', 'Change a platform setting (super admin)', 'Admin portal', true],
  ['/admin/stores', 'get', 'List all stores (super admin)', 'Admin', true], ['/admin/stores/{id}', 'get', 'Get a store (super admin)', 'Admin', true], ['/admin/stores/{id}', 'patch', 'Approve, suspend, close or reopen a store (super admin)', 'Admin', true], ['/admin/stores/delete', 'post', 'Delete several stores ({ ids, reason }), or every store the list shows ({ all: true, filters: { q, status, visibility }, expected, reason }), with their products (super admin)', 'Admin', true],
]

const pathParams = (path: string): Schema[] =>
  [...path.matchAll(/\{(\w+)\}/g)].map((match) => ({
    name: match[1], in: 'path', required: true,
    schema: { type: 'string' },
  }))

export function createOpenApiDocument() {
  const paths: Record<string, Record<string, unknown>> = {}
  for (const [path, method, summary, tag, secured] of endpoints) {
    paths[path] ??= {}
    const parameters = [...pathParams(path), ...(queries[`${method.toUpperCase()} ${path}`] ?? [])]
    const key = `${method.toUpperCase()} ${path}`
    const operation: Record<string, unknown> = {
      tags: [tag], summary,
      ...(descriptions[key] !== undefined ? { description: descriptions[key] } : {}),
      ...(parameters.length > 0 ? { parameters } : {}),
      ...(secured ? { security: [{ bearerAuth: [] }] } : {}),
      responses: { 200: { description: 'Successful response' }, 400: { description: 'Invalid request' }, 401: { description: 'Authentication required' }, 403: { description: 'Permission denied' } },
    }
    // DELETE carries a body only where one is defined (store deletion confirmation).
    if (method === 'post' || method === 'put' || method === 'patch' || bodies[key] !== undefined) {
      operation.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: bodies[key] ?? free,
          },
        },
      }
    }
    paths[path][method] = operation
  }
  return {
    openapi: '3.1.0',
    info: { title: 'SiMBBiZ API', version: 'v1', description: 'Interactive index of implemented endpoints. Full field contracts: docs/03-interfaces/api.md.' },
    servers: [{ url: '/api/v1', description: 'Same origin as this documentation page' }],
    components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } } },
    paths,
  }
}
