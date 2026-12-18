import { Router } from 'express'
import { requireAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { ContactController } from './contact.controller.ts'

export interface ContactRouterDeps {
  controller: ContactController
  authz: AuthzService
}

/**
 * Mounts the contact module (T8) under /api/v1:
 * - PUT /vendor/contact — store-level contact config (store.manage + ownership)
 * - POST /contact/click — WhatsApp click-to-chat tracking; auth OPTIONAL
 *   (anonymous callers supply anonymous_session_id), rate-limited. Records an
 *   analytics event only — never an inquiry or sale (DEC-0005).
 * - GET/POST /vendor/inquiries, PATCH /vendor/inquiries/:id — vendor-recorded
 *   inquiry CRUD with status transitions (store.manage + ownership)
 * - GET /vendor/analytics/contact — own-store click/inquiry aggregates
 *   (analytics.own_view)
 */
export function createContactRouter(deps: ContactRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)

  const clickLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })
  const vendorGuard = [authGuard, requirePermission(authz, PERMISSIONS.storeManage)]
  const analyticsGuard = [authGuard, requirePermission(authz, PERMISSIONS.analyticsOwnView)]

  router.put('/vendor/contact', ...vendorGuard, controller.updateContact)

  // Anonymous-capable: the handler authenticates opportunistically inside.
  router.post('/contact/click', clickLimiter('contact-click'), controller.recordClick)

  router.get('/vendor/inquiries', ...vendorGuard, controller.listInquiries)
  router.post('/vendor/inquiries', ...vendorGuard, controller.createInquiry)
  router.patch('/vendor/inquiries/:id', ...vendorGuard, controller.updateInquiry)

  router.get('/vendor/analytics/contact', ...analyticsGuard, controller.contactAnalytics)

  return router
}
