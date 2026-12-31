# messaging module

WhatsApp delivery of one-time codes and the WhatsApp Cloud API webhook (DEC-0042).

| Piece | File |
|---|---|
| Graph API client, handshake, signature check, payload parsing | `platform/messaging/whatsapp.ts` |
| Code sender (matches identity's `CodeWhatsAppSender`) | `whatsapp-codes.ts` |
| Delivery tracking (`outbound_messages`, migration 0023) | `messaging.repository.ts` |
| Webhook `GET/POST /api/v1/webhooks/whatsapp` | `webhook.controller.ts` |

- **Off unless configured.** Without every required `WHATSAPP_*` value the module
  exposes no route and no sender; recovery offers email only.
- **Authentication templates only.** The template body and its copy-code button get
  the code; nothing else about the account is sent.
- **Privacy.** `outbound_messages` keeps the account, purpose, Meta message id and
  status for 90 days. Phone numbers, codes and message text are never stored or logged.
  Messages people send to the business number are counted in the log and dropped.
- **Webhook security.** The POST body stays raw (`application.ts`) and must carry a valid
  `X-Hub-Signature-256` HMAC with the App Secret; callbacks for another phone number
  id are ignored; statuses only move forward (`accepted → sent → delivered → read`,
  `failed` is final), so replays change nothing. A failed delivery is audited as
  `messaging.whatsapp_delivery_failed`.
- **Out of scope.** Buyer–vendor chats stay off the platform (DEC-0005): click-to-chat
  links are unchanged and no conversation content is read.
