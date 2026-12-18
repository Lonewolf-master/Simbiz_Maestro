import type { Request, Response } from 'express'
import type { ReadinessRepository } from './health.repository.ts'
import { liveView, readyView, unavailableView } from './health.view.ts'

export function createHealthController(readinessRepository: ReadinessRepository) {
  return {
    live(_request: Request, response: Response) {
      response.status(200).json(liveView())
    },

    async ready(_request: Request, response: Response) {
      try {
        await readinessRepository.checkDatabase()
        response.status(200).json(readyView())
      } catch (error) {
        console.error(JSON.stringify({
          event: 'database_readiness_failed',
          errorType: error instanceof Error ? error.name : 'UnknownError',
        }))
        response.status(503).json(unavailableView())
      }
    },
  }
}
