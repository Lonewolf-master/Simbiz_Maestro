import type { Pool } from 'pg'

/**
 * Data access for the contact module (T8: vendor contact config, WhatsApp
 * click-to-chat tracking, vendor-recorded inquiries, contact analytics).
 *
 * Owns writes against `contact_clicks`, `inquiries`, and `audit_log`
 * (append-only, same writer pattern as catalogue/vendor).
 *
 * Documented cross-module READ-ONLY queries:
 * - `stores`, `vendors`, `products`, `categories`, `users` — ownership,
 *   public-visibility, and referential checks. The product gate mirrors
 *   discovery.repository's PRODUCT_FROM invariant; the store gate mirrors
 *   the public storefront (active store + active vendor, sub-stores behind
 *   feature.substores).
 *
 * Hard rules (DEC-0005, SRS reviews guidance):
 * - A contact click is an analytics event ONLY. It never creates an
 *   `inquiries` row, never implies a conversation, and is never evidence
 *   of a sale or verified purchase.
 * - WhatsApp numbers stay server-side: the API returns a wa.me URL for the
 *   client to open; conversation content is never accessible to the
 *   platform (no WhatsApp Business API in the pilot).
 */

export type ClickTargetType = 'product' | 'store'
export type InquiryStatus = 'new' | 'in_discussion' | 'confirmed_sale' | 'not_sold' | 'unknown'

export interface StoreContactRecord {
  id: string
  vendor_id: string
  name: string
  slug: string
  status: string
  whatsapp_e164: string | null
  phone: string | null
  email: string | null
  website: string | null
}

export interface ContactTarget {
  target_type: ClickTargetType
  target_id: string
  store_id: string
  store_slug: string
  store_name: string
  product_slug: string | null
  product_name: string | null
  whatsapp_e164: string | null
}

export interface InquiryRecord {
  id: string
  store_id: string
  product_id: string | null
  customer_user_id: string | null
  source_contact_click_id: string | null
  status: InquiryStatus
  notes: string | null
  created_at: Date
  updated_at: Date
}

export interface InquiryListRow extends InquiryRecord {
  store_slug: string | null
  store_name: string | null
  product_name: string | null
}

export interface ContactAnalyticsRow {
  store_id: string
  store_slug: string | null
  store_name: string | null
  clicks_total: number
  clicks_last_30d: number
  inquiries_total: number
  inquiries_new: number
  inquiries_in_discussion: number
  inquiries_confirmed_sale: number
  inquiries_not_sold: number
  inquiries_unknown: number
}

const INQUIRY_STATUSES: readonly InquiryStatus[] = [
  'new',
  'in_discussion',
  'confirmed_sale',
  'not_sold',
  'unknown',
]

export { INQUIRY_STATUSES }

function mapInquiryRow(row: Record<string, unknown>): InquiryListRow {
  return {
    id: row.id as string,
    store_id: row.store_id as string,
    product_id: (row.product_id as string | null) ?? null,
    customer_user_id: (row.customer_user_id as string | null) ?? null,
    source_contact_click_id: (row.source_contact_click_id as string | null) ?? null,
    status: row.status as InquiryStatus,
    notes: (row.notes as string | null) ?? null,
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
    store_slug: (row.store_slug as string | null) ?? null,
    store_name: (row.store_name as string | null) ?? null,
    product_name: (row.product_name as string | null) ?? null,
  }
}

export interface ContactRepository {
  /** Store owned by the caller's vendor (join via vendors.user_id). */
  findOwnedStore(userId: string, storeId: string): Promise<StoreContactRecord | null>
  updateStoreContact(
    storeId: string,
    fields: { whatsappE164?: string | null; phone?: string | null; email?: string | null; website?: string | null },
  ): Promise<void>

  /** Publicly visible product resolved to its store + WhatsApp channel. */
  findPublicProductTarget(productId: string): Promise<ContactTarget | null>
  /** Publicly visible store resolved to its WhatsApp channel. */
  findPublicStoreTarget(storeId: string): Promise<ContactTarget | null>
  /**
   * Inserts a contact click. `dedupeKey` maps to the unique partial index;
   * returns 'duplicate' when the key already exists (idempotent retries).
   */
  insertContactClick(input: {
    userId: string | null
    anonymousSessionId: string | null
    targetType: ClickTargetType
    targetId: string
    storeId: string
    dedupeKey: string | null
  }): Promise<{ outcome: 'created' | 'duplicate'; id: string | null }>

  /** All stores belonging to the caller's vendor (id list for scoping). */
  listVendorStoreIds(vendorId: string): Promise<string[]>
  findVendorByUserId(userId: string): Promise<{ id: string } | null>
  findVendorIdForStore(storeId: string): Promise<string | null>

  listInquiries(storeIds: string[], filters: { storeId?: string; status?: InquiryStatus; page: number; limit: number }): Promise<{ items: InquiryListRow[]; total: number }>
  findInquiry(id: string): Promise<InquiryListRow | null>
  createInquiry(input: {
    storeId: string
    productId: string | null
    customerUserId: string | null
    sourceContactClickId: string | null
    notes: string | null
  }): Promise<string>
  updateInquiry(id: string, fields: { status?: InquiryStatus; notes?: string | null }): Promise<void>
  productBelongsToStore(productId: string, storeId: string): Promise<boolean>
  userExists(userId: string): Promise<boolean>
  contactClickBelongsToStore(clickId: string, storeId: string): Promise<boolean>

  contactAnalytics(storeIds: string[], storeIdFilter: string | null): Promise<ContactAnalyticsRow[]>

  insertAudit(input: {
    actorUserId: string | null
    action: string
    targetType: string
    targetId?: string | null
    metadata?: Record<string, unknown>
  }): Promise<void>
}

export function createContactRepository(pool: Pick<Pool, 'query'>): ContactRepository {
  return {
    async findOwnedStore(userId, storeId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT s.id, s.vendor_id, s.name, s.slug, s.status,
                s.whatsapp_e164, s.phone, s.email, s.website
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
         WHERE s.id = $1 AND s.deleted_at IS NULL AND v.user_id = $2
         LIMIT 1`,
        [storeId, userId],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        id: row.id as string,
        vendor_id: row.vendor_id as string,
        name: row.name as string,
        slug: row.slug as string,
        status: row.status as string,
        whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
        phone: (row.phone as string | null) ?? null,
        email: (row.email as string | null) ?? null,
        website: (row.website as string | null) ?? null,
      }
    },

    async updateStoreContact(storeId, fields) {
      const columnMap: Record<string, string> = {
        whatsappE164: 'whatsapp_e164',
        phone: 'phone',
        email: 'email',
        website: 'website',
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
        `UPDATE stores SET ${sets.join(', ')} WHERE id = $1 AND deleted_at IS NULL`,
        params,
      )
    },

    async findPublicProductTarget(productId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT p.id AS target_id, 'product' AS target_type,
                s.id AS store_id, s.slug AS store_slug, s.name AS store_name,
                s.whatsapp_e164,
                p.slug AS product_slug, p.name AS product_name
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
         WHERE p.id = $1
           AND p.status = 'published'
           AND p.deleted_at IS NULL
         LIMIT 1`,
        [productId],
      )
      return mapContactTarget(result.rows[0])
    },

    async findPublicStoreTarget(storeId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT s.id AS target_id, 'store' AS target_type,
                s.id AS store_id, s.slug AS store_slug, s.name AS store_name,
                s.whatsapp_e164,
                NULL AS product_slug, NULL AS product_name
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
         WHERE s.id = $1 AND s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
         LIMIT 1`,
        [storeId],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      // Sub-store gate identical to the public storefront.
      const isMain = await pool.query<{ is_main: boolean }>(
        `SELECT is_main FROM stores WHERE id = $1`,
        [storeId],
      )
      if (isMain.rows[0]?.is_main !== true) {
        const flag = await pool.query<{ value: unknown }>(
          `SELECT value FROM platform_config WHERE key = 'feature.substores' LIMIT 1`,
        )
        if (flag.rows[0]?.value !== true) return null
      }
      return mapContactTarget(row)
    },

    async insertContactClick(input) {
      try {
        const result = await pool.query<{ id: string }>(
          `INSERT INTO contact_clicks
             (user_id, anonymous_session_id, target_type, target_id, store_id, dedupe_key)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING id`,
          [
            input.userId,
            input.anonymousSessionId,
            input.targetType,
            input.targetId,
            input.storeId,
            input.dedupeKey,
          ],
        )
        return { outcome: 'created', id: result.rows[0]?.id ?? null }
      } catch (error) {
        if (
          typeof error === 'object' && error !== null &&
          (error as { code?: string }).code === '23505'
        ) {
          return { outcome: 'duplicate', id: null }
        }
        throw error
      }
    },

    async listVendorStoreIds(vendorId) {
      const result = await pool.query<{ id: string }>(
        `SELECT id FROM stores WHERE vendor_id = $1 AND deleted_at IS NULL`,
        [vendorId],
      )
      return result.rows.map((row) => row.id)
    },

    async findVendorByUserId(userId) {
      const result = await pool.query<{ id: string }>(
        `SELECT id FROM vendors WHERE user_id = $1 AND deleted_at IS NULL LIMIT 1`,
        [userId],
      )
      const row = result.rows[0]
      return row === undefined ? null : { id: row.id }
    },

    async findVendorIdForStore(storeId) {
      const result = await pool.query<{ vendor_id: string }>(
        `SELECT vendor_id FROM stores WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
        [storeId],
      )
      return result.rows[0]?.vendor_id ?? null
    },

    async listInquiries(storeIds, filters) {
      if (storeIds.length === 0) return { items: [], total: 0 }
      const params: unknown[] = [storeIds]
      let where = `WHERE i.store_id = ANY($1::uuid[]) AND i.deleted_at IS NULL`
      if (filters.storeId !== undefined) {
        params.push(filters.storeId)
        where += ` AND i.store_id = $${params.length}`
      }
      if (filters.status !== undefined) {
        params.push(filters.status)
        where += ` AND i.status = $${params.length}`
      }
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM inquiries i ${where}`,
        params,
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      params.push(filters.limit, (filters.page - 1) * filters.limit)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT i.id, i.store_id, i.product_id, i.customer_user_id,
                i.source_contact_click_id, i.status, i.notes,
                i.created_at, i.updated_at,
                s.slug AS store_slug, s.name AS store_name,
                p.name AS product_name
         FROM inquiries i
         LEFT JOIN stores s ON s.id = i.store_id
         LEFT JOIN products p ON p.id = i.product_id
         ${where}
         ORDER BY i.created_at DESC, i.id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return { total, items: itemsResult.rows.map(mapInquiryRow) }
    },

    async findInquiry(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT i.id, i.store_id, i.product_id, i.customer_user_id,
                i.source_contact_click_id, i.status, i.notes,
                i.created_at, i.updated_at,
                s.slug AS store_slug, s.name AS store_name,
                p.name AS product_name
         FROM inquiries i
         LEFT JOIN stores s ON s.id = i.store_id
         LEFT JOIN products p ON p.id = i.product_id
         WHERE i.id = $1 AND i.deleted_at IS NULL
         LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapInquiryRow(row)
    },

    async createInquiry(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO inquiries
           (store_id, product_id, customer_user_id, source_contact_click_id, status, notes)
         VALUES ($1, $2, $3, $4, 'new', $5)
         RETURNING id`,
        [
          input.storeId,
          input.productId,
          input.customerUserId,
          input.sourceContactClickId,
          input.notes,
        ],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('inquiry insert returned no id')
      return id
    },

    async updateInquiry(id, fields) {
      const sets: string[] = []
      const params: unknown[] = [id]
      if (fields.status !== undefined) {
        params.push(fields.status)
        sets.push(`status = $${params.length}`)
      }
      if (fields.notes !== undefined) {
        params.push(fields.notes)
        sets.push(`notes = $${params.length}`)
      }
      if (sets.length === 0) return
      await pool.query(
        `UPDATE inquiries SET ${sets.join(', ')}
         WHERE id = $1 AND deleted_at IS NULL`,
        params,
      )
    },

    async productBelongsToStore(productId, storeId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM products
           WHERE id = $1 AND store_id = $2 AND deleted_at IS NULL
         ) AS exists`,
        [productId, storeId],
      )
      return result.rows[0]?.exists === true
    },

    async userExists(userId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM users WHERE id = $1 AND deleted_at IS NULL
         ) AS exists`,
        [userId],
      )
      return result.rows[0]?.exists === true
    },

    async contactClickBelongsToStore(clickId, storeId) {
      const result = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (
           SELECT 1 FROM contact_clicks WHERE id = $1 AND store_id = $2
         ) AS exists`,
        [clickId, storeId],
      )
      return result.rows[0]?.exists === true
    },

    async contactAnalytics(storeIds, storeIdFilter) {
      if (storeIds.length === 0) return []
      const scoped = storeIdFilter === null ? storeIds : [storeIdFilter]
      const result = await pool.query<Record<string, unknown>>(
        `WITH scoped AS (
           SELECT unnest($1::uuid[]) AS store_id
         ),
         click_stats AS (
           SELECT store_id,
                  count(*)::int AS clicks_total,
                  count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS clicks_last_30d
           FROM contact_clicks
           WHERE store_id = ANY($1::uuid[])
           GROUP BY store_id
         ),
         inquiry_stats AS (
           SELECT store_id,
                  count(*)::int AS inquiries_total,
                  count(*) FILTER (WHERE status = 'new')::int AS inquiries_new,
                  count(*) FILTER (WHERE status = 'in_discussion')::int AS inquiries_in_discussion,
                  count(*) FILTER (WHERE status = 'confirmed_sale')::int AS inquiries_confirmed_sale,
                  count(*) FILTER (WHERE status = 'not_sold')::int AS inquiries_not_sold,
                  count(*) FILTER (WHERE status = 'unknown')::int AS inquiries_unknown
           FROM inquiries
           WHERE store_id = ANY($1::uuid[]) AND deleted_at IS NULL
           GROUP BY store_id
         )
         SELECT sc.store_id,
                s.slug AS store_slug, s.name AS store_name,
                COALESCE(cs.clicks_total, 0) AS clicks_total,
                COALESCE(cs.clicks_last_30d, 0) AS clicks_last_30d,
                COALESCE(ist.inquiries_total, 0) AS inquiries_total,
                COALESCE(ist.inquiries_new, 0) AS inquiries_new,
                COALESCE(ist.inquiries_in_discussion, 0) AS inquiries_in_discussion,
                COALESCE(ist.inquiries_confirmed_sale, 0) AS inquiries_confirmed_sale,
                COALESCE(ist.inquiries_not_sold, 0) AS inquiries_not_sold,
                COALESCE(ist.inquiries_unknown, 0) AS inquiries_unknown
         FROM scoped sc
         JOIN stores s ON s.id = sc.store_id
         LEFT JOIN click_stats cs ON cs.store_id = sc.store_id
         LEFT JOIN inquiry_stats ist ON ist.store_id = sc.store_id
         ORDER BY s.name ASC`,
        [scoped],
      )
      return result.rows.map((row) => ({
        store_id: row.store_id as string,
        store_slug: (row.store_slug as string | null) ?? null,
        store_name: (row.store_name as string | null) ?? null,
        clicks_total: Number(row.clicks_total ?? 0),
        clicks_last_30d: Number(row.clicks_last_30d ?? 0),
        inquiries_total: Number(row.inquiries_total ?? 0),
        inquiries_new: Number(row.inquiries_new ?? 0),
        inquiries_in_discussion: Number(row.inquiries_in_discussion ?? 0),
        inquiries_confirmed_sale: Number(row.inquiries_confirmed_sale ?? 0),
        inquiries_not_sold: Number(row.inquiries_not_sold ?? 0),
        inquiries_unknown: Number(row.inquiries_unknown ?? 0),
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

function mapContactTarget(row: Record<string, unknown> | undefined): ContactTarget | null {
  if (row === undefined) return null
  return {
    target_type: row.target_type as ClickTargetType,
    target_id: row.target_id as string,
    store_id: row.store_id as string,
    store_slug: row.store_slug as string,
    store_name: row.store_name as string,
    product_slug: (row.product_slug as string | null) ?? null,
    product_name: (row.product_name as string | null) ?? null,
    whatsapp_e164: (row.whatsapp_e164 as string | null) ?? null,
  }
}
