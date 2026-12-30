import { Router } from 'express'
import { requireAdminAuth, requireAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { CatalogueController } from './catalogue.controller.ts'

export interface CatalogueRouterDeps {
  controller: CatalogueController
  authz: AuthzService
}

/**
 * Mounts the catalogue module (T6):
 * - Public taxonomy reads: GET /categories(+ /:slug, /:slug/attributes)
 * - Admin taxonomy management: /admin/categories... guarded by
 *   `admin.catalogue_manage` (seed of the Wave K admin portal)
 * - Vendor product management: /vendor/stores/:storeId/products and
 *   /vendor/products/:id... guarded by `catalogue.write` + ownership checks
 * - Product reporting: POST /products/:id/report (any authenticated user)
 *
 * Public discovery/search/product-detail endpoints are intentionally absent —
 * they belong to the storefront task (T7).
 */
export function createCatalogueRouter(deps: CatalogueRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)
  const reportLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 10 })
  const deleteLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })

  // Public taxonomy (anonymous reads).
  router.get('/categories', controller.listCategories)
  router.get('/categories/:slug/attributes', controller.getCategoryAttributes)
  router.get('/categories/:slug', controller.getCategory)

  // Admin taxonomy management.
  const adminGuard = [requireAdminAuth(authz), requirePermission(authz, PERMISSIONS.adminCatalogueManage)]
  router.get('/admin/categories', ...adminGuard, controller.adminListCategories)
  router.get('/admin/categories/:id', ...adminGuard, controller.adminGetCategory)
  router.post('/admin/categories', ...adminGuard, controller.adminCreateCategory)
  router.patch('/admin/categories/:id', ...adminGuard, controller.adminUpdateCategory)
  router.post('/admin/categories/delete', ...adminGuard, deleteLimiter('category-delete'), controller.adminDeleteCategories)
  router.post('/admin/categories/:id/attributes', ...adminGuard, controller.adminCreateAttribute)
  router.patch('/admin/categories/:id/attributes/:attributeId', ...adminGuard, controller.adminUpdateAttribute)
  router.delete('/admin/categories/:id/attributes/:attributeId', ...adminGuard, controller.adminDeleteAttribute)

  // Vendor product management (ownership enforced per-resource in the
  // controller; foreign resources resolve to 404).
  const vendorGuard = [authGuard, requirePermission(authz, PERMISSIONS.catalogueWrite)]
  router.post('/vendor/stores/:storeId/products', ...vendorGuard, controller.createProduct)
  router.get('/vendor/stores/:storeId/products', ...vendorGuard, controller.listStoreProducts)
  router.get('/vendor/products/:id', ...vendorGuard, controller.getProduct)
  router.patch('/vendor/products/:id', ...vendorGuard, controller.updateProduct)
  router.delete('/vendor/products/:id', ...vendorGuard, controller.deleteProduct)
  router.post('/vendor/products/:id/availability', ...vendorGuard, controller.setAvailability)
  router.post('/vendor/products/:id/publish', ...vendorGuard, requirePermission(authz, PERMISSIONS.storePublish), controller.publishProduct)
  router.post('/vendor/products/:id/unpublish', ...vendorGuard, requirePermission(authz, PERMISSIONS.storePublish), controller.unpublishProduct)
  router.get('/vendor/products/:id/history', ...vendorGuard, controller.productHistory)
  router.post('/vendor/products/:id/variants', ...vendorGuard, controller.createVariant)
  router.patch('/vendor/products/:id/variants/:variantId', ...vendorGuard, controller.updateVariant)
  router.delete('/vendor/products/:id/variants/:variantId', ...vendorGuard, controller.deleteVariant)
  router.put('/vendor/products/:id/media', ...vendorGuard, controller.replaceProductMedia)

  // Product reporting (authenticated; moderation queue is Wave K).
  router.post('/products/:id/report', authGuard, reportLimiter('product-report'), controller.reportProduct)

  return router
}
