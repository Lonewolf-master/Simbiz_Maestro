import { Router } from 'express'
import { requireAuth, type AuthzService } from '../../platform/authz/authz.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { DiscoveryController } from './discovery.controller.ts'

export interface DiscoveryRouterDeps {
  controller: DiscoveryController
  authz: AuthzService
}

/**
 * Mounts the discovery module (T7) — all endpoints are anonymous public reads:
 * - GET /products — public product browse (filters, sort, pagination)
 * - GET /products/:slugOrId — public product detail (slug or UUID)
 * - GET /search — FTS/trigram search across products and stores (rate-limited)
 * - GET /stores/:slug/products — public store catalogue (same visibility gate
 *   as GET /stores/:slug, which remains in the vendor module)
 * - GET /collections/new|trending — documented collection rails
 * - GET /stores?sort=popular|new — public store directory
 * - GET /users/me/feed/products (auth) — newest products from followed stores
 * - GET /link-preview?path= — title, description and image for a shared
 *   product or store link (DEC-0059; read by the web server, rate-limited)
 *
 * Route-order note: this router is mounted AFTER the vendor router. The vendor
 * module's `/stores/:slug/products` placeholder was removed in T7 so this
 * implementation owns the path; `/stores/:slug` (store profile) stays in the
 * vendor module and does not collide.
 */
export function createDiscoveryRouter(deps: DiscoveryRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const searchLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 30 })
  const previewLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 240 })

  router.get('/products', controller.listProducts)
  router.get('/products/:slugOrId', controller.getProduct)
  router.get('/search', searchLimiter('discovery-search'), controller.search)
  router.get('/stores/:slug/products', controller.listStoreProducts)
  router.get('/collections/:kind', controller.listCollection)
  router.get('/stores', controller.listStores)
  router.get('/link-preview', previewLimiter('discovery-link-preview'), controller.linkPreview)
  router.get('/users/me/feed/products', requireAuth(authz), controller.listFollowingProducts)

  return router
}
