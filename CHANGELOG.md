# Changelog

This file summarizes workspace changes. Detailed historical project delivery notes remain in
[`docs/08-delivery/CHANGELOG.md`](./docs/08-delivery/CHANGELOG.md). Entries here describe repository changes only;
they do not imply product approval or tester acceptance.

## 2026-12-18 — Media upload backend (task T10)

- Added the `media` module (`backend/src/modules/media/`): Cloudinary media
  upload per DEC-0016 with **zero new dependencies** — signed uploads via
  `node:crypto` SHA-1 (`SHA1(sorted params + api_secret)`), Admin-API asset
  verification, and best-effort destroy. Credentials are env-only
  (`CLOUDINARY_*`); clients receive signed params, never the secret.
- Endpoints: `POST /media/upload-url` (auth, per-user 30/min, requires
  `rights_confirmed:true` — SRS FR-MEDIA-005; images only jpeg/png/webp/gif,
  `bytes` ≤ `MEDIA_MAX_UPLOAD_BYTES` default 10 MiB), `POST /media/confirm`
  (verifies provider asset → `media_assets` row `pending`, or `approved` with
  `MEDIA_AUTO_APPROVE`), `GET /media/mine`, `GET /media/:id` (public,
  approved-only metadata), `DELETE /media/:id` (owner soft-delete →
  `status='removed'` + provider destroy), `GET /admin/media` and
  `PATCH /admin/media/:id` (approve/reject; reject requires `reason`).
- Provider abstraction (`media.provider.ts`): `MediaProvider` interface +
  `CloudinaryProvider` + `MockMediaProvider`. Auto-selection: credentials
  present → Cloudinary; absent → labelled **non-production mock** (in-memory,
  fabricated metadata, `provider='mock'` rows, `.invalid` URLs, no binaries,
  no network). Mock is refused when `NODE_ENV=production` (config validation
  and module factory both enforce).
- Migration `0015_media_moderation`: new `media.moderate` permission (granted
  to `moderator`/`admin`/`super_admin`) and widened `media_assets.provider`
  CHECK to allow `'mock'`.
- Attach gate verified: `PUT /vendor/products/:id/media` already requires
  approved + vendor-owned media (`MEDIA_NOT_ELIGIBLE`); discovery/storefront
  queries filter `status='approved'`.
- Config: `MEDIA_PROVIDER` (auto|cloudinary|mock), `MEDIA_MAX_UPLOAD_BYTES`,
  `MEDIA_UPLOAD_TTL_SECONDS`, `MEDIA_AUTO_APPROVE` added to
  `config.ts`/`.env.example`.
- Docs: `docs/03-interfaces/media-content.md` §11 (implemented flow, provider
  adapters, recommended Cloudinary transforms `w_/q_auto/f_auto`, deferred
  items), `docs/03-interfaces/api.md` §4.8 implementation note + rate-limit
  row, `docs/06-operations/configuration.md`,
  `docs/02-domain-design/permissions-model.md`, module README.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (73/73 incl. 4 new
  media tests exercising the mock path end-to-end: validation 400s, pending →
  admin approve → public + product attach, unapproved attach rejection,
  ownership isolation, soft delete), and root `npm run check:boundaries`.
- Deferred: video kinds, real Cloudinary verification (needs credentials),
  automated content moderation, media analytics events, orphan-ticket GC.

## 2026-12-18 — Events, analytics & notifications backend (task T9)

- Added `backend/src/platform/events.ts`: canonical event registry (18
  event names, `EVENT_REGISTRY`/`EVENT_NAMES`), property sanitization
  (PII/free-text keys stripped/rejected — no message contents, query text,
  or PII in properties per SRS §13.3), `insertEvent`, `resolveActorUserId`,
  `anonymousSessionIdFrom`, and `createEventEmitter` (fire-and-forget)
  for module emitters.
- Added the `analytics` module (`backend/src/modules/analytics/`):
  `POST /events/ingest` (202, rate-limited, optional auth; unknown event
  names → 400 `UNKNOWN_EVENT`, PII properties rejected/redacted, DB CHECK
  requires actor or anonymous session), vendor analytics endpoints
  (`GET /vendor/analytics/overview|products|stores`, scoped by ownership —
  `analytics.own_view`), admin aggregate-only endpoint
  (`GET /admin/analytics/platform`, permission `admin.analytics_view`,
  aggregates only — no raw rows), notification endpoints
  (`GET /notifications`, `POST /notifications/:id/read`,
  `POST /notifications/read-all`), and notification preferences
  (`GET|PUT /users/me/notification-preferences` on
  `user_profiles.notification_preferences`, honored when emitting).
- Emitters wired: discovery (product/store views, search, no-results),
  social (follow/like/save/comment/review), contact (`USER_CLICKED_WHATSAPP`,
  `VENDOR_CONFIRMED_SALE`), catalogue (create/publish/unpublish/availability),
  vendor (`USER_VIEWED_STORE`). Registered-but-unemitted events
  (`VENDOR_COMPLETED_TRAINING`, `VENDOR_PURCHASED_SUBSCRIPTION`,
  `AI_GENERATION_REQUESTED`, `AI_GENERATION_COMPLETED`,
  `MODERATION_ACTION_TAKEN`) are accepted by ingest for forward
  compatibility.
- Migrations: `0013_analytics_permissions` (new `admin.analytics_view`
  permission + admin/super_admin grants; seeds four retention
  `platform_config` keys) and `0014_notification_prefs`
  (`user_profiles.notification_preferences` jsonb with object CHECK).
- Retention job `backend/src/platform/jobs/retention.ts` (wired in
  `server.ts`): anonymizes `events` actor/session ids after
  `analytics.events_anonymize_days` (365), deletes raw event rows after
  `analytics.events_retention_days` (730), purges `contact_clicks` after
  `retention.contact_clicks_days` (730), and deletes read notifications
  after `retention.notifications_read_days` (180); all windows are
  `platform_config`-configurable (DEC-0018).
- Updated `docs/03-interfaces/events.md`,
  `docs/03-interfaces/api.md` (notifications + analytics sections),
  `docs/04-capabilities/analytics-intelligence.md`, and
  `docs/02-domain-design/permissions-model.md` (implementation note for the
  analytics permission keys).
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (69/69 incl. 8
  new analytics tests covering ingest validation/rate-limit, vendor tenant
  isolation, admin aggregates, notification roundtrip + preferences, and
  retention), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Social engagement + contact/WhatsApp backend (task T8)

- Added the `social` module (`backend/src/modules/social/`): store follows
  (`PUT|DELETE /stores/{id}/follow`, `GET /users/me/following`), product
  likes/saves (`POST|DELETE /likes`, `PUT|DELETE /saves`,
  `GET /users/me/saved`), product comments (`GET|POST
  /products/{id}/comments`, `PATCH|DELETE /comments/{id}` with
  `visible`-default moderation status), product/store reviews as separate
  tables (`GET|POST /products|stores/{id}/reviews`, author-only
  `PUT|DELETE .../reviews/{reviewId}`), and public engagement summaries
  (`GET /products|stores/{id}/engagement`).
- Rules enforced: public-visibility SQL gate (mirrors discovery), DB
  uniqueness via partial indexes (409 `REVIEW_EXISTS` for reviews),
  BR-0017 self-review block (403 `REVIEW_NOT_ALLOWED`), FR-SOC-007
  product/store review separation, FR-SOC-009 rating threshold
  (`social.min_reviews_for_rating`, platform_config default 3 — count
  always shown, average hidden below threshold), rate limits on all
  engagement writes. The `post` target type is schema-reserved but
  returns 400 `TARGET_UNSUPPORTED`.
- **No verified-purchase claims**: review payloads carry no
  `is_verified_purchase` flag — WhatsApp contact is not proof of purchase
  and no approved verification method exists (SRS reviews guidance).
- Added the `contact` module (`backend/src/modules/contact/`): store-level
  contact config (`PUT /vendor/contact`, strict E.164, audited),
  anonymous-capable `POST /contact/click` (records `contact_clicks`,
  optional `client_event_id` dedupe, returns a server-computed `wa.me`
  URL), vendor-recorded inquiries (`GET|POST /vendor/inquiries`,
  `PATCH /vendor/inquiries/{id}` with transitions
  `new → in_discussion → confirmed_sale|not_sold|unknown`, terminal sale
  states), and `GET /vendor/analytics/contact` aggregates for T9.
- **A WhatsApp click is analytics-only** — it never creates an inquiry,
  never implies a conversation, and is never evidence of a sale
  (DEC-0005). `confirmed_sale` is a vendor-attested label, not verified.
- Notifications (minimal): `store.followed`, `product.review_created`,
  `store.review_created`, `product.comment_created` → vendor owner,
  deduped per recipient+target+UTC day. No `notification_preferences`
  table exists yet — preference checks deferred (FR-SOC-011 partial).
- Updated `docs/03-interfaces/api.md` §4.5/§4.6 with implemented
  contracts and explicit not-implemented markers, and added
  implementation-status notes to `docs/04-capabilities/
  social-engagement-and-reviews.md` and `whatsapp-integration.md`.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (61/61 incl.
  8 new social/contact tests), and root `npm run check:boundaries` all
  pass.

## 2026-12-18 — Public discovery backend (task T7)

- Added the `discovery` module (`backend/src/modules/discovery/`): anonymous
  public product browse (`GET /products` with category subtree, store, price,
  currency, availability, text-search and sort filters), product detail by
  slug or UUID (`GET /products/{slug-or-id}`), rate-limited search
  (`GET /search?type=products|stores|all`), store catalogue
  (`GET /stores/{slug}/products` — the T5 vendor placeholder route was removed
  and is now owned here), and collection rails (`GET /collections/new`,
  `/collections/trending`).
- Visibility is enforced in SQL: only `published` products of `active` stores
  + `active` vendors in active physical-goods categories; everything else is
  404/empty. Public projections carry no private fields; detail renders
  attributes against inherited category definitions, approved media, variants,
  store summary (incl. public WhatsApp), freshness timestamps, and
  `share_url`/`sponsored:false`/`rating` placeholder structure for T8/Wave N.
- Search uses PostgreSQL FTS (`tsvector`/`ts_rank`, 'simple') + pg_trgm — the
  ODP-0010 proposal, documented as undecided. Query text is never logged or
  stored; `/search` is limited to 30 req/min/IP.
- Ranking is honestly minimal: recency + relevance; `trending` and
  `popular_placeholder` alias `newest` pending engagement signals (TODO-0051).
- Discovery metrics upsert `daily_discovery_metrics` (date + category +
  requests/no_result counters only — DEC-0011 privacy).
- Migration `0012_discovery_indexes`: pg_trgm extension, GIN tsvector/trigram
  indexes, partial public-browse indexes. Products already had unique slugs —
  no slug migration needed.
- Updated `docs/03-interfaces/api.md` §4.2/§4.3/§4.4,
  `docs/04-capabilities/discovery-feed-ranking.md`,
  `docs/04-capabilities/product-catalogue-and-storefronts.md`, and module
  READMEs.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (53/53 incl. 5 new
  discovery tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Physical-goods catalogue backend (task T6)

- Added the `catalogue` module (`backend/src/modules/catalogue/`): category
  attribute engine (`attributes.ts`, pure validator), taxonomy reads
  (`GET /categories`, `/categories/{slug}`, `/categories/{slug}/attributes`),
  admin taxonomy writes (`/admin/categories...`, new permission
  `admin.catalogue_manage`), vendor product CRUD under
  `/vendor/stores/{storeId}/products` and `/vendor/products/{id}` (create,
  list, get, patch, soft-delete, availability, publish/unpublish, history,
  variants, media links), and `POST /products/{id}/report`.
- Physical goods only (DEC-0003): categories must be active,
  `is_physical_goods`, and not `allows_services` (`400 CATEGORY_NOT_ALLOWED`);
  product attributes are validated against `category_attribute_definitions`
  (types, required, enums, bounds, list item types; ancestors inherited).
- Money stays integer minor units + ISO 4217 with `platform.default_currency`
  fallback; listing limits resolve from `catalogue.free_listing_limit` +
  `vendor_entitlements`/`entitlements.limits.max_products` (DEC-0006).
- Product state machine (vendor subset): `draft|rejected|archived →
  pending_review → published`; `published → archived`; edits on published
  products return to `pending_review`; all transitions audited. Media links
  require vendor-owned, `approved` `media_assets`; no stock quantities.
- Migrations `0010_catalogue_permissions` (permission + admin/super_admin
  grants) and `0011_seed_categories` (seed/demo taxonomy: 12 top-level
  physical-goods categories, ~36 subcategories, attribute definitions for
  phones/clothing/groceries/furniture/personal-care/agricultural).
- Public discovery/search/product-detail endpoints remain Wave T7; media
  upload remains Wave G/T10; moderator approval of `pending_review` is Wave K.
- Updated `docs/03-interfaces/api.md` §4.3 and
  `docs/04-capabilities/product-catalogue-and-storefronts.md` with
  implementation notes; decisions documented in the module README.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (48/48 incl. 12
  new catalogue tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Vendor onboarding & store management backend (task T5)

- Added the `vendor` module (`backend/src/modules/vendor/`): vendor onboarding
  application (`POST /vendor/onboarding`, one per user, `vendor.onboard`),
  onboarding status, `GET/PATCH /vendor/me` (`vendor.manage`), store CRUD
  (`POST/GET/PATCH/DELETE /vendor/stores`, `store.manage`), vendor dashboard
  (`analytics.own_view`), and anonymous public storefront reads
  (`GET /stores/:slug`, `GET /stores/:slug/products` placeholder envelope).
- Onboarding creates the vendor row + main-store `draft` in one transaction,
  grants the `vendor` role idempotently, stores self-declared application data
  in `vendors.application` (ODP-0005 still Open), and auto-activates only under
  dev env `VENDOR_AUTO_ACTIVATE=true` (default `pending`).
- Store rules: exactly one main store per vendor (`409 MAIN_STORE_EXISTS`),
  sub-stores behind `feature.substores` platform flag (seeded `false`,
  TODO-0005), auto/custom slug uniqueness, vendor-initiated status machine
  `draft→active/suspended/closed` with publish requiring vendor `active` +
  `store.publish`, safe soft-delete blocked by live children or published
  products. Public visibility requires `store.status='active'` AND
  `vendor.status='active'`; foreign stores resolve to 404.
- Migration `0009_vendor_permissions`: adds `vendor.onboard`/`vendor.manage`
  permissions + role grants, `vendors.application` jsonb column, and the
  `feature.substores` config seed.
- No product CRUD, checkout/orders/delivery, or admin approval endpoints added.
- Updated `docs/03-interfaces/api.md` §4.2 to the implemented contract and
  `docs/04-capabilities/vendor-onboarding-verification.md` with an
  implementation-status note; documented decisions in the module README.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (36/36 incl. 6 new
  vendor tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Identity & authorization backend (task T4)

- Added the `identity` module (`backend/src/modules/identity/`) with register,
  login (email **or** phone identifier), refresh-token rotation with family
  reuse detection, logout, forgot/reset password, `GET /auth/me`,
  `PATCH /users/me`, deactivate, delete-request, and `GET /users/:id/public`.
- Token design: HS256 JWT access tokens via `jose` (15 min TTL, `sub`/roles/
  permissions/`auth_epoch` claims) plus opaque 256-bit rotating refresh tokens
  stored as SHA-256 hashes in `refresh_sessions` (30-day TTL).
- Passwords hashed with Argon2id (`@node-rs/argon2`); policy min 10 chars with
  letter+digit; 5-failure/15-minute lockout; dummy-hash verification for unknown
  accounts; identical `INVALID_CREDENTIALS` errors.
- Added platform authorization (`backend/src/platform/authz/`): `requireAuth`,
  `requirePermission`, `hasPermission`/`resolveGrants` services; permission keys
  mirror the seeded catalog (DEC-0015); direct deny grants win.
- Added in-memory sliding-window rate limiter (`platform/http/rate-limit.ts`),
  20 req/min/IP on auth endpoints.
- New migrations `0007_identity_extras` (`password_reset_tokens`, hash-only
  single-use reset tokens; dev-only token logging outside production) and
  `0008_identity_token_epoch` (`users.auth_epoch` so password reset invalidates
  outstanding access tokens).
- Deps added: `@node-rs/argon2`, `jose`. No vendor/store/product or
  checkout/order/delivery logic added.
- Updated `docs/03-interfaces/api.md` §4.1 to the implemented contract;
  documented decisions/deviations in `backend/src/modules/identity/README.md`.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (30/30 including 12
  new identity tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Pilot database schema migrations (task T3)

- Added six ordered SQL migration pairs under `backend/db/migrations/` covering the full
  pilot-relevant schema: `0001_core` (pgcrypto, `set_updated_at`/`audit_row_change` helpers),
  `0002_identity` (users, user_profiles, auth_credentials, refresh_sessions,
  permissions/roles/user_roles/user_permissions per DEC-0015, append-only audit_log),
  `0003_vendor_store` (vendors with separate `verification_status`/`certification_status`
  per DEC-0007, stores with one-main-store partial unique index and same-vendor
  parent-store trigger per DEC-0004), `0004_catalogue` (categories with EN/FR `names`
  jsonb and cycle prevention, category_attribute_definitions per DEC-0013, products,
  product_variants, product_media, media_assets per DEC-0016, deferred avatar/branding FKs),
  `0005_social_contact` (follows, likes, saves, comments, product/store reviews,
  contact_clicks, inquiries, reports, moderation_cases, notifications, support_tickets),
  and `0006_analytics_billing` (events per DEC-0011, daily_discovery_metrics,
  plans/entitlements/vendor_entitlements, seeded platform_config defaults).
- Conventions enforced in the database: `uuid` PKs with `gen_random_uuid()` defaults,
  `timestamptz` UTC, money as `bigint` minor units + `char(3)` ISO currency (DEC-0017),
  i18n jsonb `{en,fr}` labels (DEC-0020), soft-delete-aware partial unique indexes
  (DEC-0014), and CHECK-constrained status enums. No buyer/order/payment/checkout/
  delivery/service tables were created (DEC-0002/DEC-0003).
- Verified against the local dev PostgreSQL: all six migrations apply, `db:migrate:down`
  reverses each cleanly, constraint triggers behave correctly (one main store per vendor,
  same-vendor parent stores, no self-parenting, category cycle prevention, non-negative
  money, uppercase currency, append-only audit_log), and `db:migrate:status` reports all
  applied. Added `backend/test/migrations.integration.test.mjs` asserting table presence,
  seeded config, roles, and audit append-only behavior (skips when DB unreachable).
- Updated the `database-schema.md` implementation note to reference the real migration
  files and document where the physical schema intentionally differs from the older
  target-design sections.

## 2026-12-18 — Frontend design system and application shell (task T2)

- Added `react-router-dom` v7 and routed the app: `/`, `/explore`, `/category/:slug`, `/product/:id`,
  `/store/:slug`, `/search`, `/saved`, `/account`, `/vendor/*`, `/auth/sign-in`, `/auth/sign-up`, and a 404 page.
- Established the design-token layer in `frontend/src/index.css` (warm-paper/green/amber palette, 12–20px radii,
  soft shadows) with light + dark themes persisted via `localStorage` and `prefers-color-scheme`, applied pre-paint.
- Built the shared component library in `frontend/src/components/` (documented in `frontend/src/components/README.md`):
  Button/IconButton, form controls with label/hint/error, Card/ProductCard/StoreCard, Badge/Chip, Avatar,
  RatingStars, Modal/Drawer (focus trap + ESC), Toast system, Skeleton/EmptyState/Spinner, Tabs, Pagination,
  SearchInput, Dropdown, SectionHeader, offline/connectivity indicators, and a hand-drawn inline SVG icon set —
  no icon or UI framework dependency.
- Added the responsive app shell in `frontend/src/app/`: desktop sidebar + mobile top bar, drawer menu,
  and bottom tab navigation; added `api.ts` (`API_BASE = '/api/v1'`) for future API orchestration.
- All non-home routes render designed "coming in next milestone" states — no fake product or vendor data.
  No checkout, cart, orders, payments, delivery, or service UI was added (out of approved scope).
- Rewrote `frontend/README.md` with real project documentation; removed the Vite template README and the
  obsolete `app.css` scaffold stylesheet.
- Validation: `npm run typecheck`, `npm run lint`, and `npm run build` all pass in `frontend/`.

## 2026-12-18 — Establish and validate the initial modular workspace

- Added npm workspaces for the TypeScript/Express API and React/Vite frontend.
- Added a versioned API composition layer, liveness/readiness MVC, PostgreSQL connection pool, local-only PostgreSQL
  Compose service, and a module-boundary check.
- Replaced the generic Vite starter page with a neutral development shell and static-asset PWA setup. Product
  workflows, offline catalogue data, production hosting, and application schema are not implemented.
- Recorded the user-approved stack and Catalogue-first scope in the decision log and updated current-workspace
  documentation.
- Automated checks passed: 4/4 tests, lint, typecheck, frontend/backend builds, module-boundary check, and Docker
  Compose configuration validation. The production dependency audit found no vulnerabilities; the full dependency
  tree has four moderate build-tool advisories through Workbox `glob`/`minimatch`.
- `npm ci` could not remove a locked Windows native module, so clean-install verification remains open. The live
  PostgreSQL connection, designated tester acceptance, and complete SRS traceability remain unverified.

## 2026-12-18 — Add API engineering foundation (task T1)

- Added a validated configuration module (`backend/src/platform/config/config.ts`): required `DATABASE_URL`,
  optional `PORT` (default 4001), `NODE_ENV`, and documented optional `JWT_SECRET`, token TTL, and Cloudinary
  placeholders. `server.ts` fails fast with a structured `config_invalid` event on invalid values;
  `backend/.env.example` documents all variables.
- Added request/correlation ID middleware: safe inbound `X-Request-Id` values are preserved, unsafe or missing
  values get a generated UUID, the ID is echoed on responses, included in the `NOT_FOUND`/`INTERNAL_ERROR`
  envelopes as `error.requestId`, and attached to the `unhandled_http_error` log.
- Added structured per-request logging (`event: "http_request"`) with method, route template or `unmatched`
  (never raw paths with identifiers), status, duration, and request ID.
- Added a SQL migration runner (`src/platform/database/migrations/migrate.ts`) with `schema_migrations`
  tracking, per-migration transactions, and `up`/`down`/`status` commands via `npm run db:migrate`,
  `db:migrate:status`, and `db:migrate:down`. Migration files live in `backend/db/migrations/` (currently empty;
  no business schema exists yet).
- Verification: `npm run typecheck`, `npm run lint`, and `npm test` (17/17, including apply→status→idempotent
  re-run against the live dev PostgreSQL) pass; `npm run check:boundaries` passes; manual smoke test confirmed
  the `X-Request-Id` header and error envelope against the running API.
