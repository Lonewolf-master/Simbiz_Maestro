# API Specification

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the REST API contracts for the Local Goods Discovery & Vendor Commerce Platform. The API follows RESTful principles with JSON request/response bodies, standard HTTP status codes, and OAuth 2.0 / JWT-based authentication.

> **Current implementation note (2026-12-19, updated for T9):** The running pilot exposes anonymous catalogue, health, identity, vendor/store, public discovery, social engagement, contact/inquiry, analytics, and notification operations through the same-origin `/api/v1` gateway. Implemented: `/live`, `/health`, the authentication & identity endpoints in §4.1, the vendor onboarding/profile/dashboard and store management endpoints plus the anonymous public storefront routes in §4.2, the catalogue endpoints in §4.3, the public discovery endpoints in §4.4, the social engagement endpoints in §4.5, the contact/WhatsApp endpoints in §4.6, and the analytics + notification endpoints in §4.10/§4.12 (`POST /events/ingest`, `GET /vendor/analytics/{overview,products,stores}`, `GET /admin/analytics/platform`, `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all`, `GET/PUT /users/me/notification-preferences`). Implemented responses include an `X-Request-Id` response header; a valid caller-supplied value is preserved, otherwise the gateway generates a safe correlation ID. Errors use the envelope `{ "error": { "code", "message", "requestId"? } }`. Planned write, moderation, subscription, AI, and integration routes remain undocumented as implemented until their tasks and decisions are complete.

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
| `X-Time-Zone` | Optional | IANA time zone of the device (e.g. `Africa/Douala`). Picks the bright or dark email tone (DEC-0057); invalid values are ignored |
| `x-simbiz-admin` | Optional | `1` on admin-portal requests, so emails link to the portal |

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

> **Implemented (task T4).** Field names below reflect the shipped contract:
> `display_name`/`locale` on users (the legacy `full_name`/`preferred_language`
> aliases are still accepted on register for compatibility), `PATCH /users/me`
> (not `/auth/me`) for profile updates, and an additional
> `GET /users/:id/public` plus lifecycle endpoints. See
> `backend/src/modules/identity/README.md` for token design and decisions.

#### POST `/api/v1/auth/register` — implemented
Register a new user account. Public, rate-limited (20 req/min/IP).

**Request:**
```json
{
  "email": "user@example.com",
  "phone": "+237600000000",
  "password": "securePassword123",
  "display_name": "John Doe",
  "locale": "en"
}
```

`email` (required, format-validated, case-insensitive unique), `password`
(required, min 10 chars with ≥1 letter and ≥1 digit), `display_name` (required),
`phone`/`locale` (`en`|`fr`) optional. `409 EMAIL_ALREADY_REGISTERED` /
`409 PHONE_ALREADY_REGISTERED` on conflicts; `400 VALIDATION_ERROR` otherwise.

**Response (201):**
```json
{
  "user": {
    "id": "9f1c2a4e-...",
    "email": "user@example.com",
    "phone": "+237600000000",
    "display_name": "John Doe",
    "avatar_media_id": null,
    "status": "active",
    "locale": "en",
    "email_verified": false,
    "phone_verified": false,
    "preferred_currency": "XAF",
    "privacy": {},
    "created_at": "2025-01-15T10:30:00Z",
    "last_login_at": null
  },
  "tokens": {
    "access_token": "eyJ...",
    "refresh_token": "base64url-opaque",
    "token_type": "Bearer",
    "expires_in": 900
  }
}
```

**Response (202, email verification, DEC-0057):** when email verification is on
(`EMAIL_VERIFICATION`, default on whenever email delivery is on), no session is
issued yet. The account is created and a link is emailed:

```json
{
  "status": "verification_required",
  "verification": {
    "id": "uuid",
    "token": "base64url-opaque",
    "number": 42,
    "email": "u***@example.com",
    "email_sent": true,
    "expires_in_seconds": 1800,
    "resend_in_seconds": 60
  }
}
```

The screen shows `number` and keeps `token` (the device token) to watch the check
(see *Email verification* below). The welcome email goes out after the check, or at
once (with the 201 above) when verification is off.

#### Email verification (DEC-0057) — implemented

| Route | Who | Body / header | Answer |
|-------|-----|---------------|--------|
| `GET /api/v1/auth/email-verifications/{id}` | sign-up screen | header `x-verification-token: <token>` | `{ status: "pending" \| "approved" \| "denied" \| "completed" \| "superseded" \| "expired", expires_in_seconds, resend_in_seconds }` |
| `POST …/{id}/resend` | sign-up screen | `{ token }` | `200 { status: "sent", resend_in_seconds }`; `429 TOO_SOON` (with `Retry-After`) within 60 s; `502 EMAIL_NOT_SENT` |
| `POST …/{id}/choices` | emailed link | `{ token }` (link token, `t` in the link) | `{ choices: [n, n, n], email (masked), expires_in_seconds }` |
| `POST …/{id}/confirm` | emailed link | `{ token, number }` | `{ status: "approved" \| "denied", message }`; one pick only |
| `POST …/{id}/complete` | sign-up screen | `{ token }` | `{ user, tokens }` (signed in) and the welcome email; `409 VERIFICATION_PENDING`, `403 VERIFICATION_DENIED` |

On the sign-up screen routes an unknown id or wrong device token gets `404`. On the
link routes a wrong link token, or a check that is finished or expired, gets
`410 VERIFICATION_EXPIRED`.
Both tokens are stored as SHA-256 hashes; a check lasts 30 minutes and a new link
replaces the old one. The emailed link is `{web app}/auth/verify-email?c={id}&t={link token}`.

#### GET `/api/v1/brand/email/{file}` — implemented
`wordmark-light.png` and `wordmark-dark.png`: the SiMBBiZ wordmark used in emails
(public, cached, `Cross-Origin-Resource-Policy: cross-origin`).

#### POST `/api/v1/auth/login` — implemented
Authenticate with `identifier` (email **or** phone) + `password`. Public,
rate-limited. Unknown account and wrong password return the same
`401 INVALID_CREDENTIALS`; 5 consecutive failures lock the credential for
15 minutes (`429 ACCOUNT_LOCKED`); non-active accounts get `403 ACCOUNT_INACTIVE`.

**Request:**
```json
{
  "identifier": "user@example.com",
  "password": "securePassword123"
}
```

**Response (200):** same `{ user, tokens }` shape as register.

**Response (202):** an account created with email verification that has not been
confirmed yet gets the same `verification_required` answer as register, with a new
link (DEC-0057). The sign-in is recorded as blocked (`email_unverified`).

#### POST `/api/v1/auth/refresh` — implemented
Rotate the refresh token (opaque, SHA-256-hashed at rest, 30-day TTL).
Replaying a replaced/revoked token is treated as reuse: the whole session
family is revoked (`401 INVALID_REFRESH_TOKEN`).

**Request:**
```json
{
  "refresh_token": "base64url-opaque"
}
```

**Response (200):** `{ "access_token", "refresh_token", "token_type": "Bearer", "expires_in" }`

#### POST `/api/v1/auth/logout` — implemented
Revoke a refresh session. Idempotent: unknown/revoked tokens still return 200.

**Request:**
```json
{
  "refresh_token": "base64url-opaque"
}
```

#### POST `/api/v1/auth/forgot-password` — implemented
Sends an 8-digit reset code (DEC-0041, DEC-0042, DEC-0051, DEC-0057). Body:
`{ "identifier": "...", "channel": "email" | "sms" | "whatsapp" }`.

- `channel: "whatsapp"`: `identifier` must be a phone number in international
  format; an email or anything else gets `400 VALIDATION_ERROR`. The number is
  matched against the digits of the stored phone, and the code goes to that
  stored number. Nothing is sent when no account, or more than one, matches.
- WhatsApp in reply mode (the default, DEC-0052): `202 { status: "awaiting_message",
  delivery: "reply", request_id, request_token, business_number, prefilled_text,
  whatsapp_url, expires_in_seconds }`, the same for every number. The person sends
  the ready-made message from that number; the webhook replies with the code.
  Watch it with `GET /api/v1/auth/whatsapp-requests/{request_id}` and the header
  `x-request-token: <request_token>`: `{ status: "waiting" | "answered" | "expired" | "replaced", message }`
  (404 for an unknown id or a wrong token; 120 requests per minute).
  `503 CHANNEL_UNAVAILABLE` when the business number is not known.
- `channel: "email"` (the default): `identifier` is the email address. The code
  is emailed through Brevo in the Clarity template, bright or dark by the
  reader's time zone (DEC-0057).
- `channel: "sms"`: like WhatsApp, `identifier` must be a phone number in
  international format, matched by digits; the code is sent by text message
  through Brevo. Off unless `SMS_DELIVERY=brevo` (DEC-0057).
- `503 CHANNEL_UNAVAILABLE` when the channel is switched off platform-wide.
- Otherwise always `200 { status, channel, code_length, expires_in_seconds, message }`,
  the same whether or not an account matches (no account enumeration).

`GET /api/v1/auth/recovery-options` says which channels are on
(`channels: { email, sms, whatsapp }`).
`POST /api/v1/auth/reset-password/verify` with `{ identifier, code }` exchanges a
valid code for a 10-minute `reset_token`; a phone identifier is matched by digits.

#### POST `/api/v1/auth/reset-password` — implemented
Consume a reset token and set a new password (same policy as register).
Bumps the account auth epoch (kills outstanding access tokens) and revokes all
refresh sessions. `400 INVALID_RESET_TOKEN` when invalid/expired/used.

**Request:**
```json
{
  "token": "base64url-opaque",
  "password": "newSecurePassword1"
}
```

#### GET `/api/v1/auth/me` — implemented
Returns the current user public view plus `permissions` (fresh effective grant
list) and vendor summary (`is_vendor`, `vendor_status` — read-only existence
check against the vendors table until the vendor module lands).

#### PATCH `/api/v1/users/me` — implemented
Update own profile. Accepts `display_name`, `locale` (`en`|`fr`),
`preferred_currency` (ISO-4217 uppercase), and `privacy` (jsonb object,
shallow-merged; `public_profile: false` hides the public profile). Returns the
same shape as `GET /auth/me`.

#### POST `/api/v1/users/me/deactivate` — implemented
Sets `status='deactivated'` and revokes all sessions. The account can no longer
log in (`403 ACCOUNT_INACTIVE`) or use existing tokens.

#### POST `/api/v1/users/me/delete-request` — implemented
User-initiated account closure: `status='deleted'` + `deleted_at` (soft delete
per the user state machine; physical purge/anonymization deferred to retention
jobs) and revokes all sessions.

#### GET `/api/v1/users/:id/public` — implemented
Public profile: `id`, `display_name`, `avatar_url`, `locale`, `is_vendor` only.
Returns 404 for unknown, inactive, deleted, or `privacy.public_profile=false`
accounts.

---

### 4.2 Vendor Onboarding & Store Management



> **Implementation note (task T5):** The vendor onboarding, vendor profile, store management, dashboard, and public storefront endpoints below are implemented in `backend/src/modules/vendor/`. The earlier draft shapes (e.g. `business_type`, `registration_number`, address block, `verification.required_documents`, `stores/{id}/analytics`, and vendor-side `stores/{id}/products`) are superseded by the implemented contract; vendor application review endpoints remain planned (Wave K); store approval, suspension and closure are implemented under `/admin/stores` (DEC-0034). See `backend/src/modules/vendor/README.md` for state rules and the `feature.substores` flag.



All `/vendor/*` routes require a Bearer access token. Store management requires the `store.manage` permission (granted via the `vendor` role); setting a store's `visibility` to `published` additionally requires `store.publish`. Store approval, suspension and closure are super-admin actions under `/admin/stores` (`admin.stores_manage`). Onboarding requires `vendor.onboard`; profile read/update requires `vendor.manage`; the dashboard requires `analytics.own_view`.



#### POST `/api/v1/vendor/onboarding`

Submit a vendor onboarding application for the current user (one per account; `409 VENDOR_ALREADY_EXISTS` on repeat). Creates the vendor row and the main store in one transaction and grants the `vendor` role. The vendor account is `active` at once; the main store starts `pending` and needs super-admin approval (`PATCH /admin/stores/{id}`) before it can go public (DEC-0034). The owner receives a `store.pending_approval` notification and every super admin an `admin.store_pending` notification. (`VENDOR_AUTO_ACTIVATE` was removed and is ignored.)



**Request:**

```json

{

  "business_name": "John's Electronics",

  "business_description": "Premium electronics retailer",

  "category_id": "uuid-or-null",

  "contact": {

    "whatsapp_e164": "+237600000000",

    "phone": "+237600000000",

    "email": "business@example.cm",

    "website": "https://example.cm"

  },

  "location": {

    "country": "CM",

    "city": "Douala",

    "area": "Akwa",

    "latitude": 4.0511,

    "longitude": 9.7679

  },

  "consents": { "terms_accepted": true }

}

```



`consents.terms_accepted` must be `true` (`400 CONSENT_REQUIRED` otherwise). `whatsapp_e164` must be strict E.164. `latitude`/`longitude` must be supplied together. The self-declared payload is retained in `vendors.application` for later admin review (verification-evidence policy is Open — ODP-0005).



**Response (201):**

```json

{

  "vendor": {

    "id": "uuid",

    "status": "pending",

    "business_name": "John's Electronics",

    "business_description": "Premium electronics retailer",

    "verification_status": "unverified",

    "certification_status": "none",

    "created_at": "2025-01-15T10:30:00Z",

    "updated_at": "2025-01-15T10:30:00Z"

  },

  "main_store": {

    "id": "uuid",

    "name": "John's Electronics",

    "slug": "john-s-electronics",

    "is_main": true,

    "status": "draft",

    "parent_store_id": null,

    "category_id": "uuid-or-null",

    "whatsapp_e164": "+237600000000",

    "created_at": "2025-01-15T10:30:00Z",

    "updated_at": "2025-01-15T10:30:00Z"

  }

}

```



#### GET `/api/v1/vendor/onboarding/status`

Returns `{ "vendor_id", "status", "verification_status", "certification_status", "submitted_at" }` for the caller's vendor (`404` when none).



#### GET `/api/v1/vendor/me`

Returns the caller's vendor profile plus `stores` (own hierarchy with per-store `published_product_count` and `child_store_count`).



#### PATCH `/api/v1/vendor/me`

Updates `business_name` and/or `business_description`/`description`. Allowed while the vendor is `pending`, `active`, or `rejected` (rejected vendors may resubmit); `403 VENDOR_SUSPENDED` when suspended.



#### GET `/api/v1/vendor/dashboard`

Returns `{ "vendor", "stores", "totals" }` where `totals` aggregates store counts and published product counts (products land in a later task; counts are live queries and return `0` until then).



#### POST `/api/v1/vendor/stores`

Creates a store for the caller's vendor. Without `parent_id` it creates the **main** store (`409 MAIN_STORE_EXISTS` if one already exists). With `parent_id` it creates a **sub-store**, which requires the `feature.substores` platform flag (`403 FEATURE_DISABLED` while disabled — pilot gate TODO-0005). New stores are always `draft`.



**Request:**

```json

{

  "name": "Phone Accessories",

  "description": "Cases, chargers, screen protectors",

  "category_id": "uuid-or-null",

  "slug": "optional-custom-slug",

  "parent_id": "uuid-of-own-store-or-null",

  "whatsapp_e164": "+237600000000",

  "phone": "...", "email": "...", "website": "https://...",

  "country": "CM", "city": "Douala", "area": "Akwa",

  "latitude": 4.0511, "longitude": 9.7679,

  "logo_media_id": "uuid-or-null", "banner_media_id": "uuid-or-null",

  "opening_hours": "Mon-Sat 08:00-18:00"

}

```



`slug` is optional: auto-generated from `name` with a numeric uniqueness suffix; custom slugs must match `^[a-z0-9]+(-[a-z0-9]+)*$` (2–80 chars) and be unique among live stores (`409 SLUG_TAKEN`). `parent_id` must reference a non-deleted store owned by the same vendor (`404` otherwise).



#### GET `/api/v1/vendor/stores`

Lists the caller's stores (main first, then by creation) as `{ "items": [...] }` with profile fields plus `published_product_count` and `child_store_count`.



#### GET `/api/v1/vendor/stores/{store_id}`

Returns one owned store. Foreign or missing stores return `404` (existence is not leaked across vendors).



#### PATCH `/api/v1/vendor/stores/{store_id}`

Updates profile fields (`name`, `description`, `category_id`, `slug`, contact fields, location, `logo_media_id`, `banner_media_id`, `opening_hours`) and `visibility`; `null` clears nullable fields. Store create/update/delete additionally requires the vendor to be `pending` or `active` (`403 VENDOR_NOT_ELIGIBLE` for `rejected`/`suspended`).

**Store state (DEC-0034).** A store has two separate fields:

- `status` — set only by a super admin: `pending` (awaiting approval) → `active` (approved) → `suspended` (until a set time) or `closed`. Sending `status` here returns `403 STORE_STATUS_ADMIN_ONLY`.
- `visibility` — set by the vendor: `published` (shown to the public) or `draft` (hidden). It can change only while `status` is `active` (`409 STORE_NOT_ACTIVE`); publishing also needs the `store.publish` permission. Changes are audited (`store.visibility_changed`); publishing sends a `store.live` notification.

A store is public (`is_public: true`) only when `status='active'` **and** `visibility='published'`. Store responses include `status`, `visibility`, `is_public`, `suspended_at`, `suspended_until`, `closed_at` and `status_reason`. Publishing products or posts needs an `active` store (`409 STORE_NOT_ACTIVE`); a pending store can still be edited and stocked with draft products.



#### DELETE `/api/v1/vendor/stores/{store_id}`

Permanently removes a store for its owner. Body: `{ "confirm_name": "<exact store name>" }` — missing returns `400 CONFIRMATION_REQUIRED`, a different value `400 CONFIRMATION_MISMATCH` (surrounding spaces ignored, case-sensitive). Blocked with `409 STORE_HAS_CHILDREN` while live sub-stores exist (no silent reparenting). In one transaction the store's products are soft-deleted and the store gets `deleted_at` and `visibility='draft'`; its slug and name are freed, and the one-main-per-vendor constraint frees too. Response: `{ "id", "deleted": true, "products_removed" }`. The web app shows a dialog listing the consequences and asks the owner to type the store name. Two-factor confirmation is planned (Open, DEC-0034).



#### GET `/api/v1/admin/stores` (super admin)

Requires `admin.stores_manage` (granted to `super_admin` only, migration 0020). Lists every non-deleted store with its vendor and owner, pending stores first. Query: `status` (`pending|active|suspended|closed`), `visibility` (`draft|published`), `q` (name, slug, business name or owner email), `page` (default 1), `limit` (1–100, default 20). Response: `{ "items": [...], "total", "page", "limit", "total_pages", "has_next" }`; each item is the store projection plus `vendor { id, status, business_name }`, `owner { id, display_name, email }`, `published_product_count` and `child_store_count`.

#### GET `/api/v1/admin/stores/{store_id}` (super admin)

One store in the same shape; `404` when missing or deleted.

#### PATCH `/api/v1/admin/stores/{store_id}` (super admin)

Changes a store's `status`. Body: `{ "status": "active|suspended|closed", "reason"?: string (≤ 500), "duration_days"?: 1–365, "suspended_until"?: ISO time }`. Allowed moves: `pending→{active,closed}`, `active→{suspended,closed}`, `suspended→{active,suspended (new end time),closed}`, `closed→active` (`409 INVALID_STATUS_TRANSITION` otherwise, including setting the current status again). Suspending needs exactly one of `duration_days` or a future `suspended_until` within 365 days (`400 VALIDATION_ERROR`); other statuses refuse both. Closing never deletes the store. Each change is audited (`store.status_changed`, `by: 'admin'`) and the owner is notified (`store.approved`, `store.suspended`, `store.closed`). Expired suspensions return to `active` within a minute (background job, also checked on vendor and admin reads), audited as `store.suspension_lifted` with a `store.reactivated` notification.



#### POST `/api/v1/admin/stores/delete` (super admin)

Deletes several stores at once (DEC-0054). Body: `{ "ids": [uuid, …] (1–100), "reason": string (5–500) }`. Or, to delete every item the list shows on all pages (DEC-0060): `{ "all": true, "filters": { status, visibility, q }, "expected": number, "reason": string }`. `expected` is the count the screen showed; the server finds the items with the list's own query and applies the same checks. `409 SELECTION_CHANGED` (nothing deleted) when more items match than `expected`; `400 TOO_MANY` above 5,000; `400 VALIDATION_ERROR` for `ids` and `all` together or a bad filter value. Soft delete (DEC-0014), like an owner deleting their own store: each store and its products leave every public surface. A store with live sub-stores is skipped unless its sub-stores are in the same request; they are removed first. Answer `200 { deleted: [id], skipped: [{ id, reason }], products_removed }`. Each deletion is audited (`store.deleted`, `by: 'admin'`, with the reason), and the owner gets a `store.deleted` notification with the reason. `400 VALIDATION_ERROR` for a bad list or reason. Rate limited to 30 a minute.

#### GET `/api/v1/stores/{slug}` (public, anonymous)

Public storefront projection, visible only when `store.status='active'`, `store.visibility='published'` **and** the owning vendor is `active`; otherwise `404`. Sub-stores additionally require `feature.substores` enabled. Returns name, slug, description, `is_main`, category (`id`, `slug`, `names`), location, branding URLs, WhatsApp contact, vendor business name, and `published_product_count`.



#### GET `/api/v1/stores/{slug}/products` (public, anonymous)

Same visibility gate as the store endpoint. **Implemented (task T7)** in the discovery module — see §4.4 for the full filter/sort/pagination contract; returns the public product projection, never draft/pending/hidden products.



#### GET `/api/v1/vendor/stores/{store_id}/analytics`

Superseded by the T9 analytics endpoints — per-store metrics are in `GET /api/v1/vendor/analytics/stores` (§4.12).



---



### 4.3 Product Catalogue

> **Implementation note (task T6):** The vendor-facing catalogue write API and public taxonomy reads are implemented in `backend/src/modules/catalogue/` (physical goods only; no checkout/orders/inventory). Implemented paths differ from the earlier draft shapes below: product writes live under `/api/v1/vendor/stores/{storeId}/products` and `/api/v1/vendor/products/{id}` (not `/api/v1/stores/{store_id}/products`); fields use `name`, `description`, `price_minor_units`, `currency`, `category_id`, `attributes`, `availability`; statuses are `draft|pending_review|published|rejected|archived|removed|suspended`. The draft request/response examples in this section are retained as design intent, not the implemented contract. See `backend/src/modules/catalogue/README.md` for the authoritative endpoint list, state machine, and attribute rules. Public product discovery/search/detail are implemented (task T7) in `backend/src/modules/discovery/` — see §4.4 for the authoritative contract; media upload remains planned (Wave G/T10) — `PUT /vendor/products/{id}/media` links already-approved `media_assets` only.

> **Product names and slugs (DEC-0033):** `POST /api/v1/vendor/stores/{storeId}/products` and `PATCH /api/v1/vendor/products/{id}` return `409 DUPLICATE_PRODUCT` when the store already has a non-deleted product with the same name (case-insensitive, surrounding spaces ignored). Other stores may use the name. Generated slugs try the name, then `-2` … `-50`, then a random suffix, so `SLUG_EXHAUSTED` no longer occurs for products.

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

The implemented `GET /api/v1/categories/{slug}` endpoint (task T6) exposes active category metadata, its attribute definitions (with an `is_filterable` subset for future public filtering), active children, and i18n names; `GET /api/v1/categories` returns the active product-eligible tree and `GET /api/v1/categories/{slug}/attributes` returns the definition list. Admin category/attribute writes exist under `/api/v1/admin/categories` guarded by `admin.catalogue_manage`; the full admin portal remains Wave K.

#### POST `/api/v1/admin/categories/delete` (`admin.catalogue_manage`)
Deletes several categories at once (DEC-0055). Body: `{ "ids": [uuid, …] (1–100), "reason": string (5–500) }`, or `{ "all": true, "expected": number, "reason": string }` for every category (DEC-0060; `409 SELECTION_CHANGED` when more categories exist than `expected`). Categories have no soft delete, so a deleted category is erased with its attribute definitions and discovery metrics. Skipped, with the reason: ids that no longer exist; a category still used by live products or stores ("N products and M stores still use it. Move them to another category first."); a parent whose subcategories are not all being deleted. Deepest categories are erased first. Answer `200 { deleted: [id], skipped: [{ id, reason }] }`. Audited as `admin.category_deleted` with the slug, names and reason. Rate limited to 30 a minute.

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

> **Implementation note (task T7):** The anonymous public read surface is implemented in `backend/src/modules/discovery/` — authoritative contract in that module's README. Implemented: `GET /products` (browse), `GET /products/{slugOrId}` (detail by slug or UUID), `GET /search` (subset below), `GET /stores/{slug}/products`, and `GET /collections/{new,trending}`. All are anonymous; only `published` products of `active` stores + `active` vendors in active physical-goods categories are ever returned (non-public resolves to 404/empty). Responses use `{items,total,page,limit,total_pages,has_next}`; search is PostgreSQL FTS + pg_trgm (ODP-0010 proposal, pending decision) and rate-limited 30 req/min/IP; query text is never logged or stored. `trending` collection and `popular_placeholder` sort are honest placeholders aliasing recency until engagement signals exist (TODO-0051); `rating` is `{average:null,review_count:0}` until reviews (T8); `sponsored:false` flags reserve Wave N ad slots. The feed endpoints, facets, suggestions, trending-searches, and the richer draft shapes below remain planned.

#### GET `/api/v1/products` (implemented, anonymous)
Public product browse. Only `published` products of `active` stores + `active` vendors in active physical-goods (non-services) categories.

**Query params:** `category` (slug), `include_subcategories=true`, `store` (slug), `min_price`/`max_price` (minor units), `currency` (ISO 4217; default `platform.default_currency` = XAF), `availability` (`available|out_of_stock|temporarily_unavailable|discontinued|made_to_order`), `q` (≤200 chars; FTS+trigram, relevance-then-recency ordering), `sort` (`newest` default | `price_asc` | `price_desc` | `popular_placeholder`), `attr[<key>]=<value>` (repeatable attribute-equality filters — keys must be `is_filterable` definitions, scoped to the category's effective schema when `category` is given; values validated for enum/boolean/numeric types; max 10 keys, 20 values/key), `page`, `limit` (max 50).

**Response (200):** `{items,total,page,limit,total_pages,has_next}` where items are the public projection: `id, slug, name, description_excerpt, price{amount_minor,currency}, currency, availability, image_url, category{slug,names}, store{slug,name,logo_url}, rating{average:null,review_count:0}, sponsored:false, share_url:"/product/{slug}", published_at, created_at`. Unresolvable category/store slugs return an empty page.

#### GET `/api/v1/products/{slug-or-id}` (implemented, anonymous)
Full public detail by slug or UUID; 404 for anything not publicly visible. Adds `description`, `attributes` (rendered against effective category attribute definitions — inherited defs, enum `value_label`), `variants` (public fields), all `approved` `media` (primary first), `freshness{published_at,updated_at}`, `store` summary (`slug,name,logo_url,whatsapp_e164,location,share_url`), `rating` placeholder, `share_url`.

#### GET `/api/v1/stores/{slug}/products` (implemented, anonymous)
Same filters as `/products` minus `store`; same visibility gate as `GET /stores/{slug}` (sub-stores require `feature.substores`).

#### GET `/api/v1/search` (implemented subset, anonymous)
`q` (required) + `type=products|stores|all` (default `all`) + `page`/`limit`. `type=products|stores` returns the standard envelope; `type=all` returns `{products:{...}, stores:{...}}`. Rate-limited 30 req/min/IP; query text never stored.

#### GET `/api/v1/collections/{kind}` (implemented, anonymous)
`kind` = `new` (`published_at` desc) or `trending` (placeholder — same ordering until engagement signals exist, TODO-0051). Returns `{collection, rule, sponsored_slots_reserved, items[]}` with `sponsored:false` per item; `limit` max 50, default 12.

#### GET `/api/v1/link-preview?path=…` (implemented, anonymous, DEC-0059)
What a shared link shows in WhatsApp and other apps. `path` is `/product/{slug}` or
`/store/{slug}`. Answers `{ kind: "product" | "store", path, title, description,
image: { url, width, height, alt } | null }`. Public items only (same rules as the
public pages); anything else, including other paths, is `404 NOT_FOUND`. A product
uses its main image, else the store cover, else the store logo; a store uses its
cover, else its logo. Cloudinary images come cut to 1200 × 630 (logos 600 × 600)
JPEG; `image: null` means the web server uses the SiMBBiZ card.
`Cache-Control: public, max-age=300`; 240 requests a minute. Read by the web server,
which writes the Open Graph tags into `/product/…` and `/store/…` pages.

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

> **Implementation status (task T8, backend slice):** The `social` module
> (`backend/src/modules/social/`) implements follows, likes, saves,
> product comments, product/store reviews, and public engagement summaries.
> Reads of comments/reviews/engagement are anonymous; all mutations require
> auth + permission keys (`social.engage`, `review.create`,
> `moderation.review`) and are rate-limited. Deviations from the design
> stubs below: likes/saves use `POST/PUT` + `DELETE` on the collection
> (`/likes`, `/saves`) with a JSON body rather than per-product paths;
> comments exist for products only (the `post` target is schema-reserved
> but unsupported — 400 `TARGET_UNSUPPORTED`); reviews carry **no**
> `is_verified_purchase`/`media_ids` fields (no approved verification
> method — SRS reviews guidance); review edits use
> `PUT /products|stores/{id}/reviews/{review_id}`; aggregates expose
> `review_count` + `review_average` + `rating_visible` and hide the
> average until `social.min_reviews_for_rating` (platform_config, default
> 3) visible reviews exist (FR-SOC-009). `helpful`/`report` review
> endpoints and user-facing review reports remain unimplemented (Wave K).

#### PUT `/api/v1/stores/{store_id}/follow` — implemented
Follow a publicly visible store (auth + `social.engage`, rate-limited).
Idempotent: re-follow returns 200. Notifies the vendor owner
(`store.followed`, deduped per day). The store's owner cannot follow it:
`403 FOLLOW_NOT_ALLOWED` (FR-0179, data-integrity §3.6); the web app does not
show Follow, Chat on WhatsApp, Save, Report or Write a review to the owner.

#### DELETE `/api/v1/stores/{store_id}/follow` — implemented
Unfollow (soft-delete). 404 when no active follow exists.

#### GET `/api/v1/users/me/following` — implemented
List followed stores (auth; `page`, `limit` ≤ 100).

#### POST `/api/v1/likes` — implemented
Body `{ "target_type": "product", "target_id": "<uuid>" }` → 201
`{ liked, target_type, target_id, like_count }`; duplicate → 200.
`target_type: "post"` → 400 `TARGET_UNSUPPORTED` (no post entity yet).
Target must be a publicly visible product (else 404).

#### DELETE `/api/v1/likes` — implemented
Same body; soft-deletes the like → `{ liked: false }`.

#### PUT `/api/v1/saves` — implemented
Body `{ "target_type": "product", "target_id": "<uuid>", "folder": "optional" }`
→ 201 `{ saved, target_type, target_id, folder }`; private to the owner.

#### DELETE `/api/v1/saves` — implemented
Same body (no folder needed) → `{ saved: false }`.

#### GET `/api/v1/users/me/saved` — implemented
Private saved list (auth; `page`, `limit`) with product/store summary
when the target is a product.

#### GET `/api/v1/products/{product_id}/comments` — implemented (anonymous)
Visible, non-deleted **top-level** comments only (`page`, `limit`), newest
first. Each comment carries `parent_id` (always `null` here) and
`reply_count` (visible replies). Replies are read per thread (below).
`GET /api/v1/posts/{post_id}/comments` follows the same rule (oldest first).

#### POST `/api/v1/products/{product_id}/comments` — implemented
Body `{ "body": "..." }` (≤ 2000 chars) → 201 comment with
`status: "visible"` (pilot default; reports/moderation hide later).
Notifies the vendor owner (`product.comment_created`, deduped per day).

#### PATCH `/api/v1/comments/{comment_id}` — implemented
Author may edit `body`; holders of `moderation.review` may additionally
set `status` ∈ `visible|hidden|removed`. Foreign users → 404.

#### DELETE `/api/v1/comments/{comment_id}` — implemented
Author or moderator → soft delete → `{ deleted: true }`. Deleting a
top-level comment also soft-deletes its replies.

#### GET `/api/v1/comments/{comment_id}/replies` — implemented (anonymous)
Comment replies (FR-0172, migration 0018). Returns the visible replies of
the thread that `comment_id` belongs to, oldest first (`page`, `limit`), as
`{ items, pagination }`, with the comment shape above and `parent_id` set
to the top-level comment. 404 when the comment, its top-level comment or
its product/post is not public.

#### POST `/api/v1/comments/{comment_id}/replies` — implemented
Body `{ "body": "..." }` (≤ 2000 chars; auth + `social.engage`,
rate-limited) → 201 comment. Works for product and post comments. Threads
are one level deep: replying to a reply attaches to the same top-level
comment. Notifies the top-level comment's author and the author of the
comment being answered (`comment.reply_created`, deduped per replier and
thread per day; never the replier), and the store's vendor owner as for a
new comment.

#### GET `/api/v1/products/{product_id}/reviews` — implemented (anonymous)
`{ items, aggregate, pagination }`. `aggregate` =
`{ review_count, review_average, rating_visible }` over `visible`
reviews; `review_average` is `null` and `rating_visible` false until the
count reaches `social.min_reviews_for_rating` (default 3). Query
`min_rating` (1–5), `page`, `limit`.

#### POST `/api/v1/products/{product_id}/reviews` — implemented
Body `{ "rating": 1-5, "title"?, "body"? }` (`content` accepted as body
alias). One active review per user/product — duplicate → 409
`REVIEW_EXISTS`. Vendors cannot review their own products → 403
`REVIEW_NOT_ALLOWED` (BR-0017). Notifies the vendor owner
(`product.review_created`).

#### PUT `/api/v1/products/{product_id}/reviews/{review_id}` — implemented
Author-only full edit (`rating` required; `edited_at` set). Removed
reviews → 409 `REVIEW_REMOVED`.

#### DELETE `/api/v1/products/{product_id}/reviews/{review_id}` — implemented
Author-only soft delete.

#### GET `/api/v1/stores/{store_id}/reviews` — implemented (anonymous)
Same shape as product reviews, over `store_reviews` (FR-SOC-007: the two
review tables are fully separate).

#### POST `/api/v1/stores/{store_id}/reviews` — implemented
Same rules as product reviews against the store (BR-0017 self-review
block). Notifies `store.review_created`.

#### PUT|DELETE `/api/v1/stores/{store_id}/reviews/{review_id}` — implemented
Author-only edit/delete, mirroring the product routes.

#### GET `/api/v1/products/{product_id}/engagement` — implemented (anonymous)
`{ kind, id, like_count, save_count, comment_count, review_count,
review_average, rating_visible }` (`follower_count` is 0 — follows are
store-scoped). 404 for non-public products.

#### GET `/api/v1/stores/{store_id}/engagement` — implemented (anonymous)
`{ kind, id, follower_count, review_count, review_average,
rating_visible, like_count: 0, save_count: 0, comment_count: 0 }`.

#### POST `/api/v1/reviews/{review_id}/helpful` — not implemented
Deferred (no schema support; engagement signals TODO).

#### POST `/api/v1/reports` — implemented (authenticated)

Creates an `open` report intake record for social content. Request body:
`{target_type, target_id, reason, details?}`, where `target_type` is one of
`comment`, `product_review`, or `store_review`; `target_id` is a UUID;
`reason` is required (trimmed, 1–500 characters); and optional `details` is
trimmed to 2,000 characters. The target must be non-deleted and must not be
authored by the reporter. Invalid input returns 400, an unknown/deleted target
returns 404, and anonymous callers receive 401. Returns 201:
`{id,target_type,target_id,status:"open"}`. Limited to 10 requests/minute/IP.

The intake is append-only audited. It does not assign, action, hide, or resolve
content: the moderation-case queue and resolution workflow are Wave K scope.
Product reporting remains `POST /products/{id}/report` (catalogue).

---

### 4.6 WhatsApp Contact & Inquiries

> **Implementation status (task T8, backend slice):** The `contact`
> module (`backend/src/modules/contact/`) implements store-level contact
> config, anonymous-capable click-to-chat tracking, vendor-recorded
> inquiries, and own-store contact analytics. **A WhatsApp click is an
> analytics event only** — it never creates an inquiry, never implies a
> conversation, and is never evidence of a sale or verified purchase
> (DEC-0005). There is no WhatsApp Business API integration in the pilot;
> the server returns a `wa.me` URL the client opens itself. The design
> stubs below (`/inquire`, customer inquiry views, `reply`, sale amounts)
> are NOT implemented — see the implemented routes that follow.

#### PUT `/api/v1/vendor/contact` — implemented
Store-level contact config (auth + `store.manage`, ownership enforced —
foreign stores → 404). Body `{ "store_id": "<uuid>", "whatsapp_e164":
"+237...", "phone"?, "email"?, "website"? }`; `null`/"" clears a field,
absent keys are untouched. `whatsapp_e164` must match strict E.164.
Audited as `vendor.contact_updated`.

#### POST `/api/v1/contact/click` — implemented
Body `{ "target_type": "product"|"store", "target_id": "<uuid>",
"anonymous_session_id"?, "client_event_id"? }` → 201
`{ click_id, deduplicated, contact_url, store }`.

- Auth optional: authenticated callers are recorded by `user_id`;
  anonymous callers MUST supply `anonymous_session_id` (else 400
  `ANONYMOUS_SESSION_REQUIRED`).
- Target must be publicly visible (else 404); the store must have
  `whatsapp_e164` configured (else 409 `CONTACT_NOT_CONFIGURED`).
- `contact_url` = `https://wa.me/<digits>?text=<urlencoded context>` —
  the client opens it; the platform never sees the conversation.
- `client_event_id` is an optional dedupe key (`evt:<id>` unique);
  retries return 200 with `deduplicated: true`.
- Rate-limited (30 req/min/IP). **No inquiry is created.**

#### GET `/api/v1/vendor/inquiries` — implemented
Vendor's own inquiries (auth + `store.manage`). Query `store_id`
(must be owned, else 404), `status` ∈ `new|in_discussion|confirmed_sale|
not_sold|unknown`, `page`, `limit`. Items include store/product names,
`customer_user_id`, `source_contact_click_id`, `notes`, timestamps.

#### POST `/api/v1/vendor/inquiries` — implemented
Vendor manually records an inquiry (auth + `store.manage`, ownership
enforced). Body `{ "store_id", "product_id"?, "customer_user_id"?,
"source_contact_click_id"?, "notes"? }`; always created with
`status: "new"`. Referenced product/click must belong to the store.
Audited as `inquiry.created`.

#### PATCH `/api/v1/vendor/inquiries/{inquiry_id}` — implemented
Update `status` and/or `notes` (auth + `store.manage`; foreign → 404).
Status transitions: `new → in_discussion|unknown`,
`in_discussion → confirmed_sale|not_sold|unknown`,
`unknown → in_discussion`; `confirmed_sale`/`not_sold` are terminal.
Illegal transitions → 409 `INVALID_STATUS_TRANSITION`. `confirmed_sale`
is a vendor-attested label — not platform-verified. Audited.

#### GET `/api/v1/vendor/analytics/contact` — implemented
Own-store aggregates (auth + `analytics.own_view`), optional `store_id`
filter: `clicks_total`, `clicks_last_30d`, `inquiries_total`, and
`inquiries_by_status` per store. Feeds the T9 vendor dashboard.

#### POST `/api/v1/products/{product_id}/inquire` — not implemented
Superseded by `POST /contact/click` (click-to-chat is tracking + URL
handoff, not inquiry creation — DEC-0005).

#### POST `/api/v1/stores/{store_id}/inquire` — not implemented
Same as above; store-level clicks use `target_type: "store"`.

#### GET `/api/v1/users/me/inquiries` — not implemented
Customer inquiry views are deferred (inquiries are vendor-side records
in the pilot; there is no customer inbox).

#### PATCH `/api/v1/vendor/inquiries/{inquiry_id}` (design fields) — partial
The design's `resolution_note`/`sale_amount_cents`/`sale_confirmed`
fields are not implemented: `notes` covers vendor remarks, and sale
attribution stays a status label only (no amounts — no checkout, DEC-0002).

#### POST `/api/v1/vendor/inquiries/{inquiry_id}/reply` — not implemented
Requires WhatsApp Business API (out of pilot scope); vendors reply
inside WhatsApp directly.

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

> **Implementation note (task T10):** the media upload backend is implemented
> in `backend/src/modules/media/` using **Cloudinary signed uploads** (DEC-0016;
> no SDK, `node:crypto` SHA-1 signatures; credentials env-only, never sent to
> clients). The draft S3/presigned shapes below are retained as design intent.
> Implemented contract: `POST /media/upload-url` (auth, `rights_confirmed:true`
> required, images only, `bytes` ≤ `MEDIA_MAX_UPLOAD_BYTES`), client uploads
> directly to Cloudinary, `POST /media/confirm` registers a `pending`
> `media_assets` row, `GET /media/mine`, `GET /media/:id` (approved only,
> public), `DELETE /media/:id` (owner soft-delete), and the moderation queue
> `GET /admin/media` + `PATCH /admin/media/:id` guarded by `media.moderate`.
> `GET /admin/media` takes `status`, `limit` and `offset` and answers `{ items, total }`
> (DEC-0055). `POST /admin/media/delete` (`media.moderate`) takes `{ ids (1–100),
> reason (5–500) }`, soft-deletes each file like an owner deletion, removes it from
> Cloudinary on a best-effort basis after answering (4 at a time), and answers `{ deleted, skipped: [{ id, reason }] }`;
> it also takes `{ all: true, filters: { status }, expected, reason }` to delete every file
> in a status tab across all pages (DEC-0060; same 409 and 5,000 rules as the user delete);
> audited as `media.deleted` with `by: 'admin'` and the reason; 30 a minute.
> When `CLOUDINARY_*` credentials are absent a labelled non-production **mock
> provider** is used (`provider='mock'`, fabricated metadata, no binaries).
> See `docs/03-interfaces/media-content.md` §11 and
> `backend/src/modules/media/README.md` for details. Video is deferred.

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

> **Implementation note (task T9):** in-app notification read APIs and
> preferences are implemented in `backend/src/modules/analytics/`. The paths
> below reflect the implemented contract; the earlier draft paths
> (`GET /users/me/notifications`, `PATCH /notifications/{id}/read`,
> `PATCH /users/me/notification-preferences`) are superseded. Push channels
> remain planned.

#### GET `/api/v1/notifications` — implemented
List own notifications (paginated, newest first). Auth required.

**Response `200`:**
```json
{
  "items": [{ "id": "uuid", "type": "store.followed", "title": {"en":"...","fr":"..."}, "body": {}, "link": "/stores/slug", "read_at": null, "created_at": "..." }],
  "unread_count": 3,
  "pagination": { "page": 1, "limit": 20, "total": 12, "has_next": false }
}
```

#### POST `/api/v1/notifications/{notification_id}/read` — implemented
Mark one own notification read (idempotent). Foreign/missing ids → `404`.

#### POST `/api/v1/notifications/read-all` — implemented
Mark all own notifications read. **Response `200`:** `{ "read": true, "updated": 5 }`.

#### GET `/api/v1/users/me/notification-preferences` — implemented
**Response `200`:** `{ "preferences": { "in_app": true, "disabled_types": [] } }`

#### PUT `/api/v1/users/me/notification-preferences` — implemented
Replace preferences. Body is the preferences object (a `{ "preferences": {...} }` wrapper is also accepted):
```json
{ "in_app": true, "disabled_types": ["store.followed"] }
```
Unknown keys, non-boolean `in_app`, or non-array `disabled_types` → `400`.
`in_app: false` mutes all in-app notifications; `disabled_types` mutes listed
notification `type` values at production time (enforced by producers).

#### POST `/api/v1/push/subscribe`
Subscribe to push notifications (Web Push API). **Planned — not implemented.**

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

#### POST `/api/v1/admin/users/delete` (admin portal, `users.manage`)
Deletes several accounts at once (DEC-0054). Body: `{ "ids": [uuid, …] (1–100), "reason": string (5–500) }`. Or, to delete every item the list shows on all pages (DEC-0060): `{ "all": true, "filters": { q, status, role, scope }, "expected": number, "reason": string }`. `expected` is the count the screen showed; the server finds the items with the list's own query and applies the same checks. `409 SELECTION_CHANGED` (nothing deleted) when more items match than `expected`; `400 TOO_MANY` above 5,000; `400 VALIDATION_ERROR` for `ids` and `all` together or a bad filter value. `scope: "staff"` limits the match to staff accounts (the Staff page). Skipped, with the reason: your own account, Super Admin accounts, other admins unless the caller holds `staff.manage`, and ids that no longer exist. The rest are soft-deleted (DEC-0014): they can no longer sign in, tokens stop working, the email and phone become free, and their posts, comments, likes, saves, follows and reviews are removed. A vendor's profile, stores, products and store posts go too. Answer `200 { deleted: [id], skipped: [{ id, reason }], stores_removed, products_removed }`. Audited as `user.deleted_by_admin` with the reason. Rate limited to 30 a minute.

#### POST `/api/v1/admin/reports/delete` (admin portal, `moderation.review`)
Deletes several reports at once (DEC-0061). Body: `{ "ids": [uuid, …] (1–100), "reason": string (5–500) }`, or every report the list shows: `{ "all": true, "filters": { status, target_type }, "expected": number, "reason": string }` (DEC-0060; `409 SELECTION_CHANGED` when more reports match than `expected`, `400 TOO_MANY` above 5,000, `400 VALIDATION_ERROR` for an unknown status or content type). A soft delete: the report leaves `GET /admin/reports`, its status counts, `reports_on_target` and the open-reports queue count, and keeps `deleted_at`, `deleted_by` and `delete_reason`. The reported content is not changed. A moderation case still open for the report is closed with the reason in its notes. A deleted report answers 404 to `PATCH /admin/reports/{id}`. Skipped: ids that do not exist or were already deleted. Answer `200 { deleted: [id], skipped: [{ id, reason }] }`. Audited as `report.deleted` with the reason. Rate limited to 30 a minute.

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

> **Implementation note (task T9):** event ingestion, vendor analytics, and
> admin aggregate analytics are implemented in
> `backend/src/modules/analytics/`; the event contract is documented in
> `docs/03-interfaces/events.md` §1.3. Remaining planned endpoints below stay
> unimplemented.

#### POST `/api/v1/events/ingest` — implemented
Public event intake (rate-limited 120/min, optional Bearer auth). Accepts the
SRS §13.1 envelope; see `docs/03-interfaces/events.md` §1.3 for fields,
registry, PII rejection (`400 PII_PROPERTY_REJECTED`), and tenant resolution.
**Response `202`:** `{ "accepted": true, "event_id": "uuid" }`.

#### GET `/api/v1/vendor/analytics/overview` — implemented
Auth + `analytics.own_view`. Tenant-scoped headline metrics for the caller's
vendor stores. Optional `?days=N` (1–365, default 30) windows event/click
metrics; inquiry/follower/review totals are current-state. Metric definitions:
`backend/src/modules/analytics/README.md` and
`docs/04-capabilities/analytics-intelligence.md`.

#### GET `/api/v1/vendor/analytics/products` — implemented
Per-product breakdown (views, contact clicks, inquiries, confirmed sales,
review count/average) for products in the caller's stores.

#### GET `/api/v1/vendor/analytics/stores` — implemented
Per-store breakdown (product/store views, clicks, inquiries, followers,
reviews) for the caller's stores.

#### GET `/api/v1/vendor/analytics/insights` — implemented
Auth + `analytics.own_view`. Data for the Studio insights dashboard (FR-0180).
Query: `days` (1–180, default 30) and optional `store_id` (one owned store;
`404` for any other id, all owned stores when omitted). Days are UTC days;
the window ends today and the comparison window is the same length just
before it. Response:
`{ window_days, store_id, window_start, generated_at, series[], totals, previous, followers { total, at_window_start }, funnel { views, contact_clicks, inquiries, confirmed_sales }, inquiries_by_status, ratings { count, average, distribution }, catalogue { total, published, draft, pending_review, other, available, with_three_images, with_long_description, with_variants } }`.
`series` has one zero-filled row per day with `store_views`, `product_views`,
`contact_clicks`, `likes`, `saves`, `comments`, `reviews`, `inquiries`,
`new_followers`, `lost_followers` and `followers` (active at day end).
Funnel inquiries and confirmed sales count inquiries created in the window;
confirmed sales are vendor-attested (DEC-0005). Catalogue health follows the
Vendor Performance Dashboard metrics (photos ≥ 3, description ≥ 100 characters,
variants).

#### GET `/api/v1/vendor/analytics/traffic`
Traffic sources (for example followers who arrived through a WhatsApp store
link). **Planned — not implemented.** The Studio "How people found you" card
shows clearly labelled sample data until this exists (FR-0181).

#### GET `/api/v1/vendor/analytics/audience`
Audience demographics. **Planned — not implemented.**

#### GET `/api/v1/vendor/analytics/inquiries`
Inquiry conversion funnel. **Planned — not implemented** (inquiry status
counts are already in `overview`/`stores`).

#### GET `/api/v1/vendor/analytics/export`
Export analytics data (CSV/JSON). **Planned — not implemented.**

#### GET `/api/v1/admin/analytics/platform` — implemented
Auth + `admin.analytics_view` (migration 0013). **Aggregates only**: entity
totals, daily event counts by `event_name`, top categories by published
product count, no-result search trend (`daily_discovery_metrics`), moderation
queue depth. Optional `?days=N` (1–365, default 30). No raw event rows or
per-user data.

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
| Auth (login, register, refresh, logout, forgot/reset password) | 20 | 1 min (implemented, in-memory per-IP buckets; `Retry-After` on 429) | `Retry-After` |
| Public read (search, products, feeds) | 100 | 1 min | Same |
| Authenticated write (create product, review) | 30 | 1 min | Same |
| AI generation | 10 | 1 hour | Same |
| Media upload URL + confirm (implemented T10: 30/min per authenticated user, in-memory) | 30 | 1 min | Same |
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
