/**
 * Admin portal API client.
 *
 * Security model (DEC-0040):
 * - The access token (admin audience, 10 minutes) is kept in memory only.
 * - The refresh token is an HttpOnly, SameSite=Strict cookie scoped to
 *   /api/v1/admin/auth; scripts never see it. Refresh and logout also send the
 *   `x-simbiz-admin` header, which a cross-site form cannot add.
 * - The portal talks to the API on its own origin only (Vite proxy in
 *   development, a reverse proxy in production); no cross-origin calls.
 * - Refresh is single-flight in the tab and serialised across tabs with the
 *   Web Locks API, so two tabs never present the same rotated token (which the
 *   server would treat as theft and end the session).
 * - Tokens are refreshed only when a request needs one, never on a timer, so
 *   an idle portal is not kept alive in the background.
 */

export const API_BASE = '/api/v1'
/**
 * ngrok's free tunnels can answer a request with a warning page instead of
 * the API; this header skips it when the portal is opened through a tunnel.
 */
const TUNNEL_HEADERS: Record<string, string> = /\.ngrok(-free)?\.(app|dev|io)$/i.test(window.location.hostname)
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

/** Marks portal requests (emails then link to the portal) and carries the time zone. */
const CLIENT_HEADER = { 'x-simbiz-admin': '1', ...TUNNEL_HEADERS, ...timeZoneHeader() }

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

export interface StaffUser {
  id: string
  email: string
  display_name: string
  locale: string
  roles: string[]
  permissions: string[]
  mfa: { enabled: boolean; recovery_codes_left: number }
  last_login_at: string | null
}

export interface SessionGrant {
  access_token: string
  token_type: 'Bearer'
  expires_in: number
  session_expires_at: string
  idle_timeout_seconds: number
  user: StaffUser
  recovery_codes?: string[]
}

let accessToken: string | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

export function hasAccessToken(): boolean {
  return accessToken !== null
}

/* ---------- Session events (shared with the session provider) ---------- */

type Listener = (reason: SessionEndReason) => void
export type SessionEndReason = 'expired' | 'idle' | 'signed_out' | 'password_changed'
const listeners = new Set<Listener>()
let refreshListener: ((grant: SessionGrant) => void) | null = null

export function onSessionEnded(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The session provider keeps the signed-in user in step with each refresh. */
export function onSessionRefreshed(listener: ((grant: SessionGrant) => void) | null): void {
  refreshListener = listener
}

export function endSession(reason: SessionEndReason): void {
  accessToken = null
  for (const listener of listeners) listener(reason)
}

/* ---------- Fetch ---------- */

interface ErrorEnvelope {
  error?: { code?: string; message?: string; requestId?: string; request_id?: string }
}

async function parseError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as ErrorEnvelope | null
  const error = body?.error
  return new ApiError(
    response.status,
    typeof error?.code === 'string' ? error.code : null,
    typeof error?.message === 'string'
      ? error.message
      // A proxy or tunnel answered for an API that is down.
      : [502, 503, 504].includes(response.status)
        ? 'The SiMBBiZ server can’t be reached right now. Please try again in a moment.'
        : `Request failed (${response.status}).`,
    typeof error?.requestId === 'string' ? error.requestId : typeof error?.request_id === 'string' ? error.request_id : null,
  )
}

async function send(path: string, init: RequestInit & { json?: unknown } = {}): Promise<Response> {
  const { json, headers, ...rest } = init
  return fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...rest,
    headers: {
      ...CLIENT_HEADER,
      ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken !== null ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: json !== undefined ? JSON.stringify(json) : (rest.body ?? null),
  })
}

let refreshInFlight: Promise<SessionGrant | null> | null = null

async function doRefresh(): Promise<SessionGrant | null> {
  const response = await fetch(`${API_BASE}/admin/auth/refresh`, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: CLIENT_HEADER,
  })
  if (!response.ok) return null
  const grant = (await response.json()) as SessionGrant
  accessToken = grant.access_token
  refreshListener?.(grant)
  return grant
}

/**
 * Exchanges the refresh cookie for a new access token. Returns null when there
 * is no session (or it ended); never throws for an ended session.
 */
export function refreshSession(): Promise<SessionGrant | null> {
  if (refreshInFlight === null) {
    const run = typeof navigator !== 'undefined' && 'locks' in navigator
      ? navigator.locks.request('simbiz-admin-refresh', () => doRefresh())
      : doRefresh()
    refreshInFlight = run
      .catch(() => null)
      .finally(() => {
        refreshInFlight = null
      })
  }
  return refreshInFlight
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  /** Public endpoints (sign-in steps, recovery) never attempt a refresh. */
  auth?: boolean
  signal?: AbortSignal
  headers?: Record<string, string>
}

async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, auth = true, signal, headers } = options
  const init: RequestInit & { json?: unknown } = { method, json: body, ...(signal !== undefined ? { signal } : {}), ...(headers !== undefined ? { headers } : {}) }
  if (auth && accessToken === null) await refreshSession()
  let response = await send(path, init)
  if (response.status === 401 && auth) {
    const grant = await refreshSession()
    if (grant === null) {
      endSession('expired')
      throw await parseError(response)
    }
    response = await send(path, init)
    if (response.status === 401) {
      endSession('expired')
      throw await parseError(response)
    }
  }
  if (!response.ok) throw await parseError(response)
  return response
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await request(path, options)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Downloads a file from an authenticated endpoint without exposing the token in a URL. */
export async function download(path: string, fallbackName: string): Promise<void> {
  const response = await request(path)
  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const match = /filename="([^"]+)"/.exec(disposition)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = match?.[1] ?? fallbackName
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Ends the server session (cookie and token family). */
export async function logout(): Promise<void> {
  try {
    await fetch(`${API_BASE}/admin/auth/logout`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: CLIENT_HEADER,
    })
  } finally {
    accessToken = null
  }
}

/** Builds a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const text = search.toString()
  return text === '' ? '' : `?${text}`
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof TypeError) return 'The server cannot be reached. Check your connection and try again.'
  return 'Something went wrong. Try again.'
}
