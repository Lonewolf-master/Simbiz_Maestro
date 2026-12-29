import { Router } from 'express'
import { createAdministrationModule } from '../../modules/administration/index.ts'
import { createAnalyticsModule } from '../../modules/analytics/index.ts'
import { createCatalogueModule } from '../../modules/catalogue/index.ts'
import { createContactModule } from '../../modules/contact/index.ts'
import { createDiscoveryModule } from '../../modules/discovery/index.ts'
import { createHealthRouter } from '../../modules/health/health.routes.ts'
import type { ReadinessRepository } from '../../modules/health/health.repository.ts'
import { createIdentityModule } from '../../modules/identity/index.ts'
import { createMediaModule } from '../../modules/media/index.ts'
import { createMessagingModule } from '../../modules/messaging/index.ts'
import { createPostsModule } from '../../modules/posts/index.ts'
import { createSocialModule } from '../../modules/social/index.ts'
import { createVendorModule } from '../../modules/vendor/index.ts'
import type { AppServices } from '../../app.ts'

export function createApiV1Router(readinessRepository: ReadinessRepository, services?: AppServices) {
  const router = Router()

  router.use(createHealthRouter(readinessRepository))

  if (services !== undefined) {
    const messaging = createMessagingModule({
      ...services,
      ...(services.messaging?.whatsappClient !== undefined ? { whatsappClient: services.messaging.whatsappClient } : {}),
    })
    router.use(messaging.router)
    const whatsapp = services.messaging?.whatsapp ?? messaging.whatsappCodes
    router.use(createIdentityModule({
      ...services,
      ...(services.messaging?.email !== undefined ? { email: services.messaging.email } : {}),
      ...(whatsapp !== undefined ? { whatsapp } : {}),
    }).router)
    router.use(createVendorModule(services).router)
    router.use(createCatalogueModule(services).router)
    router.use(createDiscoveryModule(services).router)
    router.use(createSocialModule(services).router)
    router.use(createPostsModule(services).router)
    router.use(createContactModule(services).router)
    router.use(createAnalyticsModule(services).router)
    router.use(createMediaModule(services).router)
    router.use(createAdministrationModule(services).router)
  }

  return router
}
