import { Router } from 'express'
import { requireAdminAuth, requireAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { AdminAuthController } from './admin-auth.controller.ts'
import type { createGoogleAuthController } from './google-auth.controller.ts'
import type { IdentityController } from './identity.controller.ts'
import type { createRecoveryController } from './recovery.controller.ts'
import type { createStaffController } from './staff.controller.ts'

export interface IdentityRouterDeps {
  controller: IdentityController
  adminAuth: AdminAuthController
  recovery: ReturnType<typeof createRecoveryController>
  staff: ReturnType<typeof createStaffController>
  google: ReturnType<typeof createGoogleAuthController>
  authz: AuthzService
}

/**
 * Mounts /auth/*, /users/*, /admin/auth/* and /admin/staff/* identity routes.
 * Sensitive auth endpoints are throttled by an in-memory sliding-window
 * limiter (per IP, per bucket); one-time codes add per-account limits.
 */
export function createIdentityRouter(deps: IdentityRouterDeps) {
  const { controller, adminAuth, recovery, staff, google, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)
  const adminGuard = requireAdminAuth(authz)

  // Auth endpoints: 20 requests/minute per IP per bucket.
  const credentialLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20 })
  // Code entry and admin sign-in are tighter: 10 per minute per IP.
  const codeLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 10 })

  router.post('/auth/register', credentialLimiter('register'), controller.register)
  router.post('/auth/login', credentialLimiter('login'), controller.login)
  router.post('/auth/refresh', credentialLimiter('refresh'), controller.refresh)
  router.post('/auth/logout', credentialLimiter('logout'), controller.logout)
  router.get('/auth/recovery-options', recovery.options)
  router.post('/auth/forgot-password', codeLimiter('forgot-password'), recovery.forgotPassword)
  router.post('/auth/reset-password/verify', codeLimiter('reset-verify'), recovery.verifyResetCode)
  router.post('/auth/reset-password', credentialLimiter('reset-password'), controller.resetPassword)
  router.post('/auth/activate', codeLimiter('activate'), recovery.activate)

  // Google sign-in / sign-up (DEC-0043). The status poll is looser because the
  // waiting device checks every couple of seconds for up to five minutes.
  const pollLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 })
  router.post('/auth/google', credentialLimiter('google'), google.authenticate)
  router.get('/auth/google/challenges/:id', pollLimiter('google-challenge'), google.challengeStatus)
  router.post('/auth/google/challenges/:id/complete', credentialLimiter('google-complete'), google.complete)
  router.post('/auth/google/challenges/:id/choices', codeLimiter('google-choices'), google.choices)
  router.post('/auth/google/challenges/:id/confirm', codeLimiter('google-confirm'), google.confirm)

  router.get('/auth/me', authGuard, controller.me)

  router.patch('/users/me', authGuard, controller.updateMe)
  router.post('/users/me/password', authGuard, credentialLimiter('change-password'), controller.changePassword)
  router.get('/users/me/sessions', authGuard, controller.listSessions)
  router.post('/users/me/sessions/revoke-others', authGuard, controller.revokeOtherSessions)
  router.delete('/users/me/sessions/:id', authGuard, controller.revokeSession)
  router.post('/users/me/deactivate', authGuard, controller.deactivateMe)
  router.post('/users/me/delete-request', authGuard, controller.deleteMe)
  router.get('/users/:id/public', controller.publicProfile)

  // Admin portal sign-in (password, then the authenticator app if it is on → cookie session).
  router.post('/admin/auth/login', codeLimiter('admin-login'), adminAuth.login)
  router.post('/admin/auth/mfa/enroll', codeLimiter('admin-mfa'), adminAuth.mfaEnroll)
  router.post('/admin/auth/mfa/activate', codeLimiter('admin-mfa'), adminAuth.mfaActivate)
  router.post('/admin/auth/mfa/verify', codeLimiter('admin-mfa'), adminAuth.mfaVerify)
  router.post('/admin/auth/mfa/setup', adminGuard, codeLimiter('admin-mfa-setup'), adminAuth.mfaSetup)
  router.post('/admin/auth/mfa/setup/confirm', adminGuard, codeLimiter('admin-mfa-setup'), adminAuth.mfaSetupConfirm)
  router.post('/admin/auth/refresh', credentialLimiter('admin-refresh'), adminAuth.refresh)
  router.post('/admin/auth/logout', credentialLimiter('admin-logout'), adminAuth.logout)
  router.get('/admin/auth/me', adminGuard, adminAuth.me)
  router.post('/admin/auth/password', adminGuard, credentialLimiter('admin-password'), adminAuth.changePassword)

  // Staff directory (Super Admin only).
  const staffGuard = [adminGuard, requirePermission(authz, PERMISSIONS.staffManage)]
  router.get('/admin/staff', ...staffGuard, staff.list)
  router.post('/admin/staff', ...staffGuard, credentialLimiter('staff-create'), staff.create)
  router.post('/admin/staff/:id/resend-activation', ...staffGuard, staff.resendActivation)
  router.post('/admin/staff/:id/roles', ...staffGuard, staff.changeRole)
  router.post('/admin/staff/:id/mfa/reset', ...staffGuard, staff.resetMfa)

  return router
}
