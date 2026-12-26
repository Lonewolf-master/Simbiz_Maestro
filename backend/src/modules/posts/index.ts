import type { Pool } from 'pg'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { createPostsController } from './posts.controller.ts'
import { createPostsRepository } from './posts.repository.ts'
import { createPostsRouter } from './posts.routes.ts'

export type { PostsRepository } from './posts.repository.ts'
export { createPostsRepository } from './posts.repository.ts'
export type { PostsController } from './posts.controller.ts'

export interface PostsModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the posts module (vendor status updates + reels feed,
 * migration 0016). Posts are store-attributed; engagement reuses the
 * existing likes/saves/comments tables with target_type='post'.
 */
export function createPostsModule(deps: PostsModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createPostsRepository(deps.pool)
  const controller = createPostsController({ repository, authz })
  const router = createPostsRouter({ controller, authz })
  return { router, authz, repository }
}
