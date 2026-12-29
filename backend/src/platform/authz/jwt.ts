import { SignJWT, jwtVerify } from 'jose'
import type { AppConfig } from '../config/config.ts'

/**
 * Access tokens are HS256 JWTs signed with `JWT_SECRET`. The payload carries a
 * claims snapshot (`sub`, `roles`, `permissions`) for cheap stateless checks;
 * `requireAuth`/`requirePermission` still re-resolve status and permissions
 * from the database per request so revocations and deny-grants take effect
 * immediately (see authz.ts). Short TTL (~15 min) bounds snapshot staleness.
 */
export const ACCESS_TOKEN_ISSUER = 'simbiz-api'
export const ACCESS_TOKEN_AUDIENCE = 'simbiz-api'
/**
 * Admin portal tokens carry their own audience, so a token issued to the web
 * app is refused on /admin routes and an admin token is refused elsewhere.
 * Admin tokens are only issued after the authenticator-app check.
 */
export const ADMIN_TOKEN_AUDIENCE = 'simbiz-admin'
/** Short-lived ticket between the password step and the authenticator step. */
export const MFA_TICKET_AUDIENCE = 'simbiz-admin-mfa'
export type TokenAudience = typeof ACCESS_TOKEN_AUDIENCE | typeof ADMIN_TOKEN_AUDIENCE

// Clearly-labeled development fallback so `npm run dev` works without extra
// setup. Never used when NODE_ENV=production (resolveJwtSecret throws instead).
const DEVELOPMENT_ONLY_JWT_SECRET = 'dev-only-insecure-jwt-secret-do-not-use-in-production'

export interface AccessTokenClaims {
  userId: string
  roles: string[]
  permissions: string[]
  /** users.auth_epoch at issuance; mismatch means the token is stale. */
  epoch: number
}

export function resolveJwtSecret(config: AppConfig): string {
  if (config.jwtSecret !== undefined && config.jwtSecret !== '') {
    return config.jwtSecret
  }
  if (config.nodeEnv === 'production') {
    throw new Error('JWT_SECRET is required when NODE_ENV=production.')
  }
  return DEVELOPMENT_ONLY_JWT_SECRET
}

function secretKey(secret: string): Uint8Array {
  return new TextEncoder().encode(secret)
}

export async function signAccessToken(
  secret: string,
  claims: AccessTokenClaims,
  ttlSeconds: number,
  audience: TokenAudience = ACCESS_TOKEN_AUDIENCE,
): Promise<string> {
  return new SignJWT({
    roles: claims.roles,
    permissions: claims.permissions,
    epoch: claims.epoch,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(ACCESS_TOKEN_ISSUER)
    .setAudience(audience)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secretKey(secret))
}

export async function verifyAccessToken(
  secret: string,
  token: string,
  audience: TokenAudience = ACCESS_TOKEN_AUDIENCE,
): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      issuer: ACCESS_TOKEN_ISSUER,
      audience,
      algorithms: ['HS256'],
    })
    if (typeof payload.sub !== 'string' || payload.sub === '') return null
    const roles = Array.isArray(payload.roles)
      ? payload.roles.filter((role): role is string => typeof role === 'string')
      : []
    const permissions = Array.isArray(payload.permissions)
      ? payload.permissions.filter((permission): permission is string => typeof permission === 'string')
      : []
    const epoch = typeof payload.epoch === 'number' && Number.isInteger(payload.epoch)
      ? payload.epoch
      : 0
    return { userId: payload.sub, roles, permissions, epoch }
  } catch {
    return null
  }
}

export type MfaTicketPurpose = 'verify' | 'enroll'

export interface MfaTicketClaims {
  userId: string
  epoch: number
  purpose: MfaTicketPurpose
}

/** Issued after a correct staff password; only exchangeable on /admin/auth/mfa/*. */
export async function signMfaTicket(secret: string, claims: MfaTicketClaims, ttlSeconds = 300): Promise<string> {
  return new SignJWT({ epoch: claims.epoch, purpose: claims.purpose })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(ACCESS_TOKEN_ISSUER)
    .setAudience(MFA_TICKET_AUDIENCE)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secretKey(secret))
}

export async function verifyMfaTicket(secret: string, token: string): Promise<MfaTicketClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      issuer: ACCESS_TOKEN_ISSUER,
      audience: MFA_TICKET_AUDIENCE,
      algorithms: ['HS256'],
    })
    if (typeof payload.sub !== 'string' || payload.sub === '') return null
    if (payload.purpose !== 'verify' && payload.purpose !== 'enroll') return null
    const epoch = typeof payload.epoch === 'number' && Number.isInteger(payload.epoch) ? payload.epoch : -1
    return { userId: payload.sub, epoch, purpose: payload.purpose }
  } catch {
    return null
  }
}
