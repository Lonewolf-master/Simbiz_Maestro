import type { Pool } from 'pg'

/**
 * Staff directory queries for the Super Admin (FR-ADM-002, FR-0028): staff are
 * accounts holding any staff or ambassador role. Role grants are soft-revoked
 * (revoked_at) so the history stays reviewable.
 */

export const STAFF_ROLE_KEYS = ['super_admin', 'admin', 'moderator', 'support', 'ambassador'] as const
/** Roles the Super Admin may grant or revoke from the portal. */
export const MANAGEABLE_ROLE_KEYS = ['super_admin', 'admin', 'ambassador'] as const
export type ManageableRole = (typeof MANAGEABLE_ROLE_KEYS)[number]

export interface StaffRow {
  id: string
  email: string
  display_name: string
  phone: string | null
  status: string
  roles: string[]
  mfa_enabled: boolean
  last_login_at: Date | null
  created_at: Date
  created_by_name: string | null
}

export interface StaffListFilters {
  role?: string
  status?: string
  q?: string
  page: number
  limit: number
}

export interface StaffRepository {
  list(filters: StaffListFilters): Promise<{ items: StaffRow[]; total: number }>
  find(userId: string): Promise<StaffRow | null>
  activeRoles(userId: string): Promise<string[]>
  grantRole(userId: string, role: ManageableRole, grantedBy: string): Promise<boolean>
  revokeRole(userId: string, role: ManageableRole): Promise<boolean>
  revokeAdminSessions(userId: string): Promise<void>
}

const STAFF_SELECT = `
  SELECT u.id, u.email, u.display_name, u.phone, u.status, u.last_login_at, u.created_at,
         COALESCE(array_agg(DISTINCT ur.role_key) FILTER (WHERE ur.role_key IS NOT NULL), '{}') AS roles,
         EXISTS (SELECT 1 FROM mfa_totp_factors f WHERE f.user_id = u.id AND f.status = 'active') AS mfa_enabled,
         (SELECT creator.display_name
            FROM user_roles first_grant
            JOIN users creator ON creator.id = first_grant.granted_by
           WHERE first_grant.user_id = u.id AND first_grant.granted_by <> u.id
           ORDER BY first_grant.created_at ASC LIMIT 1) AS created_by_name
  FROM users u
  JOIN user_roles ur ON ur.user_id = u.id AND ur.revoked_at IS NULL AND ur.role_key = ANY($1::text[])
`

export function createStaffRepository(pool: Pick<Pool, 'query'>): StaffRepository {
  return {
    async list(filters) {
      const where: string[] = ['u.deleted_at IS NULL']
      const params: unknown[] = [STAFF_ROLE_KEYS]
      if (filters.status !== undefined) {
        params.push(filters.status)
        where.push(`u.status = $${params.length}`)
      }
      if (filters.q !== undefined) {
        params.push(`%${filters.q.replace(/[\\%_]/g, (character) => `\\${character}`)}%`)
        where.push(`(u.email ILIKE $${params.length} OR u.display_name ILIKE $${params.length})`)
      }
      if (filters.role !== undefined) {
        params.push(filters.role)
        where.push(`EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.revoked_at IS NULL AND r.role_key = $${params.length})`)
      }
      const base = `${STAFF_SELECT} WHERE ${where.join(' AND ')} GROUP BY u.id`
      const count = await pool.query<{ total: string }>(`SELECT count(*)::text AS total FROM (${base}) staff`, params)
      params.push(filters.limit, (filters.page - 1) * filters.limit)
      const rows = await pool.query<StaffRow>(
        `${base} ORDER BY u.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return { items: rows.rows, total: Number(count.rows[0]?.total ?? 0) }
    },

    async find(userId) {
      const result = await pool.query<StaffRow>(
        `${STAFF_SELECT} WHERE u.id = $2 AND u.deleted_at IS NULL GROUP BY u.id`,
        [STAFF_ROLE_KEYS, userId],
      )
      return result.rows[0] ?? null
    },

    async activeRoles(userId) {
      const result = await pool.query<{ role_key: string }>(
        'SELECT role_key FROM user_roles WHERE user_id = $1 AND revoked_at IS NULL ORDER BY role_key',
        [userId],
      )
      return result.rows.map((row) => row.role_key)
    },

    async grantRole(userId, role, grantedBy) {
      if (role === 'super_admin') {
        const result = await pool.query<{ role_key: string }>(
          `WITH super_admin_grant AS (
             INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, $2, $3)
             ON CONFLICT (user_id, role_key) WHERE revoked_at IS NULL DO NOTHING
             RETURNING role_key
           ),
           admin_revoke AS (
             UPDATE user_roles SET revoked_at = now()
             WHERE user_id = $1 AND role_key = 'admin' AND revoked_at IS NULL
             RETURNING role_key
           )
           SELECT role_key FROM super_admin_grant
           UNION ALL
           SELECT role_key FROM admin_revoke`,
          [userId, role, grantedBy],
        )
        return result.rows.some((row) => row.role_key === role)
      }
      const result = await pool.query(
        `INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, role_key) WHERE revoked_at IS NULL DO NOTHING`,
        [userId, role, grantedBy],
      )
      return (result.rowCount ?? 0) === 1
    },

    async revokeRole(userId, role) {
      const result = await pool.query(
        'UPDATE user_roles SET revoked_at = now() WHERE user_id = $1 AND role_key = $2 AND revoked_at IS NULL',
        [userId, role],
      )
      return (result.rowCount ?? 0) > 0
    },

    async revokeAdminSessions(userId) {
      await pool.query(
        `UPDATE refresh_sessions SET revoked_at = now()
         WHERE user_id = $1 AND surface = 'admin' AND revoked_at IS NULL`,
        [userId],
      )
    },
  }
}
