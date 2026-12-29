import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * WhatsApp Cloud API client for one-time codes (DEC-0042).
 *
 * Only Meta's "authentication" message templates are sent: the template body
 * and its copy-code button both receive the code, and nothing else about the
 * account. Nothing here logs the code, the access token or the phone number.
 *
 * The webhook helpers verify Meta's subscription handshake and the
 * X-Hub-Signature-256 HMAC over the raw request body, then reduce a payload
 * to delivery statuses. Message content from users is never kept.
 */

export interface WhatsAppSettings {
  accessToken: string
  phoneNumberId: string
  appSecret: string
  verifyToken: string
  otpTemplate: string
  templateLanguage: string
  graphVersion: string
}

export class WhatsAppDeliveryError extends Error {
  override readonly name = 'WhatsAppDeliveryError'
  /** HTTP status from the Graph API, or 0 for network failures and timeouts. */
  readonly status: number
  /** Meta's numeric error code when the response carried one. */
  readonly providerCode: string | null
  constructor(message: string, status: number, providerCode: string | null) {
    super(message)
    this.status = status
    this.providerCode = providerCode
  }
}

const SEND_TIMEOUT_MS = 10_000
const GRAPH_ORIGIN = 'https://graph.facebook.com'

/** WhatsApp wants the number in international form without the plus sign. */
export function toWhatsAppNumber(phone: string): string | null {
  const digits = phone.trim().replace(/^\+/, '').replace(/[\s().-]/g, '')
  return /^[1-9]\d{7,14}$/.test(digits) ? digits : null
}

export interface WhatsAppClient {
  /** Sends the authentication template; resolves with Meta's message id (wamid). */
  sendAuthCode(input: { to: string; code: string }): Promise<{ providerMessageId: string }>
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>

export function createWhatsAppClient(settings: WhatsAppSettings, fetchImpl: FetchLike = fetch): WhatsAppClient {
  const endpoint = `${GRAPH_ORIGIN}/${settings.graphVersion}/${settings.phoneNumberId}/messages`

  return {
    async sendAuthCode({ to, code }) {
      const recipient = toWhatsAppNumber(to)
      if (recipient === null) throw new WhatsAppDeliveryError('The phone number cannot receive WhatsApp messages.', 0, null)
      const body = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipient,
        type: 'template',
        template: {
          name: settings.otpTemplate,
          language: { code: settings.templateLanguage },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: code }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
          ],
        },
      }

      let response: Response
      try {
        response = await fetchImpl(endpoint, {
          method: 'POST',
          headers: { Authorization: `Bearer ${settings.accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
          redirect: 'error',
        })
      } catch (error) {
        const timedOut = error instanceof Error && error.name === 'TimeoutError'
        throw new WhatsAppDeliveryError(timedOut ? 'WhatsApp did not answer in time.' : 'WhatsApp could not be reached.', 0, null)
      }

      const payload = await response.json().catch(() => null) as Record<string, unknown> | null
      if (!response.ok) {
        const error = payload?.error as Record<string, unknown> | undefined
        const providerCode = typeof error?.code === 'number' || typeof error?.code === 'string' ? String(error.code) : null
        throw new WhatsAppDeliveryError('WhatsApp refused the message.', response.status, providerCode)
      }
      const messages = payload?.messages
      const id = Array.isArray(messages) ? (messages[0] as Record<string, unknown> | undefined)?.id : undefined
      if (typeof id !== 'string' || id === '' || id.length > 256) {
        throw new WhatsAppDeliveryError('WhatsApp accepted the message without an id.', response.status, null)
      }
      return { providerMessageId: id }
    },
  }
}

/* ---------- Webhook ---------- */

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

/**
 * GET handshake: answers the challenge only for mode=subscribe and the right
 * verify token. The challenge is echoed back, so only a short plain token is
 * accepted (Meta sends digits).
 */
export function verifySubscription(query: Record<string, unknown>, verifyToken: string): string | null {
  const mode = query['hub.mode']
  const token = query['hub.verify_token']
  const challenge = query['hub.challenge']
  if (mode !== 'subscribe' || typeof token !== 'string' || typeof challenge !== 'string') return null
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(challenge)) return null
  return safeEqual(token, verifyToken) ? challenge : null
}

/** X-Hub-Signature-256 is "sha256=" + hex HMAC-SHA256 of the raw body with the app secret. */
export function verifySignature(rawBody: Buffer, header: string | undefined, appSecret: string): boolean {
  if (typeof header !== 'string' || !header.startsWith('sha256=')) return false
  const received = header.slice('sha256='.length).toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(received)) return false
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex')
  return safeEqual(received, expected)
}

export type DeliveryStatus = 'sent' | 'delivered' | 'read' | 'failed'

export interface StatusUpdate {
  providerMessageId: string
  status: DeliveryStatus
  at: Date
  errorCode: string | null
}

const STATUSES = new Set<DeliveryStatus>(['sent', 'delivered', 'read', 'failed'])
const MAX_UPDATES = 500

/**
 * Reduces a webhook payload to delivery statuses for our own phone number.
 * Incoming user messages are counted but their content is dropped.
 */
export function parseWebhookPayload(payload: unknown, phoneNumberId: string): { statuses: StatusUpdate[]; inboundMessages: number } {
  const statuses: StatusUpdate[] = []
  let inboundMessages = 0
  const root = payload as Record<string, unknown> | null
  if (root === null || typeof root !== 'object' || root.object !== 'whatsapp_business_account' || !Array.isArray(root.entry)) {
    return { statuses, inboundMessages }
  }
  for (const entry of root.entry as unknown[]) {
    const changes = (entry as Record<string, unknown> | null)?.changes
    if (!Array.isArray(changes)) continue
    for (const change of changes as unknown[]) {
      const value = (change as Record<string, unknown> | null)?.value as Record<string, unknown> | undefined
      if (value === undefined || value === null || typeof value !== 'object') continue
      const metadata = value.metadata as Record<string, unknown> | undefined
      if (metadata?.phone_number_id !== phoneNumberId) continue
      if (Array.isArray(value.messages)) inboundMessages += value.messages.length
      if (!Array.isArray(value.statuses)) continue
      for (const raw of value.statuses as unknown[]) {
        if (statuses.length >= MAX_UPDATES) break
        const item = raw as Record<string, unknown> | null
        const id = item?.id
        const status = item?.status
        if (typeof id !== 'string' || id === '' || id.length > 256) continue
        if (typeof status !== 'string' || !STATUSES.has(status as DeliveryStatus)) continue
        const seconds = Number(item?.timestamp)
        const at = Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000) : new Date()
        const errors = item?.errors
        const first = Array.isArray(errors) ? (errors[0] as Record<string, unknown> | undefined) : undefined
        const code = first?.code
        statuses.push({
          providerMessageId: id,
          status: status as DeliveryStatus,
          at,
          errorCode: typeof code === 'number' || typeof code === 'string' ? String(code).slice(0, 32) : null,
        })
      }
    }
  }
  return { statuses, inboundMessages }
}
