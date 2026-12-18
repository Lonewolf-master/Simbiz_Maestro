import type { Pool } from 'pg'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import { createIdentityController } from './identity.controller.ts'
import { createIdentityRepository } from './identity.repository.ts'
import { createIdentityRouter } from './identity.routes.ts'

export { PERMISSIONS, ALL_PERMISSION_KEYS, ROLE_KEYS } from '../../platform/authz/permissions.ts'
export type { PermissionKey, RoleKey } from '../../platform/authz/permissions.ts'
export type { AuthContext, AuthzService, Grants } from '../../platform/authz/authz.ts'
export { requireAuth, requirePermission } from '../../platform/authz/authz.ts'
export type { IdentityRepository } from './identity.repository.ts'

export interface IdentityModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the identity module. Other modules must not import this
 * module's internals; they may import from this file (or platform/authz for
 * authentication/authorization middleware).
 *
 * Cross-module contract notes:
 * - `GET /api/v1/auth/me` exposes `is_vendor`/`vendor_status` computed by a
 *   documented read-only query against the vendors table until the vendor
 *   module exposes its own status interface.
 * - Vendor onboarding (later task) will need to grant the `vendor` role via
 *   `user_roles`; the permission catalog lives in platform/authz/permissions.ts.
 */
export function createIdentityModule(deps: IdentityModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createIdentityRepository(deps.pool)
  const controller = createIdentityController({
    repository,
    authz,
    jwtSecret,
    config: deps.config,
  })
  const router = createIdentityRouter({ controller, authz })
  return { router, authz, repository }
}
