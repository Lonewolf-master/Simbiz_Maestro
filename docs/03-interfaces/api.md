# API Specification

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the REST API contracts for the Local Goods Discovery & Vendor Commerce Platform. The API follows RESTful principles with JSON request/response bodies, standard HTTP status codes, and OAuth 2.0 / JWT-based authentication.

> **Current implementation note (2026-12-11):** The running pilot exposes anonymous catalogue and health operations through the same-origin `/api/v1` gateway, with `/api` retained as a backward-compatible alias for the existing frontend. Implemented responses include an `X-Request-Id` response header; a valid caller-supplied value is preserved, otherwise the gateway generates a safe correlation ID. Planned authentication, write, social, and integration routes remain undocumented as implemented until their tasks and decisions are complete.

`GET /api/v1/categories/{slug}` returns active category metadata, its active parent (if any), and active direct subcategories; the database supports recursive category hierarchy while product managers have not supplied additional taxonomy labels. The implemented gateway separates `GET /api/v1/live` process liveness from `GET /api/v1/health` database readiness. A live process may respond successfully while the database is unavailable; readiness is the deployment signal for serving catalogue traffic. Implemented JSON errors use `{ error: { code, message, request_id? } }`; the response header always carries a request ID. Malformed JSON returns `400 INVALID_JSON`, oversized bodies return `413 REQUEST_TOO_LARGE`, unsupported body encoding returns `415 UNSUPPORTED_MEDIA_TYPE`, and unexpected service failures return a generic `503 SERVICE_UNAVAILABLE`. Messages never include parser/database exception details.

### 1.1 API Design Principles

| Principle | Description |
|-----------|-------------|
| **Resource-Oriented** | URLs represent resources; HTTP verbs represent actions |
| **Consistent Naming** | Plural nouns for collections; kebab-case for multi-word resources |
| **Versioning** | URL version prefix (`/api/v1/`); backward-compatible within major version |
| **Idempotency** | `GET`, `PUT`, `DELETE` are idempotent; `POST` for creation |
| **Pagination** | Cursor-based for feeds; offset/limit for lists |
| **Error Handling** | RFC 7807 Problem Details format |
| **Rate Limiting** | Per-endpoint limits with `Retry-After` header |
| **Filtering/Sorting** | Standard query parameters (`?filter=`, `?sort=`, `?fields=`) |

### 1.2 Base URL & Versioning

| Environment | Base URL |
|-------------|----------|
| Development | `https://api.dev.simbiz-vitrigo.com/api/v1` |
| Staging | `https://api.staging.simbiz-vitrigo.com/api/v1` |
| Production | `https://api.simbiz-vitrigo.com/api/v1` |

### 1.3 Authentication

| Method | Description | Used For |
|--------|-------------|----------|
| **Bearer Token (JWT)** | Short-lived access token (15 min) + refresh token (30 days) | Authenticated user requests |
| **API Key** | Long-lived key for server-to-server (webhooks, integrations) | WhatsApp webhook, admin automation |
| **Anonymous** | No auth; rate-limited | Public browsing, search, product detail |

### 1.4 Common Headers

| Header | Required | Description |
|--------|----------|-------------|
| `Authorization` | Conditional | `Bearer <access_token>` or `ApiKey <key>` |
| `Content-Type` | Yes (write) | `application/json` |
| `Accept` | Yes | `application/json` |
| `Accept-Language` | Optional | `en`, `fr` (ODP-0001) |
| `X-Request-ID` | Optional | Client-generated UUID for tracing |
| `If-None-Match` | Optional | ETag for conditional requests |
| `X-PWA-Version` | Optional | PWA client version for analytics |

---

## 2. Error Handling (RFC 7807)

### 2.1 Standard Error Response

```json
{
  "type": "https://api.simbiz-vitrigo.com/errors/validation-error",
  "title": "Validation Failed",
  "status": 422,
  "detail": "One or more fields failed validation",
  "instance": "/api/v1/products/123",
  "errors": [
    {
      "field": "price_cents",
      "code": "MIN_VALUE",
      "message": "Price must be at least 100 cents"
    }
  ],
  "trace_id": "req-abc123"
}
```

### 2.2 HTTP Status Codes

| Code | Title | When |
|------|-------|------|
| 200 | OK | Successful GET, PUT, PATCH |
| 201 | Created | Successful POST |
| 204 | No Content | Successful DELETE |
| 400 | Bad Request | Malformed JSON, invalid parameters |
| 401 | Unauthorized | Missing/invalid/expired token |
| 403 | Forbidden | Insufficient permissions, ownership violation |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Duplicate resource, state conflict |
| 422 | Unprocessable Entity | Validation failed |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected server error |
| 503 | Service Unavailable | Maintenance, downstream failure |

### 2.3 Error Types

| Type URI | Title | Common Causes |
|----------|-------|---------------|
| `/errors/authentication-required` | Authentication Required | Missing or invalid token |
| `/errors/authorization-denied` | Access Denied | Insufficient permissions |
| `/errors/resource-not-found` | Resource Not Found | Invalid ID, deleted resource |
| `/errors/validation-failed` | Validation Failed | Invalid input data |
| `/errors/rate-limit-exceeded` | Rate Limit Exceeded | Too many requests |
| `/errors/duplicate-resource` | Duplicate Resource | Unique constraint violation |
| `/errors/state-conflict` | State Conflict | Invalid state transition |
| `/errors/external-service-error` | External Service Error | WhatsApp, AI, CDN failure |

---

## 3. Pagination & Filtering

### 3.1 Cursor Pagination (Feeds, Activity)

```http
GET /api/v1/feed/for-you?cursor=eyJpZCI6MTIzfQ&limit=20
```

**Response:**
```json
{
  "data": [...],
  "pagination": {
    "next_cursor": "eyJpZCI6MTQzfQ",
    "has_more": true,
    "limit": 20
  }
}
```

### 3.2 Offset Pagination (Lists, Admin)

```http
GET /api/v1/admin/users?page=2&per_page=50
```

**Response:**
```json
{
  "data": [...],
  "pagination": {
    "page": 2,
    "per_page": 50,
    "total": 1250,
    "total_pages": 25
  }
}
```

### 3.3 Common Query Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `limit` / `per_page` | integer | Max items (default: 20, max: 100) |
| `cursor` | string | Opaque cursor for next page |
| `page` | integer | Page number (offset pagination) |
| `sort` | string | Comma-separated fields; `-` prefix for desc (e.g., `-created_at,title`) |
| `fields` | string | Comma-separated fields to include (sparse fieldsets) |
| `filter[field]` | various | Filter by field (e.g., `filter[category]=electronics`) |
| `filter[field][op]` | string | Operator: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `in`, `nin`, `like`, `ilike` |
| `include` | string | Comma-separated relations to embed |

---

## 4. API Endpoints

### 4.1 Authentication & Identity

#### POST `/api/v1/auth/register`
Register a new user account.

**Request:**
```json
{
  "email": "user@example.com",
  "phone": "+2376XXXXXXXX",
  "password": "securePassword123",
  "full_name": "John Doe",
  "preferred_language": "en"
}
```

**Response (201):**
```json
{
  "user": {
    "id": "usr_abc123",
    "email": "user@example.com",
    "phone": "+2376XXXXXXXX",
    "full_name": "John Doe",
    "preferred_language": "en",
    "is_vendor": false,
    "email_verified": false,
    "phone_verified": false,
    "created_at": "2025-01-15T10:30:00Z"
  },
  "tokens": {
    "access_token": "eyJ...",
    "refresh_token": "eyJ...",
    "expires_in": 900,
    "token_type": "Bearer"
  }
}
```

#### POST `/api/v1/auth/login`
Authenticate user and return tokens.

**Request:**
```json
{
  "identifier": "user@example.com",
  "password": "securePassword123",
  "remember_me": true
}
```

#### POST `/api/v1/auth/refresh`
Refresh access token using refresh token.

**Request:**
```json
{
  "refresh_token": "eyJ..."
}
```

#### POST `/api/v1/auth/logout`
Revoke refresh token (optional: revoke all user sessions).

**Request:**
```json
{
  "revoke_all": false
}
```

#### POST `/api/v1/auth/forgot-password`
Request password reset email/SMS.

#### POST `/api/v1/auth/reset-password`
Reset password with token from email/SMS.

#### GET `/api/v1/auth/me`
Get current authenticated user profile.

**Response (200):**
```json
{
  "id": "usr_abc123",
  "email": "user@example.com",
  "phone": "+2376XXXXXXXX",
  "full_name": "John Doe",
  "avatar_url": "https://cdn.simbiz-vitrigo.com/avatars/abc123.jpg",
  "preferred_language": "en",
  "currency": "XAF",
  "is_vendor": true,
  "vendor_profile": {
    "vendor_id": "ven_xyz789",
    "business_name": "John's Electronics",
    "verification_status": "verified",
    "certification_status": "certified"
  },
  "created_at": "2025-01-15T10:30:00Z",
  "updated_at": "2025-01-20T14:22:00Z"
}
```

#### PATCH `/api/v1/auth/me`
Update current user profile.

**Request:**
```json
{
  "full_name": "John Doe Updated",
  "avatar_url": "https://cdn.simbiz-vitrigo.com/avatars/new.jpg",
  "preferred_language": "fr",
  "currency": "XAF"
}
```

---

### 4.2 Vendor Onboarding & Store Management

#### POST `/api/v1/vendor/onboarding`
Initiate vendor onboarding for current user.

**Request:**
```json
{
  "business_name": "John's Electronics",
  "business_type": "sole_proprietorship",
  "registration_number": "RC-DLA-2024-12345",
  "tax_id": "P123456789",
  "address": {
    "street": "123 Commercial Ave",
    "city": "Douala",
    "region": "Littoral",
    "country": "CM",
    "postal_code": "12345"
  },
  "contact_phone": "+2376XXXXXXXX",
  "contact_email": "business@johnselectronics.cm",
  "description": "Premium electronics retailer",
  "categories": ["electronics", "phones", "accessories"]
}
```

**Response (201):**
```json
{
  "vendor_id": "ven_xyz789",
  "status": "pending_verification",
  "main_store": {
    "store_id": "sto_abc123",
    "name": "John's Electronics",
    "slug": "johns-electronics",
    "is_main": true
  },
  "verification": {
    "status": "pending",
    "submitted_at": "2025-01-15T10:30:00Z",
    "required_documents": ["trade_register", "tax_certificate", "id_card"]
  }
}
```

#### GET `/api/v1/vendor/me`
Get current vendor's profile and stores.

#### PATCH `/api/v1/vendor/me`
Update vendor profile.

#### POST `/api/v1/vendor/stores`
Create a sub-store/department.

**Request:**
```json
{
  "name": "Phone Accessories",
  "description": "Cases, chargers, screen protectors",
  "categories": ["accessories"],
  "address": { ... }
}
```

#### GET `/api/v1/vendor/stores`
List vendor's stores (main + sub-stores).

#### GET `/api/v1/vendor/stores/{store_id}`
Get store details.

#### PATCH `/api/v1/vendor/stores/{store_id}`
Update store.

#### DELETE `/api/v1/vendor/stores/{store_id}`
Archive sub-store (main store cannot be deleted).

#### GET `/api/v1/vendor/stores/{store_id}/analytics`
Get store analytics (requires vendor ownership).

---

### 4.3 Product Catalogue

#### POST `/api/v1/stores/{store_id}/products`
Create a new product.

**Request:**
```json
{
  "title": "iPhone 15 Pro Max 256GB Natural Titanium",
  "description": "Brand new, sealed in box. 1 year Apple warranty.",
  "category": "phones",
  "subcategory": "smartphones",
  "price_cents": 1250000,
  "currency": "XAF",
  "stock_quantity": 5,
  "stock_status": "in_stock",
  "attributes": {
    "brand": "Apple",
    "model": "iPhone 15 Pro Max",
    "storage": "256GB",
    "color": "Natural Titanium",
    "condition": "new",
    "warranty_months": 12
  },
  "variants": [
    { "sku": "IP15PM-256-NT", "price_cents": 1250000, "stock_quantity": 3, "attributes": { "storage": "256GB", "color": "Natural Titanium" } },
    { "sku": "IP15PM-512-BT", "price_cents": 1450000, "stock_quantity": 2, "attributes": { "storage": "512GB", "color": "Blue Titanium" } }
  ],
  "media_ids": ["med_abc123", "med_def456"],
  "tags": ["flagship", "5g", "pro"],
  "is_featured": false
}
```

**Response (201):**
```json
{
  "product_id": "prd_xyz789",
  "store_id": "sto_abc123",
  "title": "iPhone 15 Pro Max 256GB Natural Titanium",
  "slug": "iphone-15-pro-max-256gb-natural-titanium",
  "status": "active",
  "created_at": "2025-01-15T10:30:00Z"
}
```

#### GET `/api/v1/stores/{store_id}/products`
List products for a store (vendor view - includes draft/archived).

**Query params:** `status`, `category`, `stock_status`, `sort`, `limit`, `cursor`

#### GET `/api/v1/products/{product_id}`
Get public product detail.

The implemented public catalogue detail response includes a seller-provided `availability` state (`in_stock`, `out_of_stock`, `pre_order`, or `discontinued`). This is descriptive catalogue data only; it is not inventory, ordering, fulfilment, or delivery functionality.

Product detail may also include active read-only `variants` with a name, optional SKU, attributes, and optional price/currency override. Variant management remains outside the implemented anonymous API.

Product detail also includes ordered read-only `media` references with provider, URL, alt text, media type, and primary-media metadata. Demo records use external image references; upload, transformation, moderation, and deletion APIs are not implemented.

The public product detail uses the persisted catalogue `description`; clients must not replace it with a generic product narrative when a description is present.

Product detail includes the persisted `updated_at` timestamp for freshness disclosure. It indicates catalogue record maintenance, not stock verification or a confirmed sale.

The implemented public product list accepts `sort=recommended`, `sort=price_asc`, or `sort=rating_desc`. Other sort expressions are rejected; the API does not expose arbitrary SQL field ordering.

Paginated product responses include `total`, `page`, `limit`, `total_pages`, and `has_next` so clients can render navigation without inferring the final page from the current result count.

The implemented `GET /api/v1/stores` endpoint searches public stores by name, seller, city, or locality and returns the same pagination metadata plus a published product count. It is read-only and does not expose vendor administration.

The implemented `GET /api/v1/categories/{slug}` endpoint exposes active category metadata and its public attribute schema. Category creation, editing, deactivation, and product-write validation APIs remain unimplemented.

Product filtering accepts either the category display name or the canonical category slug returned by category metadata.
Category-specific scalar attribute filtering is available with `attribute=key:value` when a category is selected, for example `GET /api/v1/products?category=Fashion&attribute=color:blue`. The public read contract rejects attribute filters without a category, rejects schema properties not explicitly marked `filterable`, excludes array-valued fields from exact-match filtering, and does not expose arbitrary SQL/JSON expressions.

**Response (200):**
```json
{
  "product_id": "prd_xyz789",
  "store": {
    "store_id": "sto_abc123",
    "name": "John's Electronics",
    "slug": "johns-electronics",
    "avatar_url": "https://cdn.simbiz-vitrigo.com/stores/abc123.jpg",
    "verification_status": "verified",
    "location": "Douala, Littoral",
    "whatsapp_number": "+2376XXXXXXXX"
  },
  "title": "iPhone 15 Pro Max 256GB Natural Titanium",
  "description": "Brand new, sealed in box...",
  "category": "phones",
  "subcategory": "smartphones",
  "price_cents": 1250000,
  "currency": "XAF",
  "formatted_price": "1,250,000 XAF",
  "stock_status": "in_stock",
  "stock_quantity": 5,
  "attributes": { ... },
  "variants": [ ... ],
  "media": [
    { "media_id": "med_abc123", "type": "image", "url": "https://cdn.simbiz-vitrigo.com/products/abc123.webp", "alt_text": "iPhone 15 Pro Max front view", "is_primary": true },
    { "media_id": "med_def456", "type": "video", "url": "https://cdn.simbiz-vitrigo.com/products/def456.mp4", "poster_url": "https://cdn.simbiz-vitrigo.com/products/def456-poster.webp", "duration_seconds": 30 }
  ],
  "tags": ["flagship", "5g", "pro"],
  "rating": { "average": 4.5, "count": 12 },
  "is_liked": false,
  "is_saved": false,
  "view_count": 1250,
  "inquiry_count": 42,
  "created_at": "2025-01-15T10:30:00Z",
  "updated_at": "2025-01-20T14:22:00Z"
}
```

#### PATCH `/api/v1/stores/{store_id}/products/{product_id}`
Update product (vendor only).

#### DELETE `/api/v1/stores/{store_id}/products/{product_id}`
Archive product (vendor only).

#### POST `/api/v1/stores/{store_id}/products/{product_id}/variants`
Add product variant.

#### PATCH `/api/v1/products/{product_id}/variants/{variant_id}`
Update variant.

#### DELETE `/api/v1/products/{product_id}/variants/{variant_id}`
Delete variant.

#### GET `/api/v1/categories`
List all product categories with metadata.

**Response:**
```json
{
  "data": [
    {
      "key": "electronics",
      "name": "Electronics",
      "icon": "cpu",
      "subcategories": ["phones", "laptops", "audio", "gaming"],
      "attribute_schema": { ... }
    }
  ]
}
```

#### GET `/api/v1/categories/{category_key}/attributes`
Get dynamic attribute schema for category (for product creation forms).

---

### 4.4 Discovery & Search

#### GET `/api/v1/feed/for-you`
Get personalized For You feed (authenticated).

**Query params:** `cursor`, `limit` (default 10)

**Response:**
```json
{
  "data": [
    {
      "type": "product",
      "product_id": "prd_xyz789",
      "store": { ... },
      "media": [{ "type": "video", "url": "...", "poster_url": "...", "duration_seconds": 15 }],
      "title": "iPhone 15 Pro Max...",
      "price_cents": 1250000,
      "currency": "XAF",
      "location": "Douala, Littoral",
      "verification_badges": ["verified"],
      "engagement": { "likes": 124, "comments": 12, "saves": 45 },
      "is_following_store": false,
      "ranking_signals": { "personalization_score": 0.87, "recency_hours": 2 }
    }
  ],
  "pagination": { "next_cursor": "...", "has_more": true }
}
```

#### GET `/api/v1/feed/following`
Get chronological Following feed (authenticated).

#### GET `/api/v1/search`
Search products and stores.

**Query params:**
- `q` (required): search query
- `type`: `products` | `stores` | `all` (default: `products`)
- `category`, `subcategory`, `location`, `price_min`, `price_max`, `verified_only`, `in_stock_only`
- `sort`: `relevance` | `price_asc` | `price_desc` | `newest` | `popular` | `rating`
- `limit`, `cursor`

**Response:**
```json
{
  "data": {
    "products": [...],
    "stores": [...]
  },
  "facets": {
    "categories": [{ "key": "electronics", "count": 45 }],
    "price_ranges": [{ "min": 0, "max": 100000, "count": 200 }],
    "locations": [{ "city": "Douala", "count": 150 }]
  },
  "pagination": { ... },
  "search_metadata": { "query": "iphone", "corrected_query": null, "total_results": 1250, "took_ms": 45 }
}
```

#### GET `/api/v1/search/trending`
Get trending searches.

#### GET `/api/v1/search/suggestions`
Get autocomplete suggestions.

---

### 4.5 Social Engagement

#### POST `/api/v1/products/{product_id}/like`
Like a product.

#### DELETE `/api/v1/products/{product_id}/like`
Unlike a product.

#### POST `/api/v1/stores/{store_id}/follow`
Follow a store.

#### DELETE `/api/v1/stores/{store_id}/follow`
Unfollow a store.

#### GET `/api/v1/users/me/following`
List followed stores (paginated).

#### POST `/api/v1/products/{product_id}/save`
Save product to collections.

#### DELETE `/api/v1/products/{product_id}/save`
Unsave product.

#### GET `/api/v1/users/me/saved`
List saved products (paginated, with collections).

#### POST `/api/v1/products/{product_id}/reviews`
Create product review.

**Request:**
```json
{
  "rating": 5,
  "title": "Excellent phone!",
  "content": "Fast delivery, genuine product, great communication.",
  "media_ids": ["med_review1"],
  "is_verified_purchase": false
}
```

#### GET `/api/v1/products/{product_id}/reviews`
List product reviews (paginated, filterable by rating).

#### POST `/api/v1/stores/{store_id}/reviews`
Create store review.

#### GET `/api/v1/stores/{store_id}/reviews`
List store reviews.

#### POST `/api/v1/reviews/{review_id}/helpful`
Mark review as helpful.

#### POST `/api/v1/reviews/{review_id}/report`
Report review.

---

### 4.6 WhatsApp Contact & Inquiries

#### POST `/api/v1/products/{product_id}/inquire`
Initiate WhatsApp inquiry for a product.

**Request:**
```json
{
  "message": "Hi, is this still available? What's the condition?",
  "contact_method": "whatsapp",
  "user_phone": "+2376XXXXXXXX"
}
```

**Response (201):**
```json
{
  "inquiry_id": "inq_abc123",
  "whatsapp_url": "https://wa.me/2376XXXXXXXX?text=Hi%2C%20is%20this%20still%20available%3F%20What%27s%20the%20condition%3F%20%28via%20Simbiz%20Vitrigo%29",
  "deep_link": "simbiz://inbox/inq_abc123",
  "expires_at": "2025-01-16T10:30:00Z"
}
```

#### POST `/api/v1/stores/{store_id}/inquire`
Initiate WhatsApp inquiry for a store (general).

#### GET `/api/v1/users/me/inquiries`
List user's inquiries (customer view).

#### GET `/api/v1/vendor/inquiries`
List inquiries for vendor's products/stores (vendor view).

**Query params:** `status` (new, in_progress, resolved, closed), `store_id`, `product_id`, `sort`, `limit`, `cursor`

#### PATCH `/api/v1/vendor/inquiries/{inquiry_id}`
Update inquiry status (vendor only).

**Request:**
```json
{
  "status": "resolved",
  "resolution_note": "Customer purchased via WhatsApp",
  "sale_amount_cents": 1250000,
  "sale_confirmed": true
}
```

#### POST `/api/v1/vendor/inquiries/{inquiry_id}/reply`
Send WhatsApp reply (opens WhatsApp with pre-filled message).

---

### 4.7 AI Marketing Studio

#### POST `/api/v1/ai/generate/script`
Generate marketing script.

**Request:**
```json
{
  "product_id": "prd_xyz789",
  "format": "tiktok_60s",
  "tone": "energetic",
  "key_points": ["5G ready", "Pro camera system", "Titanium design"],
  "language": "en",
  "include_cta": true
}
```

**Response (202):**
```json
{
  "generation_id": "gen_abc123",
  "status": "processing",
  "estimated_completion_seconds": 30,
  "poll_url": "/api/v1/ai/generations/gen_abc123"
}
```

#### GET `/api/v1/ai/generations/{generation_id}`
Poll generation status.

**Response (200):**
```json
{
  "generation_id": "gen_abc123",
  "type": "script",
  "status": "completed",
  "result": {
    "script": "🎬 [Opening shot: iPhone 15 Pro Max gleaming in natural titanium...]",
    "word_count": 180,
    "estimated_duration_seconds": 55,
    "scenes": [...]
  },
  "credits_used": 1,
  "completed_at": "2025-01-15T10:31:15Z"
}
```

#### POST `/api/v1/ai/generate/poster`
Generate promotional poster.

**Request:**
```json
{
  "product_id": "prd_xyz789",
  "template": "product_showcase",
  "custom_text": "Limited Stock - Order Now!",
  "brand_colors": ["#1A73E8", "#FFFFFF"],
  "aspect_ratio": "9:16",
  "language": "en"
}
```

#### POST `/api/v1/ai/generate/voiceover`
Generate voiceover audio.

#### POST `/api/v1/ai/generate/presenter-video`
Generate AI presenter video.

#### GET `/api/v1/vendor/ai/history`
List vendor's AI generation history.

#### POST `/api/v1/ai/generations/{generation_id}/approve`
Approve generated content for use.

#### POST `/api/v1/ai/generations/{generation_id}/reject`
Reject generated content.

---

### 4.8 Media & Content

#### POST `/api/v1/media/upload-url`
Get presigned upload URL for direct-to-S3 upload.

**Request:**
```json
{
  "filename": "product-photo.jpg",
  "content_type": "image/jpeg",
  "size_bytes": 2048576,
  "purpose": "product_image",
  "entity_type": "product",
  "entity_id": "prd_xyz789"
}
```

**Response (200):**
```json
{
  "media_id": "med_abc123",
  "upload_url": "https://simbiz-media.s3.amazonaws.com/uploads/...?X-Amz-Signature=...",
  "upload_fields": { "key": "uploads/...", "policy": "...", "signature": "..." },
  "expires_at": "2025-01-15T11:30:00Z",
  "max_size_bytes": 10485760,
  "allowed_types": ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"]
}
```

#### POST `/api/v1/media/complete`
Confirm upload completion and trigger processing.

**Request:**
```json
{
  "media_id": "med_abc123",
  "processing_options": {
    "generate_thumbnails": true,
    "generate_video_preview": true,
    "watermark": true,
    "c2pa_manifest": true
  }
}
```

#### GET `/api/v1/media/{media_id}`
Get media details and processed variants.

#### DELETE `/api/v1/media/{media_id}`
Delete media (soft delete).

#### GET `/api/v1/vendor/media`
List vendor's uploaded media (paginated, filterable).

---

### 4.9 Education & Certification

#### GET `/api/v1/education/courses`
List available courses.

#### GET `/api/v1/education/courses/{course_id}`
Get course details with modules.

#### POST `/api/v1/education/enroll`
Enroll in a course.

#### GET `/api/v1/education/my-courses`
List enrolled courses with progress.

#### POST `/api/v1/education/modules/{module_id}/complete`
Mark module complete.

#### POST `/api/v1/education/assessments/{assessment_id}/submit`
Submit assessment answers.

#### GET `/api/v1/education/certificates`
List earned certificates.

#### GET `/api/v1/education/certificates/{certificate_id}`
Get certificate details (verifiable).

---

### 4.10 Notifications

#### GET `/api/v1/users/me/notifications`
List notifications (paginated).

#### PATCH `/api/v1/notifications/{notification_id}/read`
Mark notification as read.

#### POST `/api/v1/notifications/read-all`
Mark all as read.

#### GET `/api/v1/users/me/notification-preferences`
Get notification preferences.

#### PATCH `/api/v1/users/me/notification-preferences`
Update notification preferences.

#### POST `/api/v1/push/subscribe`
Subscribe to push notifications (Web Push API).

**Request:**
```json
{
  "endpoint": "https://fcm.googleapis.com/fcm/send/...",
  "keys": {
    "p256dh": "...",
    "auth": "..."
  },
  "user_agent": "Mozilla/5.0...",
  "platform": "web"
}
```

#### DELETE `/api/v1/push/unsubscribe`
Unsubscribe from push.

---

### 4.11 Administration & Moderation

#### GET `/api/v1/admin/dashboard`
Platform analytics overview (admin only).

#### GET `/api/v1/admin/users`
List users (admin, paginated, filterable).

#### PATCH `/api/v1/admin/users/{user_id}`
Admin update user (suspend, verify, etc.).

#### GET `/api/v1/admin/vendors`
List vendors with verification status.

#### PATCH `/api/v1/admin/vendors/{vendor_id}/verification`
Update vendor verification status.

#### GET `/api/v1/admin/products/reported`
List reported products.

#### POST `/api/v1/admin/products/{product_id}/moderate`
Moderate product (approve, reject, remove).

#### GET `/api/v1/admin/reviews/reported`
List reported reviews.

#### POST `/api/v1/admin/reviews/{review_id}/moderate`
Moderate review.

#### GET `/api/v1/admin/ai-generations`
List AI generations for audit.

#### GET `/api/v1/admin/configuration`
Get platform configuration.

#### PATCH `/api/v1/admin/configuration`
Update platform configuration (feature flags, limits, etc.).

---

### 4.12 Analytics & Intelligence

#### GET `/api/v1/vendor/analytics/overview`
Vendor dashboard overview metrics.

#### GET `/api/v1/vendor/analytics/products`
Product performance analytics.

#### GET `/api/v1/vendor/analytics/traffic`
Traffic sources and funnels.

#### GET `/api/v1/vendor/analytics/audience`
Audience demographics.

#### GET `/api/v1/vendor/analytics/inquiries`
Inquiry conversion funnel.

#### GET `/api/v1/vendor/analytics/export`
Export analytics data (CSV/JSON).

#### GET `/api/v1/admin/analytics/platform`
Platform-wide analytics (admin only).

---

### 4.13 Subscriptions & Monetization (Proposed - ODP-0003)

#### GET `/api/v1/vendor/subscription`
Get current vendor subscription.

#### POST `/api/v1/vendor/subscription`
Create/upgrade subscription.

#### PATCH `/api/v1/vendor/subscription`
Modify subscription.

#### DELETE `/api/v1/vendor/subscription`
Cancel subscription.

#### GET `/api/v1/vendor/usage`
Get current usage against limits (listings, AI credits, etc.).

#### POST `/api/v1/vendor/promotions`
Create promoted placement campaign.

#### GET `/api/v1/vendor/promotions`
List promotion campaigns.

---

## 5. Webhooks

### 5.1 Webhook Events

| Event | Description | Payload |
|-------|-------------|---------|
| `vendor.onboarding_submitted` | Vendor submitted onboarding | `{ vendor_id, store_id, submitted_at }` |
| `vendor.verification_updated` | Verification status changed | `{ vendor_id, old_status, new_status, updated_at }` |
| `product.created` | New product published | `{ product_id, store_id, vendor_id }` |
| `product.updated` | Product updated | `{ product_id, changes }` |
| `inquiry.created` | New WhatsApp inquiry | `{ inquiry_id, product_id, store_id, vendor_id, customer_id }` |
| `inquiry.updated` | Inquiry status changed | `{ inquiry_id, old_status, new_status }` |
| `ai.generation_completed` | AI content ready | `{ generation_id, type, status, vendor_id }` |
| `certificate.earned` | Vendor earned certificate | `{ certificate_id, vendor_id, course_id }` |
| `subscription.updated` | Subscription changed | `{ vendor_id, plan, status, renewal_at }` |
| `media.processed` | Media processing complete | `{ media_id, variants, status }` |

### 5.2 Webhook Delivery

- **Retry Policy**: Exponential backoff (1m, 5m, 15m, 1h, 6h, 24h); max 7 attempts
- **Timeout**: 10 seconds
- **Signature**: `X-Simbiz-Signature: sha256=<hmac>` using webhook secret
- **Idempotency**: `X-Simbiz-Event-ID` for deduplication

---

## 6. Rate Limits

| Endpoint Category | Limit | Window | Headers |
|-------------------|-------|--------|---------|
| Auth (login, register) | 10 | 1 min | `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After` |
| Public read (search, products, feeds) | 100 | 1 min | Same |
| Authenticated write (create product, review) | 30 | 1 min | Same |
| AI generation | 10 | 1 hour | Same |
| Media upload URL | 50 | 1 min | Same |
| Webhook delivery | N/A | N/A | N/A |
| Admin endpoints | 200 | 1 min | Same |

---

## 7. API Versioning & Deprecation

### 7.1 Version Strategy
- Major versions in URL: `/api/v1/`, `/api/v2/`
- Minor changes: additive only (new fields, new endpoints)
- Breaking changes: new major version

### 7.2 Deprecation Headers
```
Sunset: Sat, 01 Jan 2027 00:00:00 GMT
Deprecation: true
Link: <https://api.simbiz-vitrigo.com/api/v2/products>; rel="successor-version"
```

### 7.3 Support Window
- Current version: Full support
- Previous version: Security fixes only (12 months)
- Older versions: Unsupported

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [requirements.md](../01-product/requirements.md) | FR-0036–FR-0048 (implementation requirements) |
| [business-rules.md](../01-product/business-rules.md) | BR-XXXX validation rules |
| [constraints.md](../01-product/constraints.md) | CON-XXXX technical constraints |
| [ux-ui.md](ux-ui.md) | UI data requirements, component API needs |
| [responsive-pwa.md](responsive-pwa.md) | Offline API strategy, push subscription |
| [media-content.md](media-content.md) | Media upload, processing, CDN URLs |
| [../04-capabilities/](../04-capabilities/) | Detailed capability specifications |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0001 (i18n), ODP-0002 (currency), ODP-0003 (payments), ODP-0004 (hosting), ODP-0009 (AI), ODP-0010 (search) |

---

*API specification evolves with approved decisions. Update when new endpoints are added, contracts change, or open decisions are resolved.*
