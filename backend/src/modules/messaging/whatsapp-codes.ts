import type { WhatsAppClient } from '../../platform/messaging/whatsapp.ts'
import type { MessagePurpose, MessagingRepository } from './messaging.repository.ts'

/**
 * Sends one-time codes over WhatsApp and records the message for delivery
 * tracking. Matches the identity module's CodeWhatsAppSender contract
 * structurally, so neither module imports the other's internals.
 */
export interface WhatsAppCodeSender {
  readonly available: boolean
  sendCode(input: { userId: string; phone: string; code: string; purpose: MessagePurpose }): Promise<void>
}

const RETENTION_DAYS = 90
const PURGE_EVERY_MS = 60 * 60_000

export function createWhatsAppCodeSender(deps: { client: WhatsAppClient; repository: MessagingRepository; now?: () => number }): WhatsAppCodeSender {
  const now = deps.now ?? Date.now
  let lastPurge = 0

  return {
    available: true,
    async sendCode({ userId, phone, code, purpose }) {
      const { providerMessageId } = await deps.client.sendAuthCode({ to: phone, code })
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
  }
}
