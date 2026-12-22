import type { Pool } from 'pg'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { createEventEmitter } from '../../platform/events.ts'
import { createSocialController } from './social.controller.ts'
import { createSocialRepository } from './social.repository.ts'
import { createSocialRouter } from './social.routes.ts'

export type { SocialRepository } from './social.repository.ts'
export { createSocialRepository } from './social.repository.ts'
export type { SocialController } from './social.controller.ts'

export interface SocialModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the social module (T8: engagement + reviews).
 *
 * Cross-module notes:
 * - Owns writes to `follows`, `likes`, `saves`, `comments`,
 *   `product_reviews`, `store_reviews`, `notifications` (migration 0005).
 * - Read-only SQL over `products`/`stores`/`vendors`/`categories`/
 *   `media_assets`/`users`/`platform_config` mirrors the discovery public
 *   visibility invariant — documented in social.repository.ts.
 * - The 'post' engagement target is live: likes/saves resolve posts via
 *   `findPublicPost` (published + active store/vendor gate); comments on
 *   posts are served by the posts module (`/posts/:id/comments`).
 * - Rating aggregates honour `social.min_reviews_for_rating`
 *   (platform_config, default 3) per FR-SOC-009.
 * - Contact clicks, WhatsApp links, and vendor inquiries live in the
 *   `contact` module — a click is never an inquiry or sale (DEC-0005).
 * - Verified-purchase badges are NOT implemented: no approved verification
 *   method exists, so review payloads carry no such field.
 */
export function createSocialModule(deps: SocialModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createSocialRepository(deps.pool)
  const controller = createSocialController({
    repository,
    authz,
    events: createEventEmitter(deps.pool),
  })
  const router = createSocialRouter({ controller, authz })
  return { router, authz, repository }
}
