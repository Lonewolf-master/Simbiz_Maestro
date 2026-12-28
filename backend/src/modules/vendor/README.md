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
| `POST /api/v1/vendor/onboarding` | `vendor.onboard` | One application per user (409 `VENDOR_ALREADY_EXISTS`). Requires `consents.terms_accepted === true`. Creates the vendor row AND the main store in one transaction; grants the `vendor` role idempotently. Vendor status is `active` at once; the main store starts `pending` until a super admin approves it (DEC-0034). Notifies the owner (`store.pending_approval`) and super admins (`admin.store_pending`). |
| `GET /api/v1/vendor/onboarding/status` | `vendor.onboard` | `{vendor_id, status, verification_status, certification_status, submitted_at}`. |
| `GET /api/v1/vendor/me` | `vendor.manage` | Vendor profile + own store list. 404 when no vendor row. |
| `PATCH /api/v1/vendor/me` | `vendor.manage` | `business_name`, `business_description`/`description`. Blocked (403) while `suspended`; allowed for pending/active/rejected so rejected vendors can resubmit. |
| `GET /api/v1/vendor/dashboard` | `analytics.own_view` | Vendor + stores + totals (published product counts are real queries; products arrive in Wave E). |
| `POST /api/v1/vendor/stores` | `store.manage` | No `parent_id` → creates the main store (409 `MAIN_STORE_EXISTS` if one exists). `parent_id` → sub-store, requires `feature.substores` platform_config flag (403 `FEATURE_DISABLED` when off). Always created as `pending` (awaiting approval); super admins are notified. |
| `GET /api/v1/vendor/stores` | `store.manage` | Own hierarchy with per-store product/child counts. |
| `GET/PATCH/DELETE /api/v1/vendor/stores/:id` | `store.manage` | Ownership enforced server-side; foreign/missing stores → 404 (no existence leak). PATCH may set `visibility`, never `status`. DELETE needs `{confirm_name}`. |

Super admin (`requireAuth` + `admin.stores_manage`, granted to `super_admin` only by migration 0020):

| Route | Notes |
|---|---|
| `GET /api/v1/admin/stores` | All non-deleted stores, pending first, with vendor, owner and counts. Filters `status`, `visibility`, `q`; `page`/`limit` paging. |
| `GET /api/v1/admin/stores/:id` | One store in the same shape. |
| `PATCH /api/v1/admin/stores/:id` | `{status, reason?, duration_days? \| suspended_until?}` — approve, suspend for a set time, close or reopen. Never deletes. |

Anonymous public:

| Route | Notes |
|---|---|
| `GET /api/v1/stores/:slug` | Public projection only when `store.status='active'` AND `store.visibility='published'` AND `vendor.status='active'`; otherwise 404. Sub-stores additionally require `feature.substores`. Includes category names, location, branding URLs, WhatsApp contact (FR-STORE-009), `published_product_count`. |
| `GET /api/v1/stores/:slug/products` | Implemented by the **discovery** module (T7) — same visibility gate plus full product filters; see `modules/discovery/README.md`. The T5 placeholder envelope was removed. |

## State rules (DEC-0034, replaces the T5 vendor-initiated store states)

- **Vendor status**: `active` on onboarding (the vendor account needs no
  approval). Nothing in this module moves a vendor out of `active`; vendor
  application review stays a later task (Wave K).
- **Store creation eligibility**: vendor status must be `pending` or `active`
  (`rejected`/`suspended` → 403 `VENDOR_NOT_ELIGIBLE`).
- **Store `status` is admin-only**: `pending` (new store) → `active`
  (approved) → `suspended` (with an end time) or `closed`. Allowed admin moves:
  `pending→{active,closed}`, `active→{suspended,closed}`,
  `suspended→{active,suspended,closed}` (suspended→suspended sets a new end
  time), `closed→active`. Anything else → 409 `INVALID_STATUS_TRANSITION`.
  Vendors sending `status` get 403 `STORE_STATUS_ADMIN_ONLY`. `suspended_at`,
  `suspended_until`, `closed_at` and `status_reason` are kept on the row.
- **Suspension end**: `duration_days` (1–365) or `suspended_until` (future,
  ≤ 365 days). `vendor.jobs.ts` lifts expired suspensions every 60 s (also on
  vendor and admin reads), audits `store.suspension_lifted` and notifies the
  owner (`store.reactivated`).
- **Store `visibility` is vendor-set**: `published` (shown) or `draft`
  (hidden), default `published`. Changeable only while `status='active'`
  (409 `STORE_NOT_ACTIVE`); publishing also needs `store.publish` (checked
  fresh per DEC-0015). Audited as `store.visibility_changed`.
- **Public** means `status='active'` AND `visibility='published'` (`is_public`
  in responses). Every public read (storefront, discovery, posts, social,
  contact) applies both checks. Publishing products or posts needs an `active`
  store (409 `STORE_NOT_ACTIVE`).
- **Delete (owner)**: `confirm_name` must equal the store name (400
  `CONFIRMATION_REQUIRED` / `CONFIRMATION_MISMATCH`). Blocked with 409
  `STORE_HAS_CHILDREN` while live sub-stores exist (no silent reparenting).
  One transaction soft-deletes the store's products and sets `deleted_at` +
  `visibility='draft'`; the one-main-per-vendor partial unique index frees.
  Two-factor confirmation is planned (Open).
- **Slugs**: auto-generated via `slugify(name)` + `-2`, `-3`… uniqueness
  suffix; custom slugs validated (`^[a-z0-9]+(-[a-z0-9]+)*$`, 2–80 chars) and
  checked against live stores (409 `SLUG_TAKEN`).
- **Onboarding auto-creates the main store** as `pending` seeded from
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
- **`visibility` field**: implemented by migration 0020 (DEC-0034) as the
  vendor's draft/published switch (SRS FR-STORE-006).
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
