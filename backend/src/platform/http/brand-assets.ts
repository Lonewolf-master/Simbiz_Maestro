import { readFileSync } from 'node:fs'
import { Router } from 'express'

/**
 * The SiMBBiZ wordmark as PNG for emails (DEC-0057): most email clients
 * cannot show SVG. Two fixed files, read once; any other name is a 404.
 * Cross-origin embedding is allowed (helmet's default is same-origin), and
 * the images may be cached for a day.
 */
const FILES = new Set(['wordmark-light.png', 'wordmark-dark.png'])
const ASSETS = new URL('../../../assets/email/', import.meta.url)

export function createBrandAssetsRouter(): Router {
  const router = Router()
  const cache = new Map<string, Buffer>()
  router.get('/brand/email/:file', (request, response, next) => {
    const file = String(request.params.file ?? '')
    if (!FILES.has(file)) {
      next()
      return
    }
    let bytes = cache.get(file)
    if (bytes === undefined) {
      try {
        bytes = readFileSync(new URL(file, ASSETS))
      } catch {
        next()
        return
      }
      cache.set(file, bytes)
    }
    response.setHeader('Content-Type', 'image/png')
    response.setHeader('Cache-Control', 'public, max-age=86400')
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    response.status(200).end(bytes)
  })
  return router
}
