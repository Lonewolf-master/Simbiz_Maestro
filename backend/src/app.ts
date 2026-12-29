import express, { type ErrorRequestHandler } from 'express'
import helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import type { Pool } from 'pg'
import { createApiV1Router } from './api/v1/router.ts'
import type { ReadinessRepository } from './modules/health/health.repository.ts'
import type { AppConfig } from './platform/config/config.ts'
import type { EmailSender } from './platform/messaging/email.ts'
import type { CodeWhatsAppSender } from './modules/identity/one-time-codes.ts'
import { WHATSAPP_WEBHOOK_PATH } from './modules/messaging/index.ts'
import type { WhatsAppClient } from './platform/messaging/whatsapp.ts'
import type { GoogleTokenVerifier } from './platform/firebase/google-verifier.ts'
import { createCorsMiddleware } from './platform/http/cors.ts'
import { createNgrokOrigins } from './platform/http/ngrok-origins.ts'
import { requestIdMiddleware } from './platform/http/request-id.ts'
import { requestLoggerMiddleware } from './platform/http/request-logger.ts'
import { createOpenApiDocument } from './platform/http/openapi.ts'

export interface AppServices {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
  /** Message channels; tests pass capturing fakes. Built from config when absent. */
  messaging?: { email?: EmailSender; whatsapp?: CodeWhatsAppSender; whatsappClient?: WhatsAppClient }
  /** Google ID-token verifier; tests pass a fake. */
  googleVerifier?: GoogleTokenVerifier
}

let ngrokAgentWarned = false
function logNgrokAgentUnreachable() {
  // Once per process: the agent is simply not running most of the time.
  if (ngrokAgentWarned) return
  ngrokAgentWarned = true
  console.warn(JSON.stringify({ event: 'ngrok_agent_unreachable', message: 'CORS_ALLOW_NGROK is on but the ngrok agent API could not be read.' }))
}

export function createApp(readinessRepository: ReadinessRepository, services?: AppServices) {
  const app = express()

  app.disable('x-powered-by')
  // Behind the Vite proxy or an ngrok agent every request comes from this
  // machine; trust its X-Forwarded-For so rate limits see the real visitor.
  if (services?.config.trustProxy !== undefined) app.set('trust proxy', services.config.trustProxy)
  if (services !== undefined && services.config.apiDocsEnabled) {
    const document = createOpenApiDocument()
    app.get('/openapi.json', (_request, response) => response.json(document))
    app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(document, { customSiteTitle: 'SiMBBiZ API' }))
  }
  app.use(requestIdMiddleware)
  app.use(createCorsMiddleware({
    allowedOrigins: services?.config.corsAllowedOrigins ?? [],
    ...(services?.config.corsAllowNgrok === true
      ? { allowsOrigin: createNgrokOrigins({ apiUrl: services.config.ngrokApiUrl, onError: logNgrokAgentUnreachable }).allows }
      : {}),
  }))
  app.use(helmet())
  // The WhatsApp webhook signature covers the exact bytes Meta sent, so that
  // path keeps its body raw; the JSON parser then leaves it alone.
  app.use(`/api/v1${WHATSAPP_WEBHOOK_PATH}`, express.raw({ type: () => true, limit: '1mb' }))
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
