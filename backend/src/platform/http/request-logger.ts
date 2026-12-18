import type { NextFunction, Request, Response } from 'express'

function routeLabel(request: Request): string {
  const route = request.route
  if (route === undefined) {
    return 'unmatched'
  }

  const routePath = Array.isArray(route.path) ? route.path.join('|') : route.path
  const label = `${request.baseUrl}${routePath}`
  return label === '' ? '/' : label
}

export function requestLoggerMiddleware(request: Request, response: Response, next: NextFunction) {
  const startedAt = performance.now()

  response.on('finish', () => {
    console.log(JSON.stringify({
      event: 'http_request',
      requestId: request.requestId,
      method: request.method,
      route: routeLabel(request),
      status: response.statusCode,
      durationMs: Math.round(performance.now() - startedAt),
    }))
  })

  next()
}
