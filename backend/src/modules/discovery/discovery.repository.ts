import type { Pool } from 'pg'

/**
 * Data access for the discovery module (T7: public read models).
 *
 * Owns NO tables — every query is a documented read-only projection over the
 * catalogue (`products`, `product_variants`, `product_media`, `categories`,
 * `category_attribute_definitions`), vendor (`stores`, `vendors`), media
 * (`media_assets`), and analytics (`daily_discovery_metrics`,
 * `platform_config`) tables, following the same monolith read-only pattern as
 * `vendor.repository.ts` / `catalogue.repository.ts`.
 *
 * Public visibility invariant (enforced in SQL, never in the client):
 *   products.status = 'published' AND products.deleted_at IS NULL
 *   AND categories row is active, physical-goods, and not services-flagged
 *   AND stores.status = 'active' AND s.visibility = 'published' AND stores.deleted_at IS NULL
 *   AND vendors.status = 'active' AND s.visibility = 'published' AND vendors.deleted_at IS NULL
 * Non-public products resolve to "not found" — existence is never leaked.
 *
 * Privacy (DEC-0011): discovery metrics record date + category + counters
 * only. Query text, user identity, IP, and session data are never stored.
 */

export type ProductSort = 'newest' | 'price_asc' | 'price_desc' | 'popular' | 'popular_placeholder'
export type SearchType = 'products' | 'stores' | 'all'
export type CollectionKind = 'new' | 'trending'

export interface PublicProductFilters {
  categorySlug?: string | undefined
  includeSubcategories?: boolean | undefined
  storeSlug?: string | undefined
  storeId?: string | undefined
  minPrice?: number | undefined
  maxPrice?: number | undefined
  currency?: string | undefined
  availability?: string | undefined
  q?: string | undefined
  /** Attribute-equality filters: attr key → allowed scalar values (OR within
   * a key, AND across keys). Keys are pre-validated as filterable definitions
   * by the controller; values are compared as text via jsonb `->>`. */
  attributes?: Record<string, string[]> | undefined
  /** Only products of stores this user follows (Updates community feed). */
  followedBy?: string | undefined
  sort: ProductSort
  page: number
  limit: number
}

export interface PublicProductRow {
  id: string
  slug: string
  name: string
  description: string | null
  category_id: string | null
  /** Raw vendor-authored attributes jsonb; rendered against category defs in the view layer. */
  attributes: Record<string, unknown>
  /** Internal join key for detail hydration; never serialized to clients. */
  store_id: string
  price_minor_units: number
  currency: string
  availability: string
  published_at: Date | null
  created_at: Date
  updated_at: Date
  category_slug: string | null
  category_names: Record<string, unknown> | null
  store_slug: string | null
  store_name: string | null
  store_logo_url: string | null
  image_url: string | null
  image_kind: string | null
  /** Public engagement counters (likes, visible comments). */
  like_count: number
  comment_count: number
}

export interface PublicVariantRow {
  id: string
  sku: string | null
  option_values: Record<string, unknown>
  price_minor_units: number | null
  currency: string | null
  availability: string
  sort_order: number
  created_at: Date
  updated_at: Date
}

export interface PublicMediaRow {
  id: string
  media_id: string
  sort_order: number
  is_primary: boolean
  provider: string
  secure_url: string
  url: string | null
  kind: string
}

export interface AttributeDefinitionRow {
  category_id: string
  key: string
  label: Record<string, unknown>
  type: string
  required: boolean
  allowed_values: unknown[] | null
  unit: string | null
  sort_order: number
  is_filterable: boolean
  validation: Record<string, unknown>
}

export interface PublicStoreSummaryRow {
  slug: string
  name: string
  whatsapp_e164: string | null
  city: string | null
  area: string | null
  country: string | null
  logo_url: string | null
  // DEC-0007: separate business-verification / training-certification
  // statuses for trust badges (TP-0804).
  verification_status: string
  certification_status: string
}

export interface PublicStoreSearchRow {
  id: string
  slug: string
  name: string
  description: string | null
  is_main: boolean
  created_at: Date
  logo_url: string | null
  published_product_count: number
}

export interface PublicStoreGateRow {
  id: string
  slug: string
  name: string
  is_main: boolean
  category_id: string | null
}

const PRODUCT_FROM = `
  FROM products p
  JOIN categories cat
    ON cat.id = p.category_id
   AND cat.is_active
   AND cat.is_physical_goods
   AND NOT cat.allows_services
  JOIN stores s
    ON s.id = p.store_id
   AND s.deleted_at IS NULL
   AND s.status = 'active' AND s.visibility = 'published'
  JOIN vendors v
    ON v.id = s.vendor_id
   AND v.deleted_at IS NULL
   AND v.status = 'active'
  LEFT JOIN media_assets logo
    ON logo.id = s.logo_media_id
   AND logo.status = 'approved'
   AND logo.deleted_at IS NULL
  LEFT JOIN LATERAL (
    SELECT ma.secure_url AS image_url, ma.kind AS image_kind
    FROM product_media pm
    JOIN media_assets ma ON ma.id = pm.media_id
    WHERE pm.product_id = p.id
      AND ma.status = 'approved'
      AND ma.deleted_at IS NULL
      AND ma.kind = 'image'
    ORDER BY pm.is_primary DESC, pm.sort_order ASC, pm.created_at ASC
    LIMIT 1
  ) img ON true
  WHERE p.status = 'published'
    AND p.deleted_at IS NULL
`

const PRODUCT_SELECT = `
  SELECT p.id, p.slug, p.name, p.description, p.category_id, p.store_id, p.attributes,
         p.price_minor_units, p.currency, p.availability,
         p.published_at, p.created_at, p.updated_at,
         cat.slug AS category_slug, cat.names AS category_names,
         s.slug AS store_slug, s.name AS store_name,
         logo.secure_url AS store_logo_url,
         img.image_url, img.image_kind,
         (SELECT count(*) FROM likes lk
           WHERE lk.target_type = 'product' AND lk.target_id = p.id AND lk.deleted_at IS NULL) AS like_count,
         (SELECT count(*) FROM comments cm
           WHERE cm.target_type = 'product' AND cm.target_id = p.id
             AND cm.deleted_at IS NULL AND cm.status = 'visible') AS comment_count
  ${PRODUCT_FROM}
`

/** ORDER BY for the public product list. When a text query is present the
 * default `newest` sort degrades to relevance (ts_rank) + recency — explicit
 * price sorts still win. `popular` ranks by all-time engagement
 * (likes + 2×saves + 2×comments, same weights as the trending collection),
 * then recency. `popular_placeholder` is kept as a backward-compatible alias
 * of `popular`. */
function orderClause(sort: ProductSort, qPlaceholder: string | null): string {
  if (qPlaceholder !== null && sort !== 'price_asc' && sort !== 'price_desc') {
    return `ORDER BY ts_rank(
              to_tsvector('simple', p.name || ' ' || COALESCE(p.description, '')),
              plainto_tsquery('simple', ${qPlaceholder})
            ) DESC,
            p.published_at DESC NULLS LAST,
            p.created_at DESC,
            p.id ASC`
  }
  switch (sort) {
    case 'price_asc':
      return 'ORDER BY p.price_minor_units ASC, p.created_at DESC, p.id ASC'
    case 'price_desc':
      return 'ORDER BY p.price_minor_units DESC, p.created_at DESC, p.id ASC'
    case 'popular':
    case 'popular_placeholder':
      return `ORDER BY (
                (SELECT count(*) FROM likes l WHERE l.target_type = 'product' AND l.target_id = p.id AND l.deleted_at IS NULL)
                + 2 * (SELECT count(*) FROM saves sv WHERE sv.target_type = 'product' AND sv.target_id = p.id AND sv.deleted_at IS NULL)
                + 2 * (SELECT count(*) FROM comments c WHERE c.target_type = 'product' AND c.target_id = p.id
                         AND c.deleted_at IS NULL AND c.status = 'visible')
              ) DESC,
              p.published_at DESC NULLS LAST, p.created_at DESC, p.id ASC`
    case 'newest':
    default:
      return 'ORDER BY p.published_at DESC NULLS LAST, p.created_at DESC, p.id ASC'
  }
}

function mapProductRow(row: Record<string, unknown>): PublicProductRow {
  return {
    id: row.id as string,
    slug: row.slug as string,
    name: row.name as string,
    description: (row.description as string | null) ?? null,
    category_id: (row.category_id as string | null) ?? null,
    store_id: row.store_id as string,
    attributes: (row.attributes as Record<string, unknown>) ?? {},
    price_minor_units: Number(row.price_minor_units),
    currency: row.currency as string,
    availability: row.availability as string,
    published_at: (row.published_at as Date | null) ?? null,
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
    category_slug: (row.category_slug as string | null) ?? null,
    category_names: (row.category_names as Record<string, unknown> | null) ?? null,
    store_slug: (row.store_slug as string | null) ?? null,
    store_name: (row.store_name as string | null) ?? null,
    store_logo_url: (row.store_logo_url as string | null) ?? null,
    image_url: (row.image_url as string | null) ?? null,
    image_kind: (row.image_kind as string | null) ?? null,
    like_count: Number(row.like_count ?? 0),
    comment_count: Number(row.comment_count ?? 0),
  }
}

function mapVariantRow(row: Record<string, unknown>): PublicVariantRow {
  return {
    id: row.id as string,
    sku: (row.sku as string | null) ?? null,
    option_values: (row.option_values as Record<string, unknown>) ?? {},
    price_minor_units: row.price_minor_units === null || row.price_minor_units === undefined
      ? null
      : Number(row.price_minor_units),
    currency: (row.currency as string | null) ?? null,
    availability: row.availability as string,
    sort_order: Number(row.sort_order ?? 0),
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

function mapMediaRow(row: Record<string, unknown>): PublicMediaRow {
  return {
    id: row.id as string,
    media_id: row.media_id as string,
    sort_order: Number(row.sort_order ?? 0),
    is_primary: Boolean(row.is_primary),
    provider: row.provider as string,
    secure_url: row.secure_url as string,
    url: (row.url as string | null) ?? null,
    kind: row.kind as string,
  }
}

function mapAttributeRow(row: Record<string, unknown>): AttributeDefinitionRow {
  return {
    category_id: row.category_id as string,
    key: row.key as string,
    label: (row.label as Record<string, unknown>) ?? {},
    type: row.type as string,
    required: Boolean(row.required),
    allowed_values: Array.isArray(row.allowed_values) ? row.allowed_values : null,
    unit: (row.unit as string | null) ?? null,
    sort_order: Number(row.sort_order ?? 0),
    is_filterable: Boolean(row.is_filterable),
    validation: (row.validation as Record<string, unknown>) ?? {},
  }
}

function mapStoreSummaryRow(row: Record<string, unknown>): PublicStoreSummaryRow {
  return {
    slug: row.slug as string,
    name: row.name as string,
    whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
    city: (row.city as string | null) ?? null,
    area: (row.area as string | null) ?? null,
    country: (row.country as string | null) ?? null,
    logo_url: (row.logo_url as string | null) ?? null,
    verification_status: row.verification_status as string,
    certification_status: row.certification_status as string,
  }
}

function mapStoreSearchRow(row: Record<string, unknown>): PublicStoreSearchRow {
  return {
    id: row.id as string,
    slug: row.slug as string,
    name: row.name as string,
    description: (row.description as string | null) ?? null,
    is_main: Boolean(row.is_main),
    created_at: row.created_at as Date,
    logo_url: (row.logo_url as string | null) ?? null,
    published_product_count: Number(row.published_product_count ?? 0),
  }
}

function mapStoreGateRow(row: Record<string, unknown>): PublicStoreGateRow {
  return {
    id: row.id as string,
    slug: row.slug as string,
    name: row.name as string,
    is_main: Boolean(row.is_main),
    category_id: (row.category_id as string | null) ?? null,
  }
}

export interface PublicStoreListRow extends PublicStoreSearchRow {
  follower_count: number
  city: string | null
  area: string | null
}

/** What a shared store link shows in WhatsApp and other apps (link preview). */
export interface StorePreviewRow {
  slug: string
  name: string
  description: string | null
  is_main: boolean
  city: string | null
  area: string | null
  country: string | null
  banner_url: string | null
  logo_url: string | null
  published_product_count: number
}

export interface DiscoveryRepository {
  /** Public product browse. Returns an empty page (never an error) when the
   * category/store slug does not resolve to a public entity. */
  listPublicProducts(filters: PublicProductFilters): Promise<{ items: PublicProductRow[]; total: number }>
  /** Public product detail by slug or UUID; null when not publicly visible. */
  findPublicProductBySlugOrId(ref: string): Promise<PublicProductRow | null>
  listPublicVariants(productId: string): Promise<PublicVariantRow[]>
  listPublicMedia(productId: string): Promise<PublicMediaRow[]>
  /** Effective attribute definitions (category + ancestors, nearest wins). */
  listEffectiveAttributeDefinitions(categoryId: string): Promise<AttributeDefinitionRow[]>
  findPublicStoreSummary(storeId: string): Promise<PublicStoreSummaryRow | null>
  /** Resolves a store slug through the public visibility gate (active store,
   * active vendor, sub-stores behind feature.substores). Null = not public. */
  findPublicStoreBySlug(slug: string): Promise<PublicStoreGateRow | null>
  searchProducts(q: string, page: number, limit: number): Promise<{ items: PublicProductRow[]; total: number }>
  searchStores(q: string, page: number, limit: number): Promise<{ items: PublicStoreSearchRow[]; total: number }>
  /** Collection rails. `new` = published_at desc; `trending` = 14-day
   * engagement score (likes + 2×saves + 2×comments) blended with freshness,
   * falling back to recency when there is no engagement. */
  listCollectionProducts(kind: CollectionKind, limit: number): Promise<PublicProductRow[]>
  /** Public store directory (main stores; sub-stores behind feature.substores). */
  listPublicStores(options: { sort: 'popular' | 'new'; page: number; limit: number }): Promise<{ items: PublicStoreListRow[]; total: number }>
  /** Resolves a category slug to its id when it is publicly listable
   * (active, physical-goods, not services). Used for metrics bucketing. */
  findPublicCategoryIdBySlug(slug: string): Promise<string | null>
  /** Distinct attribute keys flagged is_filterable anywhere in the taxonomy —
   * the allow-list for public `attr[...]` product filters (TP-0603). */
  listAllFilterableAttributeKeys(): Promise<string[]>
  getConfigValue(key: string): Promise<unknown>
  /** A public store's name, place and images for its link preview, through the
   * same gate as findPublicStoreBySlug (the caller applies feature.substores). */
  findStorePreview(slug: string): Promise<StorePreviewRow | null>
  /** Fire-and-forget aggregate counter (date + category + counters only). */
  recordDiscoveryMetric(categoryId: string | null, noResult: boolean): Promise<void>
}

export function createDiscoveryRepository(pool: Pick<Pool, 'query'>): DiscoveryRepository {
  /** Appends filter clauses to `clauses`/`params`; returns the placeholder
   * used for the `q` text (null when absent) so ORDER BY can reuse it. */
  function buildProductFilters(
    filters: PublicProductFilters,
    clauses: string[],
    params: unknown[],
  ): string | null {
    const push = (value: unknown) => {
      params.push(value)
      return `$${params.length}`
    }

    if (filters.storeId !== undefined) {
      clauses.push(`s.id = ${push(filters.storeId)}`)
    } else if (filters.storeSlug !== undefined) {
      clauses.push(`s.slug = ${push(filters.storeSlug)}`)
    }

    if (filters.followedBy !== undefined) {
      clauses.push(`EXISTS (SELECT 1 FROM follows f
        WHERE f.store_id = s.id AND f.user_id = ${push(filters.followedBy)} AND f.deleted_at IS NULL)`)
    }

    if (filters.categorySlug !== undefined) {
      if (filters.includeSubcategories === true) {
        clauses.push(`p.category_id IN (
          WITH RECURSIVE cat_tree AS (
            SELECT id FROM categories
            WHERE slug = ${push(filters.categorySlug)}
              AND is_active AND is_physical_goods AND NOT allows_services
            UNION ALL
            SELECT c.id FROM categories c
            JOIN cat_tree t ON c.parent_id = t.id
            WHERE c.is_active AND c.is_physical_goods AND NOT c.allows_services
          )
          SELECT id FROM cat_tree
        )`)
      } else {
        clauses.push(`p.category_id = (
          SELECT id FROM categories
          WHERE slug = ${push(filters.categorySlug)}
            AND is_active AND is_physical_goods AND NOT allows_services
          LIMIT 1
        )`)
      }
    }

    if (filters.minPrice !== undefined) {
      clauses.push(`p.price_minor_units >= ${push(filters.minPrice)}`)
    }
    if (filters.maxPrice !== undefined) {
      clauses.push(`p.price_minor_units <= ${push(filters.maxPrice)}`)
    }
    if (filters.currency !== undefined) {
      clauses.push(`p.currency = ${push(filters.currency)}`)
    }
    if (filters.availability !== undefined) {
      clauses.push(`p.availability = ${push(filters.availability)}`)
    }
    if (filters.q !== undefined && filters.q !== '') {
      const placeholder = push(filters.q)
      clauses.push(`(
        to_tsvector('simple', p.name || ' ' || COALESCE(p.description, ''))
          @@ plainto_tsquery('simple', ${placeholder})
        OR p.name % ${placeholder}
      )`)
      // Note: q placeholder must be returned for ORDER BY; attribute clauses
      // are appended before this point so they never disturb it.
      return placeholder
    }
    return null
  }

  /** Appends attribute-equality clauses. Runs before the `q` clause so the
   * returned text-query placeholder stays last in the params list. */
  function buildAttributeFilters(
    attributes: Record<string, string[]>,
    clauses: string[],
    params: unknown[],
  ): void {
    const push = (value: unknown) => {
      params.push(value)
      return `$${params.length}`
    }
    for (const [key, values] of Object.entries(attributes)) {
      if (values.length === 0) continue
      const keyPlaceholder = push(key)
      const valuePlaceholders = values.map((v) => push(v)).join(', ')
      clauses.push(`(p.attributes ->> ${keyPlaceholder}) IN (${valuePlaceholders})`)
    }
  }

  async function runProductQuery(
    filters: PublicProductFilters,
  ): Promise<{ items: PublicProductRow[]; total: number }> {
    const clauses: string[] = []
    const params: unknown[] = []
    const qPlaceholder = buildProductFilters(filters, clauses, params)
    if (filters.attributes !== undefined) {
      buildAttributeFilters(filters.attributes, clauses, params)
    }
    const where = clauses.length === 0 ? '' : `AND ${clauses.join('\n    AND ')}`
    const order = orderClause(filters.sort, qPlaceholder)

    const countResult = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count ${PRODUCT_FROM} ${where}`,
      params,
    )
    const total = Number(countResult.rows[0]?.count ?? 0)

    const limitPlaceholder = `$${params.length + 1}`
    const offsetPlaceholder = `$${params.length + 2}`
    const itemsResult = await pool.query<Record<string, unknown>>(
      `${PRODUCT_SELECT} ${where}\n    ${order}\n    LIMIT ${limitPlaceholder} OFFSET ${offsetPlaceholder}`,
      [...params, filters.limit, (filters.page - 1) * filters.limit],
    )
    return { items: itemsResult.rows.map(mapProductRow), total }
  }

  return {
    async listPublicProducts(filters) {
      // Unresolvable public slugs produce an empty page, not an error.
      if (filters.categorySlug !== undefined) {
        const category = await pool.query<{ id: string }>(
          `SELECT id FROM categories
           WHERE slug = $1 AND is_active AND is_physical_goods AND NOT allows_services
           LIMIT 1`,
          [filters.categorySlug],
        )
        if (category.rows[0] === undefined) return { items: [], total: 0 }
      }
      if (filters.storeSlug !== undefined) {
        const store = await pool.query<{ id: string; is_main: boolean }>(
          `SELECT s.id, s.is_main FROM stores s
           JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
           WHERE s.slug = $1 AND s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
           LIMIT 1`,
          [filters.storeSlug],
        )
        const row = store.rows[0]
        if (row === undefined) return { items: [], total: 0 }
        // Same sub-store gate as the public store endpoints (feature.substores).
        if (!row.is_main) {
          const flag = await pool.query<{ value: unknown }>(
            `SELECT value FROM platform_config WHERE key = 'feature.substores' LIMIT 1`,
          )
          if (flag.rows[0]?.value !== true) return { items: [], total: 0 }
        }
      }
      return runProductQuery(filters)
    },

    async findPublicProductBySlugOrId(ref) {
      const result = await pool.query<Record<string, unknown>>(
        `${PRODUCT_SELECT}
         AND (p.slug = $1 OR p.id::text = $1)
         LIMIT 1`,
        [ref],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapProductRow(row)
    },

    async listPublicVariants(productId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT id, sku, option_values, price_minor_units, currency,
                availability, sort_order, created_at, updated_at
         FROM product_variants
         WHERE product_id = $1 AND deleted_at IS NULL
         ORDER BY sort_order ASC, created_at ASC`,
        [productId],
      )
      return result.rows.map(mapVariantRow)
    },

    async listPublicMedia(productId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT pm.id, pm.media_id, pm.sort_order, pm.is_primary,
                ma.provider, ma.secure_url, ma.url, ma.kind
         FROM product_media pm
         JOIN media_assets ma ON ma.id = pm.media_id
         WHERE pm.product_id = $1
           AND ma.status = 'approved'
           AND ma.deleted_at IS NULL
         ORDER BY pm.is_primary DESC, pm.sort_order ASC, pm.created_at ASC`,
        [productId],
      )
      return result.rows.map(mapMediaRow)
    },

    async listEffectiveAttributeDefinitions(categoryId) {
      const result = await pool.query<Record<string, unknown>>(
        `WITH RECURSIVE chain AS (
           SELECT id, parent_id, 0 AS depth
           FROM categories WHERE id = $1
           UNION ALL
           SELECT c.id, c.parent_id, chain.depth + 1
           FROM categories c
           JOIN chain ON c.id = chain.parent_id
           WHERE chain.depth < 20
         )
         SELECT d.category_id, d.key, d.label, d.type, d.required,
                d.allowed_values, d.unit, d.sort_order, d.is_filterable,
                d.validation, chain.depth AS chain_depth
         FROM category_attribute_definitions d
         JOIN chain ON chain.id = d.category_id
         ORDER BY chain.depth ASC, d.sort_order ASC, d.key ASC`,
        [categoryId],
      )
      // Nearest category wins on key conflicts (same rule as catalogue).
      const seen = new Set<string>()
      const records: AttributeDefinitionRow[] = []
      for (const row of result.rows) {
        const mapped = mapAttributeRow(row)
        if (seen.has(mapped.key)) continue
        seen.add(mapped.key)
        records.push(mapped)
      }
      return records
    },

    async findPublicStoreSummary(storeId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT s.slug, s.name, s.whatsapp_e164, s.city, s.area, s.country,
                logo.secure_url AS logo_url,
                v.verification_status, v.certification_status
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
         LEFT JOIN media_assets logo
           ON logo.id = s.logo_media_id
          AND logo.status = 'approved'
          AND logo.deleted_at IS NULL
         WHERE s.id = $1 AND s.deleted_at IS NULL`,
        [storeId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapStoreSummaryRow(row)
    },

    async findStorePreview(slug) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT s.slug, s.name, s.description, s.is_main, s.city, s.area, s.country,
                banner.secure_url AS banner_url, logo.secure_url AS logo_url,
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.id AND p.status = 'published' AND p.deleted_at IS NULL) AS published_product_count
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
         LEFT JOIN media_assets banner
           ON banner.id = s.banner_media_id AND banner.status = 'approved'
          AND banner.deleted_at IS NULL AND banner.kind = 'image'
         LEFT JOIN media_assets logo
           ON logo.id = s.logo_media_id AND logo.status = 'approved'
          AND logo.deleted_at IS NULL AND logo.kind = 'image'
         WHERE s.slug = $1 AND s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
         LIMIT 1`,
        [slug],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        slug: String(row.slug),
        name: String(row.name),
        description: (row.description as string | null) ?? null,
        is_main: Boolean(row.is_main),
        city: (row.city as string | null) ?? null,
        area: (row.area as string | null) ?? null,
        country: (row.country as string | null) ?? null,
        banner_url: (row.banner_url as string | null) ?? null,
        logo_url: (row.logo_url as string | null) ?? null,
        published_product_count: Number(row.published_product_count ?? 0),
      }
    },

    async findPublicStoreBySlug(slug) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT s.id, s.slug, s.name, s.is_main, s.category_id
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
         WHERE s.slug = $1 AND s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
         LIMIT 1`,
        [slug],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapStoreGateRow(row)
    },

    async searchProducts(q, page, limit) {
      const params: unknown[] = [q]
      const where = `
        AND (
          to_tsvector('simple', p.name || ' ' || COALESCE(p.description, ''))
            @@ plainto_tsquery('simple', $1)
          OR p.name % $1
        )`
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count ${PRODUCT_FROM} ${where}`,
        params,
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      params.push(limit, (page - 1) * limit)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `${PRODUCT_SELECT} ${where}
         ORDER BY ts_rank(
           to_tsvector('simple', p.name || ' ' || COALESCE(p.description, '')),
           plainto_tsquery('simple', $1)
         ) DESC,
         p.published_at DESC NULLS LAST,
         p.created_at DESC,
         p.id ASC
         LIMIT $2 OFFSET $3`,
        params,
      )
      return { items: itemsResult.rows.map(mapProductRow), total }
    },

    async searchStores(q, page, limit) {
      const substoresEnabled = await pool.query<{ value: unknown }>(
        `SELECT value FROM platform_config WHERE key = 'feature.substores' LIMIT 1`,
      )
      const substores = substoresEnabled.rows[0]?.value === true
      const where = `
        AND (s.is_main OR $2::boolean)
        AND (
          to_tsvector('simple', s.name) @@ plainto_tsquery('simple', $1)
          OR s.name % $1
          OR v.business_name ILIKE '%' || $1 || '%'
        )`
      const from = `
        FROM stores s
        JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
        LEFT JOIN media_assets logo
          ON logo.id = s.logo_media_id AND logo.status = 'approved' AND logo.deleted_at IS NULL
        WHERE s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
          ${where}`
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count ${from}`,
        [q, substores],
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT s.id, s.slug, s.name, s.description, s.is_main, s.created_at,
                logo.secure_url AS logo_url,
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.id AND p.status = 'published'
                    AND p.deleted_at IS NULL) AS published_product_count
         ${from}
         ORDER BY ts_rank(to_tsvector('simple', s.name), plainto_tsquery('simple', $1)) DESC,
                  s.created_at DESC, s.id ASC
         LIMIT $3 OFFSET $4`,
        [q, substores, limit, (page - 1) * limit],
      )
      return { items: itemsResult.rows.map(mapStoreSearchRow), total }
    },

    async listCollectionProducts(kind, limit) {
      if (kind === 'new') {
        const result = await pool.query<Record<string, unknown>>(
          `${PRODUCT_SELECT}
           ORDER BY p.published_at DESC NULLS LAST, p.created_at DESC, p.id ASC
           LIMIT $1`,
          [limit],
        )
        return result.rows.map(mapProductRow)
      }
      // Trending (FR-DISC-006/010): recent engagement blended with freshness
      // so newer vendors still surface; ties fall back to recency.
      const result = await pool.query<Record<string, unknown>>(
        `${PRODUCT_SELECT}
         ORDER BY (
           (SELECT count(*) FROM likes l WHERE l.target_type = 'product' AND l.target_id = p.id
              AND l.deleted_at IS NULL AND l.created_at > now() - interval '14 days')
           + 2 * (SELECT count(*) FROM saves sv WHERE sv.target_type = 'product' AND sv.target_id = p.id
              AND sv.deleted_at IS NULL AND sv.created_at > now() - interval '14 days')
           + 2 * (SELECT count(*) FROM comments c WHERE c.target_type = 'product' AND c.target_id = p.id
              AND c.deleted_at IS NULL AND c.status = 'visible' AND c.created_at > now() - interval '14 days')
         ) / (1 + extract(epoch FROM (now() - COALESCE(p.published_at, p.created_at))) / 604800.0) DESC,
         p.published_at DESC NULLS LAST, p.created_at DESC, p.id ASC
         LIMIT $1`,
        [limit],
      )
      return result.rows.map(mapProductRow)
    },

    async listPublicStores(options) {
      const substoresEnabled = await pool.query<{ value: unknown }>(
        `SELECT value FROM platform_config WHERE key = 'feature.substores' LIMIT 1`,
      )
      const substores = substoresEnabled.rows[0]?.value === true
      const from = `
        FROM stores s
        JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
        LEFT JOIN media_assets logo
          ON logo.id = s.logo_media_id AND logo.status = 'approved' AND logo.deleted_at IS NULL
        WHERE s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
          AND (s.is_main OR $1::boolean)`
      const countResult = await pool.query<{ count: string }>(`SELECT count(*)::text AS count ${from}`, [substores])
      const order = options.sort === 'popular'
        ? 'ORDER BY follower_count DESC, published_product_count DESC, s.created_at DESC, s.id ASC'
        : 'ORDER BY s.created_at DESC, s.id ASC'
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT s.id, s.slug, s.name, s.description, s.is_main, s.created_at, s.city, s.area,
                logo.secure_url AS logo_url,
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.id AND p.status = 'published' AND p.deleted_at IS NULL) AS published_product_count,
                (SELECT count(*) FROM follows f
                  WHERE f.store_id = s.id AND f.deleted_at IS NULL) AS follower_count
         ${from}
         ${order}
         LIMIT $2 OFFSET $3`,
        [substores, options.limit, (options.page - 1) * options.limit],
      )
      return {
        items: itemsResult.rows.map((row) => ({
          ...mapStoreSearchRow(row),
          follower_count: Number(row.follower_count ?? 0),
          city: (row.city as string | null) ?? null,
          area: (row.area as string | null) ?? null,
        })),
        total: Number(countResult.rows[0]?.count ?? 0),
      }
    },

    async findPublicCategoryIdBySlug(slug) {
      const result = await pool.query<{ id: string }>(
        `SELECT id FROM categories
         WHERE slug = $1 AND is_active AND is_physical_goods AND NOT allows_services
         LIMIT 1`,
        [slug],
      )
      return result.rows[0]?.id ?? null
    },

    async listAllFilterableAttributeKeys() {
      const result = await pool.query<{ key: string }>(
        `SELECT DISTINCT key FROM category_attribute_definitions WHERE is_filterable`,
      )
      return result.rows.map((row) => row.key)
    },

    async getConfigValue(key) {
      const result = await pool.query<{ value: unknown }>(
        `SELECT value FROM platform_config WHERE key = $1 LIMIT 1`,
        [key],
      )
      return result.rows[0]?.value
    },

    async recordDiscoveryMetric(categoryId, noResult) {
      // Upsert-lite: UPDATE first (the common case), INSERT on miss. The
      // expression unique index on (metric_date, COALESCE(category_id, ...))
      // plus ON CONFLICT DO NOTHING makes the insert race-safe.
      const updated = await pool.query(
        `UPDATE daily_discovery_metrics
         SET requests = requests + 1,
             no_result = no_result + $2,
             updated_at = now()
         WHERE metric_date = CURRENT_DATE
           AND category_id IS NOT DISTINCT FROM $1`,
        [categoryId, noResult ? 1 : 0],
      )
      if ((updated.rowCount ?? 0) === 0) {
        await pool.query(
          `INSERT INTO daily_discovery_metrics (metric_date, category_id, requests, no_result)
           VALUES (CURRENT_DATE, $1, 1, $2)
           ON CONFLICT DO NOTHING`,
          [categoryId, noResult ? 1 : 0],
        )
      }
    },
  }
}
