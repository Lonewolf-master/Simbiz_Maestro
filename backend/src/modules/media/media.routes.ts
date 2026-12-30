import { Router, type RequestHandler } from 'express'
import { requireAdminAuth, requireAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { MediaController } from './media.controller.ts'

export interface MediaRouterDeps {
  controller: MediaController
  authz: AuthzService
}

/**
 * Mounts the media module (T10, DEC-0016 — Cloudinary, signed uploads):
 *
 * - POST /media/upload-url  (auth, 30/min per user) — issues signed upload
 *   params; requires rights_confirmed=true (SRS FR-MEDIA-005)
 * - POST /media/confirm     (auth, 30/min per user) — verifies the provider
 *   asset and registers a media_assets row (status pending unless
 *   MEDIA_AUTO_APPROVE=true)
 * - GET  /media/mine        (auth) — caller's own uploads, any status
 * - GET  /media/:id         (public) — approved-asset metadata only
 * - DELETE /media/:id       (auth) — owner soft-delete (status=removed) with
 *   best-effort provider destroy; moderators may delete others' assets
 * - GET  /admin/media       (media.moderate) — moderation queue
 * - PATCH /admin/media/:id  (media.moderate) — approve/reject
 *
 * Actual binary upload happens client→provider; the API never proxies or
 * stores binaries (no binaries in PostgreSQL).
 */
export function createMediaRouter(deps: MediaRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)

  const uploadLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })
  const confirmLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })

  // Per-USER throttling (keyed on the authenticated user id, not the IP, so
  // shared-NAT users do not collide and one user cannot spray tickets).
  const perUser =
    (limiter: ReturnType<typeof createRateLimiter>): RequestHandler =>
    (request, response, next) => {
      const key = request.auth?.userId ?? request.ip ?? 'unknown'
      limiter(key)(request, response, next)
    }

  router.post('/media/upload-url', authGuard, perUser(uploadLimiter), controller.createUploadUrl)
  router.post('/media/confirm', authGuard, perUser(confirmLimiter), controller.confirmUpload)
  router.get('/media/mine', authGuard, controller.listMine)
  router.get('/media/:id', controller.getPublic)
  router.delete('/media/:id', authGuard, controller.remove)

  const deleteLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })
  const moderateGuard = [requireAdminAuth(authz), requirePermission(authz, PERMISSIONS.mediaModerate)]
  router.get('/admin/media', ...moderateGuard, controller.listForModeration)
  router.post('/admin/media/delete', ...moderateGuard, perUser(deleteLimiter), controller.deleteForModeration)
  router.patch('/admin/media/:id', ...moderateGuard, controller.moderate)

  return router
}
