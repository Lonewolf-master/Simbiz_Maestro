import { readFileSync } from 'node:fs'

/**
 * Google sign-in through Firebase Authentication (DEC-0043).
 *
 * The browser signs in with Google through Firebase and sends the Firebase ID
 * token once. The server verifies it with the Firebase Admin SDK (signature,
 * audience, issuer, expiry, and revocation) and then applies its own rules:
 * the token must come from the Google provider, carry a verified email, and
 * prove a sign-in from the last few minutes. Only then is a SiMBBiZ session
 * issued; the Firebase session is not kept.
 *
 * firebase-admin is loaded lazily, so nothing Firebase-related runs unless
 * Google sign-in is configured.
 */

export interface GoogleIdentity {
  /** Firebase user id (per Firebase project). */
  uid: string
  /** Google account id (`sub`), stable across Firebase projects. */
  googleSub: string
  email: string
  name: string | null
  /** When the person last signed in with Google. */
  authTime: Date
}

export type GoogleTokenFailure = 'invalid' | 'revoked' | 'wrong_provider' | 'unverified_email' | 'stale' | 'unavailable'

export class GoogleTokenError extends Error {
  override readonly name = 'GoogleTokenError'
  readonly reason: GoogleTokenFailure
  /** Firebase's error code (for example `auth/id-token-expired`), for the server log only. */
  readonly detail: string | undefined
  constructor(reason: GoogleTokenFailure, detail?: string) {
    super(`Google token rejected: ${reason}`)
    this.reason = reason
    this.detail = detail
  }
}

export interface GoogleTokenVerifier {
  verify(idToken: string): Promise<GoogleIdentity>
}

/** A Google sign-in older than this must be repeated before it opens a session. */
export const MAX_GOOGLE_AUTH_AGE_SECONDS = 5 * 60
const MAX_TOKEN_LENGTH = 4096

/**
 * Applies SiMBBiZ's rules to claims the Admin SDK has already verified.
 * Exported for tests; never call it with unverified claims.
 */
export function checkGoogleClaims(claims: Record<string, unknown>, nowMs: number = Date.now()): GoogleIdentity {
  const firebase = claims.firebase as { sign_in_provider?: unknown; identities?: Record<string, unknown> } | undefined
  if (firebase?.sign_in_provider !== 'google.com') throw new GoogleTokenError('wrong_provider')
  const googleIds = firebase.identities?.['google.com']
  const googleSub = Array.isArray(googleIds) ? googleIds[0] : undefined
  if (typeof googleSub !== 'string' || !/^[0-9A-Za-z_-]{1,255}$/.test(googleSub)) throw new GoogleTokenError('invalid')
  const uid = claims.uid ?? claims.sub
  if (typeof uid !== 'string' || uid === '') throw new GoogleTokenError('invalid')

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : ''
  if (email === '' || email.length > 320 || !email.includes('@')) throw new GoogleTokenError('unverified_email')
  if (claims.email_verified !== true) throw new GoogleTokenError('unverified_email')

  const authTime = Number(claims.auth_time)
  if (!Number.isFinite(authTime)) throw new GoogleTokenError('invalid')
  const ageSeconds = nowMs / 1000 - authTime
  // A small allowance for clock skew in the future direction.
  if (ageSeconds > MAX_GOOGLE_AUTH_AGE_SECONDS || ageSeconds < -60) throw new GoogleTokenError('stale')

  const rawName = typeof claims.name === 'string' ? claims.name.replace(/\s+/g, ' ').trim() : ''
  return { uid, googleSub, email, name: rawName === '' ? null : rawName.slice(0, 120), authTime: new Date(authTime * 1000) }
}

interface ServiceAccount {
  project_id: string
  client_email: string
  private_key: string
}

function checkedServiceAccount(value: unknown, source: string): ServiceAccount {
  if (typeof value !== 'object' || value === null) {
    throw new Error(`${source} must contain a Firebase service-account key.`)
  }
  const parsed = value as Record<string, unknown>
  if (parsed.type !== 'service_account'
    || typeof parsed.project_id !== 'string'
    || typeof parsed.client_email !== 'string'
    || typeof parsed.private_key !== 'string') {
    throw new Error(`${source} must be a Firebase service-account key (type "service_account").`)
  }
  return { project_id: parsed.project_id, client_email: parsed.client_email, private_key: parsed.private_key }
}

/** Reads and sanity-checks the service-account file without echoing any of it. */
export function readServiceAccount(path: string): ServiceAccount {
  let parsed: Record<string, unknown>
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_PATH does not point to a readable JSON file.')
  }
  return checkedServiceAccount(parsed, 'FIREBASE_SERVICE_ACCOUNT_PATH')
}

/** Parses a service-account key stored in a secret environment variable. */
export function parseServiceAccountJson(raw: string): ServiceAccount {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON.')
  }
  return checkedServiceAccount(parsed, 'FIREBASE_SERVICE_ACCOUNT_JSON')
}

const APP_NAME = 'simbiz-identity'

function createFirebaseGoogleVerifierForAccount(account: ServiceAccount): GoogleTokenVerifier & { projectId: string } {
  let authPromise: Promise<{ verifyIdToken(token: string, checkRevoked?: boolean): Promise<Record<string, unknown>> }> | null = null

  function auth() {
    authPromise ??= (async () => {
      const { cert, getApp, getApps, initializeApp } = await import('firebase-admin/app')
      const { getAuth } = await import('firebase-admin/auth')
      const app = getApps().some((existing) => existing.name === APP_NAME)
        ? getApp(APP_NAME)
        : initializeApp({
          credential: cert({ projectId: account.project_id, clientEmail: account.client_email, privateKey: account.private_key }),
          projectId: account.project_id,
        }, APP_NAME)
      return getAuth(app) as unknown as { verifyIdToken(token: string, checkRevoked?: boolean): Promise<Record<string, unknown>> }
    })()
    authPromise.catch(() => { authPromise = null })
    return authPromise
  }

  return {
    projectId: account.project_id,
    async verify(idToken) {
      if (typeof idToken !== 'string' || idToken.length < 20 || idToken.length > MAX_TOKEN_LENGTH) throw new GoogleTokenError('invalid')
      let claims: Record<string, unknown>
      try {
        claims = await (await auth()).verifyIdToken(idToken, true)
      } catch (error) {
        const raw = (error as { code?: unknown }).code
        const code = typeof raw === 'string' ? raw.slice(0, 80) : error instanceof Error ? error.name : 'unknown'
        if (code === 'auth/id-token-revoked' || code === 'auth/user-disabled') throw new GoogleTokenError('revoked', code)
        // Firebase's own faults are an outage, not a bad token.
        if (code === 'auth/internal-error' || code === 'auth/quota-exceeded') throw new GoogleTokenError('unavailable', code)
        if (code.startsWith('auth/')) throw new GoogleTokenError('invalid', code)
        // Network or SDK trouble: not the person's fault.
        throw new GoogleTokenError('unavailable', code)
      }
      return checkGoogleClaims(claims)
    },
  }
}

export function createFirebaseGoogleVerifier(serviceAccountPath: string): GoogleTokenVerifier & { projectId: string } {
  // Read at start-up so a bad path fails fast; the SDK itself loads on first use.
  return createFirebaseGoogleVerifierForAccount(readServiceAccount(serviceAccountPath))
}

export function createFirebaseGoogleVerifierFromJson(raw: string): GoogleTokenVerifier & { projectId: string } {
  return createFirebaseGoogleVerifierForAccount(parseServiceAccountJson(raw))
}
