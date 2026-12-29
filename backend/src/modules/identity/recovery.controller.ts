import type { Request, Response } from 'express'
import { sendApiError } from '../../platform/http/errors.ts'
import { generateOpaqueToken, sha256Hex } from '../../platform/http/rate-limit.ts'
import { keyedDigest, normalizeNumericCode } from '../../platform/security/codes.ts'
import type { IdentityRepository } from './identity.repository.ts'
import { CODE_DIGITS, type OneTimeCodeService } from './one-time-codes.ts'
import { hashPassword } from './passwords.ts'
import type { SecurityRepository } from './security.repository.ts'
import { isValidEmail, optionalString, passwordPolicyError } from './validators.ts'

/**
 * Account recovery and activation with 8-digit codes (DEC-0041, FR-IAM-004).
 *
 * Forgot password: POST /auth/forgot-password sends a code by email or
 * WhatsApp → POST /auth/reset-password/verify exchanges the code for a
 * 10-minute reset token → POST /auth/reset-password sets the new password
 * (signs out every device). Responses never reveal whether an account exists.
 *
 * Activation: staff and ambassador accounts created by the Super Admin
 * activate with POST /auth/activate (email + code + new password).
 */

const RESET_TOKEN_TTL_MS = 10 * 60_000
const INVALID_CODE_MESSAGE = 'That code is wrong or has expired. Check the latest message, or ask for a new code.'

export interface RecoveryControllerDeps {
  repository: IdentityRepository
  security: SecurityRepository
  codes: OneTimeCodeService
  pepper: string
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
  const { repository, security, codes, pepper } = deps

  return {
    /** Which channels are switched on platform-wide (says nothing about any account). */
    async options(_request: Request, response: Response) {
      response.status(200).json({ channels: codes.channels(), code_length: CODE_DIGITS })
    },

    async forgotPassword(request: Request, response: Response) {
      const body = (request.body ?? {}) as Record<string, unknown>
      const identifier = optionalString(body.identifier ?? body.email, 320)
      const channel = body.channel === 'whatsapp' ? 'whatsapp' : 'email'
      const available = codes.channels()[channel]
      if (!available) {
        sendApiError(response, 503, 'CHANNEL_UNAVAILABLE',
          channel === 'whatsapp' ? 'WhatsApp codes are not available yet. Choose email.' : 'Email codes are not available yet.',
          request.requestId)
        return
      }
      // Same answer whatever happens next, so the form cannot reveal accounts.
      const generic = () => response.status(200).json({
        status: 'ok',
        channel,
        code_length: CODE_DIGITS,
        expires_in_seconds: 600,
        message: channel === 'whatsapp'
          ? 'If an account with a phone number matches, we sent a code on WhatsApp.'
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
          const user = await repository.findUserByIdentifier(identifier)
          if (user === null || user.status !== 'active') return
          const issued = await codes.issue({
            recipient: { id: user.id, email: user.email, phone: user.phone, display_name: user.display_name },
            purpose: 'password_reset',
            channel,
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
      const user = await repository.findUserByIdentifier(identifier)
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
    },
  }
}
