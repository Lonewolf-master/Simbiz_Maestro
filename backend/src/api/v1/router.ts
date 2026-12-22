import { Router } from 'express'
import { createAnalyticsModule } from '../../modules/analytics/index.ts'
import { createCatalogueModule } from '../../modules/catalogue/index.ts'
import { createContactModule } from '../../modules/contact/index.ts'
import { createDiscoveryModule } from '../../modules/discovery/index.ts'
import { createHealthRouter } from '../../modules/health/health.routes.ts'
import type { ReadinessRepository } from '../../modules/health/health.repository.ts'
import { createIdentityModule } from '../../modules/identity/index.ts'
import { createMediaModule } from '../../modules/media/index.ts'
import { createPostsModule } from '../../modules/posts/index.ts'
import { createSocialModule } from '../../modules/social/index.ts'
import { createVendorModule } from '../../modules/vendor/index.ts'
import type { AppServices } from '../../app.ts'

export function createApiV1Router(readinessRepository: ReadinessRepository, services?: AppServices) {
  const router = Router()

  router.use(createHealthRouter(readinessRepository))

  if (services !== undefined) {
    router.use(createIdentityModule(services).router)
    router.use(createVendorModule(services).router)
    router.use(createCatalogueModule(services).router)
    router.use(createDiscoveryModule(services).router)
    router.use(createSocialModule(services).router)
    router.use(createPostsModule(services).router)
    router.use(createContactModule(services).router)
    router.use(createAnalyticsModule(services).router)
    router.use(createMediaModule(services).router)
  }

  return router
}
