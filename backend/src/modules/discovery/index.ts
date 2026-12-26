import type { Pool } from 'pg'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { createEventEmitter } from '../../platform/events.ts'
import { createDiscoveryController } from './discovery.controller.ts'
import { createDiscoveryRepository } from './discovery.repository.ts'
import { createDiscoveryRouter } from './discovery.routes.ts'

export type {
  CollectionKind,
  DiscoveryRepository,
  ProductSort,
  PublicProductFilters,
  PublicProductRow,
  SearchType,
} from './discovery.repository.ts'
export { createDiscoveryRepository } from './discovery.repository.ts'
export type { DiscoveryController } from './discovery.controller.ts'

export interface DiscoveryModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the discovery module (T7: anonymous public reads).
 *
 * Cross-module notes:
 * - All data access is read-only SQL over catalogue/vendor/media/analytics
 *   tables (documented in discovery.repository.ts) — same monolith pattern as
 *   the other modules; no cross-module imports.
 * - Search uses PostgreSQL FTS (`to_tsvector`/`ts_rank`, 'simple' config) +
 *   pg_trgm similarity — the ODP-0010 proposal, pending decision. Indexes:
 *   migration 0012.
 * - Ranking: recency + text relevance for search; the `popular` product
 *   sort (alias `popular_placeholder`) ranks by all-time engagement and the
 *   `trending` collection by 14-day engagement decayed by age (DEC-0025).
 * - Metrics write to `daily_discovery_metrics` (date + category + counters;
 *   no query text, identity, or IP — DEC-0011).
 * - T9: emits USER_VIEWED_PRODUCT, USER_SEARCHED_PRODUCT, and
 *   SEARCH_RETURNED_NO_RESULTS through platform/events.ts (fire-and-forget).
 *   Query text is NEVER placed in event properties; result counts and search
 *   type only. Actor is resolved opportunistically from a Bearer token;
 *   anonymous hits use the x-anonymous-session-id header or a random id.
 */
export function createDiscoveryModule(deps: DiscoveryModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createDiscoveryRepository(deps.pool)
  const events = createEventEmitter(deps.pool)
  const controller = createDiscoveryController({ repository, events, authz })
  const router = createDiscoveryRouter({ controller, authz })
  return { router, repository, authz }
}
