import type { AppConfig } from '../config/config.ts'
import { createBrevoClient, type BrevoClient } from './brevo.ts'

export interface EmailMessage {
  to: string
  toName?: string
  subject: string
  /** Plain-text part; always present. */
  text: string
  /** HTML part (email-layout.ts). */
  html?: string
  /** Brevo tags, for delivery statistics. */
  tags?: string[]
}

/**
 * Outgoing account email (EMAIL_DELIVERY, DEC-0057):
 * - 'brevo'    sent through Brevo's transactional email API.
 * - 'log'      development/test only: subject and text go to the server log
 *              so flows can be exercised locally. Refused in production.
 * - 'disabled' nothing is sent; `available` is false so callers can refuse
 *              politely instead of creating codes nobody receives.
 *
 * Addresses on reserved test domains (.test, .example, .invalid, .localhost,
 * example.com/net/org) are never handed to Brevo: they cannot receive mail,
 * and bounces would hurt the sender's reputation.
 */
export interface EmailSender {
  readonly available: boolean
  readonly mode: 'brevo' | 'log' | 'disabled'
  send(message: EmailMessage): Promise<void>
}

const RESERVED_DOMAIN = /(\.(test|example|invalid|localhost)|@example\.(com|net|org))$/i

export function isReservedAddress(address: string): boolean {
  return RESERVED_DOMAIN.test(address.trim())
}

type EmailConfig = Pick<AppConfig, 'emailDelivery' | 'nodeEnv' | 'brevoApiKey' | 'emailFromName'> & Partial<Pick<AppConfig, 'emailFromAddress'>>

export function createEmailSender(config: EmailConfig, options: { brevo?: BrevoClient } = {}): EmailSender {
  if (config.emailDelivery === 'brevo' && (config.brevoApiKey !== undefined || options.brevo !== undefined)) {
    const brevo = options.brevo ?? createBrevoClient({ apiKey: config.brevoApiKey ?? '' })
    const sender = async () => {
      if (config.emailFromAddress !== undefined) return { email: config.emailFromAddress, name: config.emailFromName }
      const found = await brevo.defaultSender()
      if (found === null) throw new Error('No active sender is verified in Brevo. Set EMAIL_FROM_ADDRESS to a verified sender.')
      return { email: found.email, name: config.emailFromName }
    }
    return {
      available: true,
      mode: 'brevo',
      async send(message) {
        if (isReservedAddress(message.to)) {
          console.log(JSON.stringify({ event: 'email_skipped_reserved_domain', subject: message.subject }))
          return
        }
        const result = await brevo.sendEmail({
          sender: await sender(),
          to: message.toName !== undefined ? { email: message.to, name: message.toName } : { email: message.to },
          subject: message.subject,
          html: message.html ?? `<pre style="font-family:inherit;white-space:pre-wrap">${message.text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] ?? c)}</pre>`,
          text: message.text,
          ...(message.tags !== undefined ? { tags: message.tags } : {}),
        })
        console.log(JSON.stringify({ event: 'email_sent', provider: 'brevo', messageId: result.messageId, tags: message.tags ?? [] }))
      },
    }
  }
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
