import type { AppConfig } from '../config/config.ts'

export interface EmailMessage {
  to: string
  subject: string
  text: string
}

/**
 * Outgoing account email (activation and password-reset codes). No email
 * provider is connected yet (EMAIL_DELIVERY):
 * - 'log'      development/test only: the message is written to the server
 *              log so flows can be exercised locally. Refused in production.
 * - 'disabled' nothing is sent; `available` is false so callers can refuse
 *              politely instead of creating codes nobody receives.
 * A real provider adapter plugs in here later without touching callers.
 */
export interface EmailSender {
  readonly available: boolean
  readonly mode: 'log' | 'disabled'
  send(message: EmailMessage): Promise<void>
}

export function createEmailSender(config: Pick<AppConfig, 'emailDelivery' | 'nodeEnv'>): EmailSender {
  if (config.emailDelivery === 'log' && config.nodeEnv !== 'production') {
    return {
      available: true,
      mode: 'log',
      async send(message) {
        console.log(JSON.stringify({
          event: 'email_dev_only',
          note: 'EMAIL_DELIVERY=log: development stand-in for a real email provider.',
          to: message.to,
          subject: message.subject,
          text: message.text,
        }))
      },
    }
  }
  return {
    available: false,
    mode: 'disabled',
    async send() {
      throw new Error('Email delivery is not configured.')
    },
  }
}
