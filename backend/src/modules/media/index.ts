import type { Pool } from 'pg'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import { createMediaController } from './media.controller.ts'
import {
  createMediaProvider,
  DEFAULT_MEDIA_MAX_UPLOAD_BYTES,
  DEFAULT_MEDIA_MAX_VIDEO_SECONDS,
  DEFAULT_MEDIA_UPLOAD_TTL_SECONDS,
} from './media.provider.ts'
import type { MediaProvider } from './media.provider.ts'
import { createMediaRepository } from './media.repository.ts'
import type { MediaRepository } from './media.repository.ts'
import { createMediaRouter } from './media.routes.ts'

export type { MediaAssetRecord, MediaStatus, MediaKind } from './media.repository.ts'
export { createMediaRepository } from './media.repository.ts'
export type { MediaProvider, UploadTicket, VerifiedAsset } from './media.provider.ts'
export { createCloudinaryProvider, createMockMediaProvider, createMediaProvider } from './media.provider.ts'
export type { MediaController } from './media.controller.ts' // type-only re-export for tests/tools

export interface MediaModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the media module (T10: media upload backend, DEC-0016).
 *
 * Provider selection: CLOUDINARY_* credentials → real Cloudinary signed
 * uploads; absent → labelled non-production mock (refused in production).
 * Binaries never touch this API or PostgreSQL — clients upload directly to
 * the provider with signed params, then confirm by public_id.
 */
export function createMediaModule(deps: MediaModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const provider: MediaProvider = createMediaProvider(deps.config)
  const repository: MediaRepository = createMediaRepository(deps.pool)
  const controller = createMediaController({
    repository,
    provider,
    maxUploadBytes: deps.config.mediaMaxUploadBytes ?? DEFAULT_MEDIA_MAX_UPLOAD_BYTES,
    uploadTtlSeconds: deps.config.mediaUploadTtlSeconds ?? DEFAULT_MEDIA_UPLOAD_TTL_SECONDS,
    maxVideoSeconds: deps.config.mediaMaxVideoSeconds ?? DEFAULT_MEDIA_MAX_VIDEO_SECONDS,
    autoApprove: deps.config.mediaAutoApprove === true,
  })
  const router = createMediaRouter({ controller, authz })
  return { router, authz, repository, provider }
}
