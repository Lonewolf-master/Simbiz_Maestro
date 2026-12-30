import type { DeliveryContext } from '../../platform/http/delivery-context.ts'
import type { AccountMessages } from './account-messages.ts'
import { digestsEqual, generateNumericCode, keyedDigest, maskEmail, maskPhone } from '../../platform/security/codes.ts'
import type { CodeChannel, CodePurpose, SecurityRepository } from './security.repository.ts'

/**
 * 8-digit one-time codes for account activation and password reset.
 *
 * - Codes come from crypto.randomInt and are stored only as a keyed HMAC.
 * - The newest code for a purpose supersedes all older ones.
 * - Each code allows a limited number of wrong guesses, then locks.
 * - Issuing is rate limited per account (cooldown and window cap) on top of
 *   the per-IP limiter on the routes.
 * - Verification is single use; consumption is an atomic conditional update.
 */

export const CODE_DIGITS = 8

interface Policy {
  ttlMs: number
  maxAttempts: number
  cooldownMs: number
  windowMs: number
  maxPerWindow: number
}

export const CODE_POLICIES: Record<CodePurpose, Policy> = {
  password_reset: { ttlMs: 10 * 60_000, maxAttempts: 5, cooldownMs: 60_000, windowMs: 60 * 60_000, maxPerWindow: 5 },
  account_activation: { ttlMs: 24 * 60 * 60_000, maxAttempts: 5, cooldownMs: 60_000, windowMs: 24 * 60 * 60_000, maxPerWindow: 10 },
}

/** Sends a code over WhatsApp; wired in when the WhatsApp Cloud API is configured. */
export interface CodeWhatsAppSender {
  readonly available: boolean
  /** 'reply': a text reply after the person messages us (DEC-0052); 'template': an authentication template. */
  readonly delivery: 'reply' | 'template'
  sendCode(input: { userId: string; phone: string; code: string; purpose: CodePurpose }): Promise<void>
  /** A plain text reply inside the 24-hour window. */
  sendText(input: { phone: string; text: string }): Promise<void>
  /** The business number people message (digits), or null when unknown. */
  businessNumber(): Promise<string | null>
}

export interface CodeRecipient {
  id: string
  email: string
  phone: string | null
  display_name: string
}

export type IssueResult =
  | { status: 'sent'; channel: CodeChannel; destination: string; expiresAt: Date }
  | { status: 'throttled'; retryAfterSeconds: number }
  | { status: 'unavailable'; channel: CodeChannel }

export type VerifyResult =
  | { status: 'ok' }
  | { status: 'invalid'; attemptsLeft: number }
  | { status: 'expired' }
  | { status: 'locked' }

export interface OneTimeCodeServiceDeps {
  security: SecurityRepository
  pepper: string
  /** Email and SMS (DEC-0057). */
  messages: AccountMessages
  whatsapp?: CodeWhatsAppSender
}

export function createOneTimeCodeService(deps: OneTimeCodeServiceDeps) {
  const { security, pepper, messages, whatsapp } = deps

  function channelAvailable(channel: CodeChannel, recipient: CodeRecipient): boolean {
    if (channel === 'email') return messages.emailAvailable
    if (channel === 'sms') return messages.smsAvailable && recipient.phone !== null
    return whatsapp?.available === true && recipient.phone !== null
  }

  return {
    channels() {
      return { email: messages.emailAvailable, sms: messages.smsAvailable, whatsapp: whatsapp?.available === true }
    },

    /** The WhatsApp sender, when the channel is on. */
    whatsapp(): CodeWhatsAppSender | null {
      return whatsapp?.available === true ? whatsapp : null
    },

    async issue(input: {
      recipient: CodeRecipient
      purpose: CodePurpose
      channel: CodeChannel
      /** The reader's time zone and app address, for the email (DEC-0057). */
      context: DeliveryContext
      createdBy?: string | null
      ip?: string | undefined
      userAgent?: string | undefined
    }): Promise<IssueResult> {
      const { recipient, purpose, channel } = input
      const policy = CODE_POLICIES[purpose]
      if (!channelAvailable(channel, recipient)) return { status: 'unavailable', channel }

      const stats = await security.codeIssueStats(recipient.id, purpose, policy.windowMs)
      if (stats.lastCreatedAt !== null) {
        const elapsed = Date.now() - stats.lastCreatedAt.getTime()
        if (elapsed < policy.cooldownMs) {
          return { status: 'throttled', retryAfterSeconds: Math.ceil((policy.cooldownMs - elapsed) / 1000) }
        }
      }
      if (stats.countInWindow >= policy.maxPerWindow) {
        return { status: 'throttled', retryAfterSeconds: Math.ceil(policy.windowMs / 1000) }
      }

      const code = generateNumericCode(CODE_DIGITS)
      const created = await security.createCode({
        userId: recipient.id,
        purpose,
        channel,
        codeHash: keyedDigest(pepper, purpose, code),
        ttlMs: policy.ttlMs,
        maxAttempts: policy.maxAttempts,
        createdBy: input.createdBy ?? null,
        ip: input.ip,
        userAgent: input.userAgent,
      })

      try {
        if (channel === 'email') {
          await messages.codeEmail(recipient, input.context, purpose, code)
        } else if (channel === 'sms') {
          await messages.codeSms(recipient.phone ?? '', purpose, code)
        } else {
          await whatsapp?.sendCode({ userId: recipient.id, phone: recipient.phone ?? '', code, purpose })
        }
      } catch (error) {
        // A code nobody received must not stay valid.
        await security.supersedeCodes(recipient.id, purpose)
        throw error
      }

      return {
        status: 'sent',
        channel,
        destination: channel === 'email' ? maskEmail(recipient.email) : maskPhone(recipient.phone ?? ''),
        expiresAt: created.expires_at,
      }
    },

    async verify(userId: string, purpose: CodePurpose, code: string): Promise<VerifyResult> {
      const record = await security.findActiveCode(userId, purpose)
      if (record === null) return { status: 'expired' }
      if (record.attempts >= record.max_attempts) return { status: 'locked' }
      if (record.expires_at.getTime() <= Date.now()) return { status: 'expired' }

      if (!digestsEqual(record.code_hash, keyedDigest(pepper, purpose, code))) {
        const attempts = await security.registerFailedAttempt(record.id)
        const attemptsLeft = Math.max(0, record.max_attempts - attempts)
        return attemptsLeft === 0 ? { status: 'locked' } : { status: 'invalid', attemptsLeft }
      }
      return (await security.consumeCode(record.id)) ? { status: 'ok' } : { status: 'expired' }
    },
  }
}

export type OneTimeCodeService = ReturnType<typeof createOneTimeCodeService>
