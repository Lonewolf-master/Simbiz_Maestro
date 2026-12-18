import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import type { Pool } from 'pg'
import { createApiV1Router } from './api/v1/router.ts'
import type { ReadinessRepository } from './modules/health/health.repository.ts'
import type { AppConfig } from './platform/config/config.ts'
import { requestIdMiddleware } from './platform/http/request-id.ts'
import { requestLoggerMiddleware } from './platform/http/request-logger.ts'

export interface AppServices {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

export function createApp(readinessRepository: ReadinessRepository, services?: AppServices) {
  const app = express()

  app.disable('x-powered-by')
  app.use(requestIdMiddleware)
  app.use(helmet())
  app.use(express.json({ limit: '1mb' }))
  app.use(requestLoggerMiddleware)
  app.use('/api/v1', createApiV1Router(readinessRepository, services))
  app.use((request, response) => {
    response.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested resource was not found.',
        requestId: request.requestId,
      },
    })
  })

  const errorHandler: ErrorRequestHandler = (error, request, response, next) => {
    if (response.headersSent) {
      next(error)
      return
    }

    console.error(JSON.stringify({
      event: 'unhandled_http_error',
      requestId: request.requestId,
      errorType: error instanceof Error ? error.name : 'UnknownError',
    }))
    response.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
        requestId: request.requestId,
      },
    })
  }
  app.use(errorHandler)

  return app
}
