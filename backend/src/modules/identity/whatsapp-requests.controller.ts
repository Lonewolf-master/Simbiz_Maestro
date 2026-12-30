import type { Request, Response } from 'express'
import type { DeliveryContext } from '../../platform/http/delivery-context.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import { generateOpaqueToken, sha256Hex } from '../../platform/http/rate-limit.ts'
import { keyedDigest } from '../../platform/security/codes.ts'
import type { IdentityRepository } from './identity.repository.ts'
import { CODE_DIGITS, type OneTimeCodeService } from './one-time-codes.ts'
import type { WhatsAppRequestsRepository } from './whatsapp-requests.repository.ts'

/**
 * WhatsApp codes by reply (DEC-0052).
 *
 * Without an approved template, WhatsApp lets a business send plain text only
 * inside the 24-hour window that opens when the person messages it. So:
 *
 * 1. The person confirms their number; POST /auth/forgot-password creates a
 *    request and answers with a wa.me link that opens WhatsApp on the
 *    business number with a ready-made message.
 * 2. The person sends it. The webhook hands the message to `handleInbound`:
 *    the sender's number is matched to the newest waiting request for that
 *    number, and the code is sent as a text reply to the account whose stored
 *    phone has the same digits. A message from WhatsApp proves the person
 *    controls that number.
 * 3. The browser watches GET /auth/whatsapp-requests/:id (with the token it
 *    was given) until the reply has gone out, then asks for the code.
 *
 * The browser never learns whether an account exists: every answered request
 * looks the same. The person learns it on their own WhatsApp, which is fine,
 * because it is their number.
 */

export const WHATSAPP_REQUEST_TTL_MS = 15 * 60_000
const HELP_REPLY_EVERY_MS = 10 * 60_000
const DIGEST_PURPOSE = 'whatsapp_phone'

export const PREFILLED_TEXT = 'Hello SiMBBiZ, please send me a code to reset my password.'

const REPLIES = {
  noAccount: [
    'We could not find an active SiMBBiZ account with this WhatsApp number.',
    '',
    'Check the number saved on your account, or sign in another way.',
  ].join('\n'),
  throttled: 'You asked for a code a moment ago. Wait a minute, then start again from "Forgot password" in SiMBBiZ.',
  failed: 'Sorry, we could not create your code just now. Please start again from "Forgot password" in SiMBBiZ.',
  help: [
    'Hello! This number sends SiMBBiZ account codes only.',
    '',
    'To reset your password, open SiMBBiZ, choose "Forgot password", then WhatsApp, and follow the steps. Your code arrives here.',
  ].join('\n'),
} as const

export interface WhatsAppRequestsDeps {
  repository: IdentityRepository
  requests: WhatsAppRequestsRepository
  codes: OneTimeCodeService
  pepper: string
  /** WhatsApp codes carry no email; the context is only a formality here. */
  defaultContext: DeliveryContext
}

function digitsOf(value: string): string {
  return value.replace(/\D/g, '')
}

export function createWhatsAppRequestsController(deps: WhatsAppRequestsDeps) {
  const { repository, requests, codes, pepper } = deps
  /** Sender digest → when we last sent them the help text (in memory; a restart only resets it). */
  const helpSentAt = new Map<string, number>()

  const digest = (digits: string) => keyedDigest(pepper, DIGEST_PURPOSE, digits)

  async function reply(phoneDigits: string, text: string) {
    const sender = codes.whatsapp()
    if (sender === null) return
    try {
      await sender.sendText({ phone: phoneDigits, text })
    } catch (error) {
      console.error(JSON.stringify({ event: 'whatsapp_reply_failed', errorType: error instanceof Error ? error.name : 'UnknownError' }))
    }
  }

  return {
    /**
     * Step 1, called by POST /auth/forgot-password in reply mode. Same answer
     * for every number; 503 when WhatsApp cannot be offered right now (no
     * business number known).
     */
    async start(request: Request, response: Response, phone: string): Promise<void> {
      const sender = codes.whatsapp()
      const business = sender === null ? null : await sender.businessNumber()
      if (sender === null || business === null) {
        sendApiError(response, 503, 'CHANNEL_UNAVAILABLE', 'WhatsApp codes are not available right now. Please try again later.', request.requestId)
        return
      }
      const token = generateOpaqueToken(32)
      const created = await requests.create({ phoneDigest: digest(digitsOf(phone)), tokenHash: sha256Hex(token), ttlMs: WHATSAPP_REQUEST_TTL_MS })
      void requests.purgeOld().catch(() => undefined)
      response.setHeader('Cache-Control', 'no-store')
      response.status(202).json({
        status: 'awaiting_message',
        channel: 'whatsapp',
        delivery: 'reply',
        request_id: created.id,
        request_token: token,
        business_number: `+${business}`,
        prefilled_text: PREFILLED_TEXT,
        whatsapp_url: `https://wa.me/${business}?text=${encodeURIComponent(PREFILLED_TEXT)}`,
        expires_in_seconds: WHATSAPP_REQUEST_TTL_MS / 1000,
        code_length: CODE_DIGITS,
        message: 'Send us the WhatsApp message from this number. We reply with your code.',
      })
    },

    /** Step 3: GET /auth/whatsapp-requests/:id with the x-request-token header. */
    async status(request: Request, response: Response) {
      const id = String(request.params.id ?? '')
      const token = request.get('x-request-token') ?? ''
      if (!/^[0-9a-f-]{36}$/i.test(id) || token.length < 20 || token.length > 200) {
        sendApiError(response, 404, 'NOT_FOUND', 'This request was not found. Start again.', request.requestId)
        return
      }
      const found = await requests.findForWatcher(id, sha256Hex(token))
      if (found === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'This request was not found. Start again.', request.requestId)
        return
      }
      const status = found.status === 'answered'
        ? 'answered'
        : found.status === 'superseded' ? 'replaced' : found.expires_at.getTime() <= Date.now() ? 'expired' : 'waiting'
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).json({
        status,
        expires_at: found.expires_at.toISOString(),
        message: status === 'answered'
          ? 'We replied on WhatsApp. If an account uses this number, your code is in that chat.'
          : status === 'waiting' ? 'Waiting for your WhatsApp message.' : 'This request is no longer active. Start again.',
      })
    },

    /** Step 2: a message someone sent to the business number (from the webhook). */
    async handleInbound(message: { providerMessageId: string; from: string }): Promise<void> {
      if (codes.whatsapp()?.delivery !== 'reply') return
      if (await requests.seenInbound(message.providerMessageId)) return
      const digits = digitsOf(message.from)
      const phoneDigest = digest(digits)
      const requestId = await requests.claim(phoneDigest, message.providerMessageId)

      if (requestId === null) {
        // Not part of a code request: point them to the app, at most every 10 minutes.
        const last = helpSentAt.get(phoneDigest) ?? 0
        if (Date.now() - last < HELP_REPLY_EVERY_MS) return
        helpSentAt.set(phoneDigest, Date.now())
        if (helpSentAt.size > 10_000) helpSentAt.clear()
        await reply(digits, REPLIES.help)
        return
      }

      const user = await repository.findUserByPhoneDigits(digits)
      if (user === null || user.status !== 'active') {
        await requests.setOutcome(requestId, 'no_account')
        await reply(digits, REPLIES.noAccount)
        return
      }
      try {
        const issued = await codes.issue({
          recipient: { id: user.id, email: user.email, phone: user.phone, display_name: user.display_name },
          purpose: 'password_reset',
          channel: 'whatsapp',
          context: deps.defaultContext,
        })
        if (issued.status === 'sent') {
          await requests.setOutcome(requestId, 'code_sent')
        } else if (issued.status === 'throttled') {
          await requests.setOutcome(requestId, 'throttled')
          await reply(digits, REPLIES.throttled)
        } else {
          await requests.setOutcome(requestId, 'failed')
          await reply(digits, REPLIES.failed)
        }
        await repository.insertAudit({
          actorUserId: user.id,
          action: 'auth.password_reset_requested',
          targetType: 'user',
          targetId: user.id,
          metadata: { channel: 'whatsapp', delivery: 'reply', outcome: issued.status },
        })
      } catch (error) {
        await requests.setOutcome(requestId, 'failed')
        console.error(JSON.stringify({ event: 'reset_code_delivery_failed', channel: 'whatsapp', errorType: error instanceof Error ? error.name : 'UnknownError' }))
      }
    },
  }
}

export type WhatsAppRequestsController = ReturnType<typeof createWhatsAppRequestsController>
