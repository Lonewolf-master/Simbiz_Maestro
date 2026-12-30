import type { AppConfig } from '../config/config.ts'
import { createBrevoClient, type BrevoClient } from './brevo.ts'

export interface SmsMessage {
  /** International number, e.g. +237671234567. */
  to: string
  text: string
  tag?: string
}

/**
 * Outgoing account SMS (SMS_DELIVERY, DEC-0057):
 * - 'brevo'    Brevo transactional SMS (paid per message; needs SMS credits).
 * - 'log'      development/test only: written to the server log.
 * - 'disabled' the default; the SMS channel is not offered.
 */
export interface SmsSender {
  readonly available: boolean
  readonly mode: 'brevo' | 'log' | 'disabled'
  send(message: SmsMessage): Promise<void>
}

export function createSmsSender(
  config: Pick<AppConfig, 'smsDelivery' | 'nodeEnv' | 'brevoApiKey' | 'smsSender'>,
  options: { brevo?: BrevoClient } = {},
): SmsSender {
  if (config.smsDelivery === 'brevo' && (config.brevoApiKey !== undefined || options.brevo !== undefined)) {
    const brevo = options.brevo ?? createBrevoClient({ apiKey: config.brevoApiKey ?? '' })
    return {
      available: true,
      mode: 'brevo',
      async send(message) {
        const result = await brevo.sendSms({
          sender: config.smsSender,
          recipient: message.to,
          content: message.text,
          ...(message.tag !== undefined ? { tag: message.tag } : {}),
        })
        console.log(JSON.stringify({ event: 'sms_sent', provider: 'brevo', messageId: result.messageId, tag: message.tag ?? null }))
      },
    }
  }
  if (config.smsDelivery === 'log' && config.nodeEnv !== 'production') {
    return {
      available: true,
      mode: 'log',
      async send(message) {
        console.log(JSON.stringify({ event: 'sms_dev_only', note: 'SMS_DELIVERY=log: development stand-in for Brevo SMS.', to: message.to, text: message.text }))
      },
    }
  }
  return {
    available: false,
    mode: 'disabled',
    async send() {
      throw new Error('SMS delivery is not configured.')
    },
  }
}
