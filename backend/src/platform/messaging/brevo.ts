/**
 * Brevo transactional email and SMS (DEC-0057).
 *
 * - Email: POST https://api.brevo.com/v3/smtp/email → 201 { messageId }.
 * - SMS:   POST https://api.brevo.com/v3/transactionalSMS/send → 201 { messageId }.
 * - Sender: EMAIL_FROM_ADDRESS when set, otherwise the first active sender
 *   verified in the Brevo account (GET /v3/senders), read once and kept.
 *
 * The API key travels only in the `api-key` header. Errors carry Brevo's
 * status and error code, never the message content or the recipient, so they
 * are safe to log.
 */

const BREVO_API = 'https://api.brevo.com/v3'
const DEFAULT_TIMEOUT_MS = 10_000

export class BrevoError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string) {
    super(`Brevo request failed (${status}${code !== '' ? `, ${code}` : ''}).`)
    this.name = 'BrevoError'
    this.status = status
    this.code = code
  }
}

export interface BrevoEmail {
  sender: { email: string; name: string }
  to: { email: string; name?: string }
  subject: string
  html: string
  text: string
  tags?: string[]
}

export interface BrevoSms {
  sender: string
  /** International number; Brevo takes the digits, country code first. */
  recipient: string
  content: string
  tag?: string
}

export interface BrevoClient {
  sendEmail(email: BrevoEmail): Promise<{ messageId: string }>
  sendSms(sms: BrevoSms): Promise<{ messageId: string }>
  /** The first active verified sender address in the account, or null. */
  defaultSender(): Promise<{ email: string; name: string } | null>
}

export interface BrevoClientOptions {
  apiKey: string
  fetch?: typeof fetch
  timeoutMs?: number
}

export function createBrevoClient(options: BrevoClientOptions): BrevoClient {
  const fetchImpl = options.fetch ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  let sender: Promise<{ email: string; name: string } | null> | null = null

  async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    let response: Response
    try {
      response = await fetchImpl(`${BREVO_API}${path}`, {
        method,
        headers: {
          'api-key': options.apiKey,
          accept: 'application/json',
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      throw new BrevoError(0, error instanceof Error && error.name === 'TimeoutError' ? 'timeout' : 'network')
    }
    const payload = await response.json().catch(() => null) as Record<string, unknown> | null
    if (!response.ok) {
      throw new BrevoError(response.status, typeof payload?.code === 'string' ? payload.code : '')
    }
    return (payload ?? {}) as T
  }

  return {
    async sendEmail(email) {
      const result = await call<{ messageId?: unknown }>('POST', '/smtp/email', {
        sender: email.sender,
        to: [email.to.name !== undefined ? { email: email.to.email, name: email.to.name.slice(0, 70) } : { email: email.to.email }],
        subject: email.subject,
        htmlContent: email.html,
        textContent: email.text,
        ...(email.tags !== undefined && email.tags.length > 0 ? { tags: email.tags } : {}),
      })
      return { messageId: String(result.messageId ?? '') }
    },

    async sendSms(sms) {
      const result = await call<{ messageId?: unknown }>('POST', '/transactionalSMS/send', {
        sender: sms.sender,
        recipient: sms.recipient.replace(/\D/g, ''),
        content: sms.content,
        type: 'transactional',
        ...(sms.tag !== undefined ? { tag: sms.tag } : {}),
      })
      return { messageId: String(result.messageId ?? '') }
    },

    defaultSender() {
      sender ??= call<{ senders?: Array<{ email?: unknown; name?: unknown; active?: unknown }> }>('GET', '/senders')
        .then((result) => {
          const found = (result.senders ?? []).find((each) => each.active === true && typeof each.email === 'string')
          return found === undefined ? null : { email: String(found.email), name: typeof found.name === 'string' ? found.name : '' }
        })
        .catch((error: unknown) => {
          sender = null // try again on the next message
          throw error
        })
      return sender
    },
  }
}
