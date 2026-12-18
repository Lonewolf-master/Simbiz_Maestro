import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'
import { sendApiError } from './errors.ts'

export interface RateLimiterOptions {
  windowMs: number
  maxRequests: number
}

/**
 * In-memory sliding-window rate limiter keyed by `bucket:clientIp`.
 * Suitable for the single-process pilot deployment; a shared store (e.g.
 * Redis) is required before horizontal scaling. State is lost on restart,
 * which is acceptable for abuse throttling.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const hits = new Map<string, number[]>()

  // Lazy sweep so the map cannot grow unboundedly on long-lived processes.
  const sweep = setInterval(() => {
    const cutoff = Date.now() - options.windowMs
    for (const [key, timestamps] of hits) {
      const kept = timestamps.filter((timestamp) => timestamp > cutoff)
      if (kept.length === 0) hits.delete(key)
      else hits.set(key, kept)
    }
  }, options.windowMs)
  sweep.unref()

  return function limit(bucket: string): RequestHandler {
    return (request, response, next) => {
      const key = `${bucket}:${request.ip ?? 'unknown'}`
      const now = Date.now()
      const windowStart = now - options.windowMs
      const timestamps = (hits.get(key) ?? []).filter((timestamp) => timestamp > windowStart)

      if (timestamps.length >= options.maxRequests) {
        const oldest = timestamps[0]
        const retryAfterSeconds = oldest === undefined
          ? Math.ceil(options.windowMs / 1000)
          : Math.max(1, Math.ceil((oldest + options.windowMs - now) / 1000))
        response.setHeader('Retry-After', String(retryAfterSeconds))
        sendApiError(response, 429, 'RATE_LIMITED', 'Too many requests. Try again later.', request.requestId)
        return
      }

      timestamps.push(now)
      hits.set(key, timestamps)
      next()
    }
  }
}

/** Constant-time string comparison helper for token-like values. */
export function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a)
  const bufferB = Buffer.from(b)
  return bufferA.length === bufferB.length && timingSafeEqual(bufferA, bufferB)
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

export function generateOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('base64url')
}
