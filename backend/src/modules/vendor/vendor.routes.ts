import { Router } from 'express'
import { requireAdminAuth, requireAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { VendorController } from './vendor.controller.ts'

export interface VendorRouterDeps {
  controller: VendorController
  authz: AuthzService
}

/**
 * Mounts /vendor/* (authenticated vendor self-service) and the anonymous
 * public storefront routes /stores/:slug(+ /products). Permission keys:
 * - vendor.onboard / vendor.manage: onboarding application and own profile
 * - store.manage: store CRUD (granted via the `vendor` role)
 * - store.publish: enforced per-request inside PATCH when visibility -> published
 * - admin.stores_manage: list every store; approve, suspend, close, reopen
   (super_admin only, DEC-0034)
 * - analytics.own_view: vendor dashboard aggregate
 */
export function createVendorRouter(deps: VendorRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)

  // Vendor onboarding & profile.
  router.post(
    '/vendor/onboarding',
    authGuard,
    requirePermission(authz, PERMISSIONS.vendorOnboard),
    controller.onboarding,
  )
  router.get(
    '/vendor/onboarding/status',
    authGuard,
    requirePermission(authz, PERMISSIONS.vendorOnboard),
    controller.onboardingStatus,
  )
  router.get(
    '/vendor/me',
    authGuard,
    requirePermission(authz, PERMISSIONS.vendorManage),
    controller.me,
  )
  router.patch(
    '/vendor/me',
    authGuard,
    requirePermission(authz, PERMISSIONS.vendorManage),
    controller.updateMe,
  )
  router.get(
    '/vendor/dashboard',
    authGuard,
    requirePermission(authz, PERMISSIONS.analyticsOwnView),
    controller.dashboard,
  )

  // Store management (own vendor hierarchy only; ownership enforced in
  // controller — foreign stores resolve to 404).
  router.post(
    '/vendor/stores',
    authGuard,
    requirePermission(authz, PERMISSIONS.storeManage),
    controller.createStore,
  )
  router.get(
    '/vendor/stores',
    authGuard,
    requirePermission(authz, PERMISSIONS.storeManage),
    controller.listStores,
  )
  router.get(
    '/vendor/stores/:id',
    authGuard,
    requirePermission(authz, PERMISSIONS.storeManage),
    controller.getStore,
  )
  router.patch(
    '/vendor/stores/:id',
    authGuard,
    requirePermission(authz, PERMISSIONS.storeManage),
    controller.updateStore,
  )
  router.delete(
    '/vendor/stores/:id',
    authGuard,
    requirePermission(authz, PERMISSIONS.storeManage),
    controller.deleteStore,
  )

  // Platform administration of stores (DEC-0034). Status changes never delete;
  // deleting is its own action (DEC-0054).
  const adminAuth = requireAdminAuth(authz)
  const adminGuard = requirePermission(authz, PERMISSIONS.adminStoresManage)
  const deleteLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })
  router.get('/admin/stores', adminAuth, adminGuard, controller.adminListStores)
  router.post('/admin/stores/delete', adminAuth, adminGuard, deleteLimiter('store-delete'), controller.adminDeleteStores)
  router.get('/admin/stores/:id', adminAuth, adminGuard, controller.adminGetStore)
  router.patch('/admin/stores/:id', adminAuth, adminGuard, controller.adminUpdateStore)

  // Public storefront (anonymous). Only active + published stores of active
  // vendors resolve; sub-stores additionally require the feature.substores
  // platform_config flag (default disabled — TODO-0005).
  // GET /stores/:slug/products is implemented by the discovery module (T7) —
  // the T5 placeholder envelope was removed to avoid a duplicate route.
  router.get('/stores/:slug', controller.publicStore)

  return router
}
