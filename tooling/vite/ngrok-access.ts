import type { IncomingMessage, ServerResponse } from 'node:http'
import type { CorsOptions, Plugin } from 'vite'

/**
 * Lets the ngrok tunnels live on this machine reach the dev and preview
 * servers of the web app (`frontend/`) and the admin portal (`admin/`)
 * (DEC-0038), the same way the API does with CORS_ALLOW_NGROK.
 *
 * A free ngrok URL changes every time ngrok restarts. Instead of listing it in
 * `server.allowedHosts`, this plugin asks the local ngrok agent which tunnels
 * it is serving (`GET {NGROK_API_URL}/api/tunnels`, by default
 * http://127.0.0.1:4040) and accepts exactly those host names, plus what Vite
 * accepts by default (localhost, *.localhost and IP addresses). Other ngrok
 * sites and unknown hosts get 403, as with Vite's own check. The same live
 * tunnels, and localhost, are the origins allowed by CORS.
 *
 * The agent is asked only for an unknown ngrok host or a list older than
 * `maxAgeMs`, and at most once every `minRefreshMs`.
 */

/** Host names ngrok gives to tunnels. */
const NGROK_HOST_PATTERN = /\.ngrok(-free)?\.(app|dev|io)$/i
/** Vite's default CORS origins: localhost, 127.0.0.1 and [::1] on any port. */
const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/

export interface NgrokAccessOptions {
  /** Base URL of the ngrok agent API. Default: NGROK_API_URL or http://127.0.0.1:4040. */
  apiUrl?: string
  fetch?: typeof fetch
  now?: () => number
  /** Re-read a list older than this before trusting it (default 60 s). */
  maxAgeMs?: number
  /** Ask the agent at most this often (default 3 s). */
  minRefreshMs?: number
  /** Give up on the agent after this long (default 1.5 s). */
  timeoutMs?: number
}

export interface NgrokTunnels {
  /** True when `hostname` belongs to a tunnel live on this machine. */
  allowsHostname(hostname: string): Promise<boolean>
}

export function createNgrokTunnels(options: NgrokAccessOptions = {}): NgrokTunnels {
  const fetchImpl = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const maxAgeMs = options.maxAgeMs ?? 60_000
  const minRefreshMs = options.minRefreshMs ?? 3_000
  const timeoutMs = options.timeoutMs ?? 1_500
  const apiUrl = options.apiUrl ?? process.env.NGROK_API_URL ?? 'http://127.0.0.1:4040'
  const tunnelsUrl = new URL('/api/tunnels', apiUrl).toString()

  let live = new Set<string>()
  let readAt = Number.NEGATIVE_INFINITY
  let lastAttemptAt = Number.NEGATIVE_INFINITY
  let inFlight: Promise<void> | null = null

  async function read(): Promise<void> {
    lastAttemptAt = now()
    const hostnames = new Set<string>()
    try {
      const response = await fetchImpl(tunnelsUrl, { signal: AbortSignal.timeout(timeoutMs) })
      if (response.ok) {
        const body = (await response.json()) as { tunnels?: { public_url?: unknown }[] }
        for (const tunnel of body.tunnels ?? []) {
          if (typeof tunnel.public_url !== 'string') continue
          try {
            const url = new URL(tunnel.public_url)
            if (url.protocol === 'https:') hostnames.add(url.hostname.toLowerCase())
          } catch {
            // Not a URL; ignore it.
          }
        }
      }
    } catch {
      // ngrok is not running: no tunnel is live.
    }
    live = hostnames
    readAt = now()
  }

  return {
    async allowsHostname(raw) {
      const hostname = raw.toLowerCase()
      if (!NGROK_HOST_PATTERN.test(hostname)) return false

      const fresh = now() - readAt < maxAgeMs
      if (!(fresh && live.has(hostname)) && now() - lastAttemptAt >= minRefreshMs) {
        inFlight ??= read().finally(() => {
          inFlight = null
        })
      }
      if (inFlight !== null) await inFlight
      return live.has(hostname)
    },
  }
}

/** Vite's default rule: no Host header, localhost, *.localhost or an IP address. */
function isLocalHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) ||
    hostname.startsWith('[')
  )
}

function hostnameOf(hostHeader: string): string | null {
  try {
    return new URL(`http://${hostHeader}`).hostname.toLowerCase()
  } catch {
    return null
  }
}

export function ngrokAccess(options: NgrokAccessOptions = {}): Plugin {
  const tunnels = createNgrokTunnels(options)

  async function allowsHostHeader(hostHeader: string | undefined): Promise<boolean> {
    if (hostHeader === undefined) return true
    const hostname = hostnameOf(hostHeader)
    if (hostname === null) return false
    return isLocalHost(hostname) || (await tunnels.allowsHostname(hostname))
  }

  async function allowsOrigin(origin: string): Promise<boolean> {
    if (LOCAL_ORIGIN_PATTERN.test(origin)) return true
    try {
      const url = new URL(origin)
      return url.protocol === 'https:' && url.origin === origin && (await tunnels.allowsHostname(url.hostname))
    } catch {
      return false
    }
  }

  // Replaces Vite's host check, which only takes a fixed list. It runs before
  // Vite's transforms, static files and the /api proxy.
  function hostGuard(request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void) {
    allowsHostHeader(request.headers.host).then(
      (allowed) => {
        if (allowed) {
          next()
          return
        }
        response.writeHead(403, { 'Content-Type': 'text/plain' })
        response.end(
          `Blocked request. This host (${JSON.stringify(hostnameOf(request.headers.host ?? '') ?? '')}) is not allowed. ` +
            'Open the app on localhost or through the ngrok tunnel running on this machine.',
        )
      },
      (error: unknown) => next(error),
    )
  }

  return {
    name: 'simbiz:ngrok-access',
    config() {
      const cors: CorsOptions = {
        origin(origin, viteCallback) {
          // The cors package takes `null` for "no error"; Vite's type says Error.
          const callback = viteCallback as unknown as (error: null, allow: boolean) => void
          if (origin === undefined) {
            callback(null, false)
            return
          }
          allowsOrigin(origin).then(
            (allowed) => callback(null, allowed),
            () => callback(null, false),
          )
        },
      }
      // `allowedHosts: true` turns off Vite's fixed-list check; hostGuard
      // below does it instead. The HMR WebSocket keeps Vite's token check.
      return {
        server: { allowedHosts: true, cors },
        preview: { allowedHosts: true, cors },
      }
    },
    configureServer(server) {
      server.middlewares.use(hostGuard)
    },
    configurePreviewServer(server) {
      server.middlewares.use(hostGuard)
    },
  }
}
