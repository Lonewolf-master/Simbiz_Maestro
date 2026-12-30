import type { Request, Response } from 'express'
import type { DeliveryContextFor } from '../../platform/http/delivery-context.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import { generateOpaqueToken, sha256Hex } from '../../platform/http/rate-limit.ts'
import { maskEmail } from '../../platform/security/codes.ts'
import type { AccountMessages } from './account-messages.ts'
import type { EmailVerification, EmailVerificationRepository } from './email-verification.repository.ts'
import type { IdentityRepository, UserRecord } from './identity.repository.ts'
import { challengeNumbers } from './number-match.ts'
import type { SecurityRepository } from './security.repository.ts'

/**
 * Email verification for accounts made with email and password (DEC-0057).
 * It reuses the number match of the Google second-device check (DEC-0043):
 *
 *   sign-up screen: POST /auth/register or /auth/login → 202 with a number and
 *                   a device token; GET /auth/email-verifications/:id watches;
 *                   POST …/:id/complete signs in once the pick was right;
 *                   POST …/:id/resend sends a new link (the old one stops).
 *   emailed link:   POST …/:id/choices {token} → three numbers;
 *                   POST …/:id/confirm {token, number} → one try.
 *
 * The right pick verifies the email. A wrong pick stops the check; signing in
 * again starts a new one. The welcome email goes out when the account is
 * first signed in after verification.
 */

export const VERIFICATION_TTL_MS = 30 * 60_000
export const RESEND_AFTER_MS = 60_000
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const GONE = 'This confirmation link has expired or was already used. Sign in again to get a new one.'

export interface EmailVerificationControllerDeps {
  repository: IdentityRepository
  security: SecurityRepository
  verifications: EmailVerificationRepository
  messages: AccountMessages
  deliveryContext: DeliveryContextFor
  issueSession(response: Response, userId: string, request: Request): Promise<{ body: object } | null>
}

function secondsLeft(record: EmailVerification): number {
  return Math.max(0, Math.round((record.expires_at.getTime() - Date.now()) / 1000))
}

function resendIn(record: EmailVerification): number {
  const from = (record.emailed_at ?? record.created_at).getTime()
  return Math.max(0, Math.ceil((from + RESEND_AFTER_MS - Date.now()) / 1000))
}

function meta(request: Request) {
  return { ip: request.ip ?? undefined, userAgent: request.get('user-agent') ?? undefined }
}

export function createEmailVerificationController(deps: EmailVerificationControllerDeps) {
  const { repository, security, verifications, messages, deliveryContext, issueSession } = deps

  async function sendLink(request: Request, user: UserRecord, record: EmailVerification, linkToken: string): Promise<boolean> {
    try {
      await messages.verifyEmail(user, await deliveryContext(request, 'web'), { id: record.id, token: linkToken, ttlMinutes: Math.round(VERIFICATION_TTL_MS / 60_000) })
      await verifications.markEmailed(record.id)
      return true
    } catch (error) {
      console.error(JSON.stringify({ event: 'verification_email_failed', requestId: request.requestId, errorType: error instanceof Error ? error.name : 'UnknownError', code: (error as { code?: unknown }).code ?? null }))
      return false
    }
  }

  /** The welcome email, once per account; never fails the caller. */
  async function welcome(request: Request, user: UserRecord, kind: 'member' | 'staff'): Promise<void> {
    try {
      if (!messages.emailAvailable || !(await verifications.claimWelcome(user.id))) return
      await messages.welcome(user, await deliveryContext(request, kind === 'staff' ? 'admin' : 'web'), kind)
    } catch (error) {
      console.error(JSON.stringify({ event: 'welcome_email_failed', errorType: error instanceof Error ? error.name : 'UnknownError', code: (error as { code?: unknown }).code ?? null }))
    }
  }

  function id(request: Request, response: Response): string | null {
    const value = String(request.params.id ?? '')
    if (!UUID_PATTERN.test(value)) {
      sendApiError(response, 404, 'NOT_FOUND', GONE, request.requestId)
      return null
    }
    return value
  }

  async function byLink(request: Request, response: Response): Promise<EmailVerification | null> {
    const key = id(request, response)
    if (key === null) return null
    const token = typeof request.body?.token === 'string' ? request.body.token : ''
    const record = token === '' ? null : await verifications.findByLinkToken(key, sha256Hex(token))
    if (record === null || record.status !== 'pending' || record.expires_at.getTime() <= Date.now()) {
      sendApiError(response, 410, 'VERIFICATION_EXPIRED', GONE, request.requestId)
      return null
    }
    return record
  }

  async function byDevice(request: Request, response: Response, token: string): Promise<EmailVerification | null> {
    const key = id(request, response)
    if (key === null) return null
    const record = token === '' ? null : await verifications.findByDeviceToken(key, sha256Hex(token))
    if (record === null) {
      sendApiError(response, 404, 'NOT_FOUND', GONE, request.requestId)
      return null
    }
    return record
  }

  return {
    /**
     * Answers a sign-up or sign-in that still needs the email confirmed: 202
     * with the number to show. Signing in again within a minute keeps the same
     * check and link (no second email); later, a new link is sent.
     */
    async start(request: Request, response: Response, user: UserRecord, httpStatus: 201 | 202 = 202) {
      await verifications.purgeOld()
      const deviceToken = generateOpaqueToken(32)
      const latest = await verifications.latestPending(user.id)
      let record: EmailVerification
      let emailSent = true
      if (latest !== null && resendIn(latest) > 0 && (await verifications.replaceDeviceToken(latest.id, sha256Hex(deviceToken)))) {
        record = latest
      } else {
        const linkToken = generateOpaqueToken(32)
        const { number, choices } = challengeNumbers()
        record = await verifications.create({
          userId: user.id,
          deviceTokenHash: sha256Hex(deviceToken),
          linkTokenHash: sha256Hex(linkToken),
          number,
          choices,
          ttlMs: VERIFICATION_TTL_MS,
          userAgent: request.get('user-agent') ?? undefined,
        })
        emailSent = await sendLink(request, user, record, linkToken)
      }
      await repository.insertAudit({ actorUserId: user.id, action: 'auth.email_verification_started', targetType: 'user', targetId: user.id, metadata: { email_sent: emailSent } })
      response.setHeader('Cache-Control', 'no-store')
      response.status(httpStatus === 201 ? 201 : 202).json({
        status: 'verification_required',
        verification: {
          id: record.id,
          token: deviceToken,
          number: record.number,
          email: maskEmail(user.email),
          email_sent: emailSent,
          expires_in_seconds: secondsLeft(record),
          resend_in_seconds: emailSent ? resendIn(record) : 0,
        },
      })
    },

    async status(request: Request, response: Response) {
      const record = await byDevice(request, response, request.get('x-verification-token') ?? '')
      if (record === null) return
      response.setHeader('Cache-Control', 'no-store')
      const expired = record.status === 'pending' && record.expires_at.getTime() <= Date.now()
      response.status(200).json({
        status: expired ? 'expired' : record.status,
        expires_in_seconds: secondsLeft(record),
        resend_in_seconds: resendIn(record),
      })
    },

    async resend(request: Request, response: Response) {
      const record = await byDevice(request, response, typeof request.body?.token === 'string' ? request.body.token : '')
      if (record === null) return
      if (record.status !== 'pending' || record.expires_at.getTime() <= Date.now()) {
        sendApiError(response, 410, 'VERIFICATION_EXPIRED', GONE, request.requestId)
        return
      }
      const wait = resendIn(record)
      if (record.emailed_at !== null && wait > 0) {
        response.setHeader('Retry-After', String(wait))
        sendApiError(response, 429, 'TOO_SOON', `You can ask for a new link in ${wait} seconds.`, request.requestId)
        return
      }
      const user = await repository.findUserById(record.user_id)
      if (user === null) {
        sendApiError(response, 410, 'VERIFICATION_EXPIRED', GONE, request.requestId)
        return
      }
      const linkToken = generateOpaqueToken(32)
      await verifications.replaceLinkToken(record.id, sha256Hex(linkToken))
      const sent = await sendLink(request, user, record, linkToken)
      if (!sent) {
        sendApiError(response, 502, 'EMAIL_NOT_SENT', 'The email could not be sent. Please try again in a moment.', request.requestId)
        return
      }
      response.status(200).json({ status: 'sent', resend_in_seconds: Math.round(RESEND_AFTER_MS / 1000) })
    },

    /** The emailed link: the three numbers to pick from. */
    async choices(request: Request, response: Response) {
      const record = await byLink(request, response)
      if (record === null) return
      const user = await repository.findUserById(record.user_id)
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json({ choices: record.choices, email: user === null ? '' : maskEmail(user.email), expires_in_seconds: secondsLeft(record) })
    },

    async confirm(request: Request, response: Response) {
      const picked = Number(request.body?.number)
      if (!Number.isInteger(picked) || picked < 10 || picked > 99) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Pick one of the numbers.', request.requestId)
        return
      }
      const record = await byLink(request, response)
      if (record === null) return
      const approved = picked === record.number
      const userId = await verifications.decide(record.id, approved, request.get('user-agent') ?? undefined)
      if (userId === null) {
        sendApiError(response, 410, 'VERIFICATION_EXPIRED', GONE, request.requestId)
        return
      }
      await security.recordAuthEvent({
        userId,
        surface: 'web',
        method: 'password',
        outcome: approved ? 'success' : 'failure',
        reason: approved ? 'email_verified' : 'email_verification_wrong_number',
        ...meta(request),
      })
      await repository.insertAudit({ actorUserId: userId, action: approved ? 'auth.email_verified' : 'auth.email_verification_denied', targetType: 'user', targetId: userId })
      response.status(200).json({
        status: approved ? 'approved' : 'denied',
        message: approved
          ? 'Email confirmed. Your sign-up screen now continues to SiMBBiZ by itself.'
          : 'That number did not match, so this confirmation was stopped. If it wasn’t you, nothing else is needed.',
      })
    },

    /** The signing-up screen, after the right pick: the session, and the welcome email. */
    async complete(request: Request, response: Response) {
      const record = await byDevice(request, response, typeof request.body?.token === 'string' ? request.body.token : '')
      if (record === null) return
      if (record.status === 'pending') {
        sendApiError(response, 409, 'VERIFICATION_PENDING', 'Open the link in the email and tap the number first.', request.requestId)
        return
      }
      if (record.status === 'denied') {
        sendApiError(response, 403, 'VERIFICATION_DENIED', 'The number picked did not match. Sign in again to get a new link.', request.requestId)
        return
      }
      if (record.status !== 'approved' || !(await verifications.complete(record.id))) {
        sendApiError(response, 410, 'VERIFICATION_EXPIRED', GONE, request.requestId)
        return
      }
      const user = await repository.findUserById(record.user_id)
      if (user === null || user.status !== 'active') {
        sendApiError(response, 403, 'ACCOUNT_INACTIVE', 'This account is not active.', request.requestId)
        return
      }
      await repository.resetLoginFailures(user.id)
      await repository.updateLastLogin(user.id)
      await security.recordAuthEvent({ userId: user.id, surface: 'web', method: 'password', outcome: 'success', ...meta(request) })
      await repository.insertAudit({ actorUserId: user.id, action: 'auth.login', targetType: 'user', targetId: user.id, metadata: { method: 'password', after: 'email_verification' } })
      const session = await issueSession(response, user.id, request)
      if (session === null) return
      response.status(200).json(session.body)
      void welcome(request, user, 'member')
    },

    welcome,
  }
}

export type EmailVerificationController = ReturnType<typeof createEmailVerificationController>
