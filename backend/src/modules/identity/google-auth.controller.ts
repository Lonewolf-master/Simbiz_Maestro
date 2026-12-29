import { randomInt } from 'node:crypto'
import type { Request, Response } from 'express'
import { sendApiError } from '../../platform/http/errors.ts'
import { generateOpaqueToken, safeEqual, sha256Hex } from '../../platform/http/rate-limit.ts'
import { GoogleTokenError, type GoogleIdentity, type GoogleTokenVerifier } from '../../platform/firebase/google-verifier.ts'
import { keyedDigest, maskEmail } from '../../platform/security/codes.ts'
import type { GoogleRepository, SignupChallenge } from './google.repository.ts'
import type { IdentityRepository, UserRecord } from './identity.repository.ts'
import type { AuthOutcome, SecurityRepository } from './security.repository.ts'

/**
 * Google sign-in and sign-up for the web app (DEC-0043).
 *
 * POST /auth/google {id_token, intent}
 *   - A linked Google account signs in.
 *   - A Google account whose verified email matches an existing account is
 *     linked to it and signs in (decision: Google takes priority). If that
 *     account's email was never verified, its password is removed and every
 *     session ends.
 *   - Otherwise: intent=sign_in → 404 ACCOUNT_NOT_FOUND; intent=sign_up →
 *     202 with a second-device check (number match).
 *
 * Second-device check (first sign-up only):
 *   new device:   GET  /auth/google/challenges/:id         (x-challenge-token) → status
 *                 POST /auth/google/challenges/:id/complete {token, skip?}     → session
 *   other device: POST /auth/google/challenges/:id/choices  {id_token}         → three numbers
 *                 POST /auth/google/challenges/:id/confirm  {id_token, number} → approved/denied
 * "I only have this device" (skip) creates the account at once and is logged.
 */

const CHALLENGE_TTL_MS = 5 * 60_000
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface GoogleAuthControllerDeps {
  repository: IdentityRepository
  security: SecurityRepository
  google: GoogleRepository
  verifier: GoogleTokenVerifier | undefined
  pepper: string
  issueSession(response: Response, userId: string, request: Request): Promise<{ body: object } | null>
}

function meta(request: Request) {
  return { ip: request.ip ?? undefined, userAgent: request.get('user-agent') ?? undefined }
}

const TOKEN_MESSAGES: Record<GoogleTokenError['reason'], { status: number; code: string; message: string }> = {
  invalid: { status: 401, code: 'GOOGLE_TOKEN_INVALID', message: 'Google sign-in could not be confirmed. Please try again.' },
  revoked: { status: 401, code: 'GOOGLE_TOKEN_INVALID', message: 'Google sign-in could not be confirmed. Please try again.' },
  wrong_provider: { status: 400, code: 'GOOGLE_TOKEN_INVALID', message: 'Only Google accounts can be used here.' },
  unverified_email: { status: 403, code: 'GOOGLE_EMAIL_UNVERIFIED', message: 'Your Google account’s email address is not verified. Verify it with Google, then try again.' },
  stale: { status: 401, code: 'GOOGLE_SIGN_IN_EXPIRED', message: 'That Google sign-in is too old. Please sign in with Google again.' },
  unavailable: { status: 503, code: 'GOOGLE_UNAVAILABLE', message: 'Google sign-in is not available right now. Please try again shortly.' },
}

/** The right number and two different decoys, in random order. */
function challengeNumbers(): { number: number; choices: number[] } {
  const number = randomInt(10, 100)
  const set = new Set<number>([number])
  while (set.size < 3) set.add(randomInt(10, 100))
  const choices = [...set]
  for (let index = choices.length - 1; index > 0; index -= 1) {
    const swap = randomInt(0, index + 1)
    ;[choices[index], choices[swap]] = [choices[swap] as number, choices[index] as number]
  }
  return { number, choices }
}

function displayNameFor(identity: { name: string | null; email: string }): string {
  if (identity.name !== null && identity.name.length >= 1) return identity.name
  const local = identity.email.split('@')[0] ?? 'SiMBBiZ user'
  return local.slice(0, 120) || 'SiMBBiZ user'
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505'
}

export function createGoogleAuthController(deps: GoogleAuthControllerDeps) {
  const { repository, security, google, verifier, pepper, issueSession } = deps

  async function record(request: Request, outcome: AuthOutcome, userId: string | null, reason?: string, email?: string) {
    await security.recordAuthEvent({
      userId,
      surface: 'web',
      method: 'google',
      outcome,
      ...(reason !== undefined ? { reason } : {}),
      ...(email !== undefined ? { identifierHash: keyedDigest(pepper, 'identifier', email) } : {}),
      ...meta(request),
    })
  }

  /** Verifies the ID token or answers the request; null means "already answered". */
  async function verifyOrRespond(request: Request, response: Response, idToken: unknown): Promise<GoogleIdentity | null> {
    if (verifier === undefined) {
      sendApiError(response, 503, 'GOOGLE_UNAVAILABLE', 'Google sign-in is not available right now.', request.requestId)
      return null
    }
    if (typeof idToken !== 'string' || idToken === '') {
      sendApiError(response, 400, 'VALIDATION_ERROR', 'id_token is required.', request.requestId)
      return null
    }
    try {
      return await verifier.verify(idToken)
    } catch (error) {
      const reason = error instanceof GoogleTokenError ? error.reason : 'unavailable'
      // Firebase's code only (never the token), so a wrong project, a clock
      // problem or an outage can be told apart from the server log.
      const detail = error instanceof GoogleTokenError ? error.detail : error instanceof Error ? error.name : undefined
      console.warn(JSON.stringify({ event: 'google_token_rejected', requestId: request.requestId, reason, ...(detail !== undefined ? { detail } : {}) }))
      if (reason !== 'unavailable') await record(request, 'failure', null, `google_${reason}`)
      const answer = TOKEN_MESSAGES[reason]
      sendApiError(response, answer.status, answer.code, answer.message, request.requestId)
      return null
    }
  }

  /** Signs an existing account in, after the usual status checks. */
  async function signIn(request: Request, response: Response, user: UserRecord, extra: Record<string, unknown>) {
    await security.liftExpiredSuspension(user.id)
    const current = (await repository.findUserById(user.id)) ?? user
    if (current.status === 'pending_activation') {
      await record(request, 'blocked', current.id, 'pending_activation')
      sendApiError(response, 403, 'ACCOUNT_NOT_ACTIVATED', 'Activate your account with the code from your email first.', request.requestId)
      return
    }
    if (current.status !== 'active') {
      await record(request, 'blocked', current.id, `status_${current.status}`)
      sendApiError(response, 403, 'ACCOUNT_INACTIVE', 'This account is not active.', request.requestId)
      return
    }
    await repository.resetLoginFailures(current.id)
    await repository.updateLastLogin(current.id)
    await record(request, 'success', current.id)
    await repository.insertAudit({ actorUserId: current.id, action: 'auth.login', targetType: 'user', targetId: current.id, metadata: { method: 'google' } })
    const session = await issueSession(response, current.id, request)
    if (session !== null) response.status(200).json({ status: 'signed_in', ...extra, ...session.body })
  }

  async function createAccount(request: Request, response: Response, challenge: SignupChallenge, skipped: boolean) {
    let userId: string
    try {
      userId = await google.createGoogleAccount({
        email: challenge.email,
        displayName: displayNameFor({ name: challenge.display_name, email: challenge.email }),
        locale: challenge.locale,
        subject: challenge.provider_subject,
      })
    } catch (error) {
      if (!isUniqueViolation(error)) throw error
      sendApiError(response, 409, 'ACCOUNT_EXISTS', 'An account with this email or Google account already exists. Sign in with Google instead.', request.requestId)
      return
    }
    await repository.insertAudit({
      actorUserId: userId,
      action: skipped ? 'auth.google_signup_second_device_skipped' : 'auth.google_signup_confirmed',
      targetType: 'user',
      targetId: userId,
      metadata: { method: 'google' },
    })
    await repository.updateLastLogin(userId)
    await record(request, 'success', userId)
    const session = await issueSession(response, userId, request)
    if (session !== null) response.status(201).json({ status: 'signed_in', created: true, ...session.body })
  }

  function challengeId(request: Request, response: Response): string | null {
    const id = String(request.params.id ?? '')
    if (!UUID_PATTERN.test(id)) {
      sendApiError(response, 404, 'NOT_FOUND', 'This confirmation request does not exist or has expired.', request.requestId)
      return null
    }
    return id
  }

  function expired(challenge: SignupChallenge): boolean {
    return challenge.expires_at.getTime() <= Date.now()
  }

  return {
    async authenticate(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const intent = body.intent === 'sign_up' ? 'sign_up' : 'sign_in'
      const locale = body.locale === 'fr' ? 'fr' : 'en'
      const identity = await verifyOrRespond(request, response, body.id_token)
      if (identity === null) return

      const linked = await google.findLinkedUser(identity.googleSub)
      if (linked !== null) {
        const user = await repository.findUserById(linked.user_id)
        if (user !== null) {
          await google.touchIdentity(linked.identity_id)
          await signIn(request, response, user, {})
          return
        }
      }

      const existing = await repository.findUserByIdentifier(identity.email)
      if (existing !== null) {
        if (existing.status === 'pending_activation') {
          await record(request, 'blocked', existing.id, 'pending_activation')
          sendApiError(response, 403, 'ACCOUNT_NOT_ACTIVATED', 'Activate your account with the code from your email first.', request.requestId)
          return
        }
        const link = await google.linkToExisting({ userId: existing.id, subject: identity.googleSub, email: identity.email })
        if (!link.linked) {
          await record(request, 'failure', existing.id, 'google_account_conflict')
          sendApiError(response, 409, 'GOOGLE_ACCOUNT_CONFLICT', 'This SiMBBiZ account is already linked to a different Google account.', request.requestId)
          return
        }
        await repository.insertAudit({
          actorUserId: existing.id,
          action: 'auth.google_linked',
          targetType: 'user',
          targetId: existing.id,
          metadata: { password_removed: link.passwordRemoved },
        })
        await signIn(request, response, existing, { linked: true, password_removed: link.passwordRemoved })
        return
      }

      if (intent === 'sign_in') {
        await record(request, 'failure', null, 'unknown_account', identity.email)
        sendApiError(response, 404, 'ACCOUNT_NOT_FOUND', 'No account was found for this Google account in this system. Sign up with Google first.', request.requestId)
        return
      }

      // First sign-up: offer the second-device check.
      await google.supersedeOpenChallenges(identity.googleSub)
      await google.purgeOldChallenges()
      const token = generateOpaqueToken(32)
      const { number, choices } = challengeNumbers()
      const challenge = await google.createChallenge({
        tokenHash: sha256Hex(token),
        subject: identity.googleSub,
        email: identity.email,
        displayName: identity.name,
        locale,
        number,
        choices,
        ttlMs: CHALLENGE_TTL_MS,
        userAgent: request.get('user-agent') ?? undefined,
      })
      response.setHeader('Cache-Control', 'no-store')
      response.status(202).json({
        status: 'confirmation_required',
        challenge: {
          id: challenge.id,
          token,
          number,
          email: maskEmail(identity.email),
          expires_in_seconds: CHALLENGE_TTL_MS / 1000,
          confirm_path: `/auth/google/confirm?c=${challenge.id}`,
        },
      })
    },

    /** New device polls; the token proves it started the sign-up. */
    async challengeStatus(request: Request, response: Response) {
      const id = challengeId(request, response)
      if (id === null) return
      const token = request.get('x-challenge-token') ?? ''
      const challenge = token === '' ? null : await google.findChallengeByToken(id, sha256Hex(token))
      if (challenge === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'This confirmation request does not exist or has expired.', request.requestId)
        return
      }
      response.setHeader('Cache-Control', 'no-store')
      const status = challenge.status === 'pending' && expired(challenge) ? 'expired' : challenge.status
      response.status(200).json({ status, expires_in_seconds: Math.max(0, Math.round((challenge.expires_at.getTime() - Date.now()) / 1000)) })
    },

    async complete(request: Request, response: Response) {
      const id = challengeId(request, response)
      if (id === null) return
      const body = (request.body ?? {}) as Record<string, unknown>
      const token = typeof body.token === 'string' ? body.token : ''
      const challenge = token === '' ? null : await google.findChallengeByToken(id, sha256Hex(token))
      if (challenge === null || expired(challenge)) {
        sendApiError(response, 410, 'CHALLENGE_EXPIRED', 'This sign-up request has expired. Sign up with Google again.', request.requestId)
        return
      }
      const skip = body.skip === true
      if (skip) {
        if (!(await google.finishChallenge(challenge.id, ['pending'], 'skipped'))) {
          sendApiError(response, 409, 'CHALLENGE_CLOSED', 'This sign-up request is already finished. Sign up with Google again.', request.requestId)
          return
        }
        await createAccount(request, response, challenge, true)
        return
      }
      if (challenge.status === 'pending') {
        sendApiError(response, 409, 'CHALLENGE_PENDING', 'Pick the matching number on your other device first.', request.requestId)
        return
      }
      if (challenge.status === 'denied') {
        sendApiError(response, 403, 'CHALLENGE_DENIED', 'The number picked on the other device did not match. Sign up with Google again.', request.requestId)
        return
      }
      if (!(await google.finishChallenge(challenge.id, ['approved'], 'completed'))) {
        sendApiError(response, 409, 'CHALLENGE_CLOSED', 'This sign-up request is already finished. Sign up with Google again.', request.requestId)
        return
      }
      await createAccount(request, response, challenge, false)
    },

    /** Other device: proves it holds the same Google account, then sees three numbers. */
    async choices(request: Request, response: Response) {
      const id = challengeId(request, response)
      if (id === null) return
      const body = (request.body ?? {}) as Record<string, unknown>
      const identity = await verifyOrRespond(request, response, body.id_token)
      if (identity === null) return
      const challenge = await google.findChallenge(id)
      if (challenge === null || challenge.status !== 'pending' || expired(challenge)) {
        sendApiError(response, 410, 'CHALLENGE_EXPIRED', 'This request has expired or was already answered.', request.requestId)
        return
      }
      if (!safeEqual(challenge.provider_subject, identity.googleSub)) {
        sendApiError(response, 403, 'GOOGLE_ACCOUNT_MISMATCH', 'Sign in with the same Google account you used on the other device.', request.requestId)
        return
      }
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json({ choices: challenge.choices, email: maskEmail(challenge.email) })
    },

    async confirm(request: Request, response: Response) {
      const id = challengeId(request, response)
      if (id === null) return
      const body = (request.body ?? {}) as Record<string, unknown>
      const picked = Number(body.number)
      if (!Number.isInteger(picked) || picked < 10 || picked > 99) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Pick one of the numbers.', request.requestId)
        return
      }
      const identity = await verifyOrRespond(request, response, body.id_token)
      if (identity === null) return
      const challenge = await google.findChallenge(id)
      if (challenge === null || challenge.status !== 'pending' || expired(challenge)) {
        sendApiError(response, 410, 'CHALLENGE_EXPIRED', 'This request has expired or was already answered.', request.requestId)
        return
      }
      if (!safeEqual(challenge.provider_subject, identity.googleSub)) {
        sendApiError(response, 403, 'GOOGLE_ACCOUNT_MISMATCH', 'Sign in with the same Google account you used on the other device.', request.requestId)
        return
      }
      const approved = picked === challenge.number
      if (!(await google.decideChallenge(challenge.id, approved, request.get('user-agent') ?? undefined))) {
        sendApiError(response, 410, 'CHALLENGE_EXPIRED', 'This request has expired or was already answered.', request.requestId)
        return
      }
      await security.recordAuthEvent({
        userId: null,
        surface: 'web',
        method: 'google',
        outcome: approved ? 'success' : 'failure',
        reason: approved ? 'signup_second_device_approved' : 'signup_second_device_wrong_number',
        ...meta(request),
      })
      response.status(200).json({
        status: approved ? 'approved' : 'denied',
        message: approved
          ? 'Confirmed. Go back to your other device to finish signing up.'
          : 'That number did not match, so the sign-up was stopped. If it wasn’t you, nothing else is needed.',
      })
    },
  }
}
