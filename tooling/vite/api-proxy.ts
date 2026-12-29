import type { ServerResponse } from 'node:http'
import type { ProxyOptions } from 'vite'

/**
 * The `/api` proxy of the web app's and the portal's dev and preview servers.
 *
 * When the API cannot be reached (not started, restarting, or stopped after a
 * crash under `node --watch`), Vite's proxy answers a bare `502` with no body,
 * which the apps can only show as "Request failed (502)". This proxy answers
 * `503` with the API's usual error envelope instead, so the screen says the
 * server is unreachable, and it prints one hint in the dev terminal.
 */
export function apiProxy(target: string, { changeOrigin = true }: { changeOrigin?: boolean } = {}): ProxyOptions {
  let lastHintAt = 0
  return {
    target,
    changeOrigin,
    // Runs before Vite adds its own error handler, which then sees the
    // response already sent and only logs the error.
    configure(proxy) {
      proxy.on('error', (error, request, response) => {
        if (!('req' in response)) return // WebSocket: Vite closes the socket.
        const res = response as ServerResponse
        const now = Date.now()
        if (now - lastHintAt > 10_000) {
          lastHintAt = now
          const code = (error as { code?: unknown }).code
          console.warn(`[api-proxy] ${request.method ?? ''} ${request.url ?? ''}: the API at ${target} did not answer (${typeof code === 'string' ? code : error.name}). Is it running? Start it with "npm run dev" in backend/.`)
        }
        if (res.headersSent || res.writableEnded) return
        res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
        res.end(JSON.stringify({
          error: { code: 'API_UNREACHABLE', message: 'The SiMBBiZ server can’t be reached right now. Please try again in a moment.' },
        }))
      })
    },
  }
}
