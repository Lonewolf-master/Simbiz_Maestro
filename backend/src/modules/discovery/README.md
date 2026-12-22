# Discovery module (T7 — public read models)

Anonymous public discovery endpoints. **No authentication is required**; every
handler is a read-only projection. The SQL layer enforces the public
visibility invariant — non-public entities are indistinguishable from missing
(404 / empty page), so drafts, pending-review, rejected, archived, removed,
suspended products, and products of inactive/suspended/closed stores, vendors,
or non-physical/service categories can never leak.

## Endpoints

| Route | Notes |
|---|---|
| `GET /api/v1/products` | Public product browse. Query: `category` (slug), `include_subcategories=true`, `store` (slug), `min_price`/`max_price` (minor units), `currency` (ISO 4217; defaults to `platform.default_currency` = XAF), `availability`, `q` (text search), `sort`, `attr[<key>]=<value>` (repeatable, OR within a key — see Attribute filters), `page`, `limit` (max 50). |
| `GET /api/v1/products/:slugOrId` | Public product detail by slug **or** UUID. 404 for anything not publicly visible. |
| `GET /api/v1/search` | `q` (required, ≤200 chars), `type=products\|stores\|all` (default `all`), `page`, `limit`. Rate-limited 30 req/min/IP. `type=all` returns `{products: {...}, stores: {...}}` envelopes. |
| `GET /api/v1/stores/:slug/products` | Store catalogue for the public storefront. Same visibility gate as `GET /stores/:slug` (active store + active vendor; sub-stores need `feature.substores`). Accepts the same filters as `/products` except `store`. Owns the path formerly stubbed by the vendor module (T5 placeholder removed). |
| `GET /api/v1/collections/new` | Newest published products (`published_at DESC`). |
| `GET /api/v1/collections/trending` | **Placeholder**: identical ordering to `new` until engagement signals exist (TODO-0051). Response `rule` field discloses this honestly. |

All list responses use the shared pagination envelope
`{items,total,page,limit,total_pages,has_next}`.

## Sort values

`newest` (default; `published_at DESC NULLS LAST, created_at DESC`),
`price_asc`, `price_desc`, `popular_placeholder` (aliases `newest` — honest
placeholder pending engagement metrics, TODO-0051). Anything else → `400`.
When `q` is present with a non-price sort, ordering degrades to
`ts_rank` relevance + recency.

## Search approach (ODP-0010 — proposal, not approved)

PostgreSQL full-text search + trigram, per the documented pilot proposal in
`docs/03-interfaces/integrations.md` §10.1:

- Product predicate: `to_tsvector('simple', name || ' ' || description) @@
  plainto_tsquery('simple', q)` **OR** `name % q` (pg_trgm similarity for typo
  tolerance). Ranking: `ts_rank` DESC, then `published_at`/`created_at` recency.
- Store predicate: FTS on `stores.name`, trigram on `name`, plus
  `vendors.business_name ILIKE` (vendor name is part of the public store
  projection). Ranking: `ts_rank` + `created_at` recency.
- Indexes: migration `0012_discovery_indexes` (GIN tsvector expressions, GIN
  trigram on names, partial browse indexes on `status='published'`).

**Privacy**: query text is used for matching/ranking only. It is never logged,
stored, or forwarded to metrics (DEC-0011). `/search` is rate-limited (30/min/IP)
as the abuse surface.

## Public projection rules

- Products: `id, slug, name, description(_excerpt), price{amount_minor,
  currency}, currency, availability, image_url (first approved image media,
  primary first), category{slug,names}, store{slug,name,logo_url},
  rating{average:null,review_count:0} (placeholder until reviews/T8),
  sponsored:false (reserved for Wave N), share_url=/product/{slug},
  published_at, created_at`.
- Detail adds: full `description`, `attributes` rendered against effective
  category attribute definitions (ancestors inherited, nearest wins; enum
  `allowed_values` may carry `{value,label}` → `value_label` emitted),
  `variants` (public fields only), all `approved` `media` ordered
  (primary first, then `sort_order`), `freshness{published_at,updated_at}`,
  and `store` summary (`slug,name,logo_url,whatsapp_e164,location,share_url`).
  WhatsApp is a public contact channel per DEC-0005; no other vendor contact
  fields are exposed.
- Visibility SQL (shared fragment in `discovery.repository.ts`):
  `products.status='published' AND deleted_at IS NULL`, INNER JOIN active
  physical non-services `categories`, `stores.status='active'`,
  `vendors.status='active'`, both `deleted_at IS NULL`.

## Attribute filters (TP-0603)

`attr[<key>]=<value>` params filter products by exact attribute equality
(`p.attributes ->> key IN (values)`). Repeated params OR within a key; distinct
keys AND. Max 10 keys, 20 values/key, 100 chars/value.

- Keys must be `is_filterable` attribute definitions — with `category`, the
  category's *effective* schema (ancestors inherited, nearest wins); without
  it, the taxonomy-wide filterable set. Unknown/non-filterable keys → `400`.
- With `category`, values are validated against the definition: enum
  membership, `true`/`false` for booleans, numeric parse + `validation.min/max`
  for integer/decimal. The global scope validates keys only (the same key may
  be defined differently across categories).
- Only scalar types are meaningful; `list` attributes should not be flagged
  `is_filterable` (the admin UI does not prevent it — equality on lists simply
  matches the serialized JSON text).

## Collections & ranking honesty

- `new` = `published_at DESC NULLS LAST, created_at DESC` — real rule.
- `trending` = **same ordering as `new`** — placeholder until engagement
  signals (likes/saves/inquiries/views) exist; tracked as TODO-0051. The
  response `rule` field says `placeholder_same_as_new_pending_engagement_signals`.
- `sort=popular_placeholder` likewise aliases `newest`.
- Every item carries `sponsored:false`; `sponsored_slots_reserved:true` marks
  the reserved advertising slots (Wave N) without fabricating placements.
- `rating` is always `{average:null, review_count:0}` — structure reserved for
  the reviews capability (T8); no fake scores.

## Discovery metrics

`GET /products`, `GET /stores/:slug/products`, `GET /search`, and
`GET /collections/:kind` fire-and-forget upsert into
`daily_discovery_metrics` (`metric_date`, `category_id` — NULL = all
categories, `requests`, `no_result`). Update-then-insert keeps it race-safe
against the COALESCE expression unique index. **No query text, user identity,
or IP is ever stored** (DEC-0011). Failures are swallowed — metrics never
affect public reads.

## Cross-module notes

All access is read-only SQL over `products`, `product_variants`,
`product_media`, `categories`, `category_attribute_definitions`, `stores`,
`vendors`, `media_assets`, `platform_config`, `daily_discovery_metrics` —
documented in `discovery.repository.ts`. The owning modules do not yet expose
narrow interfaces (same monolith pattern as vendor/catalogue). The
`feature.substores` gate is duplicated from the vendor module's public-store
rule; the vendor module's `/stores/:slug/products` placeholder route was
removed in T7 so this module owns the path.

## Deferred

- ODP-0010 search-engine decision (external engine, synonyms, facets, typo
  suggestions, "near me") — pilot ships PG FTS + pg_trgm only.
- Real trending/popular ranking — TODO-0051 pending engagement events.
- Rating aggregates — T8 (social engagement & reviews).
- Sponsored placements — Wave N advertising.
- Location filtering and richer no-result intelligence — TODO-0050 remainder.
