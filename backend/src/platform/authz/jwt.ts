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
): Promise<string> {
  return new SignJWT({
    roles: claims.roles,
    permissions: claims.permissions,
    epoch: claims.epoch,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(ACCESS_TOKEN_ISSUER)
    .setAudience(ACCESS_TOKEN_AUDIENCE)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(secretKey(secret))
}

export async function verifyAccessToken(
  secret: string,
  token: string,
): Promise<AccessTokenClaims | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(secret), {
      issuer: ACCESS_TOKEN_ISSUER,
      audience: ACCESS_TOKEN_AUDIENCE,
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
