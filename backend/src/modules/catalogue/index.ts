import type { Pool } from 'pg'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import { createEventEmitter } from '../../platform/events.ts'
import { createCatalogueController } from './catalogue.controller.ts'
import { createCatalogueRepository } from './catalogue.repository.ts'
import { createCatalogueRouter } from './catalogue.routes.ts'
export type {
  AttributeDefinition,
  AttributeError,
  AttributeValidationResult,
  ValidateAttributesOptions,
} from './attributes.ts'
export { validateAttributes } from './attributes.ts'
export type {
  AttributeDefinitionRecord,
  AuditEntry,
  CatalogueRepository,
  CategoryRecord,
  OwnedStoreContext,
  ProductAvailability,
  ProductMediaRecord,
  ProductRecord,
  ProductStatus,
  ProductVariantRecord,
} from './catalogue.repository.ts'
export { createCatalogueRepository } from './catalogue.repository.ts'
export type { CatalogueController } from './catalogue.controller.ts'

export interface CatalogueModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the catalogue module (T6: physical-goods catalogue backend).
 *
 * Cross-module notes:
 * - `vendors`/`stores`/`media_assets`/`platform_config`/`vendor_entitlements`/
 *   `entitlements`/`audit_log` are read (and audit_log appended) via narrow
 *   documented queries in catalogue.repository.ts — the owning modules do not
 *   yet expose interfaces (same monolith pattern as vendor.repository.ts).
 * - Public discovery/search/product-detail endpoints are Wave T7 and are NOT
 *   mounted here; only taxonomy reads and the report intake are public.
 */
export function createCatalogueModule(deps: CatalogueModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createCatalogueRepository(deps.pool)
  const controller = createCatalogueController({
    repository,
    events: createEventEmitter(deps.pool),
  })
  const router = createCatalogueRouter({ controller, authz })
  return { router, authz, repository }
}
