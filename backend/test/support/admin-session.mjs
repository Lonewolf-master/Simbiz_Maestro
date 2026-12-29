import { ADMIN_TOKEN_AUDIENCE, signAccessToken } from '../../dist/platform/authz/jwt.js'

/**
 * Admin routes accept only admin-portal tokens (DEC-0040). Tests that check
 * admin authorization — not the sign-in flow itself, covered by
 * admin-auth.test.mjs — mint one directly with the test JWT secret. The token
 * still passes the live checks: active account, current auth epoch and the
 * admin.portal_access permission.
 */
export async function adminTokenFor(pool, jwtSecret, userId) {
  const { rows } = await pool.query('SELECT auth_epoch FROM users WHERE id = $1', [userId])
  const epoch = Number(rows[0]?.auth_epoch ?? 0)
  return signAccessToken(jwtSecret, { userId, roles: [], permissions: [], epoch }, 600, ADMIN_TOKEN_AUDIENCE)
}
