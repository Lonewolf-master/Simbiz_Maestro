import type { Pool } from 'pg'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { createAnalyticsController } from './analytics.controller.ts'
import { createAnalyticsRepository } from './analytics.repository.ts'
import { createAnalyticsRouter } from './analytics.routes.ts'
import { createNotificationsController } from './notifications.controller.ts'
import { createNotificationsRepository } from './notifications.repository.ts'

export type { AnalyticsRepository } from './analytics.repository.ts'
export { createAnalyticsRepository } from './analytics.repository.ts'
export type { NotificationsRepository } from './notifications.repository.ts'
export { createNotificationsRepository } from './notifications.repository.ts'
export type { AnalyticsController } from './analytics.controller.ts'
export type { NotificationsController } from './notifications.controller.ts'
export { EVENT_NAMES, EVENT_REGISTRY } from './event-registry.ts'

export interface AnalyticsModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the analytics module (T9 / Wave J).
 *
 * Cross-module notes:
 * - `events` is written ONLY through `src/platform/events.ts`
 *   (`insertEvent`/`createEventEmitter`) so every module shares one validated,
 *   privacy-filtered writer; this module never writes events directly.
 * - Read-only SQL over `events`, `contact_clicks`, `inquiries`, `follows`,
 *   review tables, `products`/`stores`/`vendors`/`categories`,
 *   `daily_discovery_metrics`, `moderation_cases`, `reports`, `users` —
 *   documented in analytics.repository.ts.
 * - `notifications` rows are produced by the social module (dedupe_key);
 *   this module owns the read-state API and `user_profiles.
 *   notification_preferences` (migration 0014).
 * - Vendor endpoints are tenant-scoped via `vendors.user_id`; admin endpoint
 *   returns aggregates only (SRS §13.3).
 * - Retention/anonymization jobs live in `src/platform/jobs/retention.ts`
 *   (DEC-0018 configurable windows).
 */
export function createAnalyticsModule(deps: AnalyticsModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createAnalyticsRepository(deps.pool)
  const notificationsRepository = createNotificationsRepository(deps.pool)
  const controller = createAnalyticsController({ repository, authz, pool: deps.pool })
  const notifications = createNotificationsController({ repository: notificationsRepository })
  const router = createAnalyticsRouter({ controller, notifications, authz })
  return { router, authz, repository, notificationsRepository }
}
