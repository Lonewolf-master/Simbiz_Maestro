import type { IncomingMessage, ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { CorsOptions, Plugin } from 'vite'

/**
 * Lets the ngrok tunnels live on this machine reach the dev and preview
 * servers of the web app (`frontend/`) and the admin portal (`admin/`)
 * (DEC-0038), the same way the API does with CORS_ALLOW_NGROK.
 *
 * A free ngrok URL changes every time ngrok restarts. Instead of listing it in
 * `server.allowedHosts`, this plugin asks the local ngrok agents which tunnels
 * they are serving (`GET /api/tunnels`) and accepts those host names, plus
 * what Vite accepts by default (localhost, *.localhost and IP addresses).
 * Other ngrok sites and unknown hosts get 403, as with Vite's own check. The
 * same tunnels, and localhost, are the origins allowed by CORS.
 *
 * Each server accepts only the tunnels that forward to its own port, so with
 * `ngrok http 5173` and `ngrok http 5174` running together, the web app answers
 * only on the first tunnel's URL and the admin portal only on the second's.
 *
 * Every `ngrok` started separately runs its own agent API, on the next free
 * port from 4040 (4040, 4041, …). All of 4040–4044 are read, or the
 * comma-separated list in NGROK_API_URL.
 *
 * The agents are asked only for an unknown ngrok host or a list older than
 * `maxAgeMs`, and at most once every `minRefreshMs`.
 */

/** Host names ngrok gives to tunnels. */
const NGROK_HOST_PATTERN = /\.ngrok(-free)?\.(app|dev|io)$/i
/** Vite's default CORS origins: localhost, 127.0.0.1 and [::1] on any port. */
const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(?:(?:[^:]+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/
/** Where ngrok puts the agent API of each ngrok started on this machine. */
const DEFAULT_AGENT_URLS = [4040, 4041, 4042, 4043, 4044].map((port) => `http://127.0.0.1:${port}`)

function agentUrlsFrom(raw: string | undefined): string[] {
  const listed = (raw ?? '').split(',').map((value) => value.trim()).filter((value) => value !== '')
  return listed.length > 0 ? listed : DEFAULT_AGENT_URLS
}

/** The local port a tunnel forwards to: "http://localhost:5174", "localhost:5174" or "5174". */
export function upstreamPort(addr: unknown): number | null {
  if (typeof addr === 'number') return Number.isInteger(addr) ? addr : null
  if (typeof addr !== 'string' || addr.trim() === '') return null
  const value = addr.trim()
  if (/^\d{1,5}$/.test(value)) return Number(value)
  try {
    const url = new URL(value.includes('://') ? value : `http://${value}`)
    if (url.port !== '') return Number(url.port)
    return url.protocol === 'https:' ? 443 : 80
  } catch {
    return null
  }
}

export interface NgrokAccessOptions {
  /** Base URLs of the ngrok agent APIs. Default: NGROK_API_URL (comma-separated) or ports 4040–4044. */
  apiUrls?: string[]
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
  /** True when `hostname` belongs to a tunnel live on this machine that forwards to `port`. */
  allowsHostname(hostname: string, port: number | null): Promise<boolean>
}

export function createNgrokTunnels(options: NgrokAccessOptions = {}): NgrokTunnels {
  const fetchImpl = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const maxAgeMs = options.maxAgeMs ?? 60_000
  const minRefreshMs = options.minRefreshMs ?? 3_000
  const timeoutMs = options.timeoutMs ?? 1_500
  const tunnelsUrls = (options.apiUrls ?? agentUrlsFrom(process.env.NGROK_API_URL)).map((url) => new URL('/api/tunnels', url).toString())

  /** Live tunnel host name → the local port it forwards to (null when unknown). */
  let live = new Map<string, number | null>()
  let readAt = Number.NEGATIVE_INFINITY
  let lastAttemptAt = Number.NEGATIVE_INFINITY
  let inFlight: Promise<void> | null = null

  async function readAgent(tunnelsUrl: string, into: Map<string, number | null>): Promise<void> {
    try {
      const response = await fetchImpl(tunnelsUrl, { signal: AbortSignal.timeout(timeoutMs) })
      if (!response.ok) return
      const body = (await response.json()) as { tunnels?: { public_url?: unknown; config?: { addr?: unknown } }[] }
      for (const tunnel of Array.isArray(body.tunnels) ? body.tunnels : []) {
        if (typeof tunnel.public_url !== 'string') continue
        try {
          const url = new URL(tunnel.public_url)
          if (url.protocol === 'https:') into.set(url.hostname.toLowerCase(), upstreamPort(tunnel.config?.addr))
        } catch {
          // Not a URL; ignore it.
        }
      }
    } catch {
      // No ngrok agent on this port: nothing to add.
    }
  }

  async function read(): Promise<void> {
    lastAttemptAt = now()
    const tunnels = new Map<string, number | null>()
    await Promise.all(tunnelsUrls.map((url) => readAgent(url, tunnels)))
    live = tunnels
    readAt = now()
  }

  return {
    async allowsHostname(raw, port) {
      const hostname = raw.toLowerCase()
      if (!NGROK_HOST_PATTERN.test(hostname)) return false

      const fresh = now() - readAt < maxAgeMs
      if (!(fresh && live.has(hostname)) && now() - lastAttemptAt >= minRefreshMs) {
        inFlight ??= read().finally(() => {
          inFlight = null
        })
      }
      if (inFlight !== null) await inFlight
      // A tunnel serves only the server it forwards to.
      return live.has(hostname) && port !== null && live.get(hostname) === port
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
  /** The port this dev or preview server listens on (set once it is known). */
  let ownPort: number | null = null

  function trackPort(configured: number | undefined, httpServer: { once(event: 'listening', listener: () => void): unknown; address(): AddressInfo | string | null } | null) {
    ownPort = configured ?? null
    httpServer?.once('listening', () => {
      const address = httpServer.address()
      if (address !== null && typeof address === 'object') ownPort = address.port
    })
  }

  async function allowsHostHeader(hostHeader: string | undefined, localPort: number | undefined): Promise<boolean> {
    if (hostHeader === undefined) return true
    const hostname = hostnameOf(hostHeader)
    if (hostname === null) return false
    return isLocalHost(hostname) || (await tunnels.allowsHostname(hostname, localPort ?? ownPort))
  }

  async function allowsOrigin(origin: string): Promise<boolean> {
    if (LOCAL_ORIGIN_PATTERN.test(origin)) return true
    try {
      const url = new URL(origin)
      return url.protocol === 'https:' && url.origin === origin && (await tunnels.allowsHostname(url.hostname, ownPort))
    } catch {
      return false
    }
  }

  // Replaces Vite's host check, which only takes a fixed list. It runs before
  // Vite's transforms, static files and the /api proxy.
  function hostGuard(request: IncomingMessage, response: ServerResponse, next: (error?: unknown) => void) {
    // The port the connection arrived on is the port ngrok forwards to.
    allowsHostHeader(request.headers.host, request.socket.localPort).then(
      (allowed) => {
        if (allowed) {
          next()
          return
        }
        response.writeHead(403, { 'Content-Type': 'text/plain' })
        response.end(
          `Blocked request. This host (${JSON.stringify(hostnameOf(request.headers.host ?? '') ?? '')}) is not allowed. ` +
            `Open the app on localhost, or through the ngrok tunnel on this machine that forwards to port ${request.socket.localPort ?? ownPort ?? '?'}.`,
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
      trackPort(server.config.server.port, server.httpServer)
      server.middlewares.use(hostGuard)
    },
    configurePreviewServer(server) {
      trackPort(server.config.preview.port, server.httpServer)
      server.middlewares.use(hostGuard)
    },
  }
}
