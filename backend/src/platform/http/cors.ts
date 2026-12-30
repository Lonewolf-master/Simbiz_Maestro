import type { RequestHandler } from 'express'

/**
 * Request headers the web app sends. `ngrok-skip-browser-warning` lets API
 * calls through an ngrok tunnel skip ngrok's browser interstitial page.
 */
const ALLOWED_REQUEST_HEADERS = [
  'Authorization',
  'Content-Type',
  'X-Request-Id',
  'X-Session-Token',
  'X-Time-Zone',
  'ngrok-skip-browser-warning',
].join(', ')
const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE'
/** Response headers the web app may read on a cross-origin response. */
const EXPOSED_HEADERS = 'Retry-After, X-Request-Id'
const PREFLIGHT_MAX_AGE_SECONDS = '600'

export interface CorsOptions {
  /** Exact origins from CORS_ALLOWED_ORIGINS. */
  allowedOrigins: readonly string[]
  /**
   * Further check for origins not on the list: with CORS_ALLOW_NGROK, the
   * ngrok tunnels live on this machine (see ngrok-origins.ts).
   */
  allowsOrigin?: (origin: string) => Promise<boolean>
}

/**
 * CORS for an allowlist of browser origins: exact origins from
 * CORS_ALLOWED_ORIGINS, plus the live ngrok tunnels when CORS_ALLOW_NGROK is
 * on. Auth uses Bearer tokens, not cookies, so credentials are never allowed.
 * Requests from other origins get no CORS headers and the browser blocks
 * them; same-origin and non-browser requests are unaffected.
 */
export function createCorsMiddleware(options: CorsOptions): RequestHandler {
  const allowed = new Set(options.allowedOrigins)
  const { allowsOrigin } = options

  return (request, response, next) => {
    if (allowed.size === 0 && allowsOrigin === undefined) {
      next()
      return
    }

    response.vary('Origin')
    const origin = request.get('Origin')
    if (origin === undefined) {
      next()
      return
    }

    const apply = (isAllowed: boolean) => {
      if (!isAllowed) {
        next()
        return
      }

      response.setHeader('Access-Control-Allow-Origin', origin)
      response.setHeader('Access-Control-Expose-Headers', EXPOSED_HEADERS)

      const isPreflight = request.method === 'OPTIONS' && request.get('Access-Control-Request-Method') !== undefined
      if (!isPreflight) {
        next()
        return
      }

      response.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS)
      response.setHeader('Access-Control-Allow-Headers', ALLOWED_REQUEST_HEADERS)
      response.setHeader('Access-Control-Max-Age', PREFLIGHT_MAX_AGE_SECONDS)
      response.status(204).end()
    }

    if (allowed.has(origin) || allowsOrigin === undefined) {
      apply(allowed.has(origin))
      return
    }
    allowsOrigin(origin).then(apply, () => apply(false))
  }
}
