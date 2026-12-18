/**
 * API client foundation. All backend calls go through the same-origin
 * `/api/v1` prefix (Vite proxies it to the local API server in development).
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

export const API_BASE = '/api/v1'
const REFRESH_TOKEN_KEY = 'lgp_refresh'

/** Backend error envelope: { error: { code, message, requestId? } } */
export class ApiError extends Error {
  readonly status: number
  readonly code: string | null
  readonly requestId: string | null

  constructor(status: number, code: string | null, message: string, requestId: string | null) {
    super(message)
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

async function parseError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ErrorEnvelope | null
  const err = body?.error
  return new ApiError(
    response.status,
    typeof err?.code === 'string' ? err.code : null,
    typeof err?.message === 'string' ? err.message : `Request failed (${response.status})`,
    typeof err?.requestId === 'string' ? err.requestId : typeof err?.request_id === 'string' ? err.request_id : null,
  )
}

/** Raw request used by the refresh flow itself (never triggers refresh). */
async function rawRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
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
    fetch(`${API_BASE}${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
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
