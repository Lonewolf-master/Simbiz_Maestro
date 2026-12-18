# Vendor Module

Task T5: vendor onboarding & store management backend, plus the anonymous
public storefront read API. Physical goods only; no checkout, orders, delivery,
or services (DEC-0002/DEC-0003). Vendor capability is additive on the unified
account (DEC-0001) — onboarding grants the reference `vendor` role; enforcement
still resolves permission keys (DEC-0015).

## Endpoints

Authenticated (`requireAuth` + permission):

| Route | Permission | Notes |
|---|---|---|
| `POST /api/v1/vendor/onboarding` | `vendor.onboard` | One application per user (409 `VENDOR_ALREADY_EXISTS`). Requires `consents.terms_accepted === true`. Creates the vendor row AND the main-store draft in one transaction; grants the `vendor` role idempotently. Status `pending`, or `active` when `VENDOR_AUTO_ACTIVATE=true` (dev escape hatch, default off). |
| `GET /api/v1/vendor/onboarding/status` | `vendor.onboard` | `{vendor_id, status, verification_status, certification_status, submitted_at}`. |
| `GET /api/v1/vendor/me` | `vendor.manage` | Vendor profile + own store list. 404 when no vendor row. |
| `PATCH /api/v1/vendor/me` | `vendor.manage` | `business_name`, `business_description`/`description`. Blocked (403) while `suspended`; allowed for pending/active/rejected so rejected vendors can resubmit. |
| `GET /api/v1/vendor/dashboard` | `analytics.own_view` | Vendor + stores + totals (published product counts are real queries; products arrive in Wave E). |
| `POST /api/v1/vendor/stores` | `store.manage` | No `parent_id` → creates the main store (409 `MAIN_STORE_EXISTS` if one exists). `parent_id` → sub-store, requires `feature.substores` platform_config flag (403 `FEATURE_DISABLED` when off). Always created as `draft`. |
| `GET /api/v1/vendor/stores` | `store.manage` | Own hierarchy with per-store product/child counts. |
| `GET/PATCH/DELETE /api/v1/vendor/stores/:id` | `store.manage` | Ownership enforced server-side; foreign/missing stores → 404 (no existence leak). |

Anonymous public:

| Route | Notes |
|---|---|
| `GET /api/v1/stores/:slug` | Public projection only when `store.status='active'` AND `vendor.status='active'`; otherwise 404. Sub-stores additionally require `feature.substores`. Includes category names, location, branding URLs, WhatsApp contact (FR-STORE-009), `published_product_count`. |
| `GET /api/v1/stores/:slug/products` | Implemented by the **discovery** module (T7) — same visibility gate plus full product filters; see `modules/discovery/README.md`. The T5 placeholder envelope was removed. |

## State rules (chosen for T5, documented deviations)

- **Vendor status**: `pending` on onboarding unless `VENDOR_AUTO_ACTIVATE=true`
  (env, dev only). Admin transitions pending → active/rejected/suspended are a
  later task (Wave K); nothing in this module mutates vendor status.
- **Store creation eligibility**: vendor status must be `pending` or `active`
  (`rejected`/`suspended` → 403 `VENDOR_NOT_ELIGIBLE`). Pending vendors may
  prepare `draft` stores but cannot publish them.
- **Store publish**: `PATCH` status → `active` requires vendor status `active`
  (403 `VENDOR_NOT_ACTIVE`) AND the `store.publish` permission in addition to
  `store.manage` (checked fresh per DEC-0015).
- **Vendor-initiated transitions**: `draft→{active,closed}`,
  `active→{suspended,closed}`, `suspended→{active,closed}`, `closed` terminal.
  Illegal → 409 `INVALID_STATUS_TRANSITION`. `suspended_at`/`closed_at` are set
  on entry and `suspended_at` clears on reactivation.
- **Delete (soft)**: blocked with 409 `STORE_HAS_CHILDREN` while live
  sub-stores exist (safe rule — no silent reparenting) and 409
  `STORE_HAS_PRODUCTS` while published products exist. Applies to main and
  sub-stores alike; the one-main-per-vendor partial unique index frees on
  soft-delete.
- **Slugs**: auto-generated via `slugify(name)` + `-2`, `-3`… uniqueness
  suffix; custom slugs validated (`^[a-z0-9]+(-[a-z0-9]+)*$`, 2–80 chars) and
  checked against live stores (409 `SLUG_TAKEN`).
- **Onboarding auto-creates the main store** as `draft` seeded from
  `business_name`, `category_id`, `contact`, `location` — matches the
  documented onboarding response shape; `POST /vendor/stores` remains for
  sub-stores and edge cases.

## Feature flag: `feature.substores`

`platform_config` key `feature.substores` (jsonb boolean, seeded `false` by
migration 0009). Sub-store creation (`parent_id`) and public sub-store URLs are
gated on it — pilot exposure is Open (TODO-0005). Flip via an admin with
`config.manage`; no vendor-facing toggle exists.

## Open policy notes

- **ODP-0005 (verification evidence)**: onboarding captures self-declared
  business info only, stored in `vendors.application` (jsonb) plus audit log.
  `verification_status`/`certification_status` (DEC-0007) are untouched;
  admin review is a later task.
- **`visibility` field**: SRS FR-STORE-006 mentions visibility settings; the
  `stores` schema has no visibility column — public visibility is expressed
  through `status` (`draft`/`suspended`/`closed` are never public). Deferred.
- **`GET /stores` list & store analytics**: not implemented (later tasks).

## Cross-module reads (documented monolith pragmatism)

`vendor.repository.ts` performs narrow read-only queries against
`categories`, `media_assets`, `products` (counts), `platform_config`, and a
single idempotent `user_roles` insert (granting `vendor` on onboarding) — same
pattern as identity's `vendors` existence check, until those modules expose
interfaces.

## Permission keys

Seeded catalog already had `store.manage`, `store.publish`,
`analytics.own_view`. Migration `0009_vendor_permissions` adds
`vendor.onboard` (roles: user, vendor, admin, super_admin) and
`vendor.manage` (roles: vendor, admin, super_admin).
