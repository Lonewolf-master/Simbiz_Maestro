import { randomBytes, randomUUID } from 'node:crypto'
import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { ADMIN_TOKEN_AUDIENCE, signAccessToken, signMfaTicket, verifyMfaTicket, type MfaTicketPurpose } from '../../platform/authz/jwt.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import { generateOpaqueToken, sha256Hex } from '../../platform/http/rate-limit.ts'
import { keyedDigest } from '../../platform/security/codes.ts'
import { open, seal } from '../../platform/security/encryption.ts'
import { base32Encode, generateTotpSecret, totpUri, verifyTotp } from '../../platform/security/totp.ts'
import type { IdentityRepository, UserRecord } from './identity.repository.ts'
import { hashPassword, verifyPassword } from './passwords.ts'
import type { SecurityRepository } from './security.repository.ts'
import { optionalString, passwordPolicyError } from './validators.ts'

/**
 * Admin portal sign-in (FR-ADM-001, NFR-SEC-003, DEC-0040).
 *
 * 1. POST /admin/auth/login — email + password, for an account holding
 *    `admin.portal_access`.
 *    - The authenticator app is on: a 5-minute MFA ticket, never a session;
 *      /admin/auth/mfa/verify then takes an authenticator or recovery code.
 *    - It is off: a session straight away (DEC-0046). The person can turn
 *      the app on later from the Security page: /admin/auth/mfa/setup (needs
 *      the current password) and /mfa/setup/confirm (hands out recovery codes).
 *    - It is off and ADMIN_MFA_REQUIRED=true: an enrolment ticket instead;
 *      /admin/auth/mfa/enroll + /mfa/activate set the app up before any session.
 * 3. The session is an admin-audience access token (10 min, kept in memory by
 *    the portal) plus a refresh token in an HttpOnly, SameSite=Strict cookie
 *    scoped to /api/v1/admin/auth. Sessions end after 8 hours, or after 30
 *    idle minutes. Refresh rotates the token and detects reuse.
 *
 * Every attempt is written to auth_events for the security monitor.
 */

export const ADMIN_REFRESH_COOKIE = 'simbiz_admin_rt'
const COOKIE_PATH = '/api/v1/admin/auth'
/** Custom header the portal sends on cookie-authenticated calls (CSRF guard). */
export const ADMIN_CLIENT_HEADER = 'x-simbiz-admin'
const MFA_TICKET_TTL_SECONDS = 300
const MFA_FAILURE_WINDOW_MS = 15 * 60_000
const MFA_MAX_FAILURES = 5
const RECOVERY_CODE_COUNT = 10
/** A just-rotated refresh token is accepted again for this long (lost response). */
const ROTATION_GRACE_MS = 30_000
const TOTP_ISSUER = 'SiMBBiZ Admin'

export interface AdminAuthControllerDeps {
  repository: IdentityRepository
  security: SecurityRepository
  authz: AuthzService
  jwtSecret: string
  pepper: string
  mfaKey: Buffer
  config: AppConfig
  /** "Your password was changed" (DEC-0057); best effort. */
  onPasswordChanged?: (request: Request, userId: string, how: 'reset' | 'changed') => void
}

function meta(request: Request) {
  return { ip: request.ip ?? undefined, userAgent: request.get('user-agent') ?? undefined }
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.get('cookie')
  if (header === undefined) return null
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index < 0) continue
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim())
      } catch {
        return null
      }
    }
  }
  return null
}

/** "ABCD-EFGH" style; 40 bits of entropy each, stored only as a keyed digest. */
function generateRecoveryCode(): string {
  const raw = base32Encode(randomBytes(5)).slice(0, 8)
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`
}

function normalizeRecoveryCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const clean = raw.replace(/[\s-]/g, '').toUpperCase()
  return /^[A-Z2-7]{8}$/.test(clean) ? `${clean.slice(0, 4)}-${clean.slice(4, 8)}` : null
}

export function createAdminAuthController(deps: AdminAuthControllerDeps) {
  const { repository, security, authz, jwtSecret, pepper, mfaKey, config } = deps
  const secureCookies = config.nodeEnv === 'production'

  function setRefreshCookie(request: Request, response: Response, token: string, expiresAt: Date) {
    const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))
    const secure = secureCookies || request.secure
    response.append('Set-Cookie', [
      `${ADMIN_REFRESH_COOKIE}=${encodeURIComponent(token)}`,
      `Path=${COOKIE_PATH}`,
      `Max-Age=${maxAge}`,
      'HttpOnly',
      'SameSite=Strict',
      ...(secure ? ['Secure'] : []),
    ].join('; '))
  }

  function clearRefreshCookie(request: Request, response: Response) {
    const secure = secureCookies || request.secure
    response.append('Set-Cookie', [
      `${ADMIN_REFRESH_COOKIE}=`,
      `Path=${COOKIE_PATH}`,
      'Max-Age=0',
      'HttpOnly',
      'SameSite=Strict',
      ...(secure ? ['Secure'] : []),
    ].join('; '))
  }

  /** Cookie-authenticated calls must carry the portal's custom header (blocks cross-site forms). */
  function hasClientHeader(request: Request): boolean {
    return request.get(ADMIN_CLIENT_HEADER) === '1'
  }

  async function staffView(user: UserRecord) {
    const grants = await authz.resolveGrants(user.id)
    const factor = await security.findTotpFactor(user.id)
    return {
      id: user.id,
      email: user.email,
      display_name: user.display_name,
      locale: user.locale,
      roles: grants.roles,
      permissions: grants.permissions,
      mfa: {
        enabled: factor?.status === 'active',
        recovery_codes_left: factor?.status === 'active' ? await security.countUnusedRecoveryCodes(user.id) : 0,
      },
      last_login_at: user.last_login_at,
    }
  }

  async function issueSession(request: Request, response: Response, user: UserRecord, extra: Record<string, unknown> = {}) {
    const grants = await authz.resolveGrants(user.id)
    const accessToken = await signAccessToken(
      jwtSecret,
      { userId: user.id, roles: grants.roles, permissions: grants.permissions, epoch: user.auth_epoch },
      config.adminAccessTokenTtlSeconds,
      ADMIN_TOKEN_AUDIENCE,
    )
    const refreshToken = generateOpaqueToken(32)
    const expiresAt = new Date(Date.now() + config.adminSessionMaxSeconds * 1000)
    await security.createAdminSession({
      userId: user.id,
      tokenHash: sha256Hex(refreshToken),
      familyId: randomUUID(),
      expiresAt,
      ...meta(request),
    })
    setRefreshCookie(request, response, refreshToken, expiresAt)
    response.setHeader('Cache-Control', 'no-store')
    response.status(200).json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: config.adminAccessTokenTtlSeconds,
      session_expires_at: expiresAt.toISOString(),
      idle_timeout_seconds: config.adminIdleTimeoutSeconds,
      user: await staffView(user),
      ...extra,
    })
  }

  /** Resolves an MFA ticket to its still-eligible user, or answers 401 itself. */
  async function ticketUser(request: Request, response: Response, purpose: MfaTicketPurpose): Promise<UserRecord | null> {
    const body = (request.body ?? {}) as Record<string, unknown>
    const ticket = typeof body.mfa_ticket === 'string' ? body.mfa_ticket : ''
    const claims = ticket === '' ? null : await verifyMfaTicket(jwtSecret, ticket)
    if (claims === null || claims.purpose !== purpose) {
      sendApiError(response, 401, 'MFA_TICKET_INVALID', 'Your sign-in step expired. Sign in again.', request.requestId)
      return null
    }
    const user = await repository.findUserById(claims.userId)
    if (
      user === null ||
      user.status !== 'active' ||
      user.auth_epoch !== claims.epoch ||
      !(await authz.hasPermission(user.id, PERMISSIONS.adminPortalAccess))
    ) {
      sendApiError(response, 401, 'MFA_TICKET_INVALID', 'Your sign-in step expired. Sign in again.', request.requestId)
      return null
    }
    return user
  }

  /** Starts (or restarts) authenticator set-up: a new secret, stored sealed and pending. */
  async function beginTotp(user: UserRecord) {
    const secret = generateTotpSecret()
    // The ciphertext is bound to the user id, so it cannot be moved to another account.
    const saved = await security.savePendingTotp(user.id, seal(mfaKey, secret, user.id))
    if (!saved) return null
    return {
      secret,
      otpauth_uri: totpUri(secret, user.email, TOTP_ISSUER),
      issuer: TOTP_ISSUER,
      account: user.email,
      digits: 6,
      period: 30,
    }
  }

  /** Checks the first code against the pending secret and turns the app on. Answers errors itself. */
  async function finishTotp(request: Request, response: Response, user: UserRecord): Promise<string[] | null> {
    const body = (request.body ?? {}) as Record<string, unknown>
    const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : ''
    const factor = await security.findTotpFactor(user.id)
    if (factor?.status === 'active') {
      sendApiError(response, 409, 'MFA_ALREADY_ENABLED', 'The authenticator app is already set up.', request.requestId)
      return null
    }
    const secret = factor === null ? null : open(mfaKey, factor.secret_ciphertext, user.id)
    if (secret === null) {
      sendApiError(response, 409, 'MFA_NOT_STARTED', 'Start the authenticator set-up again.', request.requestId)
      return null
    }
    const step = verifyTotp(secret, code)
    if (step === null) {
      await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'totp', outcome: 'failure', reason: 'enrollment_code', ...meta(request) })
      sendApiError(response, 400, 'INVALID_CODE', 'That code is not right. Check the time on your phone and try the newest code.', request.requestId)
      return null
    }
    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, generateRecoveryCode)
    const activated = await security.activateTotp(user.id, step, recoveryCodes.map((value) => keyedDigest(pepper, 'recovery', value)))
    if (!activated) {
      sendApiError(response, 409, 'MFA_ALREADY_ENABLED', 'The authenticator app is already set up.', request.requestId)
      return null
    }
    await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'totp', outcome: 'success', reason: 'enrolled', ...meta(request) })
    await repository.insertAudit({ actorUserId: user.id, action: 'auth.mfa_enabled', targetType: 'user', targetId: user.id, metadata: { factor: 'totp' } })
    return recoveryCodes
  }

  async function mfaLockedOut(request: Request, response: Response, userId: string): Promise<boolean> {
    const failures = await security.countRecentFailures(userId, ['totp', 'recovery_code'], MFA_FAILURE_WINDOW_MS)
    if (failures < MFA_MAX_FAILURES) return false
    await security.recordAuthEvent({ userId, surface: 'admin', method: 'totp', outcome: 'locked', reason: 'too_many_codes', ...meta(request) })
    response.setHeader('Retry-After', String(MFA_FAILURE_WINDOW_MS / 1000))
    sendApiError(response, 429, 'MFA_LOCKED', 'Too many wrong codes. Wait 15 minutes, then sign in again.', request.requestId)
    return true
  }

  return {
    async login(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const identifier = optionalString(body.email ?? body.identifier, 320)
      const password = typeof body.password === 'string' ? body.password : ''
      if (identifier === null || identifier === undefined || password === '') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Email and password are required.', request.requestId)
        return
      }
      const identifierHash = keyedDigest(pepper, 'identifier', identifier.trim().toLowerCase())
      const invalid = () => sendApiError(response, 401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.', request.requestId)

      const found = await repository.findUserByIdentifier(identifier)
      if (found === null) {
        await verifyPassword(null, password)
        await security.recordAuthEvent({ surface: 'admin', method: 'password', outcome: 'failure', reason: 'unknown_account', identifierHash, ...meta(request) })
        invalid()
        return
      }
      const credential = await repository.findCredential(found.id)
      if (credential !== null && credential.locked_until !== null && credential.locked_until.getTime() > Date.now()) {
        await security.recordAuthEvent({ userId: found.id, surface: 'admin', method: 'password', outcome: 'locked', reason: 'account_locked', identifierHash, ...meta(request) })
        sendApiError(response, 429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in 15 minutes.', request.requestId)
        return
      }
      if (credential === null || !(await verifyPassword(credential.password_hash, password))) {
        if (credential !== null) await repository.recordFailedLogin(found.id)
        await security.recordAuthEvent({
          userId: found.id, surface: 'admin', method: 'password', outcome: 'failure',
          reason: found.status === 'pending_activation' ? 'pending_activation' : 'wrong_password',
          identifierHash, ...meta(request),
        })
        invalid()
        return
      }

      await security.liftExpiredSuspension(found.id)
      const user = (await repository.findUserById(found.id)) ?? found
      if (user.status !== 'active') {
        await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'password', outcome: 'blocked', reason: `status_${user.status}`, identifierHash, ...meta(request) })
        sendApiError(response, 403, 'ACCOUNT_INACTIVE', 'This account is not active. Contact the Super Admin.', request.requestId)
        return
      }
      if (!(await authz.hasPermission(user.id, PERMISSIONS.adminPortalAccess))) {
        await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'password', outcome: 'blocked', reason: 'no_portal_access', identifierHash, ...meta(request) })
        sendApiError(response, 403, 'PORTAL_ACCESS_DENIED', 'This account cannot use the admin portal.', request.requestId)
        return
      }

      await repository.resetLoginFailures(user.id)
      await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'password', outcome: 'success', identifierHash, ...meta(request) })
      const factor = await security.findTotpFactor(user.id)
      if (factor?.status !== 'active' && !config.adminMfaRequired) {
        // Password-only sign-in (DEC-0046): the authenticator app is optional.
        await repository.updateLastLogin(user.id)
        await repository.insertAudit({ actorUserId: user.id, action: 'auth.admin_login', targetType: 'user', targetId: user.id, metadata: { method: 'password' } })
        await issueSession(request, response, user, { status: 'signed_in' })
        return
      }
      const purpose: MfaTicketPurpose = factor?.status === 'active' ? 'verify' : 'enroll'
      const ticket = await signMfaTicket(jwtSecret, { userId: user.id, epoch: user.auth_epoch, purpose }, MFA_TICKET_TTL_SECONDS)
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json({
        status: purpose === 'verify' ? 'mfa_required' : 'mfa_enrollment_required',
        mfa_ticket: ticket,
        expires_in: MFA_TICKET_TTL_SECONDS,
      })
    },

    async mfaEnroll(request: Request, response: Response) {
      const user = await ticketUser(request, response, 'enroll')
      if (user === null) return
      const existing = await security.findTotpFactor(user.id)
      if (existing?.status === 'active') {
        sendApiError(response, 409, 'MFA_ALREADY_ENABLED', 'The authenticator app is already set up. Sign in again.', request.requestId)
        return
      }
      const enrollment = await beginTotp(user)
      if (enrollment === null) {
        sendApiError(response, 409, 'MFA_ALREADY_ENABLED', 'The authenticator app is already set up. Sign in again.', request.requestId)
        return
      }
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json(enrollment)
    },

    async mfaActivate(request: Request, response: Response) {
      const user = await ticketUser(request, response, 'enroll')
      if (user === null) return
      if (await mfaLockedOut(request, response, user.id)) return
      const recoveryCodes = await finishTotp(request, response, user)
      if (recoveryCodes === null) return
      await repository.updateLastLogin(user.id)
      await repository.insertAudit({ actorUserId: user.id, action: 'auth.admin_login', targetType: 'user', targetId: user.id, metadata: { method: 'password+totp' } })
      await issueSession(request, response, user, { recovery_codes: recoveryCodes })
    },

    async mfaVerify(request: Request, response: Response) {
      const user = await ticketUser(request, response, 'verify')
      if (user === null) return
      if (await mfaLockedOut(request, response, user.id)) return
      const body = (request.body ?? {}) as Record<string, unknown>

      const recovery = body.recovery_code === undefined ? null : normalizeRecoveryCode(body.recovery_code)
      if (body.recovery_code !== undefined) {
        const used = recovery !== null && (await security.useRecoveryCode(user.id, keyedDigest(pepper, 'recovery', recovery)))
        if (!used) {
          await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'recovery_code', outcome: 'failure', ...meta(request) })
          sendApiError(response, 400, 'INVALID_CODE', 'That recovery code is not valid or was already used.', request.requestId)
          return
        }
        await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'recovery_code', outcome: 'success', ...meta(request) })
        await repository.insertAudit({ actorUserId: user.id, action: 'auth.mfa_recovery_code_used', targetType: 'user', targetId: user.id })
      } else {
        const code = typeof body.code === 'string' ? body.code.replace(/\s/g, '') : ''
        const factor = await security.findTotpFactor(user.id)
        const secret = factor === null || factor.status !== 'active' ? null : open(mfaKey, factor.secret_ciphertext, user.id)
        const step = secret === null ? null : verifyTotp(secret, code, { lastUsedStep: factor?.last_used_step ?? null })
        if (step === null || !(await security.claimTotpStep(user.id, step))) {
          await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'totp', outcome: 'failure', ...meta(request) })
          sendApiError(response, 400, 'INVALID_CODE', 'That code is not right, or it was already used. Wait for the next code.', request.requestId)
          return
        }
        await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'totp', outcome: 'success', ...meta(request) })
      }

      await repository.updateLastLogin(user.id)
      await repository.insertAudit({
        actorUserId: user.id,
        action: 'auth.admin_login',
        targetType: 'user',
        targetId: user.id,
        metadata: { method: recovery === null ? 'password+totp' : 'password+recovery_code' },
      })
      await issueSession(request, response, user)
    },

    /** Signed in: start turning on the authenticator app (Security page). Needs the current password. */
    async mfaSetup(request: Request, response: Response) {
      const user = await repository.findUserById(request.auth?.userId ?? '')
      if (user === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Sign in to the admin portal.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const current = typeof body.current_password === 'string' ? body.current_password : ''
      if (current === '') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Enter your current password.', request.requestId)
        return
      }
      const credential = await repository.findCredential(user.id)
      if (credential !== null && credential.locked_until !== null && credential.locked_until.getTime() > Date.now()) {
        sendApiError(response, 429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Try again in 15 minutes.', request.requestId)
        return
      }
      // Asking for the password stops someone holding an unattended session
      // from binding their own phone and locking the owner out.
      if (credential === null || !(await verifyPassword(credential.password_hash, current))) {
        if (credential !== null) await repository.recordFailedLogin(user.id)
        await security.recordAuthEvent({ userId: user.id, surface: 'admin', method: 'password', outcome: 'failure', reason: 'mfa_setup_password', ...meta(request) })
        sendApiError(response, 400, 'INVALID_CREDENTIALS', 'Your current password is incorrect.', request.requestId)
        return
      }
      await repository.resetLoginFailures(user.id)
      const enrollment = await beginTotp(user)
      if (enrollment === null) {
        sendApiError(response, 409, 'MFA_ALREADY_ENABLED', 'The authenticator app is already set up.', request.requestId)
        return
      }
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json(enrollment)
    },

    /** Signed in: confirm the first code; the app is on from the next sign-in. */
    async mfaSetupConfirm(request: Request, response: Response) {
      const user = await repository.findUserById(request.auth?.userId ?? '')
      if (user === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Sign in to the admin portal.', request.requestId)
        return
      }
      if (await mfaLockedOut(request, response, user.id)) return
      const recoveryCodes = await finishTotp(request, response, user)
      if (recoveryCodes === null) return
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json({ recovery_codes: recoveryCodes, user: await staffView(user) })
    },

    async refresh(request: Request, response: Response) {
      if (!hasClientHeader(request)) {
        sendApiError(response, 403, 'FORBIDDEN', 'Missing admin client header.', request.requestId)
        return
      }
      const token = readCookie(request, ADMIN_REFRESH_COOKIE)
      const fail = (code: string, message: string) => {
        clearRefreshCookie(request, response)
        sendApiError(response, 401, code, message, request.requestId)
      }
      if (token === null || token === '') {
        fail('SESSION_EXPIRED', 'Your session ended. Sign in again.')
        return
      }
      let session = await security.findSessionByTokenHash(sha256Hex(token))
      if (session === null || session.surface !== 'admin') {
        fail('SESSION_EXPIRED', 'Your session ended. Sign in again.')
        return
      }
      if (session.revoked_at !== null) {
        // Lost-response grace: the browser sent the token it held just before a
        // rotation whose response never arrived (page reload or closed tab
        // mid-refresh). Carry on from the unused successor, from the same browser,
        // within a few seconds; anything else is treated as theft below.
        const successor = session.replaced_by === null ? null : await security.findSessionById(session.replaced_by)
        const withinGrace = Date.now() - session.revoked_at.getTime() <= ROTATION_GRACE_MS
        if (
          successor !== null &&
          withinGrace &&
          // Unused: a refresh token is only ever used by rotating it.
          successor.revoked_at === null &&
          successor.user_agent !== null &&
          successor.user_agent === (request.get('user-agent') ?? null)
        ) {
          session = successor
        }
      }
      if (session.revoked_at !== null) {
        // A rotated token came back: assume theft and end the whole session.
        if (session.family_id !== null) await security.revokeFamily(session.family_id)
        await repository.insertAudit({ actorUserId: session.user_id, action: 'auth.refresh_token_reuse_detected', targetType: 'refresh_session', targetId: session.id, metadata: { surface: 'admin' } })
        fail('SESSION_EXPIRED', 'Your session ended. Sign in again.')
        return
      }
      if (session.expires_at.getTime() <= Date.now()) {
        fail('SESSION_EXPIRED', 'Your session reached its 8-hour limit. Sign in again.')
        return
      }
      const lastUsed = (session.last_used_at ?? session.created_at).getTime()
      if (Date.now() - lastUsed > config.adminIdleTimeoutSeconds * 1000) {
        await security.revokeSession(session.id)
        fail('SESSION_IDLE_TIMEOUT', 'You were signed out after a period of inactivity.')
        return
      }
      const user = await repository.findUserById(session.user_id)
      if (user === null || user.status !== 'active' || !(await authz.hasPermission(user.id, PERMISSIONS.adminPortalAccess))) {
        if (session.family_id !== null) await security.revokeFamily(session.family_id)
        fail('SESSION_EXPIRED', 'Your session ended. Sign in again.')
        return
      }

      const newToken = generateOpaqueToken(32)
      // The absolute limit carries over: refreshing never extends the 8 hours.
      const rotated = await security.rotateAdminSession(session.id, {
        userId: user.id,
        tokenHash: sha256Hex(newToken),
        familyId: session.family_id ?? session.id,
        expiresAt: session.expires_at,
        ...meta(request),
      })
      if (rotated === null) {
        fail('SESSION_EXPIRED', 'Your session ended. Sign in again.')
        return
      }
      const grants = await authz.resolveGrants(user.id)
      const accessToken = await signAccessToken(
        jwtSecret,
        { userId: user.id, roles: grants.roles, permissions: grants.permissions, epoch: user.auth_epoch },
        config.adminAccessTokenTtlSeconds,
        ADMIN_TOKEN_AUDIENCE,
      )
      setRefreshCookie(request, response, newToken, session.expires_at)
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json({
        access_token: accessToken,
        token_type: 'Bearer',
        expires_in: config.adminAccessTokenTtlSeconds,
        session_expires_at: session.expires_at.toISOString(),
        idle_timeout_seconds: config.adminIdleTimeoutSeconds,
        user: await staffView(user),
      })
    },

    async logout(request: Request, response: Response) {
      if (!hasClientHeader(request)) {
        sendApiError(response, 403, 'FORBIDDEN', 'Missing admin client header.', request.requestId)
        return
      }
      const token = readCookie(request, ADMIN_REFRESH_COOKIE)
      if (token !== null && token !== '') {
        const session = await security.findSessionByTokenHash(sha256Hex(token))
        if (session !== null && session.surface === 'admin') {
          if (session.family_id !== null) await security.revokeFamily(session.family_id)
          else await security.revokeSession(session.id)
          await repository.insertAudit({ actorUserId: session.user_id, action: 'auth.admin_logout', targetType: 'refresh_session', targetId: session.id })
        }
      }
      clearRefreshCookie(request, response)
      response.status(204).end()
    },

    async me(request: Request, response: Response) {
      const user = await repository.findUserById(request.auth?.userId ?? '')
      if (user === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Sign in to the admin portal.', request.requestId)
        return
      }
      response.status(200).json(await staffView(user))
    },

    async changePassword(request: Request, response: Response) {
      const userId = request.auth?.userId ?? ''
      const body = (request.body ?? {}) as Record<string, unknown>
      const current = typeof body.current_password === 'string' ? body.current_password : ''
      const policyError = passwordPolicyError(body.new_password)
      if (current === '' || policyError !== null) {
        sendApiError(response, 400, 'VALIDATION_ERROR',
          current === '' ? 'Enter your current password.' : 'The new password must be at least 10 characters with a letter and a number.',
          request.requestId)
        return
      }
      const credential = await repository.findCredential(userId)
      if (credential === null || !(await verifyPassword(credential.password_hash, current))) {
        await repository.recordFailedLogin(userId)
        sendApiError(response, 400, 'INVALID_CREDENTIALS', 'Your current password is incorrect.', request.requestId)
        return
      }
      if (current === body.new_password) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Choose a password different from your current one.', request.requestId)
        return
      }
      await repository.updatePasswordHash(userId, await hashPassword(String(body.new_password)))
      await repository.incrementAuthEpoch(userId)
      await repository.revokeAllUserSessions(userId)
      await repository.insertAudit({ actorUserId: userId, action: 'auth.password_changed', targetType: 'user', targetId: userId, metadata: { surface: 'admin' } })
      deps.onPasswordChanged?.(request, userId, 'changed')
      clearRefreshCookie(request, response)
      response.status(200).json({ status: 'password_changed', signed_out: true })
    },
  }
}

export type AdminAuthController = ReturnType<typeof createAdminAuthController>
