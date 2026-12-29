import type { Pool } from 'pg'
import { createAuthzService, type AuthzService } from '../../platform/authz/authz.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { createAdministrationController } from './administration.controller.ts'
import { createAdministrationRepository } from './administration.repository.ts'
import { createAdministrationRouter } from './administration.routes.ts'

export { SETTINGS } from './administration.controller.ts'

export interface AdministrationModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Admin portal back end (DEC-0040): overview and analytics, users and account
 * monitoring, security monitor, audit log, report queue and platform
 * settings. Staff sign-in and staff accounts live in the identity module.
 * Reads other modules' tables with read-only SQL (documented in
 * administration.repository.ts); never imports their internals.
 */
export function createAdministrationModule(deps: AdministrationModuleDeps) {
  const authz: AuthzService = createAuthzService(deps.pool, resolveJwtSecret(deps.config))
  const repository = createAdministrationRepository(deps.pool)
  const controller = createAdministrationController({ repository, authz })
  return { router: createAdministrationRouter({ controller, authz }), repository }
}
