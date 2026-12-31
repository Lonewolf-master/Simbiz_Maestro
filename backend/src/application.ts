import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import { timingSafeEqual } from 'node:crypto'
import * as helmet from 'helmet'
import swaggerUi from 'swagger-ui-express'
import type { Pool } from 'pg'
import { createApiV1Router } from './api/v1/router.ts'
import type { ReadinessRepository } from './modules/health/health.repository.ts'
import { liftExpiredStoreSuspensions } from './modules/vendor/vendor.jobs.ts'
import { createVendorRepository } from './modules/vendor/vendor.repository.ts'
import type { AppConfig } from './platform/config/config.ts'
import type { EmailSender } from './platform/messaging/email.ts'
import type { SmsSender } from './platform/messaging/sms.ts'
import { createBrandAssetsRouter } from './platform/http/brand-assets.ts'
import { sendApiError } from './platform/http/errors.ts'
import { runRetentionJob } from './platform/jobs/retention.ts'
import type { CodeWhatsAppSender } from './modules/identity/one-time-codes.ts'
import { WHATSAPP_WEBHOOK_PATH } from './modules/messaging/index.ts'
import type { WhatsAppClient } from './platform/messaging/whatsapp.ts'
import type { GoogleTokenVerifier } from './platform/firebase/google-verifier.ts'
import { createCorsMiddleware } from './platform/http/cors.ts'
import { createNgrokOrigins } from './platform/http/ngrok-origins.ts'
import { requestIdMiddleware } from './platform/http/request-id.ts'
import { requestLoggerMiddleware } from './platform/http/request-logger.ts'
import { createOpenApiDocument } from './platform/http/openapi.ts'

function isHelmetFactory(value: unknown): value is () => RequestHandler {
  return typeof value === 'function'
}

function createHelmetMiddleware(): RequestHandler {
  const helmetFactory: unknown = helmet.default
  if (!isHelmetFactory(helmetFactory)) {
    throw new TypeError('Helmet default export is not a middleware factory.')
  }
  return helmetFactory()
}

export interface AppServices {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
  /** Message channels; tests pass capturing fakes. Built from config when absent. */
  messaging?: { email?: EmailSender; sms?: SmsSender; whatsapp?: CodeWhatsAppSender; whatsappClient?: WhatsAppClient }
  /** Google ID-token verifier; tests pass a fake. */
  googleVerifier?: GoogleTokenVerifier
  /** Set by createApp: true for a live ngrok tunnel of this machine (links in emails). */
  trustsOrigin?: (origin: string) => Promise<boolean>
}

let ngrokAgentWarned = false
function logNgrokAgentUnreachable() {
  // Once per process: the agent is simply not running most of the time.
  if (ngrokAgentWarned) return
  ngrokAgentWarned = true
  console.warn(JSON.stringify({ event: 'ngrok_agent_unreachable', message: 'CORS_ALLOW_NGROK is on but the ngrok agent API could not be read.' }))
}

/** Builds the Express application used by the local and Vercel entrypoints. */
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
  const ngrokOrigins = services?.config.corsAllowNgrok === true
    ? createNgrokOrigins({ apiUrls: services.config.ngrokApiUrls, onError: logNgrokAgentUnreachable })
    : undefined
  app.use(createCorsMiddleware({
    allowedOrigins: services?.config.corsAllowedOrigins ?? [],
    ...(ngrokOrigins !== undefined ? { allowsOrigin: ngrokOrigins.allows } : {}),
  }))
  app.use(createHelmetMiddleware())
  // The WhatsApp webhook signature covers the exact bytes Meta sent, so that
  // path keeps its body raw; the JSON parser then leaves it alone.
  app.use(`/api/v1${WHATSAPP_WEBHOOK_PATH}`, express.raw({ type: () => true, limit: '1mb' }))
  app.use(express.json({ limit: '1mb' }))
  app.use(requestLoggerMiddleware)
  // Logo images for emails (DEC-0057).
  app.use('/api/v1', createBrandAssetsRouter())
  app.use('/api/v1', createApiV1Router(readinessRepository, services === undefined
    ? undefined
    : { ...services, ...(services.trustsOrigin === undefined && ngrokOrigins !== undefined ? { trustsOrigin: ngrokOrigins.allows } : {}) }))
  if (services !== undefined) {
    const authorizeCron = (request: express.Request, response: express.Response): boolean => {
      const expected = services.config.cronSecret
      if (expected === undefined) {
        sendApiError(response, 503, 'CRON_NOT_CONFIGURED', 'Scheduled maintenance is not configured.', request.requestId)
        return false
      }
      const suppliedBytes = Buffer.from(request.get('authorization') ?? '')
      const expectedBytes = Buffer.from(`Bearer ${expected}`)
      if (suppliedBytes.length !== expectedBytes.length || !timingSafeEqual(suppliedBytes, expectedBytes)) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'A valid scheduled-job credential is required.', request.requestId)
        return false
      }
      return true
    }

    app.get('/api/cron/retention', async (request, response) => {
      if (!authorizeCron(request, response)) return
      const result = await runRetentionJob(services.pool)
      console.log(JSON.stringify({ event: 'retention_job_completed', ...result }))
      response.status(200).json({ status: 'completed', ...result })
    })
    app.get('/api/cron/store-suspensions', async (request, response) => {
      if (!authorizeCron(request, response)) return
      const count = await liftExpiredStoreSuspensions(createVendorRepository(services.pool))
      console.log(JSON.stringify({ event: 'store_suspensions_lifted', count }))
      response.status(200).json({ status: 'completed', lifted: count })
    })
  }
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
