import { Router } from 'express'
import { createHealthController } from './health.controller.ts'
import type { ReadinessRepository } from './health.repository.ts'

export function createHealthRouter(readinessRepository: ReadinessRepository) {
  const router = Router()
  const controller = createHealthController(readinessRepository)

  router.get('/live', controller.live)
  router.get('/health', controller.ready)

  return router
}
