import { Router } from 'express'
import type { Pool } from 'pg'
import type { AppConfig } from '../../platform/config/config.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import { createWhatsAppClient, type InboundMessage, type WhatsAppClient } from '../../platform/messaging/whatsapp.ts'
import { createMessagingRepository } from './messaging.repository.ts'
import { createWebhookController } from './webhook.controller.ts'
import { createWhatsAppCodeSender, type WhatsAppCodeSender } from './whatsapp-codes.ts'

export type { WhatsAppCodeSender } from './whatsapp-codes.ts'
export type { InboundMessage } from '../../platform/messaging/whatsapp.ts'

/** Handles a text someone sent to the business number (wired in by the API router). */
export type InboundMessageHandler = (message: InboundMessage) => Promise<void>

/** Path of the webhook; application.ts gives it a raw-body parser for signature checks. */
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
 * - Sends codes only (DEC-0052: a text reply after the person messages the
 *   business number, or an authentication template). Never stores phone
 *   numbers, codes or message content. Incoming messages are handed to the
 *   handler set with `onInboundMessage` (the identity module's code requests)
 *   and then dropped (DEC-0005 still holds for buyer–vendor conversations,
 *   which stay outside the platform).
 */
export function createMessagingModule(deps: MessagingModuleDeps): {
  router: Router
  whatsappCodes?: WhatsAppCodeSender
  onInboundMessage(handler: InboundMessageHandler): void
} {
  const router = Router()
  let inboundHandler: InboundMessageHandler | null = null
  const onInboundMessage = (handler: InboundMessageHandler) => {
    inboundHandler = handler
  }
  const settings = deps.config.whatsapp
  if (settings === undefined) return { router, onInboundMessage }

  const repository = createMessagingRepository(deps.pool)
  const client = deps.whatsappClient ?? createWhatsAppClient(settings)
  const webhook = createWebhookController({ settings, repository, inbound: () => inboundHandler })
  const limiter = createRateLimiter({ windowMs: 60_000, maxRequests: 600 })

  router.get(WHATSAPP_WEBHOOK_PATH, limiter('whatsapp-verify'), webhook.verify)
  router.post(WHATSAPP_WEBHOOK_PATH, limiter('whatsapp-webhook'), webhook.receive)

  return {
    router,
    onInboundMessage,
    whatsappCodes: createWhatsAppCodeSender({
      client,
      repository,
      delivery: settings.codeDelivery,
      ...(settings.businessNumber !== undefined ? { configuredBusinessNumber: settings.businessNumber } : {}),
    }),
  }
}
