import type { Request, Response } from 'express'
import type { Pool } from 'pg'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import { createDeliveryContexts, defaultDeliveryContext } from '../../platform/http/delivery-context.ts'
import { createEmailSender, type EmailSender } from '../../platform/messaging/email.ts'
import { createSmsSender, type SmsSender } from '../../platform/messaging/sms.ts'
import { createAccountMessages } from './account-messages.ts'
import { createEmailVerificationController } from './email-verification.controller.ts'
import { createEmailVerificationRepository } from './email-verification.repository.ts'
import { surfaceOf } from './recovery.controller.ts'
import { createFirebaseGoogleVerifier, createFirebaseGoogleVerifierFromJson, type GoogleTokenVerifier } from '../../platform/firebase/google-verifier.ts'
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
import { createWhatsAppRequestsController } from './whatsapp-requests.controller.ts'
import { createWhatsAppRequestsRepository } from './whatsapp-requests.repository.ts'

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
  sms?: SmsSender
  whatsapp?: CodeWhatsAppSender
  /** True for a live ngrok tunnel of this machine (links in emails). */
  trustsOrigin?: (origin: string) => Promise<boolean>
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
  const sms = deps.sms ?? createSmsSender(deps.config)
  // Email and SMS content (DEC-0057); the reader's zone picks bright or dark.
  const messages = createAccountMessages({ email, sms })
  const deliveryContext = createDeliveryContexts(deps.config, deps.trustsOrigin)
  const codes = createOneTimeCodeService({ security, pepper, messages, ...(deps.whatsapp !== undefined ? { whatsapp: deps.whatsapp } : {}) })

  // "Your password was changed": after the response, never failing it.
  const onPasswordChanged = (request: Request, userId: string, how: 'reset' | 'changed') => {
    void (async () => {
      const user = await repository.findUserById(userId)
      if (user === null) return
      await messages.passwordChanged(user, await deliveryContext(request, surfaceOf(request)), how)
    })().catch((error: unknown) => {
      console.error(JSON.stringify({ event: 'password_notice_failed', errorType: error instanceof Error ? error.name : 'UnknownError' }))
    })
  }

  // Sessions come from the identity controller; verification needs them, and
  // the controller needs verification, so the session issuer is late-bound.
  const sessions: { issue?: (response: Response, userId: string, request: Request) => Promise<{ body: object } | null> } = {}
  const verification = createEmailVerificationController({
    repository,
    security,
    verifications: createEmailVerificationRepository(deps.pool),
    messages,
    deliveryContext,
    issueSession: (response, userId, request) => (sessions.issue as NonNullable<typeof sessions.issue>)(response, userId, request),
  })
  const controller = createIdentityController({
    repository,
    authz,
    jwtSecret,
    config: deps.config,
    security,
    pepper,
    verification: {
      required: () => deps.config.emailVerificationRequired && messages.emailAvailable,
      start: verification.start,
      welcome: verification.welcome,
    },
    onPasswordChanged,
  })
  sessions.issue = controller.issueSession
  const adminAuth = createAdminAuthController({ repository, security, authz, jwtSecret, pepper, mfaKey, config: deps.config, onPasswordChanged })
  const whatsappRequests = createWhatsAppRequestsController({ repository, requests: createWhatsAppRequestsRepository(deps.pool), codes, pepper, defaultContext: defaultDeliveryContext(deps.config, 'web') })
  const recovery = createRecoveryController({ repository, security, codes, pepper, whatsappRequests, deliveryContext, welcome: verification.welcome })
  const staff = createStaffController({ repository, security, staff: createStaffRepository(deps.pool), codes, email, deliveryContext })
  const google = createGoogleAuthController({
    repository,
    security,
    google: createGoogleRepository(deps.pool),
    verifier: deps.googleVerifier ?? (deps.config.firebaseServiceAccountJson !== undefined
      ? createFirebaseGoogleVerifierFromJson(deps.config.firebaseServiceAccountJson)
      : deps.config.firebaseServiceAccountPath !== undefined
        ? createFirebaseGoogleVerifier(deps.config.firebaseServiceAccountPath)
        : undefined),
    pepper,
    issueSession: controller.issueSession,
    welcome: verification.welcome,
  })
  const router = createIdentityRouter({ controller, adminAuth, recovery, whatsappRequests, staff, google, verification, authz })
  /** For the messaging module's webhook: a message someone sent to the business number (DEC-0052). */
  const whatsappInbound = (message: { providerMessageId: string; from: string }) => whatsappRequests.handleInbound(message)
  return { router, authz, repository, security, codes, whatsappInbound }
}
