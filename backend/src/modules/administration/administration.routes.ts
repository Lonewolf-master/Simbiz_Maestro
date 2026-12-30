import { Router } from 'express'
import { requireAdminAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { createAdministrationController } from './administration.controller.ts'

export interface AdministrationRouterDeps {
  controller: ReturnType<typeof createAdministrationController>
  authz: AuthzService
}

/**
 * Admin portal routes. Every route needs an admin-portal token (password +
 * authenticator app) and its own permission; account-changing actions are
 * also rate limited.
 */
export function createAdministrationRouter(deps: AdministrationRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const portal = requireAdminAuth(authz)
  const can = (permission: string) => [portal, requirePermission(authz, permission)]
  const actionLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })
  const exportLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 5 })

  router.get('/admin/overview', ...can(PERMISSIONS.adminAnalyticsView), controller.overview)
  router.get('/admin/analytics/timeseries', ...can(PERMISSIONS.adminAnalyticsView), controller.analytics)

  router.get('/admin/users', ...can(PERMISSIONS.usersView), controller.listUsers)
  router.get('/admin/users/:id', ...can(PERMISSIONS.usersView), controller.getUser)
  router.get('/admin/users/:id/activity', ...can(PERMISSIONS.usersView), controller.userActivity)
  router.get('/admin/users/:id/sign-ins', ...can(PERMISSIONS.usersView), controller.userSignIns)
  router.get('/admin/users/:id/sessions', ...can(PERMISSIONS.usersView), controller.userSessions)
  router.post('/admin/users/delete', ...can(PERMISSIONS.usersManage), actionLimiter('user-delete'), controller.deleteUsers)
  router.post('/admin/users/:id/suspend', ...can(PERMISSIONS.usersManage), actionLimiter('user-action'), controller.suspendUser)
  router.post('/admin/users/:id/reactivate', ...can(PERMISSIONS.usersManage), actionLimiter('user-action'), controller.reactivateUser)
  router.post('/admin/users/:id/sessions/revoke', ...can(PERMISSIONS.usersManage), actionLimiter('user-action'), controller.revokeUserSessions)
  router.post('/admin/users/:id/unlock', ...can(PERMISSIONS.usersManage), actionLimiter('user-action'), controller.unlockUser)

  router.get('/admin/security/summary', ...can(PERMISSIONS.securityMonitor), controller.securitySummary)
  router.get('/admin/security/events', ...can(PERMISSIONS.securityMonitor), controller.securityEvents)

  router.get('/admin/audit', ...can(PERMISSIONS.auditView), controller.listAudit)
  router.get('/admin/audit/facets', ...can(PERMISSIONS.auditView), controller.auditFacets)
  router.get('/admin/audit/export', ...can(PERMISSIONS.auditView), exportLimiter('audit-export'), controller.exportAudit)

  router.get('/admin/reports', ...can(PERMISSIONS.moderationReview), controller.listReports)
  router.patch('/admin/reports/:id', ...can(PERMISSIONS.moderationReview), actionLimiter('report-action'), controller.updateReport)
  router.post('/admin/reports/delete', ...can(PERMISSIONS.moderationReview), actionLimiter('report-delete'), controller.deleteReports)

  router.get('/admin/settings', ...can(PERMISSIONS.configManage), controller.listSettings)
  router.patch('/admin/settings/:key', ...can(PERMISSIONS.configManage), actionLimiter('settings'), controller.updateSetting)

  return router
}
