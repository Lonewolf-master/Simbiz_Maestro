import type { WhatsAppClient, WhatsAppCodeDelivery } from '../../platform/messaging/whatsapp.ts'
import type { MessagePurpose, MessagingRepository } from './messaging.repository.ts'

/**
 * Sends one-time codes over WhatsApp and records the message for delivery
 * tracking. Matches the identity module's CodeWhatsAppSender contract
 * structurally, so neither module imports the other's internals.
 *
 * With delivery 'reply' (DEC-0052) the code goes out as a plain text reply,
 * which WhatsApp allows only inside the 24-hour window opened by the person's
 * own message; 'template' uses the approved authentication template.
 */
export interface WhatsAppCodeSender {
  readonly available: boolean
  readonly delivery: WhatsAppCodeDelivery
  sendCode(input: { userId: string; phone: string; code: string; purpose: MessagePurpose }): Promise<void>
  /** A plain text reply (inside the 24-hour window); not tracked. */
  sendText(input: { phone: string; text: string }): Promise<void>
  /** The number people message (digits), or null when it is not known yet. */
  businessNumber(): Promise<string | null>
}

const RETENTION_DAYS = 90
const PURGE_EVERY_MS = 60 * 60_000
const NUMBER_RETRY_MS = 60_000

function codeText(code: string, purpose: MessagePurpose): string {
  const what = purpose === 'account_activation' ? 'account activation code' : 'password reset code'
  return [
    `Your SiMBBiZ ${what} is ${code}`,
    '',
    'It expires in 10 minutes and works once. Never share it: SiMBBiZ staff will never ask for it.',
    'If you did not ask for this code, ignore this message. Your password stays the same.',
  ].join('\n')
}

export function createWhatsAppCodeSender(deps: {
  client: WhatsAppClient
  repository: MessagingRepository
  delivery: WhatsAppCodeDelivery
  configuredBusinessNumber?: string
  now?: () => number
}): WhatsAppCodeSender {
  const now = deps.now ?? Date.now
  let lastPurge = 0
  let knownNumber: string | null = deps.configuredBusinessNumber ?? null
  let lastLookup = Number.NEGATIVE_INFINITY

  return {
    available: true,
    delivery: deps.delivery,
    async sendCode({ userId, phone, code, purpose }) {
      const { providerMessageId } = deps.delivery === 'template'
        ? await deps.client.sendAuthCode({ to: phone, code })
        : await deps.client.sendText({ to: phone, body: codeText(code, purpose) })
      // The code is already on its way; failing to record it must not make
      // the caller withdraw a code the person can see.
      try {
        await deps.repository.recordAccepted({ userId, purpose, providerMessageId })
        if (now() - lastPurge > PURGE_EVERY_MS) {
          lastPurge = now()
          await deps.repository.purgeOlderThan(RETENTION_DAYS)
        }
      } catch (error) {
        console.error(JSON.stringify({ event: 'whatsapp_message_record_failed', errorType: error instanceof Error ? error.name : 'UnknownError' }))
      }
    },
    async sendText({ phone, text }) {
      await deps.client.sendText({ to: phone, body: text })
    },
    async businessNumber() {
      if (knownNumber !== null) return knownNumber
      if (now() - lastLookup < NUMBER_RETRY_MS) return null
      lastLookup = now()
      knownNumber = await deps.client.fetchBusinessNumber()
      if (knownNumber === null) console.warn(JSON.stringify({ event: 'whatsapp_business_number_unknown', note: 'Set WHATSAPP_BUSINESS_NUMBER, or check the access token.' }))
      return knownNumber
    },
  }
}
