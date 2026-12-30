/**
 * API client foundation. By default all backend calls go through the
 * same-origin `/api/v1` prefix (Vite proxies it to the local API server in
 * development), which also works when the web app is served through an ngrok
 * tunnel. Set VITE_API_ORIGIN (for example https://abc.ngrok-free.app) to call
 * an API published on its own origin; the API must allow the web app's origin
 * in CORS_ALLOWED_ORIGINS.
 *
 * Auth model: short-lived Bearer access JWT kept in memory only; the rotating
 * refresh token lives in localStorage (`lgp_refresh`) so sessions survive
 * reloads. On a 401 the client performs a single refresh + retry; if refresh
 * fails the session is cleared and listeners are notified (the auth provider
 * flips to anonymous and guards redirect to sign-in).
 *
 * SECURITY NOTE (accepted for pilot): storing the refresh token in
 * localStorage exposes it to XSS. This is an explicit pilot tradeoff — the
 * documented migration path is httpOnly Secure cookies with CSRF protection
 * once the deployment topology supports it (see docs/03-interfaces/api.md).
 */

/** `''` (same origin) or an absolute origin without a trailing slash. */
export const API_ORIGIN = normalizeApiOrigin(import.meta.env.VITE_API_ORIGIN)
export const API_BASE = `${API_ORIGIN}/api/v1`

function normalizeApiOrigin(raw: string | undefined): string {
  const value = raw?.trim() ?? ''
  if (value === '') return ''
  try {
    return new URL(value).origin
  } catch {
    console.warn(`VITE_API_ORIGIN "${value}" is not a URL; using the same-origin API.`)
    return ''
  }
}

/**
 * ngrok's free tunnels answer browser requests with a warning page until the
 * visitor clicks through. This header skips it for API calls, which cannot
 * click through (and, cross-origin, do not carry ngrok's cookie).
 */
const TUNNEL_HEADERS: Record<string, string> = /\.ngrok(-free)?\.(app|dev|io)$/i.test(
  new URL(API_BASE, window.location.href).hostname,
)
  ? { 'ngrok-skip-browser-warning': 'true' }
  : {}

/**
 * The device's time zone, so account emails come bright by day and dark by
 * night where the person is (DEC-0057).
 */
function timeZoneHeader(): Record<string, string> {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof zone === 'string' && zone !== '' ? { 'X-Time-Zone': zone } : {}
  } catch {
    return {}
  }
}

const CLIENT_HEADERS: Record<string, string> = { ...TUNNEL_HEADERS, ...timeZoneHeader() }
const REFRESH_TOKEN_KEY = 'lgp_refresh'

/** Backend error envelope: { error: { code, message, requestId? } } */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null
  readonly requestId: string | null

  constructor(status: number, code: string | null, message: string, requestId: string | null, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
  }
}

export interface TokenPair {
  access_token: string
  refresh_token: string
  token_type: 'Bearer'
  expires_in: number
}

/* ---------- Token store ---------- */

let accessToken: string | null = null

export function getAccessToken(): string | null {
  return accessToken
}

export function storeTokens(pair: TokenPair): void {
  accessToken = pair.access_token
  window.localStorage.setItem(REFRESH_TOKEN_KEY, pair.refresh_token)
}

export function clearTokens(): void {
  accessToken = null
  window.localStorage.removeItem(REFRESH_TOKEN_KEY)
}

export function getStoredRefreshToken(): string | null {
  return window.localStorage.getItem(REFRESH_TOKEN_KEY)
}

/* ---------- Session-expired notification ---------- */

type SessionExpiredListener = () => void
const sessionExpiredListeners = new Set<SessionExpiredListener>()

/** AuthProvider subscribes so a dead session flips UI state to anonymous. */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener)
  return () => sessionExpiredListeners.delete(listener)
}

function notifySessionExpired(): void {
  clearTokens()
  for (const listener of sessionExpiredListeners) listener()
}

/* ---------- Low-level fetch ---------- */

interface ErrorEnvelope {
  error?: { code?: string; message?: string; requestId?: string; request_id?: string }
}

/** Said when the server, a proxy or a tunnel answers without our error envelope. */
const UNREACHABLE_MESSAGE = 'The SiMBBiZ server can’t be reached right now. Please try again in a moment.'

function fallbackMessage(status: number): string {
  return status === 502 || status === 503 || status === 504 ? UNREACHABLE_MESSAGE : `Request failed (${status})`
}

/** fetch() itself failed (offline, connection refused or reset): no HTTP answer at all. */
export function networkError(cause: unknown): ApiError {
  return new ApiError(0, 'NETWORK_ERROR', 'Couldn’t reach SiMBBiZ. Check your connection and try again.', null, { cause })
}

/** fetch() that turns a failed connection into an ApiError; aborts pass through unchanged. */
async function fetchOrThrow(input: string, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(input, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw networkError(error)
  }
}

async function parseError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ErrorEnvelope | null
  const err = body?.error
  return new ApiError(
    response.status,
    typeof err?.code === 'string' ? err.code : null,
    typeof err?.message === 'string' ? err.message : fallbackMessage(response.status),
    typeof err?.requestId === 'string' ? err.requestId : typeof err?.request_id === 'string' ? err.request_id : null,
  )
}

/** Raw request used by the refresh flow itself (never triggers refresh). */
async function rawRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetchOrThrow(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...CLIENT_HEADERS, ...init?.headers },
  })
  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

let refreshInFlight: Promise<boolean> | null = null

/**
 * Rotates the refresh token. Single-flight: concurrent 401s share one call.
 * Returns false when no usable refresh token exists or the server rejected it.
 */
export function refreshSession(): Promise<boolean> {
  const refreshToken = getStoredRefreshToken()
  if (refreshToken === null || refreshToken === '') return Promise.resolve(false)
  if (refreshInFlight === null) {
    refreshInFlight = rawRequest<TokenPair>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    })
      .then((pair) => {
        storeTokens(pair)
        return true
      })
      .catch(() => {
        notifySessionExpired()
        return false
      })
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  /** JSON-serializable body. */
  body?: unknown
  /** Set false for public/auth endpoints that must not trigger refresh. */
  auth?: boolean
}

/**
 * Typed fetch wrapper. Attaches `Authorization: Bearer <access>` and JSON
 * bodies, parses the `{error:{code,message}}` envelope into ApiError, and on
 * 401 performs one refresh + retry before giving up.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { body, auth = true, headers, ...rest } = options
  const doFetch = (): Promise<Response> =>
    fetchOrThrow(`${API_BASE}${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...CLIENT_HEADERS,
        ...(accessToken !== null && auth ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })

  let response = await doFetch()

  if (response.status === 401 && auth && !path.startsWith('/auth/')) {
    const refreshed = await refreshSession()
    if (refreshed) {
      response = await doFetch()
    }
    if (response.status === 401) {
      notifySessionExpired()
      throw await parseError(response)
    }
  }

  if (!response.ok) throw await parseError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/* ---------- Convenience verbs ---------- */

export function apiGet<T>(path: string, options: Omit<ApiFetchOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: 'GET' })
}

export function apiPost<T>(path: string, body?: unknown, options: Omit<ApiFetchOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: 'POST', body })
}

export function apiPatch<T>(path: string, body?: unknown, options: Omit<ApiFetchOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: 'PATCH', body })
}

export function apiPut<T>(path: string, body?: unknown, options: Omit<ApiFetchOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: 'PUT', body })
}

export function apiDelete<T>(path: string, options: Omit<ApiFetchOptions, 'method' | 'body'> = {}): Promise<T> {
  return apiFetch<T>(path, { ...options, method: 'DELETE' })
}

/** Builds a query string, skipping undefined/null/empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text === '' ? '' : `?${text}`
}
