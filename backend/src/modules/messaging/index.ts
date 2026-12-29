import { Router } from 'express'
import type { Pool } from 'pg'
import type { AppConfig } from '../../platform/config/config.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import { createWhatsAppClient, type WhatsAppClient } from '../../platform/messaging/whatsapp.ts'
import { createMessagingRepository } from './messaging.repository.ts'
import { createWebhookController } from './webhook.controller.ts'
import { createWhatsAppCodeSender, type WhatsAppCodeSender } from './whatsapp-codes.ts'

export type { WhatsAppCodeSender } from './whatsapp-codes.ts'

/** Path of the webhook; app.ts gives it a raw-body parser for signature checks. */
export const WHATSAPP_WEBHOOK_PATH = '/webhooks/whatsapp'

export interface MessagingModuleDeps {
  pool: Pick<Pool, 'query'>
  config: AppConfig
  /** Tests pass a fake Graph API client. */
  whatsappClient?: WhatsAppClient
}

/**
 * Public surface of the messaging module (DEC-0042): WhatsApp one-time-code
 * delivery and its webhook.
 *
 * - Switched on only when config.whatsapp is set (every WHATSAPP_* value).
 *   Otherwise `whatsappCodes` is undefined and no webhook route exists.
 * - Owns `outbound_messages`; appends to `audit_log`.
 * - Sends authentication templates only. Never stores phone numbers, codes or
 *   message content; incoming chats are not read (DEC-0005 still holds for
 *   buyer–vendor conversations, which stay outside the platform).
 */
export function createMessagingModule(deps: MessagingModuleDeps): { router: Router; whatsappCodes?: WhatsAppCodeSender } {
  const router = Router()
  const settings = deps.config.whatsapp
  if (settings === undefined) return { router }

  const repository = createMessagingRepository(deps.pool)
  const client = deps.whatsappClient ?? createWhatsAppClient(settings)
  const webhook = createWebhookController({ settings, repository })
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 600 })

  router.get(WHATSAPP_WEBHOOK_PATH, limiter('whatsapp-verify'), webhook.verify)
  router.post(WHATSAPP_WEBHOOK_PATH, limiter('whatsapp-webhook'), webhook.receive)

  return { router, whatsappCodes: createWhatsAppCodeSender({ client, repository }) }
}
