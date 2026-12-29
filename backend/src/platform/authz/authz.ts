import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { Pool } from 'pg'
import { sendApiError } from '../http/errors.ts'
import { ACCESS_TOKEN_AUDIENCE, ADMIN_TOKEN_AUDIENCE, verifyAccessToken, type AccessTokenClaims, type TokenAudience } from './jwt.ts'
import { PERMISSIONS } from './permissions.ts'

/**
 * Authorization context attached to authenticated requests. Populated by
 * `requireAuth` with fresh database state (account status, role grants, and
 * effective permissions); the JWT claims snapshot is verified for identity and
 * expiry but permission decisions use this fresh context.
 */
export interface AuthContext {
  userId: string
  roles: string[]
  permissions: string[]
  /** Which app the token was issued to: the web app or the admin portal. */
  surface: 'web' | 'admin'
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthContext
  }
}

export interface Grants {
  roles: string[]
  permissions: string[]
}

export interface AuthzService {
  /**
   * Verifies the Bearer JWT for one audience (web app by default, or the
   * admin portal) and loads fresh account status + grants.
   */
  authenticate(authorizationHeader: string | undefined, audience?: TokenAudience): Promise<AuthContext | null>
  /** Effective permission check honouring role grants and direct allow/deny overrides. */
  hasPermission(userId: string, permission: string): Promise<boolean>
  /** Roles and effective permissions for token-claim snapshots and /me payloads. */
  resolveGrants(userId: string): Promise<Grants>
}

/**
 * Effective permissions = (role_permissions via active user_roles)
 * UNION (user_permissions allow) EXCEPT (user_permissions deny).
 * Direct deny grants always win (DEC-0015); expired grants are ignored.
 */
const EFFECTIVE_PERMISSIONS_CTE = `
  WITH role_grants AS (
    SELECT rp.permission_key
    FROM user_roles ur
    JOIN role_permissions rp ON rp.role_key = ur.role_key
    WHERE ur.user_id = $1 AND ur.revoked_at IS NULL
  ),
  direct_grants AS (
    SELECT permission_key, effect
    FROM user_permissions
    WHERE user_id = $1
      AND (expires_at IS NULL OR expires_at > now())
  ),
  effective AS (
    SELECT permission_key FROM role_grants
    UNION
    SELECT permission_key FROM direct_grants WHERE effect = 'allow'
    EXCEPT
    SELECT permission_key FROM direct_grants WHERE effect = 'deny'
  )
`

const RESOLVE_GRANTS_SQL = `${EFFECTIVE_PERMISSIONS_CTE}
  SELECT permission_key FROM effective ORDER BY permission_key
`

const RESOLVE_ROLES_SQL = `
  SELECT role_key FROM user_roles
  WHERE user_id = $1 AND revoked_at IS NULL
  ORDER BY role_key
`

const USER_STATUS_SQL = `
  SELECT status, auth_epoch FROM users
  WHERE id = $1 AND deleted_at IS NULL
`

export function createAuthzService(pool: Pick<Pool, 'query'>, jwtSecret: string): AuthzService {
  async function resolveGrants(userId: string): Promise<Grants> {
    const [rolesResult, permissionsResult] = await Promise.all([
      pool.query<{ role_key: string }>(RESOLVE_ROLES_SQL, [userId]),
      pool.query<{ permission_key: string }>(RESOLVE_GRANTS_SQL, [userId]),
    ])
    return {
      roles: rolesResult.rows.map((row) => row.role_key),
      permissions: permissionsResult.rows.map((row) => row.permission_key),
    }
  }

  return {
    async authenticate(authorizationHeader, audience = ACCESS_TOKEN_AUDIENCE) {
      const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader ?? '')
      if (match === null) return null
      const claims: AccessTokenClaims | null = await verifyAccessToken(jwtSecret, match[1] ?? '', audience)
      if (claims === null) return null

      const statusResult = await pool.query<{ status: string; auth_epoch: string | number }>(
        USER_STATUS_SQL,
        [claims.userId],
      )
      const row = statusResult.rows[0]
      // Reject tokens issued before the latest credential/security epoch
      // bump (e.g. password reset) even if the JWT itself is unexpired.
      if (row === undefined || row.status !== 'active' || Number(row.auth_epoch) !== claims.epoch) {
        return null
      }

      const grants = await resolveGrants(claims.userId)
      return {
        userId: claims.userId,
        roles: grants.roles,
        permissions: grants.permissions,
        surface: audience === ADMIN_TOKEN_AUDIENCE ? 'admin' : 'web',
      }
    },

    async hasPermission(userId, permission) {
      const result = await pool.query<{ permission_key: string }>(
        `${EFFECTIVE_PERMISSIONS_CTE}
         SELECT permission_key FROM effective WHERE permission_key = $2 LIMIT 1`,
        [userId, permission],
      )
      return result.rows.length > 0
    },

    resolveGrants,
  }
}

/**
 * Requires a valid Bearer access token for an `active` account. Attaches
 * `req.auth` with fresh roles/permissions. Responds 401 otherwise.
 */
export function requireAuth(authz: AuthzService): RequestHandler {
  return async (request: Request, response: Response, next: NextFunction) => {
    try {
      const auth = await authz.authenticate(request.get('authorization'))
      if (auth === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      request.auth = auth
      next()
    } catch (error) {
      next(error)
    }
  }
}

/**
 * Admin portal guard: requires an admin-portal access token (issued only after
 * the password and authenticator-app steps) for an active account that still
 * holds `admin.portal_access`. Web-app tokens are refused with 401, so a token
 * stolen from the public app is useless here. Mount before requirePermission.
 */
export function requireAdminAuth(authz: AuthzService): RequestHandler {
  return async (request: Request, response: Response, next: NextFunction) => {
    try {
      const auth = await authz.authenticate(request.get('authorization'), ADMIN_TOKEN_AUDIENCE)
      if (auth === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Sign in to the admin portal.', request.requestId)
        return
      }
      if (!auth.permissions.includes(PERMISSIONS.adminPortalAccess)) {
        sendApiError(response, 403, 'FORBIDDEN', 'This account cannot use the admin portal.', request.requestId)
        return
      }
      request.auth = auth
      next()
    } catch (error) {
      next(error)
    }
  }
}

/**
 * Requires the authenticated user to hold `permission` (fresh DB evaluation,
 * deny grants win). Must be mounted after `requireAuth`. Responds 403.
 *
 * Ownership pattern for later modules: resource-owning routes should combine
 * `requireAuth` + `requirePermission(...)` for the capability, then check
 * `resource.owner_user_id === req.auth.userId` (or an admin permission such as
 * `users.manage`) in the controller before mutating. Never trust client-supplied
 * owner ids.
 */
export function requirePermission(authz: AuthzService, permission: string): RequestHandler {
  return async (request: Request, response: Response, next: NextFunction) => {
    try {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      if (!(await authz.hasPermission(auth.userId, permission))) {
        sendApiError(response, 403, 'FORBIDDEN', 'You do not have permission to perform this action.', request.requestId)
        return
      }
      next()
    } catch (error) {
      next(error)
    }
  }
}
