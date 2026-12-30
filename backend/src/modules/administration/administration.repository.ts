import type { Pool, PoolClient } from 'pg'
import { endActivityOn } from '../../platform/database/end-activity.ts'

/**
 * Read models and staff actions for the admin portal (FR-ADM-002/003/005/007/008,
 * FR-AN-004, DEC-0040).
 *
 * Cross-module note: this module reads tables owned by identity, vendor,
 * catalogue, social, posts, contact and analytics with read-only SQL, the
 * same documented monolith deviation the analytics module uses. Its only
 * writes are staff actions on accounts (status, sessions, lock), report
 * resolution with its moderation case, the visibility of reported content,
 * and allow-listed platform settings — each one audited in the same
 * transaction.
 *
 * Every SQL identifier below is a fixed string; request values are always
 * bound parameters.
 */

export type Granularity = 'day' | 'week' | 'month'

interface SeriesDefinition {
  source: string
  column: string
  where: string
  value?: string
}

/** Metric → fixed SQL source. Values are counts per time bucket (UTC). */
export const SERIES: Record<string, SeriesDefinition> = {
  signups: { source: 'users', column: 'created_at', where: 'deleted_at IS NULL' },
  vendors_onboarded: { source: 'vendors', column: 'created_at', where: 'deleted_at IS NULL' },
  stores_created: { source: 'stores', column: 'created_at', where: 'deleted_at IS NULL' },
  products_published: { source: 'products', column: 'published_at', where: 'deleted_at IS NULL AND published_at IS NOT NULL' },
  posts: { source: 'posts', column: 'created_at', where: 'deleted_at IS NULL' },
  likes: { source: 'likes', column: 'created_at', where: 'deleted_at IS NULL' },
  comments: { source: 'comments', column: 'created_at', where: 'deleted_at IS NULL' },
  follows: { source: 'follows', column: 'created_at', where: 'deleted_at IS NULL' },
  saves: { source: 'saves', column: 'created_at', where: 'deleted_at IS NULL' },
  reviews: {
    source: '(SELECT created_at, deleted_at FROM product_reviews UNION ALL SELECT created_at, deleted_at FROM store_reviews) AS r',
    column: 'created_at',
    where: 'deleted_at IS NULL',
  },
  // Clicks on stores that still exist; reports not deleted (DEC-0062).
  contact_clicks: { source: 'contact_clicks c', column: 'c.created_at', where: 'EXISTS (SELECT 1 FROM stores s WHERE s.id = c.store_id AND s.deleted_at IS NULL)' },
  reports: { source: 'reports', column: 'created_at', where: 'deleted_at IS NULL' },
  sign_ins: { source: 'auth_events', column: 'created_at', where: "outcome = 'success' AND method IN ('password', 'google')" },
  failed_sign_ins: { source: 'auth_events', column: 'created_at', where: "outcome IN ('failure', 'locked')" },
  active_accounts: { source: 'auth_events', column: 'created_at', where: "outcome = 'success' AND user_id IS NOT NULL", value: 'count(DISTINCT user_id)' },
}
export type SeriesKey = keyof typeof SERIES

export interface TimeseriesResult {
  buckets: string[]
  series: Record<string, number[]>
}

/** Roles shown on the Staff page (same list as the identity module's staff repository). */
const STAFF_ROLE_KEYS = ['super_admin', 'admin', 'moderator', 'support', 'ambassador']

export interface UserListFilters {
  q?: string
  status?: string
  role?: string
  /** Only staff and ambassadors (the Staff page; DEC-0060). */
  staffOnly?: boolean
  sort: 'created_desc' | 'created_asc' | 'last_login_desc' | 'name_asc'
  page: number
  limit: number
}

export interface AuditFilters {
  actorId?: string
  action?: string
  targetType?: string
  targetId?: string
  from?: Date
  to?: Date
  page: number
  limit: number
}

export interface SecurityEventFilters {
  outcome?: string
  surface?: string
  method?: string
  userId?: string
  page: number
  limit: number
}

export interface ReportFilters {
  status?: string
  targetType?: string
  page: number
  limit: number
}

export type ModerationAction = 'none' | 'hide' | 'remove'

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`)
}

function toNumber(value: unknown): number {
  const number = Number(value ?? 0)
  return Number.isFinite(number) ? number : 0
}

export function createAdministrationRepository(pool: Pick<Pool, 'query' | 'connect'>) {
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

  async function audit(
    client: Pick<Pool, 'query'> | PoolClient,
    actorUserId: string,
    action: string,
    targetType: string,
    targetId: string | null,
    metadata: Record<string, unknown> = {},
  ) {
    await client.query(
      `INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [actorUserId, action, targetType, targetId, JSON.stringify(metadata)],
    )
  }

  async function timeseries(keys: SeriesKey[], from: Date, to: Date, granularity: Granularity): Promise<TimeseriesResult> {
    const bucketRows = await pool.query<{ bucket: string }>(
      `SELECT to_char(b, 'YYYY-MM-DD') AS bucket
       FROM generate_series(
         date_trunc($3, $1::timestamptz AT TIME ZONE 'UTC'),
         date_trunc($3, ($2::timestamptz - interval '1 millisecond') AT TIME ZONE 'UTC'),
         ('1 ' || $3)::interval
       ) AS b`,
      [from, to, granularity],
    )
    const buckets = bucketRows.rows.map((row) => row.bucket)
    const index = new Map(buckets.map((bucket, position) => [bucket, position]))
    const results = await Promise.all(keys.map(async (key) => {
      const definition = SERIES[key]
      if (definition === undefined) return [key, buckets.map(() => 0)] as const
      const rows = await pool.query<{ bucket: string; value: string }>(
        `SELECT to_char(date_trunc($3, ${definition.column} AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS bucket,
                ${definition.value ?? 'count(*)'}::text AS value
         FROM ${definition.source}
         WHERE ${definition.where} AND ${definition.column} >= $1 AND ${definition.column} < $2
         GROUP BY 1`,
        [from, to, granularity],
      )
      const values = buckets.map(() => 0)
      for (const row of rows.rows) {
        const position = index.get(row.bucket)
        if (position !== undefined) values[position] = toNumber(row.value)
      }
      return [key, values] as const
    }))
    return { buckets, series: Object.fromEntries(results) }
  }

  async function windowCounts(keys: SeriesKey[], from: Date, to: Date): Promise<Record<string, number>> {
    const entries = await Promise.all(keys.map(async (key) => {
      const definition = SERIES[key]
      if (definition === undefined) return [key, 0] as const
      const result = await pool.query<{ value: string }>(
        `SELECT ${definition.value ?? 'count(*)'}::text AS value FROM ${definition.source}
         WHERE ${definition.where} AND ${definition.column} >= $1 AND ${definition.column} < $2`,
        [from, to],
      )
      return [key, toNumber(result.rows[0]?.value)] as const
    }))
    return Object.fromEntries(entries)
  }

  return {
    timeseries,
    windowCounts,

    async totals() {
      const result = await pool.query<Record<string, string>>(
        `SELECT
           (SELECT count(*) FROM users WHERE deleted_at IS NULL)::text AS users,
           (SELECT count(*) FROM users WHERE deleted_at IS NULL AND status = 'active')::text AS active_users,
           (SELECT count(*) FROM users WHERE deleted_at IS NULL AND status = 'suspended')::text AS suspended_users,
           (SELECT count(*) FROM vendors WHERE deleted_at IS NULL)::text AS vendors,
           (SELECT count(*) FROM stores WHERE deleted_at IS NULL AND status = 'active')::text AS active_stores,
           (SELECT count(*) FROM stores WHERE deleted_at IS NULL)::text AS stores,
           (SELECT count(*) FROM products WHERE deleted_at IS NULL AND status = 'published')::text AS products_published,
           (SELECT count(*) FROM posts WHERE deleted_at IS NULL AND status = 'published')::text AS posts,
           (SELECT count(*) FROM follows WHERE deleted_at IS NULL)::text AS follows,
           (SELECT count(*) FROM likes WHERE deleted_at IS NULL)::text AS likes,
           (SELECT count(*) FROM comments WHERE deleted_at IS NULL)::text AS comments,
           (SELECT count(*) FROM contact_clicks c WHERE EXISTS (SELECT 1 FROM stores s WHERE s.id = c.store_id AND s.deleted_at IS NULL))::text AS contact_clicks`,
      )
      return Object.fromEntries(Object.entries(result.rows[0] ?? {}).map(([key, value]) => [key, toNumber(value)]))
    },

    async queues() {
      const result = await pool.query<Record<string, string>>(
        `SELECT
           (SELECT count(*) FROM stores WHERE deleted_at IS NULL AND status = 'pending')::text AS pending_stores,
           (SELECT count(*) FROM media_assets WHERE status = 'pending')::text AS pending_media,
           (SELECT count(*) FROM reports WHERE deleted_at IS NULL AND status IN ('open', 'in_review'))::text AS open_reports,
           (SELECT count(*) FROM users WHERE deleted_at IS NULL AND status = 'pending_activation')::text AS pending_activations,
           (SELECT count(*) FROM auth_credentials WHERE locked_until > now())::text AS locked_accounts,
           (SELECT count(*) FROM auth_events WHERE outcome IN ('failure', 'locked') AND created_at > now() - interval '24 hours')::text AS failed_sign_ins_24h`,
      )
      return Object.fromEntries(Object.entries(result.rows[0] ?? {}).map(([key, value]) => [key, toNumber(value)]))
    },

    async breakdowns() {
      const [usersByStatus, storesByStatus, productsByStatus, roles, categories, clicksByTarget, postsByPlacement] = await Promise.all([
        pool.query<{ key: string; count: string }>(`SELECT status AS key, count(*)::text AS count FROM users WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC`),
        pool.query<{ key: string; count: string }>(`SELECT status AS key, count(*)::text AS count FROM stores WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC`),
        pool.query<{ key: string; count: string }>(`SELECT status AS key, count(*)::text AS count FROM products WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC`),
        pool.query<{ key: string; count: string }>(
          `SELECT ur.role_key AS key, count(DISTINCT ur.user_id)::text AS count
           FROM user_roles ur JOIN users u ON u.id = ur.user_id AND u.deleted_at IS NULL
           WHERE ur.revoked_at IS NULL GROUP BY 1 ORDER BY 2 DESC`,
        ),
        pool.query<{ key: string; label: Record<string, string> | null; count: string }>(
          `SELECT c.slug AS key, c.names AS label, count(p.id)::text AS count
           FROM products p JOIN categories c ON c.id = p.category_id
           WHERE p.deleted_at IS NULL AND p.status = 'published'
           GROUP BY c.id ORDER BY count(p.id) DESC, c.slug LIMIT 10`,
        ),
        pool.query<{ key: string; count: string }>(`SELECT target_type AS key, count(*)::text AS count FROM contact_clicks c WHERE EXISTS (SELECT 1 FROM stores s WHERE s.id = c.store_id AND s.deleted_at IS NULL) GROUP BY 1 ORDER BY 2 DESC`),
        pool.query<{ key: string; count: string }>(
          `SELECT placement AS key, count(*)::text AS count
           FROM posts, unnest(placements) AS placement
           WHERE deleted_at IS NULL GROUP BY 1 ORDER BY 2 DESC`,
        ),
      ])
      const pairs = (rows: { key: string; count: string }[]) => rows.map((row) => ({ key: row.key, count: toNumber(row.count) }))
      return {
        users_by_status: pairs(usersByStatus.rows),
        stores_by_status: pairs(storesByStatus.rows),
        products_by_status: pairs(productsByStatus.rows),
        accounts_by_role: pairs(roles.rows),
        top_categories: categories.rows.map((row) => ({ key: row.key, label: row.label?.en ?? row.key, count: toNumber(row.count) })),
        contact_clicks_by_target: pairs(clicksByTarget.rows),
        posts_by_placement: pairs(postsByPlacement.rows),
      }
    },

    async searchDemand(from: Date, to: Date) {
      const result = await pool.query<{ day: string; requests: string; no_result: string }>(
        `SELECT metric_date::text AS day, COALESCE(sum(requests), 0)::text AS requests, COALESCE(sum(no_result), 0)::text AS no_result
         FROM daily_discovery_metrics
         WHERE metric_date >= $1::date AND metric_date < $2::date
         GROUP BY metric_date ORDER BY metric_date`,
        [from, to],
      )
      return result.rows.map((row) => ({ day: row.day, requests: toNumber(row.requests), no_result: toNumber(row.no_result) }))
    },

    async topStores(from: Date, to: Date) {
      const result = await pool.query<{ id: string; name: string; slug: string; follows: string; clicks: string }>(
        `SELECT s.id, s.name, s.slug,
                (SELECT count(*) FROM follows f WHERE f.store_id = s.id AND f.deleted_at IS NULL AND f.created_at >= $1 AND f.created_at < $2)::text AS follows,
                (SELECT count(*) FROM contact_clicks c WHERE c.store_id = s.id AND c.created_at >= $1 AND c.created_at < $2)::text AS clicks
         FROM stores s
         WHERE s.deleted_at IS NULL AND s.status = 'active'
         ORDER BY 4 DESC, 5 DESC, s.name
         LIMIT 8`,
        [from, to],
      )
      return result.rows.map((row) => ({ id: row.id, name: row.name, slug: row.slug, follows: toNumber(row.follows), contact_clicks: toNumber(row.clicks) }))
    },

    async recentAudit(limit: number) {
      const result = await pool.query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.created_at, a.metadata,
                u.display_name AS actor_name
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE a.action NOT IN ('auth.token_refreshed')
         ORDER BY a.created_at DESC LIMIT $1`,
        [limit],
      )
      return result.rows
    },

    // ----- Users -------------------------------------------------------------

    async listUsers(filters: UserListFilters) {
      const where = ['u.deleted_at IS NULL']
      const params: unknown[] = []
      if (filters.q !== undefined) {
        params.push(`%${escapeLike(filters.q)}%`)
        where.push(`(u.email ILIKE $${params.length} OR u.display_name ILIKE $${params.length} OR u.phone ILIKE $${params.length})`)
      }
      if (filters.status !== undefined) {
        params.push(filters.status)
        where.push(`u.status = $${params.length}`)
      }
      if (filters.role !== undefined) {
        params.push(filters.role)
        where.push(`EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.revoked_at IS NULL AND r.role_key = $${params.length})`)
      }
      if (filters.staffOnly === true) {
        params.push(STAFF_ROLE_KEYS)
        where.push(`EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.revoked_at IS NULL AND r.role_key = ANY($${params.length}::text[]))`)
      }
      const order = {
        created_desc: 'u.created_at DESC',
        created_asc: 'u.created_at ASC',
        last_login_desc: 'u.last_login_at DESC NULLS LAST',
        name_asc: 'lower(u.display_name) ASC',
      }[filters.sort]
      const count = await pool.query<{ total: string }>(`SELECT count(*)::text AS total FROM users u WHERE ${where.join(' AND ')}`, params)
      params.push(filters.limit, (filters.page - 1) * filters.limit)
      const rows = await pool.query(
        `SELECT u.id, u.display_name, u.email, u.phone, u.status, u.created_at, u.last_login_at,
                c.email_verified, c.locked_until, COALESCE(c.locked_until > now(), false) AS is_locked,
                COALESCE((SELECT array_agg(r.role_key ORDER BY r.role_key) FROM user_roles r WHERE r.user_id = u.id AND r.revoked_at IS NULL), '{}') AS roles,
                EXISTS (SELECT 1 FROM vendors v WHERE v.user_id = u.id AND v.deleted_at IS NULL) AS is_vendor
         FROM users u LEFT JOIN auth_credentials c ON c.user_id = u.id
         WHERE ${where.join(' AND ')}
         ORDER BY ${order}, u.id
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return { items: rows.rows, total: toNumber(count.rows[0]?.total) }
    },

    async getUser(userId: string) {
      const user = await pool.query(
        `SELECT u.id, u.display_name, u.email, u.phone, u.status, u.locale, u.created_at, u.updated_at, u.last_login_at,
                u.suspended_at, u.suspension_reason, u.suspended_until, u.deactivated_at,
                c.email_verified, c.phone_verified, c.failed_login_attempts, c.locked_until,
                COALESCE(c.locked_until > now(), false) AS is_locked,
                (c.password_hash IS NOT NULL) AS has_password,
                p.bio,
                COALESCE((SELECT array_agg(r.role_key ORDER BY r.role_key) FROM user_roles r WHERE r.user_id = u.id AND r.revoked_at IS NULL), '{}') AS roles,
                EXISTS (SELECT 1 FROM mfa_totp_factors f WHERE f.user_id = u.id AND f.status = 'active') AS mfa_enabled
         FROM users u
         LEFT JOIN auth_credentials c ON c.user_id = u.id
         LEFT JOIN user_profiles p ON p.user_id = u.id
         WHERE u.id = $1 AND u.deleted_at IS NULL`,
        [userId],
      )
      const row = user.rows[0]
      if (row === undefined) return null
      const [vendor, stores, counts, sessions] = await Promise.all([
        pool.query(`SELECT id, business_name, status, verification_status, certification_status, created_at FROM vendors WHERE user_id = $1 AND deleted_at IS NULL`, [userId]),
        pool.query(
          `SELECT s.id, s.name, s.slug, s.status, s.is_main, s.created_at
           FROM stores s JOIN vendors v ON v.id = s.vendor_id
           WHERE v.user_id = $1 AND s.deleted_at IS NULL ORDER BY s.is_main DESC, s.created_at`,
          [userId],
        ),
        pool.query<Record<string, string>>(
          `SELECT
             (SELECT count(*) FROM follows WHERE user_id = $1 AND deleted_at IS NULL)::text AS follows,
             (SELECT count(*) FROM likes WHERE user_id = $1 AND deleted_at IS NULL)::text AS likes,
             (SELECT count(*) FROM saves WHERE user_id = $1 AND deleted_at IS NULL)::text AS saves,
             (SELECT count(*) FROM comments WHERE user_id = $1 AND deleted_at IS NULL)::text AS comments,
             ((SELECT count(*) FROM product_reviews WHERE user_id = $1 AND deleted_at IS NULL)
               + (SELECT count(*) FROM store_reviews WHERE user_id = $1 AND deleted_at IS NULL))::text AS reviews,
             (SELECT count(*) FROM reports WHERE reporter_user_id = $1)::text AS reports_filed,
             (SELECT count(*) FROM auth_events WHERE user_id = $1 AND outcome IN ('failure', 'locked') AND created_at > now() - interval '30 days')::text AS failed_sign_ins_30d`,
          [userId],
        ),
        pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM refresh_sessions
           WHERE user_id = $1 AND revoked_at IS NULL AND replaced_by IS NULL AND expires_at > now()`,
          [userId],
        ),
      ])
      return {
        ...row,
        vendor: vendor.rows[0] ?? null,
        stores: stores.rows,
        counts: Object.fromEntries(Object.entries(counts.rows[0] ?? {}).map(([key, value]) => [key, toNumber(value)])),
        active_sessions: toNumber(sessions.rows[0]?.count),
      }
    },

    async userRoles(userId: string): Promise<string[]> {
      const result = await pool.query<{ role_key: string }>('SELECT role_key FROM user_roles WHERE user_id = $1 AND revoked_at IS NULL', [userId])
      return result.rows.map((row) => row.role_key)
    },

    async userActivity(userId: string, page: number, limit: number) {
      const count = await pool.query<{ total: string }>(
        'SELECT count(*)::text AS total FROM audit_log WHERE actor_user_id = $1 OR target_id = $1',
        [userId],
      )
      const rows = await pool.query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.metadata, a.created_at,
                a.actor_user_id, u.display_name AS actor_name
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE a.actor_user_id = $1 OR a.target_id = $1
         ORDER BY a.created_at DESC LIMIT $2 OFFSET $3`,
        [userId, limit, (page - 1) * limit],
      )
      return { items: rows.rows, total: toNumber(count.rows[0]?.total) }
    },

    async userSessions(userId: string) {
      const result = await pool.query(
        `SELECT id, surface, user_agent, host(ip) AS ip, created_at, last_used_at, expires_at
         FROM refresh_sessions
         WHERE user_id = $1 AND revoked_at IS NULL AND replaced_by IS NULL AND expires_at > now()
         ORDER BY created_at DESC LIMIT 50`,
        [userId],
      )
      return result.rows
    },

    async suspendUser(actorId: string, userId: string, reason: string, until: Date | null) {
      return withTransaction(async (client) => {
        const updated = await client.query(
          `UPDATE users SET status = 'suspended', suspended_at = now(), suspension_reason = $2, suspended_until = $3,
                  auth_epoch = auth_epoch + 1
           WHERE id = $1 AND deleted_at IS NULL AND status IN ('active', 'suspended')`,
          [userId, reason, until],
        )
        if ((updated.rowCount ?? 0) !== 1) return false
        await client.query('UPDATE refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId])
        await audit(client, actorId, 'user.suspended', 'user', userId, { reason, until: until?.toISOString() ?? null, permanent: until === null })
        return true
      })
    },

    async reactivateUser(actorId: string, userId: string, reason: string) {
      return withTransaction(async (client) => {
        const updated = await client.query(
          `UPDATE users SET status = 'active', suspended_at = NULL, suspension_reason = NULL, suspended_until = NULL, deactivated_at = NULL
           WHERE id = $1 AND deleted_at IS NULL AND status IN ('suspended', 'deactivated')`,
          [userId],
        )
        if ((updated.rowCount ?? 0) !== 1) return false
        await audit(client, actorId, 'user.reactivated', 'user', userId, { reason })
        return true
      })
    },

    async revokeUserSessions(actorId: string, userId: string, reason: string) {
      return withTransaction(async (client) => {
        const revoked = await client.query('UPDATE refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId])
        await client.query('UPDATE users SET auth_epoch = auth_epoch + 1 WHERE id = $1', [userId])
        await audit(client, actorId, 'user.sessions_revoked_by_admin', 'user', userId, { reason, sessions: revoked.rowCount ?? 0 })
        return revoked.rowCount ?? 0
      })
    },

    /**
     * Deletes an account from the portal (DEC-0054), as a soft delete (DEC-0014):
     * the account can no longer sign in, its email and phone become free again,
     * and everything it published leaves the platform. A vendor's profile,
     * stores and products go with it. Rows stay for the audit trail.
     */
    async deleteAccount(actorId: string, userId: string, reason: string): Promise<{ deleted: boolean; stores: number; products: number }> {
      return withTransaction(async (client) => {
        const updated = await client.query(
          `UPDATE users SET status = 'deleted', deleted_at = now(), auth_epoch = auth_epoch + 1
           WHERE id = $1 AND deleted_at IS NULL`,
          [userId],
        )
        if ((updated.rowCount ?? 0) !== 1) return { deleted: false, stores: 0, products: 0 }
        await client.query('UPDATE refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId])

        // A vendor's stores and products leave with the account.
        const stores = await client.query<{ id: string }>(
          `UPDATE stores SET deleted_at = now(), visibility = 'draft'
           WHERE deleted_at IS NULL AND vendor_id IN (SELECT id FROM vendors WHERE user_id = $1)
           RETURNING id`,
          [userId],
        )
        const storeIds = stores.rows.map((row) => row.id)
        let products = 0
        if (storeIds.length > 0) {
          const removed = await client.query('UPDATE products SET deleted_at = now() WHERE deleted_at IS NULL AND store_id = ANY($1::uuid[])', [storeIds])
          products = removed.rowCount ?? 0
          await client.query('UPDATE posts SET deleted_at = now() WHERE deleted_at IS NULL AND store_id = ANY($1::uuid[])', [storeIds])
          // Other people's follows, likes, saves, comments and reviews on them end too (DEC-0062).
          await endActivityOn(client, { storeIds })
        }
        await client.query('UPDATE vendors SET deleted_at = now() WHERE user_id = $1 AND deleted_at IS NULL', [userId])

        // What the person posted or reacted with.
        await client.query('UPDATE posts SET deleted_at = now() WHERE author_user_id = $1 AND deleted_at IS NULL', [userId])
        for (const table of ['comments', 'likes', 'saves', 'follows', 'product_reviews', 'store_reviews']) {
          await client.query(`UPDATE ${table} SET deleted_at = now() WHERE user_id = $1 AND deleted_at IS NULL`, [userId])
        }

        await audit(client, actorId, 'user.deleted_by_admin', 'user', userId, { reason, stores_removed: storeIds.length, products_removed: products })
        return { deleted: true, stores: storeIds.length, products }
      })
    },

    async unlockUser(actorId: string, userId: string) {
      return withTransaction(async (client) => {
        await client.query('UPDATE auth_credentials SET failed_login_attempts = 0, locked_until = NULL WHERE user_id = $1', [userId])
        await audit(client, actorId, 'user.unlocked', 'user', userId)
      })
    },

    async recordView(actorId: string, userId: string) {
      await audit(pool, actorId, 'admin.user_viewed', 'user', userId)
    },

    // ----- Security monitor ---------------------------------------------------

    async securitySummary(days: number) {
      const params = [days]
      const [daily, totals, ips, accounts, locked, reuse] = await Promise.all([
        pool.query<{ day: string; surface: string; outcome: string; count: string }>(
          `SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS day, surface, outcome, count(*)::text AS count
           FROM auth_events WHERE created_at > now() - ($1::int * interval '1 day')
           GROUP BY 1, 2, 3 ORDER BY 1`,
          params,
        ),
        pool.query<{ outcome: string; method: string; count: string }>(
          `SELECT outcome, method, count(*)::text AS count FROM auth_events
           WHERE created_at > now() - ($1::int * interval '1 day') GROUP BY 1, 2`,
          params,
        ),
        pool.query<{ ip: string; failures: string; accounts: string; last_seen: Date }>(
          `SELECT host(ip) AS ip, count(*)::text AS failures,
                  count(DISTINCT COALESCE(user_id::text, identifier_hash))::text AS accounts, max(created_at) AS last_seen
           FROM auth_events
           WHERE ip IS NOT NULL AND outcome IN ('failure', 'locked') AND created_at > now() - ($1::int * interval '1 day')
           GROUP BY ip ORDER BY count(*) DESC LIMIT 10`,
          params,
        ),
        pool.query<{ user_id: string; email: string; display_name: string; failures: string; last_seen: Date }>(
          `SELECT e.user_id, u.email, u.display_name, count(*)::text AS failures, max(e.created_at) AS last_seen
           FROM auth_events e JOIN users u ON u.id = e.user_id
           WHERE e.outcome IN ('failure', 'locked') AND e.created_at > now() - ($1::int * interval '1 day')
           GROUP BY e.user_id, u.email, u.display_name ORDER BY count(*) DESC LIMIT 10`,
          params,
        ),
        pool.query(
          `SELECT u.id, u.email, u.display_name, c.locked_until, c.failed_login_attempts
           FROM auth_credentials c JOIN users u ON u.id = c.user_id
           WHERE c.locked_until > now() ORDER BY c.locked_until DESC LIMIT 25`,
        ),
        pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM audit_log
           WHERE action = 'auth.refresh_token_reuse_detected' AND created_at > now() - ($1::int * interval '1 day')`,
          params,
        ),
      ])
      return {
        days,
        daily: daily.rows.map((row) => ({ ...row, count: toNumber(row.count) })),
        totals: totals.rows.map((row) => ({ ...row, count: toNumber(row.count) })),
        top_ips: ips.rows.map((row) => ({ ...row, failures: toNumber(row.failures), accounts: toNumber(row.accounts) })),
        top_accounts: accounts.rows.map((row) => ({ ...row, failures: toNumber(row.failures) })),
        locked_accounts: locked.rows,
        token_reuse_detections: toNumber(reuse.rows[0]?.count),
      }
    },

    async securityEvents(filters: SecurityEventFilters) {
      const where: string[] = ['true']
      const params: unknown[] = []
      for (const [column, value] of [['e.outcome', filters.outcome], ['e.surface', filters.surface], ['e.method', filters.method], ['e.user_id', filters.userId]] as const) {
        if (value === undefined) continue
        params.push(value)
        where.push(`${column} = $${params.length}`)
      }
      const count = await pool.query<{ total: string }>(`SELECT count(*)::text AS total FROM auth_events e WHERE ${where.join(' AND ')}`, params)
      params.push(filters.limit, (filters.page - 1) * filters.limit)
      const rows = await pool.query(
        `SELECT e.id, e.user_id, u.email, u.display_name, e.surface, e.method, e.outcome, e.reason,
                host(e.ip) AS ip, e.user_agent, e.created_at
         FROM auth_events e LEFT JOIN users u ON u.id = e.user_id
         WHERE ${where.join(' AND ')}
         ORDER BY e.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return { items: rows.rows, total: toNumber(count.rows[0]?.total) }
    },

    // ----- Audit log -----------------------------------------------------------

    async listAudit(filters: AuditFilters) {
      const { where, params } = auditWhere(filters)
      const count = await pool.query<{ total: string }>(`SELECT count(*)::text AS total FROM audit_log a WHERE ${where}`, params)
      const paged = [...params, filters.limit, (filters.page - 1) * filters.limit]
      const rows = await pool.query(
        `SELECT a.id, a.action, a.target_type, a.target_id, a.metadata, a.created_at,
                a.actor_user_id, u.display_name AS actor_name, u.email AS actor_email
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE ${where}
         ORDER BY a.created_at DESC LIMIT $${paged.length - 1} OFFSET $${paged.length}`,
        paged,
      )
      return { items: rows.rows, total: toNumber(count.rows[0]?.total) }
    },

    async exportAudit(filters: AuditFilters, maxRows: number) {
      const { where, params } = auditWhere(filters)
      const rows = await pool.query(
        `SELECT a.created_at, a.action, a.target_type, a.target_id, a.actor_user_id,
                u.display_name AS actor_name, u.email AS actor_email, a.metadata
         FROM audit_log a LEFT JOIN users u ON u.id = a.actor_user_id
         WHERE ${where}
         ORDER BY a.created_at DESC LIMIT $${params.length + 1}`,
        [...params, maxRows],
      )
      return rows.rows
    },

    async auditFacets() {
      const [actions, targets] = await Promise.all([
        pool.query<{ action: string; count: string }>(`SELECT action, count(*)::text AS count FROM audit_log GROUP BY 1 ORDER BY 1`),
        pool.query<{ target_type: string }>(`SELECT DISTINCT target_type FROM audit_log ORDER BY 1`),
      ])
      return {
        actions: actions.rows.map((row) => ({ action: row.action, count: toNumber(row.count) })),
        target_types: targets.rows.map((row) => row.target_type),
      }
    },

    recordAudit: (actorId: string, action: string, targetType: string, targetId: string | null, metadata: Record<string, unknown> = {}) =>
      audit(pool, actorId, action, targetType, targetId, metadata),

    // ----- Reports and moderation ----------------------------------------------

    async listReports(filters: ReportFilters) {
      const where: string[] = ['r.deleted_at IS NULL']
      const params: unknown[] = []
      if (filters.status !== undefined) {
        params.push(filters.status)
        where.push(`r.status = $${params.length}`)
      }
      if (filters.targetType !== undefined) {
        params.push(filters.targetType)
        where.push(`r.target_type = $${params.length}`)
      }
      const count = await pool.query<{ total: string }>(`SELECT count(*)::text AS total FROM reports r WHERE ${where.join(' AND ')}`, params)
      params.push(filters.limit, (filters.page - 1) * filters.limit)
      const rows = await pool.query(
        `SELECT r.id, r.target_type, r.target_id, r.reason, r.details, r.status, r.created_at, r.updated_at, r.resolved_at,
                reporter.id AS reporter_id, reporter.display_name AS reporter_name,
                COALESCE(cm.body, pr.title, sr.title, p.name) AS target_title,
                COALESCE(pr.body, sr.body) AS target_body,
                COALESCE(pr.rating, sr.rating) AS target_rating,
                COALESCE(cm.status, pr.status, sr.status, p.status) AS target_status,
                p.slug AS product_slug,
                COALESCE(cm.user_id, pr.user_id, sr.user_id) AS content_author_id,
                (SELECT count(*) FROM reports other WHERE other.target_type = r.target_type AND other.target_id = r.target_id AND other.deleted_at IS NULL)::int AS reports_on_target,
                mc.resolution_action, mc.resolution_notes, mc.assigned_to, assignee.display_name AS assigned_name
         FROM reports r
         JOIN users reporter ON reporter.id = r.reporter_user_id
         LEFT JOIN comments cm ON r.target_type = 'comment' AND cm.id = r.target_id
         LEFT JOIN product_reviews pr ON r.target_type = 'product_review' AND pr.id = r.target_id
         LEFT JOIN store_reviews sr ON r.target_type = 'store_review' AND sr.id = r.target_id
         LEFT JOIN products p ON r.target_type = 'product' AND p.id = r.target_id
         LEFT JOIN LATERAL (
           SELECT resolution_action, resolution_notes, assigned_to FROM moderation_cases
           WHERE report_id = r.id ORDER BY created_at DESC LIMIT 1
         ) mc ON true
         LEFT JOIN users assignee ON assignee.id = mc.assigned_to
         WHERE ${where.join(' AND ')}
         ORDER BY (r.status IN ('open', 'in_review')) DESC, r.created_at DESC, r.id
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      const statusCounts = await pool.query<{ status: string; count: string }>(`SELECT status, count(*)::text AS count FROM reports WHERE deleted_at IS NULL GROUP BY 1`)
      return {
        items: rows.rows,
        total: toNumber(count.rows[0]?.total),
        counts: Object.fromEntries(statusCounts.rows.map((row) => [row.status, toNumber(row.count)])),
      }
    },

    async getReport(reportId: string) {
      const result = await pool.query<{ id: string; target_type: string; target_id: string; status: string }>(
        'SELECT id, target_type, target_id, status FROM reports WHERE id = $1 AND deleted_at IS NULL',
        [reportId],
      )
      return result.rows[0] ?? null
    },

    /**
     * Deletes a report from the portal (DEC-0061). Reports are moderation
     * history, so this is a soft delete: the row keeps who deleted it, when and
     * why, and leaves the list and its counts. The reported content is not
     * touched. A case still open for the report is closed with the reason.
     */
    async deleteReport(actorId: string, reportId: string, reason: string) {
      return withTransaction(async (client) => {
        const result = await client.query<{ status: string; target_type: string; target_id: string }>(
          `UPDATE reports SET deleted_at = now(), deleted_by = $2, delete_reason = $3
           WHERE id = $1 AND deleted_at IS NULL
           RETURNING status, target_type, target_id`,
          [reportId, actorId, reason],
        )
        const row = result.rows[0]
        if (row === undefined) return false
        await client.query(
          `UPDATE moderation_cases SET state = 'resolved', resolved_at = now(),
                  resolution_notes = COALESCE(resolution_notes || ' · ', '') || 'Report deleted: ' || $2
           WHERE report_id = $1 AND state <> 'resolved'`,
          [reportId, reason],
        )
        await audit(client, actorId, 'report.deleted', 'report', reportId, {
          reason,
          status: row.status,
          target_type: row.target_type,
          target_id: row.target_id,
        })
        return true
      })
    },

    /**
     * Resolves a report (FR-ADM-003/005, UC-10): sets its status, applies the
     * chosen visibility action to the reported content, records the
     * moderation case and audits it — all in one transaction.
     */
    async resolveReport(input: {
      actorId: string
      reportId: string
      targetType: string
      targetId: string
      status: 'in_review' | 'resolved' | 'dismissed'
      action: ModerationAction
      note: string | null
    }) {
      return withTransaction(async (client) => {
        let applied = false
        if (input.action !== 'none') {
          const visibility = input.action === 'hide' ? 'hidden' : 'removed'
          const table = { comment: 'comments', product_review: 'product_reviews', store_review: 'store_reviews' }[input.targetType]
          if (table !== undefined) {
            const result = await client.query(`UPDATE ${table} SET status = $2 WHERE id = $1`, [input.targetId, visibility])
            applied = (result.rowCount ?? 0) === 1
          } else if (input.targetType === 'product') {
            const result = await client.query(
              `UPDATE products SET status = $2 WHERE id = $1 AND deleted_at IS NULL`,
              [input.targetId, input.action === 'hide' ? 'suspended' : 'removed'],
            )
            applied = (result.rowCount ?? 0) === 1
          }
        }
        await client.query(
          `UPDATE reports SET status = $2, resolved_at = CASE WHEN $2 IN ('resolved', 'dismissed') THEN now() ELSE NULL END
           WHERE id = $1`,
          [input.reportId, input.status],
        )
        const caseState = input.status === 'in_review' ? 'assigned' : 'resolved'
        await client.query(
          `INSERT INTO moderation_cases (report_id, target_type, target_id, state, assigned_to, resolution_action, resolution_notes, resolved_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, CASE WHEN $4 = 'resolved' THEN now() ELSE NULL END)`,
          [input.reportId, input.targetType, input.targetId, caseState, input.actorId, input.action === 'none' ? 'none' : input.action, input.note],
        )
        await audit(client, input.actorId, 'moderation.report_updated', 'report', input.reportId, {
          status: input.status,
          action: input.action,
          applied,
          target_type: input.targetType,
          target_id: input.targetId,
          ...(input.note !== null ? { note: input.note } : {}),
        })
        return { applied }
      })
    },

    // ----- Platform settings ------------------------------------------------------

    async readSettings(keys: string[]) {
      const result = await pool.query<{ key: string; value: unknown; updated_at: Date; updated_by_name: string | null }>(
        `SELECT c.key, c.value, c.updated_at, u.display_name AS updated_by_name
         FROM platform_config c LEFT JOIN users u ON u.id = c.updated_by
         WHERE c.key = ANY($1::text[])`,
        [keys],
      )
      return result.rows
    },

    async updateSetting(actorId: string, key: string, value: unknown) {
      return withTransaction(async (client) => {
        const previous = await client.query<{ value: unknown }>('SELECT value FROM platform_config WHERE key = $1 FOR UPDATE', [key])
        await client.query(
          `INSERT INTO platform_config (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
          [key, JSON.stringify(value), actorId],
        )
        await audit(client, actorId, 'config.updated', 'platform_config', null, { key, from: previous.rows[0]?.value ?? null, to: value })
      })
    },
  }
}

function auditWhere(filters: AuditFilters): { where: string; params: unknown[] } {
  const clauses: string[] = ['true']
  const params: unknown[] = []
  if (filters.actorId !== undefined) {
    params.push(filters.actorId)
    clauses.push(`a.actor_user_id = $${params.length}`)
  }
  if (filters.action !== undefined) {
    params.push(`${escapeLike(filters.action)}%`)
    clauses.push(`a.action LIKE $${params.length}`)
  }
  if (filters.targetType !== undefined) {
    params.push(filters.targetType)
    clauses.push(`a.target_type = $${params.length}`)
  }
  if (filters.targetId !== undefined) {
    params.push(filters.targetId)
    clauses.push(`a.target_id = $${params.length}`)
  }
  if (filters.from !== undefined) {
    params.push(filters.from)
    clauses.push(`a.created_at >= $${params.length}`)
  }
  if (filters.to !== undefined) {
    params.push(filters.to)
    clauses.push(`a.created_at < $${params.length}`)
  }
  return { where: clauses.join(' AND '), params }
}

export type AdministrationRepository = ReturnType<typeof createAdministrationRepository>
