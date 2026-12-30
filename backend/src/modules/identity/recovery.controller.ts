import type { Request, Response } from 'express'
import type { DeliveryContextFor, Surface } from '../../platform/http/delivery-context.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import { generateOpaqueToken, sha256Hex } from '../../platform/http/rate-limit.ts'
import { keyedDigest, normalizeNumericCode } from '../../platform/security/codes.ts'
import type { IdentityRepository } from './identity.repository.ts'
import { CODE_DIGITS, type OneTimeCodeService } from './one-time-codes.ts'
import { hashPassword } from './passwords.ts'
import type { SecurityRepository } from './security.repository.ts'
import type { WhatsAppRequestsController } from './whatsapp-requests.controller.ts'
import type { UserRecord } from './identity.repository.ts'
import { isValidEmail, isValidPhone, optionalString, passwordPolicyError } from './validators.ts'

/**
 * Account recovery and activation with 8-digit codes (DEC-0041, FR-IAM-004).
 *
 * Forgot password: POST /auth/forgot-password sends a code by email or
 * WhatsApp → POST /auth/reset-password/verify exchanges the code for a
 * 10-minute reset token → POST /auth/reset-password sets the new password
 * (signs out every device). Responses never reveal whether an account exists.
 *
 * WhatsApp (DEC-0051): the person types their WhatsApp number and confirms
 * it, so the identifier must be a phone number. It is matched against the
 * digits of the stored number, and the code goes only to that stored number,
 * which is the number they confirmed. An email address is refused here.
 *
 * Activation: staff and ambassador accounts created by the Super Admin
 * activate with POST /auth/activate (email + code + new password).
 */

const RESET_TOKEN_TTL_MS = 10 * 60_000
const INVALID_CODE_MESSAGE = 'That code is wrong or has expired. Check the latest message, or ask for a new code.'
const PHONE_FORMAT_MESSAGE = {
  whatsapp: 'Enter your WhatsApp number in international format, e.g. +237 6XX XXX XXX.',
  sms: 'Enter your phone number in international format, e.g. +237 6XX XXX XXX.',
} as const

/** The admin portal marks its requests; everything else is the web app. */
export function surfaceOf(request: Request): Surface {
  return request.get('x-simbiz-admin') === '1' ? 'admin' : 'web'
}

function phoneDigits(value: string): string {
  return value.replace(/\D/g, '')
}

export interface RecoveryControllerDeps {
  repository: IdentityRepository
  security: SecurityRepository
  codes: OneTimeCodeService
  pepper: string
  /** WhatsApp codes by reply (DEC-0052). */
  whatsappRequests: WhatsAppRequestsController
  /** The reader's zone and app address for emails (DEC-0057). */
  deliveryContext: DeliveryContextFor
  /** Welcome email after a first activation (DEC-0057). */
  welcome?: (request: Request, user: UserRecord, kind: 'member' | 'staff') => Promise<void>
}

function meta(request: Request) {
  return { ip: request.ip ?? undefined, userAgent: request.get('user-agent') ?? undefined }
}

function passwordMessage(error: string): string {
  if (error === 'PASSWORD_TOO_SHORT') return 'Password must be at least 10 characters.'
  if (error === 'PASSWORD_TOO_LONG') return 'Password is too long.'
  return 'Password must contain at least one letter and one number.'
}

export function createRecoveryController(deps: RecoveryControllerDeps) {
  const { repository, security, codes, pepper, whatsappRequests, deliveryContext, welcome } = deps

  /** A phone number is matched by its digits; anything else by email or exact phone. */
  async function findAccount(identifier: string): Promise<UserRecord | null> {
    if (!isValidEmail(identifier) && isValidPhone(identifier)) return repository.findUserByPhoneDigits(phoneDigits(identifier))
    return repository.findUserByIdentifier(identifier)
  }

  return {
    /** Which channels are switched on platform-wide (says nothing about any account). */
    async options(_request: Request, response: Response) {
      response.status(200).json({
        channels: codes.channels(),
        // 'reply': the person messages the business number first (DEC-0052).
        whatsapp_delivery: codes.whatsapp()?.delivery ?? null,
        code_length: CODE_DIGITS,
      })
    },

    async forgotPassword(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const identifier = optionalString(body.identifier ?? body.email, 320)
      const channel = body.channel === 'whatsapp' ? 'whatsapp' : body.channel === 'sms' ? 'sms' : 'email'
      const byPhone = channel === 'whatsapp' || channel === 'sms'
      if (byPhone && (identifier === null || identifier === undefined || isValidEmail(identifier) || !isValidPhone(identifier))) {
        sendApiError(response, 400, 'VALIDATION_ERROR', PHONE_FORMAT_MESSAGE[channel], request.requestId)
        return
      }
      const available = codes.channels()[channel]
      if (!available) {
        sendApiError(response, 503, 'CHANNEL_UNAVAILABLE',
          channel === 'whatsapp' ? 'WhatsApp codes are not available right now. Choose another way.'
            : channel === 'sms' ? 'Text-message codes are not available right now. Choose another way.'
              : 'Email codes are not available right now. Choose another way.',
          request.requestId)
        return
      }
      const context = await deliveryContext(request, surfaceOf(request))
      if (channel === 'whatsapp' && codes.whatsapp()?.delivery === 'reply') {
        // The code goes out when the person's own WhatsApp message arrives.
        await whatsappRequests.start(request, response, identifier ?? '')
        return
      }
      // Same answer whatever happens next, so the form cannot reveal accounts.
      const generic = () => response.status(200).json({
        status: 'ok',
        channel,
        code_length: CODE_DIGITS,
        expires_in_seconds: 600,
        message: channel === 'whatsapp'
          ? 'If an account uses this number, we sent a code on WhatsApp.'
          : channel === 'sms'
            ? 'If an account uses this number, we sent a code by text message.'
            : 'If an account matches, we sent a code to its email address.',
      })
      if (identifier === null || identifier === undefined) {
        generic()
        return
      }
      // Reply before looking anything up, so response time cannot reveal
      // whether the account exists; the code is issued right after.
      generic()
      void (async () => {
        try {
          const user = byPhone
            ? await repository.findUserByPhoneDigits(phoneDigits(identifier))
            : await repository.findUserByIdentifier(identifier)
          if (user === null || user.status !== 'active') return
          const issued = await codes.issue({
            recipient: { id: user.id, email: user.email, phone: user.phone, display_name: user.display_name },
            purpose: 'password_reset',
            channel,
            context,
            ...meta(request),
          })
          await repository.insertAudit({
            actorUserId: user.id,
            action: 'auth.password_reset_requested',
            targetType: 'user',
            targetId: user.id,
            metadata: { channel, outcome: issued.status },
          })
        } catch (error) {
          console.error(JSON.stringify({ event: 'reset_code_delivery_failed', requestId: request.requestId, channel, errorType: error instanceof Error ? error.name : 'UnknownError' }))
        }
      })()
    },

    async verifyResetCode(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const identifier = optionalString(body.identifier ?? body.email, 320)
      const code = normalizeNumericCode(body.code, CODE_DIGITS)
      if (identifier === null || identifier === undefined || code === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `Enter your email or phone and the ${CODE_DIGITS}-digit code.`, request.requestId)
        return
      }
      const user = await findAccount(identifier)
      if (user === null || user.status !== 'active') {
        keyedDigest(pepper, 'password_reset', code)
        sendApiError(response, 400, 'INVALID_CODE', INVALID_CODE_MESSAGE, request.requestId)
        return
      }
      const result = await codes.verify(user.id, 'password_reset', code)
      if (result.status !== 'ok') {
        sendApiError(response, 400, 'INVALID_CODE', INVALID_CODE_MESSAGE, request.requestId)
        return
      }
      const resetToken = generateOpaqueToken(32)
      await repository.createPasswordResetToken({
        userId: user.id,
        tokenHash: sha256Hex(resetToken),
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        ...meta(request),
      })
      await repository.insertAudit({ actorUserId: user.id, action: 'auth.password_reset_code_verified', targetType: 'user', targetId: user.id })
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json({ reset_token: resetToken, expires_in_seconds: RESET_TOKEN_TTL_MS / 1000 })
    },

    async activate(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const code = normalizeNumericCode(body.code, CODE_DIGITS)
      if (!isValidEmail(body.email) || code === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `Enter your email and the ${CODE_DIGITS}-digit code from the activation email.`, request.requestId)
        return
      }
      const policyError = passwordPolicyError(body.password)
      if (policyError !== null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', passwordMessage(policyError), request.requestId)
        return
      }
      const user = await repository.findUserByIdentifier(String(body.email))
      if (user === null || user.status !== 'pending_activation') {
        keyedDigest(pepper, 'account_activation', code)
        sendApiError(response, 400, 'INVALID_CODE', INVALID_CODE_MESSAGE, request.requestId)
        return
      }
      const result = await codes.verify(user.id, 'account_activation', code)
      if (result.status !== 'ok') {
        sendApiError(response, 400, 'INVALID_CODE',
          result.status === 'locked' ? 'Too many wrong codes. Ask the Super Admin to send a new one.' : INVALID_CODE_MESSAGE,
          request.requestId)
        return
      }
      const activated = await security.activateAccount(user.id, await hashPassword(String(body.password)))
      if (!activated) {
        sendApiError(response, 409, 'ALREADY_ACTIVATED', 'This account is already activated. Sign in instead.', request.requestId)
        return
      }
      await repository.insertAudit({ actorUserId: user.id, action: 'user.activated', targetType: 'user', targetId: user.id })
      response.status(200).json({ status: 'activated', message: 'Your account is active. Sign in with your new password.' })
      if (welcome !== undefined) void welcome(request, user, surfaceOf(request) === 'admin' ? 'staff' : 'member')
    },
  }
}
