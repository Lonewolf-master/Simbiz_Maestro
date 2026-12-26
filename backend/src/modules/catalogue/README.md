# Catalogue Module

Physical-goods catalogue backend (task T6). Owns `categories`,
`category_attribute_definitions`, `products`, `product_variants`,
`product_media`, and product `reports` intake. **Physical goods only** —
services, checkout, orders, inventory/stock quantities, and fulfilment are
explicitly out of scope (DEC-0002, DEC-0003, SRS §7.3).

## Files

| File | Responsibility |
|------|----------------|
| `attributes.ts` | Pure category-attribute validator (DEC-0013 core IP) — no I/O |
| `catalogue.repository.ts` | All SQL for owned tables + documented cross-module reads |
| `catalogue.controller.ts` | HTTP handlers, ownership, state machine, guards |
| `catalogue.view.ts` | JSON response serializers |
| `catalogue.routes.ts` | Route mounting + permission guards |
| `index.ts` | Module factory + public exports |

## Endpoints

### Public taxonomy (anonymous)

| Method & path | Notes |
|---------------|-------|
| `GET /api/v1/categories` | Active tree of product-eligible categories (`is_physical_goods AND NOT allows_services`), nested `children`, i18n `names` |
| `GET /api/v1/categories/:slug` | Category detail + `attribute_definitions` (authoring) + `filterable_attributes` subset + active children |
| `GET /api/v1/categories/:slug/attributes` | Attribute definitions for the category |
| `POST /api/v1/products/:id/report` | Authenticated report intake → `reports` row (`target_type='product'`); rate-limited 10/min/IP. Moderation queue is Wave K |

### Admin taxonomy (seed of the Wave K admin portal)

All guarded by `admin.catalogue_manage` (migration `0010`).

- `POST /api/v1/admin/categories`, `PATCH /api/v1/admin/categories/:id`
- `POST /api/v1/admin/categories/:id/attributes`
- `PATCH|DELETE /api/v1/admin/categories/:id/attributes/:attributeId`

`names`/`label` require `{en, fr}` (DEC-0020). Category writes emit
`admin.category_*` / `admin.attribute_*` audit entries.

### Vendor product management

Guarded by `catalogue.write` + per-resource ownership (store→vendor→user;
foreign resources resolve to **404**, never 403). Publish/unpublish
additionally requires `store.publish`.

- `POST /api/v1/vendor/stores/:storeId/products` — create (`draft`)
- `GET /api/v1/vendor/stores/:storeId/products` — own products, all statuses, `?status&page&limit`
- `GET|PATCH|DELETE /api/v1/vendor/products/:id`
- `POST /api/v1/vendor/products/:id/availability` — `{availability}` enum
- `POST /api/v1/vendor/products/:id/publish` / `/unpublish`
- `GET /api/v1/vendor/products/:id/history` — `audit_log` entries (limit 50)
- `POST|PATCH|DELETE /api/v1/vendor/products/:id/variants[/:variantId]`
- `PUT /api/v1/vendor/products/:id/media` — replace ordered media links

## Decisions & rules

### Attribute engine (`attributes.ts`)

- Payload must be a JSON object; **unknown keys are rejected**
  (`UNKNOWN_ATTRIBUTE`) — no free-form attributes.
- `required` definitions must be present and non-null; explicit `null` is
  treated as absent.
- Types: `string` (min_length/max_length), `integer`/`decimal` (min/max,
  inclusive; numbers or decimal strings normalized to numbers), `boolean`,
  `enum` (membership in `allowed_values`), `list` (`item_type`, `min_items`,
  `max_items`, numeric item bounds).
- **Effective definitions = category + ancestors** (recursive CTE, nearest
  category wins on key conflicts) so subcategory products inherit parent
  schemas. Variant `attributes` validate in `partial` mode (required checks
  skipped — required product attributes live on the product).
- Errors are field-level (`{key, code, message}`); HTTP surfaces
  `400 ATTRIBUTE_VALIDATION_FAILED` with up to 5 details in the message.

### Product rules

- **Category policy (FR-CAT-013, DEC-0003):** `category_id` must reference an
  active category with `is_physical_goods=true` AND `allows_services=false`,
  else `400 CATEGORY_NOT_ALLOWED`.
- **Money (DEC-0017):** `price_minor_units` is a non-negative safe integer;
  `currency` is ISO 4217, normalized to uppercase; when omitted it defaults to
  `platform_config['platform.default_currency']` (never hardcoded).
- **Listing limit (FR-CAT-010, DEC-0006):** effective limit = max of
  `platform_config['catalogue.free_listing_limit']` and active
  `vendor_entitlements → entitlements.limits->>'max_products'`; `null` =
  unlimited. Enforced on create (non-deleted product count across all vendor
  stores) and on `pending_review → published` (published count).
- **Slug:** optional custom slug (2–80 lowercase/digits/dashes) or generated
  from name with numeric dedupe (`-2` … `-50`), then a random 8-hex suffix, so
  a generated slug never runs out; unique among non-deleted products.
- **Unique names (DEC-0033):** a store cannot have two non-deleted products with
  the same name, compared case-insensitively with surrounding spaces ignored.
  Create and rename return `409 DUPLICATE_PRODUCT`; the
  `products_store_name_unique` index (migration 0019) backs the check. Other
  stores may use the same name.

### State machine (vendor-initiated subset; state-machines.md §3)

Schema enum: `draft | pending_review | published | rejected | archived |
removed | suspended`.

| From → To | Trigger | Guards |
|-----------|---------|--------|
| draft, rejected, archived → pending_review | `POST /publish` | attributes re-validate |
| pending_review → published | `POST /publish` | completeness: category set, ≥1 media link, attributes valid; listing limit |
| published → archived | `POST /unpublish` | — |
| pending_review → draft | `POST /unpublish` | withdraw from review |
| any live → deleted_at | `DELETE` | draft/rejected/archived only; pending_review/published/suspended → `409 INVALID_STATUS_TRANSITION` |

- **Edit policy:** any content `PATCH` on a `published` product returns it to
  `pending_review` (chosen simple rule — changed content is re-reviewed before
  going public again). `removed`/`suspended` products are not editable.
  Availability and media changes do not trigger re-review.
- `pending_review → published` is currently self-service (pilot placeholder
  for moderator approval — the moderation queue is Wave K; `catalogue.moderate`
  will gate it then). All transitions write `audit_log` entries
  (`product.created/updated/published/unpublished/...`) with actor/action/
  timestamp/metadata.

### Variants & media

- Variants: optional `sku` (globally unique among live variants →
  `409 SKU_TAKEN`), `option_values` object, price/currency/attributes/
  availability/sort_order overrides; max 50 per product. **No stock
  quantities** — availability enum only (DEC-0002).
- `PUT /media` replaces the whole link set transactionally: each asset must
  be owned by the vendor (directly or via one of its stores) **and**
  `status='approved'` → else `400 MEDIA_NOT_ELIGIBLE`. At most one
  `is_primary`; when none flagged the lowest `sort_order` becomes primary.
  Upload/moderation pipeline is Wave G/T10.

## Cross-module reads (documented, read-only)

`vendors`, `stores` (ownership + eligibility), `media_assets` (ownership +
approval), `platform_config`, `vendor_entitlements`, `entitlements`,
`audit_log` (append + read). Same monolith pattern as `vendor.repository.ts`.

## Deferred / out of scope

- Public product discovery/search/detail (T7), media upload (T10),
  moderation approval of `pending_review` (Wave K), product duplication,
  tags/featuring, CSV import, bulk ops, FR-CAT-009 stock-quantity display
  field (no schema column; availability enum only), sub-store product
  scoping beyond ownership.
