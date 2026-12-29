import type { Pool } from 'pg'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import { createEmailSender, type EmailSender } from '../../platform/messaging/email.ts'
import { createFirebaseGoogleVerifier, type GoogleTokenVerifier } from '../../platform/firebase/google-verifier.ts'
import { resolveAuthCodePepper, resolveMfaEncryptionKey } from '../../platform/security/keys.ts'
import { createAdminAuthController } from './admin-auth.controller.ts'
import { createGoogleAuthController } from './google-auth.controller.ts'
import { createGoogleRepository } from './google.repository.ts'
import { createIdentityController } from './identity.controller.ts'
import { createIdentityRepository } from './identity.repository.ts'
import { createIdentityRouter } from './identity.routes.ts'
import { createOneTimeCodeService, type CodeWhatsAppSender } from './one-time-codes.ts'
import { createRecoveryController } from './recovery.controller.ts'
import { createSecurityRepository } from './security.repository.ts'
import { createStaffController } from './staff.controller.ts'
import { createStaffRepository } from './staff.repository.ts'

export { PERMISSIONS, ALL_PERMISSION_KEYS, ROLE_KEYS } from '../../platform/authz/permissions.ts'
export type { PermissionKey, RoleKey } from '../../platform/authz/permissions.ts'
export type { AuthContext, AuthzService, Grants } from '../../platform/authz/authz.ts'
export { requireAdminAuth, requireAuth, requirePermission } from '../../platform/authz/authz.ts'
export type { IdentityRepository } from './identity.repository.ts'

export interface IdentityModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
  /** Overrides for tests; production builds them from config. */
  email?: EmailSender
  whatsapp?: CodeWhatsAppSender
  /** Google ID-token verifier; tests pass a fake. Built from config when absent. */
  googleVerifier?: GoogleTokenVerifier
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
  const pepper = resolveAuthCodePepper(deps.config)
  const mfaKey = resolveMfaEncryptionKey(deps.config)
  const repository = createIdentityRepository(deps.pool)
  const security = createSecurityRepository(deps.pool)
  const email = deps.email ?? createEmailSender(deps.config)
  const codes = createOneTimeCodeService({ security, pepper, email, ...(deps.whatsapp !== undefined ? { whatsapp: deps.whatsapp } : {}) })
  const controller = createIdentityController({
    repository,
    authz,
    jwtSecret,
    config: deps.config,
    security,
    pepper,
  })
  const adminAuth = createAdminAuthController({ repository, security, authz, jwtSecret, pepper, mfaKey, config: deps.config })
  const recovery = createRecoveryController({ repository, security, codes, pepper })
  const staff = createStaffController({ repository, security, staff: createStaffRepository(deps.pool), codes, email })
  const google = createGoogleAuthController({
    repository,
    security,
    google: createGoogleRepository(deps.pool),
    verifier: deps.googleVerifier ?? (deps.config.firebaseServiceAccountPath !== undefined
      ? createFirebaseGoogleVerifier(deps.config.firebaseServiceAccountPath)
      : undefined),
    pepper,
    issueSession: controller.issueSession,
  })
  const router = createIdentityRouter({ controller, adminAuth, recovery, staff, google, authz })
  return { router, authz, repository, security, codes }
}
