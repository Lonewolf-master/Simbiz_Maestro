# Analytics Module (T9 / Wave J)

Event ingestion, vendor-scoped analytics, admin aggregate reporting, in-app
notification read APIs, and retention/anonymization jobs — SRS §13, DEC-0011,
DEC-0018.

## Endpoints

| Route | Guard | Purpose |
|-------|-------|---------|
| `POST /api/v1/events/ingest` | public, rate-limited (120/min), optional auth | Versioned event intake (SRS §13.1 envelope) |
| `GET /api/v1/vendor/analytics/overview?days=N` | `analytics.own_view` | Tenant-scoped headline metrics |
| `GET /api/v1/vendor/analytics/products?days=N` | `analytics.own_view` | Per-product breakdown |
| `GET /api/v1/vendor/analytics/stores?days=N` | `analytics.own_view` | Per-store breakdown |
| `GET /api/v1/vendor/analytics/insights?days=N&store_id=` | `analytics.own_view` | Studio dashboard: zero-filled daily series, this vs previous window, funnel, ratings distribution, catalogue health (`days` ≤ 180; `store_id` must be owned, else 404) |
| `GET /api/v1/admin/analytics/platform?days=N` | `admin.analytics_view` | Aggregate-only platform reporting |
| `GET /api/v1/notifications` | auth | Own notifications, paginated + `unread_count` |
| `POST /api/v1/notifications/:id/read` | auth | Mark one read (own only) |
| `POST /api/v1/notifications/read-all` | auth | Mark all own read |
| `GET /api/v1/users/me/notification-preferences` | auth | Read preferences |
| `PUT /api/v1/users/me/notification-preferences` | auth | Replace preferences |

`days` defaults to 30, max 365. It windows event-derived and click metrics;
inquiry/follower/review totals are current-state counts.

## Event contract

Canonical registry + envelope: `src/platform/events.ts` (re-exported via
`event-registry.ts`). Ingest validates `event_name` against the registry,
`event_version` (positive int, defaults to registry version 1), `occurred_at`
(valid ISO-8601, defaults to now), UUID fields, and a constrained `properties`
object (≤4 KB serialized, depth ≤4).

**PII policy (enforced, not advisory):** property keys matching
`PII_PROPERTY_KEYS` — email, phone, mobile, whatsapp, message, body, content,
query, q, search_text, password, token, secret, api_key, authorization, ip,
ip_address, address, notes (matched case-insensitively on full keys and
`._-`-separated segments, recursively) — are **rejected** with
`400 PII_PROPERTY_REJECTED`. Query text and message bodies must never be sent.

**Identity:** `actor_user_id` is set only from a verified Bearer token —
client-supplied user ids are ignored. `anonymous_session_id` comes from the
body or the `x-anonymous-session-id` header (≤128 chars, safe charset). When
neither exists the writer generates a random per-event id (`evt-<uuid>`) so the
row satisfies the actor-or-session CHECK without linkable identity.

**Tenant attribution:** for `target_type` `product`/`store`, `store_id` and
`vendor_id` are resolved server-side from the target row; client-supplied
values are ignored (or nulled when the target is unknown/deleted). Other
target types keep caller-supplied UUIDs.

## Emitters (fire-and-forget via `createEventEmitter(pool)`)

| Event | Producer |
|-------|----------|
| `USER_VIEWED_PRODUCT` | discovery `GET /products/:slugOrId` |
| `USER_VIEWED_STORE` | vendor `GET /stores/:slug` |
| `USER_SEARCHED_PRODUCT`, `SEARCH_RETURNED_NO_RESULTS` | discovery `/search` and `GET /products?q=` (properties: `result_count`, `search_type` — never query text) |
| `USER_FOLLOWED_STORE`, `USER_LIKED_PRODUCT`, `USER_LIKED_POST`, `USER_SAVED_PRODUCT`, `USER_SAVED_POST`, `USER_COMMENTED`, `USER_SUBMITTED_REVIEW` | social creates (created-only, not idempotent replays); post targets resolve tenant via `posts → stores → vendors` |
| `USER_CLICKED_WHATSAPP` | contact `POST /contact/click` (created clicks only; `channel: 'whatsapp'` — a click is never an inquiry or sale, DEC-0005) |
| `VENDOR_CREATED_PRODUCT`, `VENDOR_PUBLISHED_PRODUCT`, `VENDOR_UPDATED_AVAILABILITY` | catalogue product create/publish/availability |
| `VENDOR_CONFIRMED_SALE` | contact inquiry transition → `confirmed_sale` (vendor-attested, not verified) |

Registered but not yet emitted (forward-compatible): `VENDOR_COMPLETED_TRAINING`,
`VENDOR_PURCHASED_SUBSCRIPTION`, `AI_GENERATION_REQUESTED`,
`AI_GENERATION_COMPLETED`, `MODERATION_ACTION_TAKEN`.

## Metric dictionary (vendor-facing)

| Metric | Definition | Source |
|--------|-----------|--------|
| `product_views` / `views` | Count of `USER_VIEWED_PRODUCT` events targeting the product (or `store_id`-scoped for overview/stores) within `days` | `events` |
| `store_views` | Count of `USER_VIEWED_STORE` events for the store within `days` | `events` |
| `contact_clicks` | Rows in `contact_clicks` for owned stores within `days` — all are WhatsApp click-to-chat events; NOT inquiries or sales | `contact_clicks` |
| `inquiries.total` / `by_status` | `inquiries` rows (not deleted) for owned stores, all-time, grouped by pilot status enum | `inquiries` |
| `confirmed_sales` | Inquiries with `status = 'confirmed_sale'` — vendor-attested label, not platform-verified | `inquiries` |
| `followers` | Active `follows` rows on owned stores | `follows` |
| `reviews.count` / `average` | Visible, non-deleted `product_reviews` + `store_reviews` on owned stores; raw average (the public min-reviews threshold does not apply to a vendor's own data) | review tables |

### Insights metrics (`/vendor/analytics/insights`)

| Metric | Definition | Source |
|--------|-----------|--------|
| `series[].day` | UTC calendar day; the window is the last `days` days including today, zero-filled | — |
| `store_views` / `product_views` | `USER_VIEWED_STORE` / `USER_VIEWED_PRODUCT` events per day | `events` |
| `likes` / `saves` / `comments` | `USER_LIKED_*`, `USER_SAVED_*`, `USER_COMMENTED` events per day (products and posts) | `events` |
| `contact_clicks` | `contact_clicks` rows per day — WhatsApp taps, not inquiries | `contact_clicks` |
| `reviews` | Visible product + store reviews created that day | review tables |
| `inquiries` | Inquiries created that day | `inquiries` |
| `new_followers` / `lost_followers` | Follow rows created / soft-deleted that day (a re-follow counts as new) | `follows` |
| `followers` | Active followers at the end of the day: followers at window start + new − lost | `follows` |
| `previous` | The same totals for the equal-length window just before | — |
| `funnel` | Views (store + product) → WhatsApp chats → inquiries created in the window → those marked `confirmed_sale` (vendor-attested) | as above |
| `catalogue` | Non-deleted products: status counts, published + available, ≥ 3 media, description ≥ 100 characters, ≥ 1 live variant | `products`, `product_media`, `product_variants` |

Follower *sources* (for example a WhatsApp store link) are not tracked yet; the
Studio card for them shows labelled sample data (FR-0181).

## Admin platform endpoint (aggregates only)

`GET /admin/analytics/platform` returns: entity totals (users, vendors, stores,
published products), `daily_events` (count by `event_name` per day — grouped
aggregates, no raw rows), `top_categories` (published product count per
category, top 10), `search_trend` (`daily_discovery_metrics` requests /
no_result per day), and `moderation` queue depth (open/assigned cases, open
reports). No event rows, actor ids, session ids, or per-user data are exposed.

## Notifications

- Producers: social module inserts deduped rows (`notifications.dedupe_key`
  unique) for `store.followed`, `product.comment_created`,
  `product.review_created`, `store.review_created`. Before insert, producers
  honor `user_profiles.notification_preferences`.
- Preferences contract (`user_profiles.notification_preferences`, migration
  0014): `{ "in_app": boolean, "disabled_types": string[] }`. `in_app: false`
  mutes all in-app notifications; `disabled_types` mutes listed notification
  `type` values. Unknown keys are rejected (400).
- Read state is owned here; email/push channels are deferred.

## Retention (DEC-0018, `src/platform/jobs/retention.ts`)

Daily unref'd job started in `server.ts`; windows from `platform_config`
(seeded by migration 0013), overridable per call for tests:

| Data | Key | Default | Action |
|------|-----|---------|--------|
| `events` identifiers | `analytics.events_anonymize_days` | 365 | NULL `actor_user_id` + `anonymous_session_id`, set `anonymized_at` (target/store/vendor ids kept) |
| `events` rows | `analytics.events_retention_days` | 730 | DELETE (aggregates live in `daily_discovery_metrics` + dashboards) |
| `contact_clicks` | `retention.contact_clicks_days` | 730 | DELETE |
| `notifications` (read only) | `retention.notifications_read_days` | 180 | DELETE where `read_at` older than window; unread kept |

`runRetentionJob(pool, overrides?)` is exported for tests; failures are logged
(`retention_job_failed`) and retried next tick.

## Privacy invariants

- No query text, message bodies, emails, phones, or other PII in events or
  analytics payloads.
- Anonymous session ids are separate from verified identity; vendors see only
  their own store hierarchy; admin sees aggregates only.
- No checkout, cart, orders, or payments anywhere in this module.
