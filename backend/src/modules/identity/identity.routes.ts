import { Router } from 'express'
import { requireAuth, type AuthzService } from '../../platform/authz/authz.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { IdentityController } from './identity.controller.ts'

export interface IdentityRouterDeps {
  controller: IdentityController
  authz: AuthzService
}

/**
 * Mounts /auth/* and /users/* identity routes. Sensitive auth endpoints are
 * throttled by an in-memory sliding-window limiter (per IP, per bucket).
 */
export function createIdentityRouter(deps: IdentityRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)

  // Auth endpoints: 20 requests/minute per IP per bucket.
  const credentialLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20 })

  router.post('/auth/register', credentialLimiter('register'), controller.register)
  router.post('/auth/login', credentialLimiter('login'), controller.login)
  router.post('/auth/refresh', credentialLimiter('refresh'), controller.refresh)
  router.post('/auth/logout', credentialLimiter('logout'), controller.logout)
  router.post('/auth/forgot-password', credentialLimiter('forgot-password'), controller.forgotPassword)
  router.post('/auth/reset-password', credentialLimiter('reset-password'), controller.resetPassword)

  router.get('/auth/me', authGuard, controller.me)

  router.patch('/users/me', authGuard, controller.updateMe)
  router.post('/users/me/password', authGuard, credentialLimiter('change-password'), controller.changePassword)
  router.get('/users/me/sessions', authGuard, controller.listSessions)
  router.post('/users/me/sessions/revoke-others', authGuard, controller.revokeOtherSessions)
  router.delete('/users/me/sessions/:id', authGuard, controller.revokeSession)
  router.post('/users/me/deactivate', authGuard, controller.deactivateMe)
  router.post('/users/me/delete-request', authGuard, controller.deleteMe)
  router.get('/users/:id/public', controller.publicProfile)

  return router
}
