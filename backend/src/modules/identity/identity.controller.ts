import { randomUUID } from 'node:crypto'
import type { Request, RequestHandler, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { signAccessToken } from '../../platform/authz/jwt.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import {
  generateOpaqueToken,
  sha256Hex,
} from '../../platform/http/rate-limit.ts'
import type { IdentityRepository, UserRecord } from './identity.repository.ts'
import { keyedDigest } from '../../platform/security/codes.ts'
import type { AuthOutcome, SecurityRepository } from './security.repository.ts'
import {
  dummyPasswordHash,
  hashPassword,
  verifyPassword,
} from './passwords.ts'
import {
  authResponseView,
  meView,
  publicProfileView,
  sessionView,
  tokenPairView,
} from './identity.view.ts'
import {
  DISPLAY_NAME_MAX_LENGTH,
  isValidEmail,
  isValidPhone,
  normalizeLocale,
  optionalString,
  passwordPolicyError,
  type Locale,
} from './validators.ts'

const REFRESH_TOKEN_TTL_MS_FALLBACK = 30 * 24 * 60 * 60 * 1000
const ACCESS_TOKEN_TTL_FALLBACK_SECONDS = 15 * 60
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const CURRENCY_PATTERN = /^[A-Z]{3}$/

export interface IdentityControllerDeps {
  repository: IdentityRepository
  authz: AuthzService
  jwtSecret: string
  config: AppConfig
  /** Sign-in monitoring (auth_events) and temporary-suspension lifting. */
  security?: SecurityRepository
  /** Keys the identifier digest stored with failed sign-ins. */
  pepper?: string
  /** Email verification and the welcome email (DEC-0057). */
  verification?: {
    required(): boolean
    start(request: Request, response: Response, user: UserRecord, httpStatus?: 201 | 202): Promise<void>
    welcome(request: Request, user: UserRecord, kind: 'member' | 'staff'): Promise<void>
  }
  /** "Your password was changed" by email (and SMS when on); best effort. */
  onPasswordChanged?: (request: Request, userId: string, how: 'reset' | 'changed') => void
}

function requestMeta(request: Request) {
  return {
    userAgent: request.get('user-agent') ?? undefined,
    ip: request.ip ?? undefined,
  }
}

function isUniqueViolation(error: unknown, constraint: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === '23505' &&
    (error as { constraint?: string }).constraint === constraint
  )
}

export function createIdentityController(deps: IdentityControllerDeps) {
  const { repository, authz, jwtSecret, config, security, pepper, verification, onPasswordChanged } = deps

  async function recordSignIn(request: Request, outcome: AuthOutcome, userId: string | null, reason?: string, identifier?: string) {
    if (security === undefined) return
    await security.recordAuthEvent({
      userId,
      surface: 'web',
      method: 'password',
      outcome,
      ...(reason !== undefined ? { reason } : {}),
      ...(identifier !== undefined && pepper !== undefined
        ? { identifierHash: keyedDigest(pepper, 'identifier', identifier.trim().toLowerCase()) }
        : {}),
      ...requestMeta(request),
    })
  }
  const accessTokenTtlSeconds = config.accessTokenTtlSeconds ?? ACCESS_TOKEN_TTL_FALLBACK_SECONDS
  const refreshTokenTtlMs =
    (config.refreshTokenTtlSeconds ?? REFRESH_TOKEN_TTL_MS_FALLBACK / 1000) * 1000

  async function issueTokenPair(userId: string, authEpoch: number, request: Request) {
    const grants = await authz.resolveGrants(userId)
    const accessToken = await signAccessToken(
      jwtSecret,
      { userId, roles: grants.roles, permissions: grants.permissions, epoch: authEpoch },
      accessTokenTtlSeconds,
    )
    const refreshToken = generateOpaqueToken(32)
    await repository.createRefreshSession({
      userId,
      tokenHash: sha256Hex(refreshToken),
      familyId: randomUUID(),
      expiresAt: new Date(Date.now() + refreshTokenTtlMs),
      ...requestMeta(request),
    })
    return { accessToken, refreshToken }
  }

  async function respondWithSession(
    response: Response,
    userId: string,
    request: Request,
  ) {
    const user = await repository.findUserById(userId)
    if (user === null) {
      sendApiError(response, 401, 'UNAUTHORIZED', 'Account no longer exists.', request.requestId)
      return null
    }
    const profile = await repository.findProfile(userId)
    const tokens = await issueTokenPair(userId, user.auth_epoch, request)
    return {
      body: authResponseView(user, profile, tokenPairView(
        tokens.accessToken,
        tokens.refreshToken,
        accessTokenTtlSeconds,
      )),
      user,
      profile,
    }
  }

  async function currentFamilyId(request: Request, userId: string): Promise<string | null> {
    const token = request.get('x-session-token') ?? ''
    if (token === '') return null
    const session = await repository.findRefreshSessionByTokenHash(sha256Hex(token))
    return session !== null && session.user_id === userId ? session.family_id : null
  }

  return {
    /** Issues a web session for an already-authenticated user (used by Google sign-in). Not a route handler. */
    issueSession: respondWithSession,

    async register(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>

      if (!isValidEmail(body.email)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'A valid email address is required.', request.requestId)
        return
      }
      const passwordError = passwordPolicyError(body.password)
      if (passwordError !== null) {
        sendApiError(response, 400, 'VALIDATION_ERROR',
          passwordError === 'PASSWORD_TOO_SHORT'
            ? `Password must be at least 10 characters.`
            : passwordError === 'PASSWORD_TOO_LONG'
              ? 'Password is too long.'
              : 'Password must contain at least one letter and one number.',
          request.requestId)
        return
      }
      const displayName = optionalString(body.display_name ?? body.full_name, DISPLAY_NAME_MAX_LENGTH)
      if (displayName === null || displayName === undefined) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'A display name is required.', request.requestId)
        return
      }
      let phone: string | undefined
      if (body.phone !== undefined && body.phone !== null && body.phone !== '') {
        if (!isValidPhone(body.phone)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'Phone number format is invalid.', request.requestId)
          return
        }
        phone = String(body.phone).trim()
      }
      const locale = normalizeLocale(body.locale ?? body.preferred_language)
      if (locale === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Locale must be one of: en, fr.', request.requestId)
        return
      }

      const passwordHash = await hashPassword(body.password as string)
      // New email-and-password accounts confirm their email first (DEC-0057).
      const mustVerify = verification?.required() === true
      let userId: string
      try {
        userId = await repository.createAccount({
          email: String(body.email).trim(),
          ...(phone !== undefined ? { phone } : {}),
          displayName,
          locale: locale as Locale,
          passwordHash,
          requireEmailVerification: mustVerify,
        })
      } catch (error) {
        if (isUniqueViolation(error, 'users_email_unique')) {
          sendApiError(response, 409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.', request.requestId)
          return
        }
        if (isUniqueViolation(error, 'users_phone_unique')) {
          sendApiError(response, 409, 'PHONE_ALREADY_REGISTERED', 'An account with this phone number already exists.', request.requestId)
          return
        }
        throw error
      }

      await repository.insertAudit({
        actorUserId: userId,
        action: 'user.registered',
        targetType: 'user',
        targetId: userId,
        ...(mustVerify ? { metadata: { email_verification: 'required' } } : {}),
      })

      if (mustVerify && verification !== undefined) {
        const created = await repository.findUserById(userId)
        if (created !== null) {
          await verification.start(request, response, created, 202)
          return
        }
      }
      const result = await respondWithSession(response, userId, request)
      if (result === null) return
      response.status(201).json(result.body)
      if (verification !== undefined) void verification.welcome(request, result.user, 'member')
    },

    async login(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const identifier = optionalString(body.identifier ?? body.email, 320)
      const password = typeof body.password === 'string' ? body.password : ''

      if (identifier === null || identifier === undefined || password === '') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'identifier and password are required.', request.requestId)
        return
      }

      const invalidCredentials = () =>
        sendApiError(response, 401, 'INVALID_CREDENTIALS', 'Invalid credentials.', request.requestId)

      const found = await repository.findUserByIdentifier(identifier)
      if (found === null) {
        // Equalize timing against the unknown-account path.
        await verifyPassword(await dummyPasswordHash(), password)
        await recordSignIn(request, 'failure', null, 'unknown_account', identifier)
        invalidCredentials()
        return
      }

      const credential = await repository.findCredential(found.id)
      if (credential === null) {
        await recordSignIn(request, 'failure', found.id, 'no_credential', identifier)
        invalidCredentials()
        return
      }
      if (credential.locked_until !== null && credential.locked_until.getTime() > Date.now()) {
        await recordSignIn(request, 'locked', found.id, 'account_locked', identifier)
        sendApiError(response, 429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again later.', request.requestId)
        return
      }

      const passwordOk = await verifyPassword(credential.password_hash, password)
      if (!passwordOk) {
        await repository.recordFailedLogin(found.id)
        await recordSignIn(request, 'failure', found.id,
          found.status === 'pending_activation' ? 'pending_activation' : credential.password_hash === null ? 'no_password' : 'wrong_password',
          identifier)
        invalidCredentials()
        return
      }

      // A temporary suspension whose end has passed is lifted at sign-in.
      if (security !== undefined) await security.liftExpiredSuspension(found.id)
      const user = (await repository.findUserById(found.id)) ?? found
      if (user.status !== 'active') {
        await recordSignIn(request, 'blocked', user.id, `status_${user.status}`, identifier)
        sendApiError(response, 403, 'ACCOUNT_INACTIVE', 'This account is not active.', request.requestId)
        return
      }

      // Email not confirmed yet (DEC-0057): send a link and show the number.
      if (credential.email_verification_required && verification?.required() === true) {
        await repository.resetLoginFailures(user.id)
        await recordSignIn(request, 'blocked', user.id, 'email_unverified', identifier)
        await verification.start(request, response, user, 202)
        return
      }

      await repository.resetLoginFailures(user.id)
      await repository.updateLastLogin(user.id)
      await recordSignIn(request, 'success', user.id, undefined, identifier)
      await repository.insertAudit({
        actorUserId: user.id,
        action: 'auth.login',
        targetType: 'user',
        targetId: user.id,
        metadata: { method: 'password' },
      })

      const result = await respondWithSession(response, user.id, request)
      if (result !== null) response.status(200).json(result.body)
    },

    async refresh(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token : ''
      if (refreshToken === '') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'refresh_token is required.', request.requestId)
        return
      }

      const session = await repository.findRefreshSessionByTokenHash(sha256Hex(refreshToken))
      // Admin portal sessions renew only through /admin/auth/refresh.
      if (session === null || session.surface !== 'web') {
        sendApiError(response, 401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token.', request.requestId)
        return
      }

      if (session.revoked_at !== null) {
        // Reuse of a rotated/revoked token: assume compromise and revoke the
        // whole session family (refresh-token rotation with reuse detection).
        if (session.family_id !== null) {
          await repository.revokeSessionFamily(session.family_id)
        }
        await repository.insertAudit({
          actorUserId: session.user_id,
          action: 'auth.refresh_token_reuse_detected',
          targetType: 'refresh_session',
          targetId: session.id,
        })
        sendApiError(response, 401, 'INVALID_REFRESH_TOKEN', 'Refresh token has been revoked.', request.requestId)
        return
      }

      if (session.expires_at.getTime() <= Date.now()) {
        sendApiError(response, 401, 'INVALID_REFRESH_TOKEN', 'Refresh token has expired.', request.requestId)
        return
      }

      const user = await repository.findUserById(session.user_id)
      if (user === null || user.status !== 'active') {
        if (session.family_id !== null) {
          await repository.revokeSessionFamily(session.family_id)
        }
        sendApiError(response, 401, 'INVALID_REFRESH_TOKEN', 'Session is no longer valid.', request.requestId)
        return
      }

      // Rotate: issue the replacement session first so its id can be recorded
      // as replaced_by on the old row.
      const newRefreshToken = generateOpaqueToken(32)
      const newSessionId = await repository.createRefreshSession({
        userId: user.id,
        tokenHash: sha256Hex(newRefreshToken),
        familyId: session.family_id ?? session.id,
        expiresAt: new Date(Date.now() + refreshTokenTtlMs),
        ...requestMeta(request),
      })
      await repository.replaceRefreshSession(session.id, newSessionId)

      const grants = await authz.resolveGrants(user.id)
      const accessToken = await signAccessToken(
        jwtSecret,
        { userId: user.id, roles: grants.roles, permissions: grants.permissions, epoch: user.auth_epoch },
        accessTokenTtlSeconds,
      )
      await repository.insertAudit({
        actorUserId: user.id,
        action: 'auth.token_refreshed',
        targetType: 'refresh_session',
        targetId: newSessionId,
      })

      response.status(200).json(tokenPairView(accessToken, newRefreshToken, accessTokenTtlSeconds))
    },

    async logout(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const refreshToken = typeof body.refresh_token === 'string' ? body.refresh_token : ''
      if (refreshToken !== '') {
        const session = await repository.findRefreshSessionByTokenHash(sha256Hex(refreshToken))
        if (session !== null) {
          await repository.revokeRefreshSession(session.id)
          await repository.insertAudit({
            actorUserId: session.user_id,
            action: 'auth.logout',
            targetType: 'refresh_session',
            targetId: session.id,
          })
        }
      }
      // Idempotent: unknown or already-revoked tokens still succeed.
      response.status(200).json({ status: 'logged_out' })
    },

    async me(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const user = await repository.findUserById(auth.userId)
      if (user === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Account no longer exists.', request.requestId)
        return
      }
      const [profile, vendor, avatarUrl] = await Promise.all([
        repository.findProfile(user.id),
        repository.findVendorSummary(user.id),
        repository.findAvatarUrl(user.avatar_media_id),
      ])
      response.status(200).json(meView(user, profile, vendor, auth.permissions, avatarUrl))
    },

    async updateMe(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>

      const fields: {
        displayName?: string
        locale?: Locale
        preferredCurrency?: string
        privacy?: Record<string, unknown>
        avatarMediaId?: string | null
      } = {}

      if (body.display_name !== undefined) {
        const displayName = optionalString(body.display_name, DISPLAY_NAME_MAX_LENGTH)
        if (displayName === null || displayName === undefined) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'display_name must be a non-empty string.', request.requestId)
          return
        }
        fields.displayName = displayName
      }
      if (body.locale !== undefined) {
        const locale = normalizeLocale(body.locale)
        if (locale === null) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'locale must be one of: en, fr.', request.requestId)
          return
        }
        fields.locale = locale
      }
      if (body.preferred_currency !== undefined) {
        if (typeof body.preferred_currency !== 'string' || !CURRENCY_PATTERN.test(body.preferred_currency)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'preferred_currency must be a 3-letter uppercase ISO code.', request.requestId)
          return
        }
        fields.preferredCurrency = body.preferred_currency
      }
      if (body.privacy !== undefined) {
        if (typeof body.privacy !== 'object' || body.privacy === null || Array.isArray(body.privacy)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'privacy must be an object.', request.requestId)
          return
        }
        fields.privacy = body.privacy as Record<string, unknown>
      }
      if (body.avatar_media_id !== undefined) {
        if (body.avatar_media_id === null) {
          fields.avatarMediaId = null
        } else {
          if (typeof body.avatar_media_id !== 'string' || !UUID_PATTERN.test(body.avatar_media_id)) {
            sendApiError(response, 400, 'VALIDATION_ERROR', 'avatar_media_id must be a UUID or null.', request.requestId)
            return
          }
          // Only the caller's own image uploads; pending images may be set
          // and appear once moderation approves them.
          const mediaStatus = await repository.findOwnedImageStatus(auth.userId, body.avatar_media_id)
          if (mediaStatus === null || mediaStatus === 'rejected' || mediaStatus === 'removed') {
            sendApiError(response, 400, 'MEDIA_NOT_ATTACHABLE', 'avatar_media_id must be one of your own image uploads.', request.requestId)
            return
          }
          fields.avatarMediaId = body.avatar_media_id
        }
      }
      if (Object.keys(fields).length === 0) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'No updatable fields provided.', request.requestId)
        return
      }

      await repository.updateProfile(auth.userId, fields)
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'user.profile_updated',
        targetType: 'user',
        targetId: auth.userId,
        metadata: { fields: Object.keys(fields) },
      })

      const user = await repository.findUserById(auth.userId)
      if (user === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Account no longer exists.', request.requestId)
        return
      }
      const [profile, vendor, avatarUrl] = await Promise.all([
        repository.findProfile(user.id),
        repository.findVendorSummary(user.id),
        repository.findAvatarUrl(user.avatar_media_id),
      ])
      response.status(200).json(meView(user, profile, vendor, auth.permissions, avatarUrl))
    },

    /**
     * POST /users/me/password — change password with the current one.
     * Bumps the auth epoch and revokes every session (other devices are
     * signed out), then issues a fresh session for this device.
     */
    async changePassword(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const current = typeof body.current_password === 'string' ? body.current_password : ''
      if (current === '') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'current_password is required.', request.requestId)
        return
      }
      const policyError = passwordPolicyError(body.new_password)
      if (policyError !== null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', policyError, request.requestId)
        return
      }
      const credential = await repository.findCredential(auth.userId)
      if (credential === null || !(await verifyPassword(credential.password_hash, current))) {
        await repository.recordFailedLogin(auth.userId)
        sendApiError(response, 400, 'INVALID_CREDENTIALS', 'Your current password is incorrect.', request.requestId)
        return
      }
      if (current === body.new_password) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Choose a password different from your current one.', request.requestId)
        return
      }
      await repository.updatePasswordHash(auth.userId, await hashPassword(String(body.new_password)))
      await repository.incrementAuthEpoch(auth.userId)
      await repository.revokeAllUserSessions(auth.userId)
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'auth.password_changed',
        targetType: 'user',
        targetId: auth.userId,
        metadata: { method: 'current_password' },
      })
      onPasswordChanged?.(request, auth.userId, 'changed')
      const result = await respondWithSession(response, auth.userId, request)
      if (result !== null) response.status(200).json(result.body)
    },

    /** GET /users/me/sessions — active devices; `x-session-token` marks the current one. */
    async listSessions(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const currentFamily = await currentFamilyId(request, auth.userId)
      const sessions = await repository.listActiveSessions(auth.userId)
      response.status(200).json({ items: sessions.map((session) => sessionView(session, currentFamily)) })
    },

    /** POST /users/me/sessions/revoke-others {refresh_token} — sign out other devices. */
    async revokeOtherSessions(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const token = typeof body.refresh_token === 'string' ? body.refresh_token : ''
      const session = token === '' ? null : await repository.findRefreshSessionByTokenHash(sha256Hex(token))
      if (session === null || session.user_id !== auth.userId) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'refresh_token must be this device\'s current session token.', request.requestId)
        return
      }
      const revoked = await repository.revokeOtherSessions(auth.userId, session.family_id)
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'auth.sessions_revoked',
        targetType: 'user',
        targetId: auth.userId,
        metadata: { scope: 'others', revoked },
      })
      response.status(200).json({ revoked })
    },

    /** DELETE /users/me/sessions/:id — sign out one device. */
    async revokeSession(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const sessionId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(sessionId) || !(await repository.revokeOwnedSession(auth.userId, sessionId))) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'auth.sessions_revoked',
        targetType: 'user',
        targetId: auth.userId,
        metadata: { scope: 'one' },
      })
      response.status(200).json({ revoked: true })
    },

    async deactivateMe(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const user = await repository.findUserById(auth.userId)
      if (user === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Account no longer exists.', request.requestId)
        return
      }
      if (user.status === 'deleted') {
        sendApiError(response, 409, 'ACCOUNT_DELETED', 'This account has been deleted.', request.requestId)
        return
      }
      await repository.setUserStatus(user.id, 'deactivated')
      await repository.revokeAllUserSessions(user.id)
      await repository.insertAudit({
        actorUserId: user.id,
        action: 'user.deactivated',
        targetType: 'user',
        targetId: user.id,
      })
      response.status(200).json({ status: 'deactivated' })
    },

    async deleteMe(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const user = await repository.findUserById(auth.userId)
      if (user === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Account no longer exists.', request.requestId)
        return
      }
      if (user.status === 'deleted') {
        sendApiError(response, 409, 'ACCOUNT_DELETED', 'This account has already been deleted.', request.requestId)
        return
      }
      // Per the user state machine, user-initiated closure maps to status
      // 'deleted' + deleted_at (soft delete). PII anonymization and physical
      // purge are deferred to retention jobs (see module README).
      await repository.setUserStatus(user.id, 'deleted')
      await repository.revokeAllUserSessions(user.id)
      await repository.insertAudit({
        actorUserId: user.id,
        action: 'user.delete_requested',
        targetType: 'user',
        targetId: user.id,
      })
      response.status(200).json({ status: 'deleted' })
    },

    async publicProfile(request: Request, response: Response) {
      const userId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(userId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const profile = await repository.findPublicProfile(userId)
      // Privacy convention: privacy.public_profile === false hides the public
      // profile entirely (documented in module README; profile owner sets it
      // via PATCH /users/me privacy merge).
      if (
        profile === null ||
        profile.privacy.public_profile === false
      ) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json(publicProfileView(profile))
    },

    async resetPassword(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const token = typeof body.token === 'string' ? body.token : ''
      const passwordError = passwordPolicyError(body.password ?? body.new_password)

      if (token === '' || passwordError !== null) {
        sendApiError(response, 400, 'VALIDATION_ERROR',
          token === '' ? 'token is required.' : 'Password does not meet the policy.',
          request.requestId)
        return
      }

      const record = await repository.findPasswordResetTokenByHash(sha256Hex(token))
      const usable =
        record !== null &&
        record.used_at === null &&
        record.expires_at.getTime() > Date.now()
      if (!usable) {
        sendApiError(response, 400, 'INVALID_RESET_TOKEN', 'This password reset link is invalid or has expired.', request.requestId)
        return
      }

      const user = await repository.findUserById(record.user_id)
      if (user === null) {
        sendApiError(response, 400, 'INVALID_RESET_TOKEN', 'This password reset link is invalid or has expired.', request.requestId)
        return
      }

      const passwordHash = await hashPassword(String(body.password ?? body.new_password))
      await repository.updatePasswordHash(user.id, passwordHash)
      // Bump the auth epoch so outstanding access tokens die immediately,
      // alongside the refresh-session revocation below.
      await repository.incrementAuthEpoch(user.id)
      await repository.markPasswordResetTokenUsed(record.id)
      // Reset revokes every active session (documented security decision).
      await repository.revokeAllUserSessions(user.id)
      await repository.insertAudit({
        actorUserId: user.id,
        action: 'auth.password_reset_completed',
        targetType: 'user',
        targetId: user.id,
      })
      onPasswordChanged?.(request, user.id, 'reset')
      response.status(200).json({ status: 'ok' })
    },
  }
}

export type IdentityController = ReturnType<typeof createIdentityController>
export type { RequestHandler }
