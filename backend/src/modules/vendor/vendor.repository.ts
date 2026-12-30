import type { Pool, PoolClient } from 'pg'
import { endActivityOn } from '../../platform/database/end-activity.ts'
import { insertNotification, type NotificationInput } from '../../platform/notifications.ts'

/**
 * Data access for the vendor module. Owns reads/writes against `vendors`,
 * `stores`, plus narrow read-only queries against `categories`,
 * `media_assets`, `products`, `platform_config`, `user_roles`, and
 * `audit_log`.
 *
 * Documented cross-module reads (monolith, same pattern as identity's
 * vendors existence check):
 * - `categories` / `media_assets` / `products` are owned by the future
 *   catalogue module; until it exposes interfaces this module performs narrow
 *   read-only existence/count queries.
 * - `platform_config` is platform-owned; read-only feature-flag lookup.
 * - `user_roles` is identity-owned; the single documented write is granting
 *   the reference `vendor` role on onboarding (grouping convenience per
 *   DEC-0015 — enforcement still resolves permission keys).
 * - `audit_log` inserts mirror the identity repository's append-only writer.
 */

export type VendorStatus = 'pending' | 'active' | 'rejected' | 'suspended'
/** Set by platform administrators only (DEC-0034). */
export type StoreStatus = 'pending' | 'active' | 'suspended' | 'closed'
/** Set by the vendor: whether an active store is shown to the public. */
export type StoreVisibility = 'draft' | 'published'

export interface VendorRecord {
  id: string
  user_id: string
  status: VendorStatus
  business_name: string | null
  business_description: string | null
  verification_status: string
  certification_status: string
  application: Record<string, unknown>
  created_at: Date
  updated_at: Date
}

export interface StoreRecord {
  id: string
  vendor_id: string
  parent_store_id: string | null
  is_main: boolean
  name: string
  slug: string
  description: string | null
  category_id: string | null
  status: StoreStatus
  visibility: StoreVisibility
  suspended_at: Date | null
  suspended_until: Date | null
  closed_at: Date | null
  /** Administrator's reason for the current suspension or closure. */
  status_reason: string | null
  whatsapp_e164: string | null
  phone: string | null
  email: string | null
  website: string | null
  country: string | null
  city: string | null
  area: string | null
  latitude: number | null
  longitude: number | null
  logo_media_id: string | null
  banner_media_id: string | null
  opening_hours: string | null
  /** Owner-visible branding URLs (any non-removed status); null when unset. */
  logo_url?: string | null
  banner_url?: string | null
  created_at: Date
  updated_at: Date
}

export interface CategoryRef {
  id: string
  slug: string
  names: Record<string, unknown>
  is_active: boolean
  is_physical_goods: boolean
}

export interface PublicStoreRecord extends StoreRecord {
  category_slug: string | null
  category_names: Record<string, unknown> | null
  logo_url: string | null
  banner_url: string | null
  business_name: string | null
  published_product_count: number
  // DEC-0007: business verification and training certification are distinct
  // vendor-level statuses surfaced publicly under separate keys (TP-0804).
  verification_status: string
  certification_status: string
}

export interface StoreListItem extends StoreRecord {
  published_product_count: number
  child_store_count: number
  follower_count: number
  total_product_count: number
  draft_product_count: number
  pending_product_count: number
}

/** A store as platform administrators see it: owner and counts included. */
export interface AdminStoreItem extends StoreRecord {
  vendor_status: VendorStatus
  business_name: string | null
  owner_user_id: string
  owner_display_name: string
  owner_email: string
  published_product_count: number
  total_product_count: number
  follower_count: number
}

export interface AdminStoreQuery {
  status?: StoreStatus | undefined
  visibility?: StoreVisibility | undefined
  /** Matches store name, slug, business name or owner email (case-insensitive). */
  q?: string | undefined
  page: number
  limit: number
}

export interface StoreStatusChange {
  status: StoreStatus
  suspendedUntil: Date | null
  reason: string | null
}

export interface LiftedSuspension {
  id: string
  name: string
  slug: string
  owner_user_id: string
}

export interface CreateStoreInput {
  vendorId: string
  parentStoreId: string | null
  isMain: boolean
  name: string
  slug: string
  description?: string | null
  categoryId?: string | null
  whatsappE164?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  country?: string | null
  city?: string | null
  area?: string | null
  latitude?: number | null
  longitude?: number | null
  logoMediaId?: string | null
  bannerMediaId?: string | null
  openingHours?: string | null
}

/** Vendor-editable store fields. Status is administrator-only (setStoreStatus). */
export interface UpdateStoreFields {
  name?: string
  slug?: string
  description?: string | null
  categoryId?: string | null
  visibility?: StoreVisibility
  whatsappE164?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  country?: string | null
  city?: string | null
  area?: string | null
  latitude?: number | null
  longitude?: number | null
  logoMediaId?: string | null
  bannerMediaId?: string | null
  openingHours?: string | null
}

const VENDOR_COLUMNS = `
  id, user_id, status, business_name, business_description,
  verification_status, certification_status, application,
  created_at, updated_at
`

const STORE_COLUMNS = `
  s.id, s.vendor_id, s.parent_store_id, s.is_main, s.name, s.slug,
  s.description, s.category_id, s.status, s.visibility, s.suspended_at,
  s.suspended_until, s.closed_at, s.status_reason, s.whatsapp_e164, s.phone, s.email,
  s.website, s.country, s.city, s.area, s.latitude, s.longitude,
  s.logo_media_id, s.banner_media_id, s.opening_hours,
  s.created_at, s.updated_at
`

function mapVendorRow(row: Record<string, unknown>): VendorRecord {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    status: row.status as VendorStatus,
    business_name: (row.business_name as string | null) ?? null,
    business_description: (row.business_description as string | null) ?? null,
    verification_status: row.verification_status as string,
    certification_status: row.certification_status as string,
    application: (row.application as Record<string, unknown>) ?? {},
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

function mapStoreRow(row: Record<string, unknown>): StoreRecord {
  return {
    id: row.id as string,
    vendor_id: row.vendor_id as string,
    parent_store_id: (row.parent_store_id as string | null) ?? null,
    is_main: Boolean(row.is_main),
    name: row.name as string,
    slug: row.slug as string,
    description: (row.description as string | null) ?? null,
    category_id: (row.category_id as string | null) ?? null,
    status: row.status as StoreStatus,
    visibility: row.visibility as StoreVisibility,
    suspended_at: (row.suspended_at as Date | null) ?? null,
    suspended_until: (row.suspended_until as Date | null) ?? null,
    closed_at: (row.closed_at as Date | null) ?? null,
    status_reason: (row.status_reason as string | null) ?? null,
    whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    website: (row.website as string | null) ?? null,
    country: (row.country as string | null) ?? null,
    city: (row.city as string | null) ?? null,
    area: (row.area as string | null) ?? null,
    latitude: row.latitude === null || row.latitude === undefined ? null : Number(row.latitude),
    longitude: row.longitude === null || row.longitude === undefined ? null : Number(row.longitude),
    logo_media_id: (row.logo_media_id as string | null) ?? null,
    banner_media_id: (row.banner_media_id as string | null) ?? null,
    opening_hours: (row.opening_hours as string | null) ?? null,
    ...('logo_url' in row ? { logo_url: (row.logo_url as string | null) ?? null } : {}),
    ...('banner_url' in row ? { banner_url: (row.banner_url as string | null) ?? null } : {}),
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

/** Owner-scoped branding + engagement columns (vendor studio reads only). */
const STORE_STUDIO_COLUMNS = `
  (SELECT m.secure_url FROM media_assets m
    WHERE m.id = s.logo_media_id AND m.deleted_at IS NULL AND m.status <> 'removed') AS logo_url,
  (SELECT m.secure_url FROM media_assets m
    WHERE m.id = s.banner_media_id AND m.deleted_at IS NULL AND m.status <> 'removed') AS banner_url,
  (SELECT count(*) FROM follows f WHERE f.store_id = s.id AND f.deleted_at IS NULL) AS follower_count,
  (SELECT count(*) FROM products p WHERE p.store_id = s.id AND p.deleted_at IS NULL) AS total_product_count,
  (SELECT count(*) FROM products p
    WHERE p.store_id = s.id AND p.deleted_at IS NULL AND p.status = 'draft') AS draft_product_count,
  (SELECT count(*) FROM products p
    WHERE p.store_id = s.id AND p.deleted_at IS NULL AND p.status = 'pending_review') AS pending_product_count
`

/** Store + owner + counts for the admin store list (FROM … JOINs included). */
const ADMIN_STORE_SELECT = `
  ${STORE_COLUMNS},
  (SELECT m.secure_url FROM media_assets m
    WHERE m.id = s.logo_media_id AND m.deleted_at IS NULL AND m.status <> 'removed') AS logo_url,
  (SELECT m.secure_url FROM media_assets m
    WHERE m.id = s.banner_media_id AND m.deleted_at IS NULL AND m.status <> 'removed') AS banner_url,
  v.status AS vendor_status, v.business_name, u.id AS owner_user_id,
  u.display_name AS owner_display_name, u.email AS owner_email,
  (SELECT count(*) FROM products p
    WHERE p.store_id = s.id AND p.deleted_at IS NULL AND p.status = 'published') AS published_product_count,
  (SELECT count(*) FROM products p WHERE p.store_id = s.id AND p.deleted_at IS NULL) AS total_product_count,
  (SELECT count(*) FROM follows f WHERE f.store_id = s.id AND f.deleted_at IS NULL) AS follower_count
  FROM stores s
  JOIN vendors v ON v.id = s.vendor_id
  JOIN users u ON u.id = v.user_id
`

function mapAdminStoreRow(row: Record<string, unknown>): AdminStoreItem {
  return {
    ...mapStoreRow(row),
    vendor_status: row.vendor_status as VendorStatus,
    business_name: (row.business_name as string | null) ?? null,
    owner_user_id: row.owner_user_id as string,
    owner_display_name: row.owner_display_name as string,
    owner_email: row.owner_email as string,
    published_product_count: Number(row.published_product_count ?? 0),
    total_product_count: Number(row.total_product_count ?? 0),
    follower_count: Number(row.follower_count ?? 0),
  }
}

export interface VendorRepository {
  findVendorByUserId(userId: string): Promise<VendorRecord | null>
  findVendorById(vendorId: string): Promise<VendorRecord | null>
  /**
   * Creates the vendor row, grants the reference `vendor` role (idempotent),
   * and creates the main store draft — all in one transaction. Returns both ids.
   */
  createVendorWithMainStore(input: {
    userId: string
    status: VendorStatus
    businessName: string
    businessDescription: string | null
    application: Record<string, unknown>
    store: Omit<CreateStoreInput, 'vendorId' | 'isMain' | 'parentStoreId'>
  }): Promise<{ vendorId: string; storeId: string }>
  updateVendorProfile(
    vendorId: string,
    fields: { businessName?: string; businessDescription?: string | null },
  ): Promise<void>
  listStoresByVendor(vendorId: string): Promise<StoreListItem[]>
  findStoreById(storeId: string): Promise<StoreRecord | null>
  findStoreBySlug(slug: string): Promise<PublicStoreRecord | null>
  slugExists(slug: string, excludeStoreId?: string): Promise<boolean>
  createStore(input: CreateStoreInput): Promise<string>
  updateStore(storeId: string, fields: UpdateStoreFields): Promise<void>
  /** Administrator status change (approve, suspend, close, reopen). */
  setStoreStatus(storeId: string, change: StoreStatusChange): Promise<void>
  /** Soft-deletes the store and its products in one transaction. Returns the product count removed. */
  softDeleteStore(storeId: string): Promise<number>
  listAdminStores(query: AdminStoreQuery): Promise<{ items: AdminStoreItem[]; total: number }>
  findAdminStore(storeId: string): Promise<AdminStoreItem | null>
  /** Users who hold admin.stores_manage through a role (store approval notices). */
  listStoreAdminUserIds(): Promise<string[]>
  /** Reactivates suspended stores whose suspended_until has passed. */
  liftExpiredSuspensions(): Promise<LiftedSuspension[]>
  countPublishedProducts(storeId: string): Promise<number>
  countChildStores(storeId: string): Promise<number>
  findMainStore(vendorId: string): Promise<StoreRecord | null>
  findCategory(id: string): Promise<CategoryRef | null>
  mediaAssetExists(mediaId: string): Promise<boolean>
  getConfigFlag(key: string): Promise<unknown>
  /** In-app notification to the vendor owner (store approved / live). */
  notifyOwner(input: NotificationInput): Promise<void>
  insertAudit(input: {
    actorUserId: string | null
    action: string
    targetType: string
    targetId?: string | null
    metadata?: Record<string, unknown>
  }): Promise<void>
}

export function createVendorRepository(pool: Pick<Pool, 'query' | 'connect'>): VendorRepository {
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
    async findVendorByUserId(userId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${VENDOR_COLUMNS} FROM vendors
         WHERE user_id = $1 AND deleted_at IS NULL
         LIMIT 1`,
        [userId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapVendorRow(row)
    },

    async findVendorById(vendorId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${VENDOR_COLUMNS} FROM vendors
         WHERE id = $1 AND deleted_at IS NULL
         LIMIT 1`,
        [vendorId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapVendorRow(row)
    },

    async createVendorWithMainStore(input) {
      return withTransaction(async (client) => {
        const vendorResult = await client.query<{ id: string }>(
          `INSERT INTO vendors (user_id, status, business_name, business_description, application)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [
            input.userId,
            input.status,
            input.businessName,
            input.businessDescription,
            JSON.stringify(input.application),
          ],
        )
        const vendorId = vendorResult.rows[0]?.id
        if (vendorId === undefined) throw new Error('vendor insert returned no id')

        // Vendor capability is additive (DEC-0001): grant the reference
        // `vendor` role so permission-based checks (store.manage etc.) resolve.
        // Idempotent against the partial unique index on active grants.
        await client.query(
          `INSERT INTO user_roles (user_id, role_key, granted_by)
           SELECT $1, 'vendor', $1
           WHERE NOT EXISTS (
             SELECT 1 FROM user_roles
             WHERE user_id = $1 AND role_key = 'vendor' AND revoked_at IS NULL
           )`,
          [input.userId],
        )

        const storeResult = await client.query<{ id: string }>(
          `INSERT INTO stores (
             vendor_id, parent_store_id, is_main, name, slug, description,
             category_id, status, whatsapp_e164, phone, email, website,
             country, city, area, latitude, longitude,
             logo_media_id, banner_media_id, opening_hours
           ) VALUES (
             $1, NULL, true, $2, $3, $4, $5, 'pending', $6, $7, $8, $9,
             $10, $11, $12, $13, $14, $15, $16, $17
           )
           RETURNING id`,
          [
            vendorId,
            input.store.name,
            input.store.slug,
            input.store.description ?? null,
            input.store.categoryId ?? null,
            input.store.whatsappE164 ?? null,
            input.store.phone ?? null,
            input.store.email ?? null,
            input.store.website ?? null,
            input.store.country ?? null,
            input.store.city ?? null,
            input.store.area ?? null,
            input.store.latitude ?? null,
            input.store.longitude ?? null,
            input.store.logoMediaId ?? null,
            input.store.bannerMediaId ?? null,
            input.store.openingHours ?? null,
          ],
        )
        const storeId = storeResult.rows[0]?.id
        if (storeId === undefined) throw new Error('store insert returned no id')
        return { vendorId, storeId }
      })
    },

    async updateVendorProfile(vendorId, fields) {
      const sets: string[] = []
      const params: unknown[] = [vendorId]
      if (fields.businessName !== undefined) {
        params.push(fields.businessName)
        sets.push(`business_name = $${params.length}`)
      }
      if (fields.businessDescription !== undefined) {
        params.push(fields.businessDescription)
        sets.push(`business_description = $${params.length}`)
      }
      if (sets.length === 0) return
      await pool.query(
        `UPDATE vendors SET ${sets.join(', ')} WHERE id = $1 AND deleted_at IS NULL`,
        params,
      )
    },

    async listStoresByVendor(vendorId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${STORE_COLUMNS},
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.id AND p.status = 'published'
                    AND p.deleted_at IS NULL) AS published_product_count,
                (SELECT count(*) FROM stores c
                  WHERE c.parent_store_id = s.id AND c.deleted_at IS NULL) AS child_store_count,
                ${STORE_STUDIO_COLUMNS}
         FROM stores s
         WHERE s.vendor_id = $1 AND s.deleted_at IS NULL
         ORDER BY s.is_main DESC, s.created_at ASC`,
        [vendorId],
      )
      return result.rows.map((row) => ({
        ...mapStoreRow(row),
        published_product_count: Number(row.published_product_count ?? 0),
        child_store_count: Number(row.child_store_count ?? 0),
        follower_count: Number(row.follower_count ?? 0),
        total_product_count: Number(row.total_product_count ?? 0),
        draft_product_count: Number(row.draft_product_count ?? 0),
        pending_product_count: Number(row.pending_product_count ?? 0),
      }))
    },

    async findStoreById(storeId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${STORE_COLUMNS},
                (SELECT m.secure_url FROM media_assets m
                  WHERE m.id = s.logo_media_id AND m.deleted_at IS NULL AND m.status <> 'removed') AS logo_url,
                (SELECT m.secure_url FROM media_assets m
                  WHERE m.id = s.banner_media_id AND m.deleted_at IS NULL AND m.status <> 'removed') AS banner_url
         FROM stores s
         WHERE s.id = $1 AND s.deleted_at IS NULL
         LIMIT 1`,
        [storeId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapStoreRow(row)
    },

    async findStoreBySlug(slug) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${STORE_COLUMNS},
                c.slug AS category_slug,
                c.names AS category_names,
                logo.secure_url AS logo_url,
                banner.secure_url AS banner_url,
                v.business_name,
                v.verification_status,
                v.certification_status,
                (SELECT count(*) FROM products p
                  WHERE p.store_id = s.id AND p.status = 'published'
                    AND p.deleted_at IS NULL) AS published_product_count
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
         LEFT JOIN categories c ON c.id = s.category_id
         LEFT JOIN media_assets logo ON logo.id = s.logo_media_id
         LEFT JOIN media_assets banner ON banner.id = s.banner_media_id
         WHERE s.slug = $1 AND s.deleted_at IS NULL
         LIMIT 1`,
        [slug],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        ...mapStoreRow(row),
        category_slug: (row.category_slug as string | null) ?? null,
        category_names: (row.category_names as Record<string, unknown> | null) ?? null,
        logo_url: (row.logo_url as string | null) ?? null,
        banner_url: (row.banner_url as string | null) ?? null,
        business_name: (row.business_name as string | null) ?? null,
        published_product_count: Number(row.published_product_count ?? 0),
        verification_status: row.verification_status as string,
        certification_status: row.certification_status as string,
      }
    },

    async slugExists(slug, excludeStoreId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM stores
           WHERE slug = $1 AND deleted_at IS NULL
             AND ($2::uuid IS NULL OR id <> $2::uuid)
         ) AS exists`,
        [slug, excludeStoreId ?? null],
      )
      return result.rows[0]?.exists === true
    },

    async createStore(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO stores (
           vendor_id, parent_store_id, is_main, name, slug, description,
           category_id, status, whatsapp_e164, phone, email, website,
           country, city, area, latitude, longitude,
           logo_media_id, banner_media_id, opening_hours
         ) VALUES (
           $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
           $13, $14, $15, $16, $17, $18, $19, $20
         )
         RETURNING id`,
        [
          input.vendorId,
          input.parentStoreId,
          input.isMain,
          input.name,
          input.slug,
          input.description ?? null,
          input.categoryId ?? null,
          'pending',
          input.whatsappE164 ?? null,
          input.phone ?? null,
          input.email ?? null,
          input.website ?? null,
          input.country ?? null,
          input.city ?? null,
          input.area ?? null,
          input.latitude ?? null,
          input.longitude ?? null,
          input.logoMediaId ?? null,
          input.bannerMediaId ?? null,
          input.openingHours ?? null,
        ],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('store insert returned no id')
      return id
    },

    async updateStore(storeId, fields) {
      // Maps camelCase field names to stores columns; values are already
      // validated by the controller. `null` clears nullable columns.
      const columnMap: Record<string, string> = {
        name: 'name',
        slug: 'slug',
        description: 'description',
        categoryId: 'category_id',
        whatsappE164: 'whatsapp_e164',
        phone: 'phone',
        email: 'email',
        website: 'website',
        country: 'country',
        city: 'city',
        area: 'area',
        latitude: 'latitude',
        longitude: 'longitude',
        logoMediaId: 'logo_media_id',
        bannerMediaId: 'banner_media_id',
        openingHours: 'opening_hours',
        visibility: 'visibility',
      }
      const sets: string[] = []
      const params: unknown[] = [storeId]
      for (const [key, column] of Object.entries(columnMap)) {
        const value = (fields as Record<string, unknown>)[key]
        if (value === undefined) continue
        params.push(value)
        sets.push(`${column} = $${params.length}`)
      }
      if (sets.length === 0) return
      await pool.query(
        `UPDATE stores SET ${sets.join(', ')}
         WHERE id = $1 AND deleted_at IS NULL`,
        params,
      )
    },

    async setStoreStatus(storeId, change) {
      // Lifecycle timestamps: suspended_at/suspended_until describe the current
      // suspension and clear when it ends; closed_at marks the closure and
      // clears on reopening. status_reason always describes the current state.
      await pool.query(
        `UPDATE stores SET
           status = $2,
           status_reason = $3,
           suspended_at = CASE WHEN $2 = 'suspended' THEN COALESCE(suspended_at, now()) ELSE NULL END,
           suspended_until = CASE WHEN $2 = 'suspended' THEN $4::timestamptz ELSE NULL END,
           closed_at = CASE WHEN $2 = 'closed' THEN COALESCE(closed_at, now()) ELSE NULL END,
           updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL`,
        [storeId, change.status, change.reason, change.suspendedUntil],
      )
    },

    async softDeleteStore(storeId) {
      return withTransaction(async (client) => {
        const products = await client.query(
          `UPDATE products SET deleted_at = now()
           WHERE store_id = $1 AND deleted_at IS NULL`,
          [storeId],
        )
        await client.query(
          `UPDATE stores
           SET deleted_at = now(), visibility = 'draft'
           WHERE id = $1 AND deleted_at IS NULL`,
          [storeId],
        )
        // Follows, reviews, posts and the likes, saves and comments on them end too (DEC-0062).
        await endActivityOn(client, { storeIds: [storeId] })
        return products.rowCount ?? 0
      })
    },

    async listAdminStores(query) {
      const conditions = ['s.deleted_at IS NULL']
      const params: unknown[] = []
      if (query.status !== undefined) {
        params.push(query.status)
        conditions.push(`s.status = $${params.length}`)
      }
      if (query.visibility !== undefined) {
        params.push(query.visibility)
        conditions.push(`s.visibility = $${params.length}`)
      }
      if (query.q !== undefined && query.q !== '') {
        params.push(`%${query.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)
        const n = params.length
        conditions.push(`(s.name ILIKE $${n} OR s.slug ILIKE $${n} OR v.business_name ILIKE $${n} OR u.email ILIKE $${n})`)
      }
      const where = conditions.join(' AND ')
      const total = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count
         FROM stores s JOIN vendors v ON v.id = s.vendor_id JOIN users u ON u.id = v.user_id
         WHERE ${where}`,
        params,
      )
      params.push(query.limit, (query.page - 1) * query.limit)
      const rows = await pool.query<Record<string, unknown>>(
        `SELECT ${ADMIN_STORE_SELECT}
         WHERE ${where}
         ORDER BY (s.status = 'pending') DESC, s.created_at DESC, s.id
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return { items: rows.rows.map(mapAdminStoreRow), total: Number(total.rows[0]?.count ?? 0) }
    },

    async findAdminStore(storeId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${ADMIN_STORE_SELECT} WHERE s.id = $1 AND s.deleted_at IS NULL LIMIT 1`,
        [storeId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapAdminStoreRow(row)
    },

    async listStoreAdminUserIds() {
      const result = await pool.query<{ user_id: string }>(
        `SELECT DISTINCT ur.user_id
         FROM user_roles ur
         JOIN role_permissions rp ON rp.role_key = ur.role_key AND rp.permission_key = 'admin.stores_manage'
         JOIN users u ON u.id = ur.user_id AND u.deleted_at IS NULL AND u.status = 'active'
         WHERE ur.revoked_at IS NULL`,
      )
      return result.rows.map((row) => row.user_id)
    },

    async liftExpiredSuspensions() {
      const result = await pool.query<LiftedSuspension>(
        `UPDATE stores s SET
           status = 'active', status_reason = NULL, suspended_at = NULL,
           suspended_until = NULL, updated_at = now()
         FROM vendors v
         WHERE v.id = s.vendor_id AND s.status = 'suspended'
           AND s.suspended_until IS NOT NULL AND s.suspended_until <= now()
           AND s.deleted_at IS NULL
         RETURNING s.id, s.name, s.slug, v.user_id AS owner_user_id`,
      )
      return result.rows
    },

    async countPublishedProducts(storeId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM products
         WHERE store_id = $1 AND status = 'published' AND deleted_at IS NULL`,
        [storeId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async countChildStores(storeId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM stores
         WHERE parent_store_id = $1 AND deleted_at IS NULL`,
        [storeId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async findMainStore(vendorId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${STORE_COLUMNS} FROM stores s
         WHERE s.vendor_id = $1 AND s.is_main AND s.deleted_at IS NULL
         LIMIT 1`,
        [vendorId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapStoreRow(row)
    },

    async findCategory(id) {
      const result = await pool.query<{
        id: string
        slug: string
        names: Record<string, unknown>
        is_active: boolean
        is_physical_goods: boolean
      }>(
        `SELECT id, slug, names, is_active, is_physical_goods
         FROM categories WHERE id = $1 LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        id: row.id,
        slug: row.slug,
        names: row.names,
        is_active: row.is_active,
        is_physical_goods: row.is_physical_goods,
      }
    },

    async mediaAssetExists(mediaId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM media_assets
           WHERE id = $1 AND deleted_at IS NULL AND status <> 'removed'
         ) AS exists`,
        [mediaId],
      )
      return result.rows[0]?.exists === true
    },

    async getConfigFlag(key) {
      const result = await pool.query<{ value: unknown }>(
        'SELECT value FROM platform_config WHERE key = $1',
        [key],
      )
      return result.rows[0]?.value
    },

    async notifyOwner(input) {
      await insertNotification(pool, input)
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
