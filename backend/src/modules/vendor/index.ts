import type { Pool } from 'pg'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import { createEventEmitter } from '../../platform/events.ts'
import { createVendorController } from './vendor.controller.ts'
import { createVendorRepository } from './vendor.repository.ts'
import { createVendorRouter } from './vendor.routes.ts'

export type { VendorRepository, VendorRecord, StoreRecord } from './vendor.repository.ts'
export { createVendorRepository } from './vendor.repository.ts'
export { startStoreSuspensionJob, type StoreSuspensionJobHandle } from './vendor.jobs.ts'

export interface VendorModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the vendor module (T5: onboarding & store management).
 *
 * Cross-module notes:
 * - Read-only queries against `categories`, `media_assets`, `products`,
 *   `platform_config`, and `user_roles` are documented in
 *   vendor.repository.ts (monolith pragmatism, same pattern as identity).
 * - Vendor accounts are active on onboarding; stores await approval, and
 *   store status is set only through the admin store endpoints (DEC-0034).
 * - Product listing under /stores/:slug/products moved to the discovery
 *   module (T7); this module only exposes the store profile at /stores/:slug.
 */
export function createVendorModule(deps: VendorModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createVendorRepository(deps.pool)
  const controller = createVendorController({
    repository,
    authz,
    config: deps.config,
    events: createEventEmitter(deps.pool),
  })
  const router = createVendorRouter({ controller, authz })
  return { router, authz, repository }
}
