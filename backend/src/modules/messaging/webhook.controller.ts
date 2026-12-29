import type { Request, Response } from 'express'
import { sendApiError } from '../../platform/http/errors.ts'
import { parseWebhookPayload, verifySignature, verifySubscription, type WhatsAppSettings } from '../../platform/messaging/whatsapp.ts'
import type { MessagingRepository } from './messaging.repository.ts'

/**
 * WhatsApp Cloud API webhook (DEC-0042).
 *
 * GET  answers Meta's subscription handshake (hub.mode, hub.verify_token,
 *      hub.challenge) when the verify token matches.
 * POST accepts callbacks only with a valid X-Hub-Signature-256 over the raw
 *      body, then records delivery statuses for code messages. Replayed or
 *      out-of-order callbacks change nothing. Messages people send to the
 *      business number are counted in the log, never stored or read.
 */
export function createWebhookController(deps: { settings: WhatsAppSettings; repository: MessagingRepository }) {
  const { settings, repository } = deps

  return {
    verify(request: Request, response: Response) {
      const challenge = verifySubscription(request.query as Record<string, unknown>, settings.verifyToken)
      if (challenge === null) {
        sendApiError(response, 403, 'FORBIDDEN', 'Verification failed.', request.requestId)
        return
      }
      response.status(200).type('text/plain').send(challenge)
    },

    async receive(request: Request, response: Response) {
      const raw: unknown = request.body
      if (!Buffer.isBuffer(raw) || raw.length === 0) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'A JSON body is required.', request.requestId)
        return
      }
      if (!verifySignature(raw, request.get('x-hub-signature-256'), settings.appSecret)) {
        console.warn(JSON.stringify({ event: 'whatsapp_webhook_bad_signature', requestId: request.requestId }))
        sendApiError(response, 401, 'INVALID_SIGNATURE', 'The request signature is not valid.', request.requestId)
        return
      }
      let payload: unknown
      try {
        payload = JSON.parse(raw.toString('utf8'))
      } catch {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'The body is not valid JSON.', request.requestId)
        return
      }

      const { statuses, inboundMessages } = parseWebhookPayload(payload, settings.phoneNumberId)
      let changed = 0
      for (const update of statuses) {
        const message = await repository.applyStatus(update)
        if (message === null) continue
        changed += 1
        if (update.status === 'failed') {
          await repository.insertAudit({
            action: 'messaging.whatsapp_delivery_failed',
            targetId: message.user_id,
            metadata: { purpose: message.purpose, error_code: update.errorCode },
          })
        }
      }
      if (inboundMessages > 0) {
        console.log(JSON.stringify({ event: 'whatsapp_inbound_ignored', count: inboundMessages, requestId: request.requestId }))
      }
      response.status(200).json({ received: true, statuses: statuses.length, changed })
    },
  }
}
