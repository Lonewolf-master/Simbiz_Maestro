import type { Pool, PoolClient } from 'pg'
import { endActivityOn } from '../../platform/database/end-activity.ts'
import type { AttributeDefinition } from './attributes.ts'
import {
  notifyStoreFollowers as notifyPlatformFollowers,
  type FollowerNotificationInput,
} from '../../platform/notifications.ts'

/**
 * Data access for the catalogue module (T6). Owns `categories`,
 * `category_attribute_definitions`, `products`, `product_variants`,
 * `product_media`, and `reports`.
 *
 * Documented cross-module READ-ONLY queries (monolith pragmatism, same pattern
 * as vendor.repository.ts — the owning modules do not yet expose interfaces):
 * - `vendors` / `stores`: store→vendor→user ownership resolution and vendor
 *   status/eligibility checks for product writes.
 * - `media_assets`: ownership + `approved` status verification for media links
 *   (upload/moderation pipeline is Wave G/T10).
 * - `platform_config`: `platform.default_currency`,
 *   `catalogue.free_listing_limit`, and feature flags.
 * - `vendor_entitlements` + `entitlements`: listing-limit resolution
 *   (DEC-0006 configurable limits; `limits->>'max_products'`).
 * - `audit_log`: append-only history reads/writes (same writer as identity).
 */

export type ProductStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'rejected'
  | 'archived'
  | 'removed'
  | 'suspended'

export type ProductAvailability =
  | 'available'
  | 'out_of_stock'
  | 'temporarily_unavailable'
  | 'discontinued'
  | 'made_to_order'

export const PRODUCT_STATUSES: readonly ProductStatus[] = [
  'draft',
  'pending_review',
  'published',
  'rejected',
  'archived',
  'removed',
  'suspended',
]

export const PRODUCT_AVAILABILITIES: readonly ProductAvailability[] = [
  'available',
  'out_of_stock',
  'temporarily_unavailable',
  'discontinued',
  'made_to_order',
]

export interface CategoryRecord {
  id: string
  parent_id: string | null
  slug: string
  names: Record<string, unknown>
  description: string | null
  sort_order: number
  is_active: boolean
  is_physical_goods: boolean
  allows_services: boolean
  created_at: Date
  updated_at: Date
}

export interface AttributeDefinitionRecord extends AttributeDefinition {
  id: string
  category_id: string
  label: Record<string, unknown>
  sort_order: number
  is_filterable: boolean
  created_at: Date
  updated_at: Date
}

export interface ProductRecord {
  id: string
  store_id: string
  category_id: string | null
  name: string
  slug: string
  description: string | null
  price_minor_units: number
  currency: string
  status: ProductStatus
  availability: ProductAvailability
  attributes: Record<string, unknown>
  published_at: Date | null
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

export interface ProductVariantRecord {
  id: string
  product_id: string
  sku: string | null
  option_values: Record<string, unknown>
  price_minor_units: number | null
  currency: string | null
  attributes: Record<string, unknown>
  availability: ProductAvailability
  sort_order: number
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

export interface ProductMediaRecord {
  id: string
  product_id: string
  media_id: string
  sort_order: number
  is_primary: boolean
  created_at: Date
}

export interface LinkedMediaAsset {
  id: string
  provider: string
  secure_url: string
  url: string | null
  kind: string
  status: string
  owner_user_id: string | null
  store_id: string | null
}

export interface OwnedStoreContext {
  store: {
    id: string
    vendor_id: string
    name: string
    slug: string
    status: string
  }
  vendor: {
    id: string
    user_id: string
    status: string
  }
}

export interface AuditEntry {
  id: string
  actor_user_id: string | null
  action: string
  target_type: string
  target_id: string | null
  metadata: Record<string, unknown>
  created_at: Date
}

export interface CreateProductInput {
  storeId: string
  categoryId: string
  name: string
  slug: string
  description: string
  priceMinorUnits: number
  currency: string
  availability: ProductAvailability
  attributes: Record<string, unknown>
}

export interface UpdateProductFields {
  name?: string
  slug?: string
  description?: string | null
  categoryId?: string | null
  priceMinorUnits?: number
  currency?: string
  availability?: ProductAvailability
  attributes?: Record<string, unknown>
  status?: ProductStatus
  publishedAt?: Date | null
}

export interface CreateVariantInput {
  productId: string
  sku: string | null
  optionValues: Record<string, unknown>
  priceMinorUnits: number | null
  currency: string | null
  attributes: Record<string, unknown>
  availability: ProductAvailability
  sortOrder: number
}

export interface UpdateVariantFields {
  sku?: string | null
  optionValues?: Record<string, unknown>
  priceMinorUnits?: number | null
  currency?: string | null
  attributes?: Record<string, unknown>
  availability?: ProductAvailability
  sortOrder?: number
}

export interface MediaLinkInput {
  mediaId: string
  sortOrder: number
  isPrimary: boolean
}

const CATEGORY_COLUMNS = `
  id, parent_id, slug, names, description, sort_order,
  is_active, is_physical_goods, allows_services, created_at, updated_at
`

const ATTRIBUTE_COLUMNS = `
  id, category_id, key, label, type, required, allowed_values, unit,
  sort_order, is_filterable, validation, created_at, updated_at
`

const PRODUCT_COLUMNS = `
  id, store_id, category_id, name, slug, description,
  price_minor_units, currency, status, availability, attributes,
  published_at, created_at, updated_at, deleted_at
`

const VARIANT_COLUMNS = `
  id, product_id, sku, option_values, price_minor_units, currency,
  attributes, availability, sort_order, created_at, updated_at, deleted_at
`

const MEDIA_COLUMNS = `
  id, product_id, media_id, sort_order, is_primary, created_at
`

function mapCategoryRow(row: Record<string, unknown>): CategoryRecord {
  return {
    id: row.id as string,
    parent_id: (row.parent_id as string | null) ?? null,
    slug: row.slug as string,
    names: (row.names as Record<string, unknown>) ?? {},
    description: (row.description as string | null) ?? null,
    sort_order: Number(row.sort_order ?? 0),
    is_active: Boolean(row.is_active),
    is_physical_goods: Boolean(row.is_physical_goods),
    allows_services: Boolean(row.allows_services),
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

function mapAttributeRow(row: Record<string, unknown>): AttributeDefinitionRecord {
  return {
    id: row.id as string,
    category_id: row.category_id as string,
    key: row.key as string,
    label: (row.label as Record<string, unknown>) ?? {},
    type: row.type as AttributeDefinition['type'],
    required: Boolean(row.required),
    allowed_values: Array.isArray(row.allowed_values) ? row.allowed_values : null,
    unit: (row.unit as string | null) ?? null,
    sort_order: Number(row.sort_order ?? 0),
    is_filterable: Boolean(row.is_filterable),
    validation: (row.validation as Record<string, unknown>) ?? {},
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

function mapProductRow(row: Record<string, unknown>): ProductRecord {
  return {
    id: row.id as string,
    store_id: row.store_id as string,
    category_id: (row.category_id as string | null) ?? null,
    name: row.name as string,
    slug: row.slug as string,
    description: (row.description as string | null) ?? null,
    price_minor_units: Number(row.price_minor_units),
    currency: row.currency as string,
    status: row.status as ProductStatus,
    availability: row.availability as ProductAvailability,
    attributes: (row.attributes as Record<string, unknown>) ?? {},
    published_at: (row.published_at as Date | null) ?? null,
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
    deleted_at: (row.deleted_at as Date | null) ?? null,
  }
}

function mapVariantRow(row: Record<string, unknown>): ProductVariantRecord {
  return {
    id: row.id as string,
    product_id: row.product_id as string,
    sku: (row.sku as string | null) ?? null,
    option_values: (row.option_values as Record<string, unknown>) ?? {},
    price_minor_units: row.price_minor_units === null || row.price_minor_units === undefined
      ? null
      : Number(row.price_minor_units),
    currency: (row.currency as string | null) ?? null,
    attributes: (row.attributes as Record<string, unknown>) ?? {},
    availability: row.availability as ProductAvailability,
    sort_order: Number(row.sort_order ?? 0),
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
    deleted_at: (row.deleted_at as Date | null) ?? null,
  }
}

export interface CatalogueRepository {
  // Categories & attribute definitions
  listActiveCategoryTree(): Promise<CategoryRecord[]>
  /** All categories regardless of is_active — admin taxonomy views only. */
  listAllCategories(): Promise<CategoryRecord[]>
  findCategoryById(id: string): Promise<CategoryRecord | null>
  findCategoryBySlug(slug: string): Promise<CategoryRecord | null>
  listChildCategories(parentId: string | null): Promise<CategoryRecord[]>
  listAttributeDefinitions(categoryId: string): Promise<AttributeDefinitionRecord[]>
  /**
   * Effective definitions for product validation: the category's own
   * definitions plus those of its ancestors, nearest category winning on key
   * conflicts (subcategories inherit parent attribute schemas).
   */
  listEffectiveAttributeDefinitions(categoryId: string): Promise<AttributeDefinitionRecord[]>
  findAttributeDefinition(id: string): Promise<AttributeDefinitionRecord | null>
  slugExistsForCategory(slug: string, excludeId?: string): Promise<boolean>
  createCategory(input: {
    slug: string
    names: Record<string, unknown>
    description: string | null
    parentId: string | null
    sortOrder: number
    isActive: boolean
    isPhysicalGoods: boolean
    allowsServices: boolean
  }): Promise<string>
  updateCategory(id: string, fields: {
    slug?: string
    names?: Record<string, unknown>
    description?: string | null
    parentId?: string | null
    sortOrder?: number
    isActive?: boolean
    isPhysicalGoods?: boolean
    allowsServices?: boolean
  }): Promise<void>
  createAttributeDefinition(input: {
    categoryId: string
    key: string
    label: Record<string, unknown>
    type: AttributeDefinition['type']
    required: boolean
    allowedValues: unknown[] | null
    unit: string | null
    sortOrder: number
    isFilterable: boolean
    validation: Record<string, unknown>
  }): Promise<string>
  updateAttributeDefinition(id: string, fields: Partial<{
    key: string
    label: Record<string, unknown>
    type: AttributeDefinition['type']
    required: boolean
    allowedValues: unknown[] | null
    unit: string | null
    sortOrder: number
    isFilterable: boolean
    validation: Record<string, unknown>
  }>): Promise<void>
  deleteAttributeDefinition(id: string): Promise<void>
  /** Live products and live stores that use each category (DEC-0055). */
  categoryUsage(ids: string[]): Promise<Map<string, { products: number; stores: number }>>
  /** Erases a category (no deleted_at on categories); its attributes go with it. */
  deleteCategory(id: string): Promise<boolean>

  // Ownership / cross-module reads
  findStoreWithVendor(storeId: string): Promise<OwnedStoreContext | null>
  listStoreIdsByVendor(vendorId: string): Promise<string[]>
  findVendorStatusByUserId(userId: string): Promise<{ id: string; status: string } | null>
  findMediaAssetsForOwner(mediaIds: string[], ownerUserId: string, storeIds: string[]): Promise<LinkedMediaAsset[]>
  listMediaAssetsByIds(mediaIds: string[]): Promise<LinkedMediaAsset[]>

  // Products
  createProduct(input: CreateProductInput): Promise<string>
  findProductById(id: string): Promise<ProductRecord | null>
  productSlugExists(slug: string, excludeId?: string): Promise<boolean>
  /** True when the store already has a live product with this name (case/space-insensitive). */
  productNameExistsInStore(storeId: string, name: string, excludeId?: string): Promise<boolean>
  listProductsByStore(storeId: string, options: { status?: ProductStatus | undefined; page: number; limit: number }): Promise<{ items: ProductRecord[]; total: number }>
  /** Primary (else first) image per product for studio thumbnails, any moderation state. */
  productThumbnails(productIds: string[]): Promise<Map<string, { url: string | null; status: string }>>
  listVariantsByProduct(productId: string): Promise<ProductVariantRecord[]>
  updateProduct(id: string, fields: UpdateProductFields): Promise<void>
  softDeleteProduct(id: string): Promise<void>
  setProductStatus(id: string, status: ProductStatus): Promise<void>
  /** Fans a notification out to a store's followers (platform helper). */
  notifyStoreFollowers(input: FollowerNotificationInput): Promise<number>
  countVendorProducts(vendorId: string): Promise<number>
  countVendorPublishedProducts(vendorId: string): Promise<number>
  resolveListingLimit(vendorId: string): Promise<number | null>
  getConfigValue(key: string): Promise<unknown>

  // Variants
  createVariant(input: CreateVariantInput): Promise<string>
  findVariantById(id: string): Promise<ProductVariantRecord | null>
  variantSkuExists(sku: string, excludeId?: string): Promise<boolean>
  updateVariant(id: string, fields: UpdateVariantFields): Promise<void>
  softDeleteVariant(id: string): Promise<void>

  // Media links
  replaceProductMedia(productId: string, links: MediaLinkInput[]): Promise<void>
  listProductMedia(productId: string): Promise<ProductMediaRecord[]>
  countProductMedia(productId: string): Promise<number>

  // Reports & history
  insertReport(input: { reporterUserId: string; targetType: string; targetId: string; reason: string; details: string | null }): Promise<string>
  listProductAudit(productId: string, limit: number): Promise<AuditEntry[]>
  insertAudit(input: {
    actorUserId: string | null
    action: string
    targetType: string
    targetId?: string | null
    metadata?: Record<string, unknown>
  }): Promise<void>
}

export function createCatalogueRepository(pool: Pick<Pool, 'query' | 'connect'>): CatalogueRepository {
  async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const result = await fn(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  return {
    notifyStoreFollowers(input) {
      return notifyPlatformFollowers(pool, input)
    },

    async listActiveCategoryTree() {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${CATEGORY_COLUMNS} FROM categories
         WHERE is_active
         ORDER BY parent_id NULLS FIRST, sort_order ASC, slug ASC`,
      )
      return result.rows.map(mapCategoryRow)
    },

    async listAllCategories() {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${CATEGORY_COLUMNS} FROM categories
         ORDER BY parent_id NULLS FIRST, sort_order ASC, slug ASC`,
      )
      return result.rows.map(mapCategoryRow)
    },

    async findCategoryById(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE id = $1 LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapCategoryRow(row)
    },

    async findCategoryBySlug(slug) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${CATEGORY_COLUMNS} FROM categories WHERE slug = $1 LIMIT 1`,
        [slug],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapCategoryRow(row)
    },

    async listChildCategories(parentId) {
      const result = await pool.query<Record<string, unknown>>(
        parentId === null
          ? `SELECT ${CATEGORY_COLUMNS} FROM categories
             WHERE parent_id IS NULL AND is_active
             ORDER BY sort_order ASC, slug ASC`
          : `SELECT ${CATEGORY_COLUMNS} FROM categories
             WHERE parent_id = $1 AND is_active
             ORDER BY sort_order ASC, slug ASC`,
        parentId === null ? [] : [parentId],
      )
      return result.rows.map(mapCategoryRow)
    },

    async listAttributeDefinitions(categoryId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${ATTRIBUTE_COLUMNS} FROM category_attribute_definitions
         WHERE category_id = $1
         ORDER BY sort_order ASC, key ASC`,
        [categoryId],
      )
      return result.rows.map(mapAttributeRow)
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
         SELECT d.id, d.category_id, d.key, d.label, d.type, d.required,
                d.allowed_values, d.unit, d.sort_order, d.is_filterable,
                d.validation, d.created_at, d.updated_at, chain.depth AS chain_depth
         FROM category_attribute_definitions d
         JOIN chain ON chain.id = d.category_id
         ORDER BY chain.depth ASC, d.sort_order ASC, d.key ASC`,
        [categoryId],
      )
      const seen = new Set<string>()
      const records: AttributeDefinitionRecord[] = []
      for (const row of result.rows) {
        const mapped = mapAttributeRow(row)
        if (seen.has(mapped.key)) continue
        seen.add(mapped.key)
        records.push(mapped)
      }
      return records
    },

    async findAttributeDefinition(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${ATTRIBUTE_COLUMNS} FROM category_attribute_definitions WHERE id = $1 LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapAttributeRow(row)
    },

    async slugExistsForCategory(slug, excludeId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM categories
           WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2::uuid)
         ) AS exists`,
        [slug, excludeId ?? null],
      )
      return result.rows[0]?.exists === true
    },

    async createCategory(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO categories (
           slug, names, description, parent_id, sort_order,
           is_active, is_physical_goods, allows_services
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          input.slug,
          JSON.stringify(input.names),
          input.description,
          input.parentId,
          input.sortOrder,
          input.isActive,
          input.isPhysicalGoods,
          input.allowsServices,
        ],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('category insert returned no id')
      return id
    },

    async updateCategory(id, fields) {
      const sets: string[] = []
      const params: unknown[] = [id]
      const push = (column: string, value: unknown) => {
        params.push(value)
        sets.push(`${column} = $${params.length}`)
      }
      if (fields.slug !== undefined) push('slug', fields.slug)
      if (fields.names !== undefined) push('names', JSON.stringify(fields.names))
      if (fields.description !== undefined) push('description', fields.description)
      if (fields.parentId !== undefined) push('parent_id', fields.parentId)
      if (fields.sortOrder !== undefined) push('sort_order', fields.sortOrder)
      if (fields.isActive !== undefined) push('is_active', fields.isActive)
      if (fields.isPhysicalGoods !== undefined) push('is_physical_goods', fields.isPhysicalGoods)
      if (fields.allowsServices !== undefined) push('allows_services', fields.allowsServices)
      if (sets.length === 0) return
      await pool.query(
        `UPDATE categories SET ${sets.join(', ')} WHERE id = $1`,
        params,
      )
    },

    async createAttributeDefinition(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO category_attribute_definitions (
           category_id, key, label, type, required, allowed_values, unit,
           sort_order, is_filterable, validation
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id`,
        [
          input.categoryId,
          input.key,
          JSON.stringify(input.label),
          input.type,
          input.required,
          input.allowedValues === null ? null : JSON.stringify(input.allowedValues),
          input.unit,
          input.sortOrder,
          input.isFilterable,
          JSON.stringify(input.validation),
        ],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('attribute definition insert returned no id')
      return id
    },

    async updateAttributeDefinition(id, fields) {
      const sets: string[] = []
      const params: unknown[] = [id]
      const push = (column: string, value: unknown) => {
        params.push(value)
        sets.push(`${column} = $${params.length}`)
      }
      if (fields.key !== undefined) push('key', fields.key)
      if (fields.label !== undefined) push('label', JSON.stringify(fields.label))
      if (fields.type !== undefined) push('type', fields.type)
      if (fields.required !== undefined) push('required', fields.required)
      if (fields.allowedValues !== undefined) {
        push('allowed_values', fields.allowedValues === null ? null : JSON.stringify(fields.allowedValues))
      }
      if (fields.unit !== undefined) push('unit', fields.unit)
      if (fields.sortOrder !== undefined) push('sort_order', fields.sortOrder)
      if (fields.isFilterable !== undefined) push('is_filterable', fields.isFilterable)
      if (fields.validation !== undefined) push('validation', JSON.stringify(fields.validation))
      if (sets.length === 0) return
      await pool.query(
        `UPDATE category_attribute_definitions SET ${sets.join(', ')} WHERE id = $1`,
        params,
      )
    },

    async deleteAttributeDefinition(id) {
      await pool.query(
        'DELETE FROM category_attribute_definitions WHERE id = $1',
        [id],
      )
    },

    async categoryUsage(ids) {
      const result = await pool.query<{ id: string; products: string; stores: string }>(
        `SELECT c.id,
                (SELECT count(*) FROM products p WHERE p.category_id = c.id AND p.deleted_at IS NULL)::text AS products,
                (SELECT count(*) FROM stores s WHERE s.category_id = c.id AND s.deleted_at IS NULL)::text AS stores
         FROM categories c WHERE c.id = ANY($1::uuid[])`,
        [ids],
      )
      return new Map(result.rows.map((row) => [row.id, { products: Number(row.products), stores: Number(row.stores) }]))
    },

    async deleteCategory(id) {
      const result = await pool.query('DELETE FROM categories WHERE id = $1', [id])
      return (result.rowCount ?? 0) === 1
    },

    async findStoreWithVendor(storeId) {
      const result = await pool.query<{
        store_id: string
        store_name: string
        store_slug: string
        store_status: string
        vendor_id: string
        vendor_user_id: string
        vendor_status: string
      }>(
        `SELECT s.id AS store_id, s.name AS store_name, s.slug AS store_slug,
                s.status AS store_status,
                v.id AS vendor_id, v.user_id AS vendor_user_id, v.status AS vendor_status
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id
         WHERE s.id = $1 AND s.deleted_at IS NULL AND v.deleted_at IS NULL
         LIMIT 1`,
        [storeId],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        store: {
          id: row.store_id,
          vendor_id: row.vendor_id,
          name: row.store_name,
          slug: row.store_slug,
          status: row.store_status,
        },
        vendor: {
          id: row.vendor_id,
          user_id: row.vendor_user_id,
          status: row.vendor_status,
        },
      }
    },

    async listStoreIdsByVendor(vendorId) {
      const result = await pool.query<{ id: string }>(
        `SELECT id FROM stores WHERE vendor_id = $1 AND deleted_at IS NULL`,
        [vendorId],
      )
      return result.rows.map((row) => row.id)
    },

    async findVendorStatusByUserId(userId) {
      const result = await pool.query<{ id: string; status: string }>(
        `SELECT id, status FROM vendors
         WHERE user_id = $1 AND deleted_at IS NULL
         LIMIT 1`,
        [userId],
      )
      const row = result.rows[0]
      return row === undefined ? null : { id: row.id, status: row.status }
    },

    async findMediaAssetsForOwner(mediaIds, ownerUserId, storeIds) {
      if (mediaIds.length === 0) return []
      const result = await pool.query<Record<string, unknown>>(
        `SELECT id, provider, secure_url, url, kind, status, owner_user_id, store_id
         FROM media_assets
         WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
        [mediaIds],
      )
      const ownedStoreIds = new Set(storeIds)
      return result.rows
        .map((row) => ({
          id: row.id as string,
          provider: row.provider as string,
          secure_url: row.secure_url as string,
          url: (row.url as string | null) ?? null,
          kind: row.kind as string,
          status: row.status as string,
          owner_user_id: (row.owner_user_id as string | null) ?? null,
          store_id: (row.store_id as string | null) ?? null,
        }))
        .filter((asset) =>
          asset.owner_user_id === ownerUserId ||
          (asset.store_id !== null && ownedStoreIds.has(asset.store_id)),
        )
    },

    async listMediaAssetsByIds(mediaIds) {
      if (mediaIds.length === 0) return []
      const result = await pool.query<Record<string, unknown>>(
        `SELECT id, provider, secure_url, url, kind, status, owner_user_id, store_id
         FROM media_assets
         WHERE id = ANY($1::uuid[]) AND deleted_at IS NULL`,
        [mediaIds],
      )
      return result.rows.map((row) => ({
        id: row.id as string,
        provider: row.provider as string,
        secure_url: row.secure_url as string,
        url: (row.url as string | null) ?? null,
        kind: row.kind as string,
        status: row.status as string,
        owner_user_id: (row.owner_user_id as string | null) ?? null,
        store_id: (row.store_id as string | null) ?? null,
      }))
    },

    async createProduct(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO products (
           store_id, category_id, name, slug, description,
           price_minor_units, currency, status, availability, attributes
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft', $8, $9)
         RETURNING id`,
        [
          input.storeId,
          input.categoryId,
          input.name,
          input.slug,
          input.description,
          input.priceMinorUnits,
          input.currency,
          input.availability,
          JSON.stringify(input.attributes),
        ],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('product insert returned no id')
      return id
    },

    async findProductById(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${PRODUCT_COLUMNS} FROM products WHERE id = $1 LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapProductRow(row)
    },

    async productSlugExists(slug, excludeId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM products
           WHERE slug = $1 AND deleted_at IS NULL
             AND ($2::uuid IS NULL OR id <> $2::uuid)
         ) AS exists`,
        [slug, excludeId ?? null],
      )
      return result.rows[0]?.exists === true
    },

    async productNameExistsInStore(storeId, name, excludeId) {
      // Mirrors the products_store_name_unique index (migration 0019).
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM products
           WHERE store_id = $1 AND lower(btrim(name)) = lower(btrim($2))
             AND deleted_at IS NULL
             AND ($3::uuid IS NULL OR id <> $3::uuid)
         ) AS exists`,
        [storeId, name, excludeId ?? null],
      )
      return result.rows[0]?.exists === true
    },

    async productThumbnails(productIds) {
      const map = new Map<string, { url: string | null; status: string }>()
      if (productIds.length === 0) return map
      const result = await pool.query<{ product_id: string; secure_url: string | null; status: string }>(
        `SELECT DISTINCT ON (pm.product_id) pm.product_id, m.secure_url, m.status
           FROM product_media pm
           JOIN media_assets m ON m.id = pm.media_id AND m.deleted_at IS NULL AND m.kind = 'image'
          WHERE pm.product_id = ANY($1::uuid[])
          ORDER BY pm.product_id, pm.is_primary DESC, pm.sort_order ASC, pm.created_at ASC`,
        [productIds],
      )
      for (const row of result.rows) map.set(row.product_id, { url: row.secure_url, status: row.status })
      return map
    },

    async listProductsByStore(storeId, options) {
      const conditions = ['store_id = $1', 'deleted_at IS NULL']
      const params: unknown[] = [storeId]
      if (options.status !== undefined) {
        params.push(options.status)
        conditions.push(`status = $${params.length}`)
      }
      const where = conditions.join(' AND ')
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM products WHERE ${where}`,
        params,
      )
      const offset = (options.page - 1) * options.limit
      params.push(options.limit, offset)
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${PRODUCT_COLUMNS} FROM products
         WHERE ${where}
         ORDER BY created_at DESC, id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return {
        items: result.rows.map(mapProductRow),
        total: Number(countResult.rows[0]?.count ?? 0),
      }
    },

    async listVariantsByProduct(productId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${VARIANT_COLUMNS} FROM product_variants
         WHERE product_id = $1 AND deleted_at IS NULL
         ORDER BY sort_order ASC, created_at ASC`,
        [productId],
      )
      return result.rows.map(mapVariantRow)
    },

    async updateProduct(id, fields) {
      const sets: string[] = []
      const params: unknown[] = [id]
      const push = (column: string, value: unknown) => {
        params.push(value)
        sets.push(`${column} = $${params.length}`)
      }
      if (fields.name !== undefined) push('name', fields.name)
      if (fields.slug !== undefined) push('slug', fields.slug)
      if (fields.description !== undefined) push('description', fields.description)
      if (fields.categoryId !== undefined) push('category_id', fields.categoryId)
      if (fields.priceMinorUnits !== undefined) push('price_minor_units', fields.priceMinorUnits)
      if (fields.currency !== undefined) push('currency', fields.currency)
      if (fields.availability !== undefined) push('availability', fields.availability)
      if (fields.attributes !== undefined) push('attributes', JSON.stringify(fields.attributes))
      if (fields.status !== undefined) push('status', fields.status)
      if (fields.publishedAt !== undefined) {
        if (fields.publishedAt === null) sets.push('published_at = NULL')
        else push('published_at', fields.publishedAt)
      }
      if (sets.length === 0) return
      await pool.query(
        `UPDATE products SET ${sets.join(', ')}
         WHERE id = $1 AND deleted_at IS NULL`,
        params,
      )
    },

    async softDeleteProduct(id) {
      await pool.query(
        `UPDATE products SET deleted_at = now()
         WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      )
      // Likes, saves, comments and reviews on the product end too (DEC-0062).
      await endActivityOn(pool, { productIds: [id] })
    },

    async setProductStatus(id, status) {
      await pool.query(
        `UPDATE products
         SET status = $2,
             published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END
         WHERE id = $1 AND deleted_at IS NULL`,
        [id, status],
      )
    },

    async countVendorProducts(vendorId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM products p
         JOIN stores s ON s.id = p.store_id
         WHERE s.vendor_id = $1 AND p.deleted_at IS NULL`,
        [vendorId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async countVendorPublishedProducts(vendorId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM products p
         JOIN stores s ON s.id = p.store_id
         WHERE s.vendor_id = $1 AND p.status = 'published' AND p.deleted_at IS NULL`,
        [vendorId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async resolveListingLimit(vendorId) {
      // Effective limit = max(platform_config 'catalogue.free_listing_limit',
      // max active entitlement limits.max_products). null = unlimited.
      const configResult = await pool.query<{ value: unknown }>(
        `SELECT value FROM platform_config WHERE key = 'catalogue.free_listing_limit'`,
      )
      const configValue = configResult.rows[0]?.value
      const candidates: number[] = []
      if (typeof configValue === 'number' && Number.isFinite(configValue)) {
        candidates.push(configValue)
      } else if (typeof configValue === 'string' && /^\d+$/.test(configValue)) {
        candidates.push(Number(configValue))
      }

      const entitlementResult = await pool.query<{ max_products: unknown }>(
        `SELECT (e.limits ->> 'max_products') AS max_products
         FROM vendor_entitlements ve
         JOIN entitlements e ON e.id = ve.entitlement_id
         WHERE ve.vendor_id = $1
           AND ve.starts_at <= now()
           AND (ve.ends_at IS NULL OR ve.ends_at > now())`,
        [vendorId],
      )
      for (const row of entitlementResult.rows) {
        const raw = row.max_products
        const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN
        if (Number.isFinite(parsed) && parsed >= 0) candidates.push(parsed)
      }

      if (candidates.length === 0) return null
      return Math.max(...candidates)
    },

    async getConfigValue(key) {
      const result = await pool.query<{ value: unknown }>(
        'SELECT value FROM platform_config WHERE key = $1',
        [key],
      )
      return result.rows[0]?.value
    },

    async createVariant(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO product_variants (
           product_id, sku, option_values, price_minor_units, currency,
           attributes, availability, sort_order
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          input.productId,
          input.sku,
          JSON.stringify(input.optionValues),
          input.priceMinorUnits,
          input.currency,
          JSON.stringify(input.attributes),
          input.availability,
          input.sortOrder,
        ],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('variant insert returned no id')
      return id
    },

    async findVariantById(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${VARIANT_COLUMNS} FROM product_variants WHERE id = $1 LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapVariantRow(row)
    },

    async variantSkuExists(sku, excludeId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM product_variants
           WHERE sku = $1 AND deleted_at IS NULL
             AND ($2::uuid IS NULL OR id <> $2::uuid)
         ) AS exists`,
        [sku, excludeId ?? null],
      )
      return result.rows[0]?.exists === true
    },

    async updateVariant(id, fields) {
      const sets: string[] = []
      const params: unknown[] = [id]
      const push = (column: string, value: unknown) => {
        params.push(value)
        sets.push(`${column} = $${params.length}`)
      }
      if (fields.sku !== undefined) push('sku', fields.sku)
      if (fields.optionValues !== undefined) push('option_values', JSON.stringify(fields.optionValues))
      if (fields.priceMinorUnits !== undefined) push('price_minor_units', fields.priceMinorUnits)
      if (fields.currency !== undefined) push('currency', fields.currency)
      if (fields.attributes !== undefined) push('attributes', JSON.stringify(fields.attributes))
      if (fields.availability !== undefined) push('availability', fields.availability)
      if (fields.sortOrder !== undefined) push('sort_order', fields.sortOrder)
      if (sets.length === 0) return
      await pool.query(
        `UPDATE product_variants SET ${sets.join(', ')}
         WHERE id = $1 AND deleted_at IS NULL`,
        params,
      )
    },

    async softDeleteVariant(id) {
      await pool.query(
        `UPDATE product_variants SET deleted_at = now()
         WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      )
    },

    async replaceProductMedia(productId, links) {
      await withTransaction(async (client) => {
        await client.query('DELETE FROM product_media WHERE product_id = $1', [productId])
        for (const link of links) {
          await client.query(
            `INSERT INTO product_media (product_id, media_id, sort_order, is_primary)
             VALUES ($1, $2, $3, $4)`,
            [productId, link.mediaId, link.sortOrder, link.isPrimary],
          )
        }
      })
    },

    async listProductMedia(productId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${MEDIA_COLUMNS} FROM product_media
         WHERE product_id = $1
         ORDER BY is_primary DESC, sort_order ASC, created_at ASC`,
        [productId],
      )
      return result.rows.map((row) => ({
        id: row.id as string,
        product_id: row.product_id as string,
        media_id: row.media_id as string,
        sort_order: Number(row.sort_order ?? 0),
        is_primary: Boolean(row.is_primary),
        created_at: row.created_at as Date,
      }))
    },

    async countProductMedia(productId) {
      const result = await pool.query<{ count: string }>(
        'SELECT count(*)::text AS count FROM product_media WHERE product_id = $1',
        [productId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async insertReport(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO reports (reporter_user_id, target_type, target_id, reason, details)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [input.reporterUserId, input.targetType, input.targetId, input.reason, input.details],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('report insert returned no id')
      return id
    },

    async listProductAudit(productId, limit) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT id, actor_user_id, action, target_type, target_id, metadata, created_at
         FROM audit_log
         WHERE target_type = 'product' AND target_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2`,
        [productId, limit],
      )
      return result.rows.map((row) => ({
        id: row.id as string,
        actor_user_id: (row.actor_user_id as string | null) ?? null,
        action: row.action as string,
        target_type: row.target_type as string,
        target_id: (row.target_id as string | null) ?? null,
        metadata: (row.metadata as Record<string, unknown>) ?? {},
        created_at: row.created_at as Date,
      }))
    },

    async insertAudit(input) {
      await pool.query(
        `INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          input.actorUserId,
          input.action,
          input.targetType,
          input.targetId ?? null,
          JSON.stringify(input.metadata ?? {}),
        ],
      )
    },
  }
}
