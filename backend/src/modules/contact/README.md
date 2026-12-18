# Contact Module (T8)

Vendor contact configuration, WhatsApp click-to-chat tracking,
vendor-recorded inquiries, and own-store contact analytics.

## Routes (mounted under `/api/v1`)

| Method | Path | Auth | Permission |
|--------|------|------|------------|
| PUT | `/vendor/contact` | yes | `store.manage` + ownership |
| POST | `/contact/click` | **optional** | none (anonymous allowed) |
| GET | `/vendor/inquiries` | yes | `store.manage` |
| POST | `/vendor/inquiries` | yes | `store.manage` + ownership |
| PATCH | `/vendor/inquiries/:id` | yes | `store.manage` + ownership |
| GET | `/vendor/analytics/contact` | yes | `analytics.own_view` |

Rate limit: `/contact/click` 30/min/IP.

## Hard rules (DEC-0005)

- **A click is analytics-only.** `POST /contact/click` inserts a
  `contact_clicks` row and returns a `wa.me` URL. It NEVER creates an
  `inquiries` row, never implies a WhatsApp conversation, and is never
  evidence of a sale or verified purchase.
- **No private WhatsApp anything**: the server computes
  `https://wa.me/<e164>?text=<urlencoded context>`; the client opens it.
  No WhatsApp Business API exists in the pilot — message content is
  inaccessible by design.
- **`confirmed_sale` is vendor-attested**, a status label only — not
  platform-verified, no amounts (no checkout, DEC-0002).

## Behaviour notes

- `POST /contact/click` body: `{target_type: 'product'|'store',
  target_id, anonymous_session_id?, client_event_id?}`. Authenticated
  callers → `user_id`; anonymous callers MUST supply
  `anonymous_session_id` (400 `ANONYMOUS_SESSION_REQUIRED`). Target must be
  publicly visible (404 otherwise); store must have `whatsapp_e164`
  (409 `CONTACT_NOT_CONFIGURED`). `client_event_id` dedupes via
  `contact_clicks.dedupe_key` (retry → 200 `deduplicated: true`).
- `PUT /vendor/contact` updates `whatsapp_e164` (strict E.164), `phone`,
  `email`, `website` on an owned store; `null`/`""` clears; audited as
  `vendor.contact_updated`.
- Inquiries are created by the vendor only, always `status: 'new'`.
  Transitions: `new → in_discussion|unknown`,
  `in_discussion → confirmed_sale|not_sold|unknown`,
  `unknown → in_discussion`; `confirmed_sale`/`not_sold` terminal.
  Illegal → 409 `INVALID_STATUS_TRANSITION`. Lifecycle audited
  (`inquiry.created`, `inquiry.updated`).
- `GET /vendor/analytics/contact` returns per-store `clicks_total`,
  `clicks_last_30d`, `inquiries_total`, `inquiries_by_status` — feeds the
  T9 vendor dashboard.

## Cross-module notes

Read-only SQL over `stores`, `vendors`, `products`, `categories`,
`users`, `platform_config` mirrors the discovery public-visibility
invariant; writes own `contact_clicks`, `inquiries`, and append-only
`audit_log` — documented in `contact.repository.ts`. No cross-module
imports.
