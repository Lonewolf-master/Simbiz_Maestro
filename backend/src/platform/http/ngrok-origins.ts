/**
 * Allows the ngrok tunnels that are live on this machine (DEC-0038).
 *
 * A free ngrok URL changes every time ngrok restarts. Instead of listing it in
 * CORS_ALLOWED_ORIGINS, the API asks the local ngrok agents which tunnels
 * they are serving (`GET {agent}/api/tunnels`) and allows exactly those
 * origins. Every ngrok started separately runs its own agent on the next free
 * port from 4040, so several agents are read (by default 4040–4044), and the
 * tunnels of the web app and of the admin portal are both allowed. Other
 * ngrok sites are refused. The agent is asked only when an ngrok origin is not known yet
 * or the list is older than `maxAgeMs`, and at most once every
 * `minRefreshMs`, so an unknown origin cannot make the API flood the agent.
 */

/** Host names ngrok gives to tunnels. */
export const NGROK_HOST_PATTERN = /\.ngrok(-free)?\.(app|dev|io)$/i

export interface NgrokOriginsOptions {
  /** Base URLs of the ngrok agent APIs, for example http://127.0.0.1:4040. */
  apiUrls: string[]
  fetch?: typeof fetch
  now?: () => number
  /** Re-read a list older than this before trusting it (default 60 s). */
  maxAgeMs?: number
  /** Ask the agent at most this often (default 3 s). */
  minRefreshMs?: number
  /** Give up on the agent after this long (default 1.5 s). */
  timeoutMs?: number
  /** Called when no agent can be read; for logging. */
  onError?: (error: unknown) => void
}

export interface NgrokOrigins {
  /** True when `origin` is the public URL of a tunnel live on this machine. */
  allows(origin: string): Promise<boolean>
}

interface AgentTunnel {
  public_url?: unknown
}

function isNgrokOrigin(origin: string): boolean {
  try {
    const url = new URL(origin)
    return url.protocol === 'https:' && url.origin === origin && NGROK_HOST_PATTERN.test(url.hostname)
  } catch {
    return false
  }
}

export function createNgrokOrigins(options: NgrokOriginsOptions): NgrokOrigins {
  const fetchImpl = options.fetch ?? fetch
  const now = options.now ?? Date.now
  const maxAgeMs = options.maxAgeMs ?? 60_000
  const minRefreshMs = options.minRefreshMs ?? 3_000
  const timeoutMs = options.timeoutMs ?? 1_500
  const tunnelsUrls = options.apiUrls.map((url) => new URL('/api/tunnels', url).toString())

  let live = new Set<string>()
  let readAt = Number.NEGATIVE_INFINITY
  let lastAttemptAt = Number.NEGATIVE_INFINITY
  let inFlight: Promise<void> | null = null

  /** Origins one agent reports; throws when the agent cannot be read. */
  async function readAgent(tunnelsUrl: string): Promise<string[]> {
    const response = await fetchImpl(tunnelsUrl, { signal: AbortSignal.timeout(timeoutMs) })
    if (!response.ok) throw new Error(`ngrok agent answered ${response.status}`)
    const body = (await response.json()) as { tunnels?: AgentTunnel[] }
    const origins: string[] = []
    for (const tunnel of Array.isArray(body.tunnels) ? body.tunnels : []) {
      if (typeof tunnel.public_url !== 'string') continue
      try {
        origins.push(new URL(tunnel.public_url).origin)
      } catch {
        // Not a URL; ignore it.
      }
    }
    return origins
  }

  async function read(): Promise<void> {
    lastAttemptAt = now()
    const results = await Promise.allSettled(tunnelsUrls.map(readAgent))
    const origins = new Set<string>()
    for (const result of results) {
      if (result.status === 'fulfilled') for (const origin of result.value) origins.add(origin)
    }
    live = origins
    readAt = now()
    // Unused agent ports are normal; report only when no agent answered.
    const failure = results.find((result) => result.status === 'rejected')
    if (results.every((result) => result.status === 'rejected') && failure !== undefined) options.onError?.(failure.reason)
  }

  function refresh(): Promise<void> {
    if (inFlight === null) {
      inFlight = read().finally(() => {
        inFlight = null
      })
    }
    return inFlight
  }

  return {
    async allows(origin) {
      if (!isNgrokOrigin(origin)) return false

      const fresh = now() - readAt < maxAgeMs
      if (!(fresh && live.has(origin)) && now() - lastAttemptAt >= minRefreshMs) {
        await refresh()
      } else if (inFlight !== null) {
        await inFlight
      }
      return live.has(origin)
    },
  }
}
