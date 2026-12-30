# WhatsApp Integration Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

> **Implementation status (task T8, backend slice):** The `contact` module
> (`backend/src/modules/contact/`) implements the pilot slice of this
> capability: store-level contact config (`PUT /vendor/contact`, strict
> E.164, ownership-enforced, audited), anonymous-capable click tracking
> (`POST /contact/click` → records `contact_clicks` and returns a
> server-computed `https://wa.me/<e164>?text=<context>` URL the client
> opens itself), vendor-recorded inquiries (`GET|POST /vendor/inquiries`,
> `PATCH /vendor/inquiries/{id}` with the pilot status machine
> `new → in_discussion → confirmed_sale|not_sold|unknown`), and own-store
> aggregates (`GET /vendor/analytics/contact`).
>
> **Hard rules honoured:** a WhatsApp click is an analytics event ONLY —
> it never creates an `inquiries` row, never implies a conversation, and
> is never evidence of a sale or verified purchase (DEC-0005). There is
> **no WhatsApp Business API integration** in the pilot: the platform
> cannot see message content, so §3 webhooks, §4 templates, and the
> customer inquiry inbox remain unimplemented. `confirmed_sale` is a
> vendor-attested status label, not platform verification. Clicks accept
> an optional `client_event_id` dedupe key and record `user_id` or
> `anonymous_session_id` (privacy-minimal, no IP/message storage).

---

## 1. Overview

This document defines the WhatsApp integration capability for the Local Goods Discovery & Vendor Commerce Platform. It covers click-to-chat flows, WhatsApp Business API integration, webhook handling, and message templates — consistent with the platform's discovery-only model (no checkout/payments/delivery; WhatsApp is the inquiry channel).

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| wa.me click-to-chat links | Direct payment via WhatsApp Pay |
| WhatsApp Business API webhooks | WhatsApp commerce catalog sync |
| Inquiry message templates | Automated order fulfillment via WhatsApp |
| Vendor notification routing | Customer service chatbots |
| Click tracking & analytics | WhatsApp broadcast marketing (future) |
| Rate limits & error handling | WhatsApp Pay integration |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0045** | WhatsApp click-to-chat on product pages |
| **FR-0046** | WhatsApp Business API webhook handling |
| **FR-0047** | Inquiry templates with product prefill |
| **FR-0048** | Vendor notification via WhatsApp |
| **FR-0049** | Click tracking & analytics |
| **CON-0017** | WhatsApp rate limits |
| **CON-0018** | WhatsApp template approval |
| **DEC-0013** | WhatsApp as primary inquiry channel (approved) |

---

## 2. Click-to-Chat Flow

### 2.1 Product Page WhatsApp Button

| Element | Specification |
|---------|---------------|
| **Trigger** | "Contact Vendor" button on product detail |
| **Link Format** | `https://wa.me/<vendor_whatsapp>?text=<encoded_message>` |
| **Message Template** | Pre-filled with product context |
| **Tracking** | UTM parameters + event emission |
| **Fallback** | Copy link / QR code if WhatsApp not installed |

### 2.2 Message Template Structure

```
Hey {vendor_name}, I'm interested in your {product_title} 
(product ID: {product_id}) listed at {price} {currency}.

Could you share more details about:
- Availability
- Delivery options
- Payment methods

Thanks!
```

**Encoded Example**:
```
https://wa.me/2376XXXXXXXX?text=Hey%20Mama%20Afrique%2C%20I%27m%20interested%20in%20your%20Handcrafted%20Cotton%20Dashiki%20%28product%20ID%3A%20prd_abc123%29%20listed%20at%205000%20XAF.%0A%0ACould%20you%20share%20more%20details%20about%3A%0A-Availability%0A-Delivery%20options%0A-Payment%20methods%0A%0AThanks%21
```

### 2.3 Click Tracking Event

```json
{
  "event_type": "whatsapp.click",
  "event_id": "evt_abc123",
  "user_id": "usr_xyz789",
  "vendor_id": "ven_abc123",
  "product_id": "prd_xyz789",
  "click_source": "product_detail", // product_detail / storefront / search_result / feed
  "message_template": "standard_inquiry",
  "timestamp": "2025-01-15T10:30:00Z",
  "device": "mobile / desktop",
  "session_id": "sess_abc123"
}
```

---

## 3. WhatsApp Business API Integration

### 3.1 Webhook Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/webhooks/whatsapp/messages` | POST | Inbound messages (customer → vendor) |
| `/webhooks/whatsapp/status` | POST | Message status updates (sent, delivered, read, failed) |
| `/webhooks/whatsapp/template` | POST | Template approval/rejection status |
| `/webhooks/whatsapp/account` | POST | Account status changes |

### 3.2 Inbound Message Payload

```json
{
  "object": "whatsapp_business_account",
  "entry": [
    {
      "id": "WABA_ID",
      "changes": [
        {
          "value": {
            "messaging_product": "whatsapp",
            "metadata": {
              "display_phone_number": "2376XXXXXXXX",
              "phone_number_id": "PHONE_NUMBER_ID"
            },
            "contacts": [
              {
                "profile": { "name": "Customer Name" },
                "wa_id": "2376XXXXXXXX"
              }
            ],
            "messages": [
              {
                "from": "2376XXXXXXXX",
                "id": "wamid.HBgM...",
                "timestamp": "1705324200",
                "type": "text",
                "text": { "body": "Is this dashiki available in blue?" }
              }
            ]
          },
          "field": "messages"
        }
      ]
    }
  ]
}
```

### 3.3 Status Update Payload

```json
{
  "object": "whatsapp_business_account",
  "entry": [
    {
      "id": "WABA_ID",
      "changes": [
        {
          "value": {
            "messaging_product": "whatsapp",
            "metadata": { "display_phone_number": "2376XXXXXXXX" },
            "statuses": [
              {
                "id": "wamid.HBgM...",
                "status": "delivered", // sent / delivered / read / failed
                "timestamp": "1705324210",
                "recipient_id": "2376XXXXXXXX",
                "conversation": { "id": "conv_123", "expiration_timestamp": "1705410600" }
              }
            ]
          },
          "field": "messages"
        }
      ]
    }
  ]
}
```

---

## 4. Vendor Notification via WhatsApp

### 4.1 Notification Triggers

| Trigger | Template | Priority | Rate Limit |
|---------|----------|----------|------------|
| **New Inquiry** | "You have a new inquiry about {product}" | High | 1/sec per vendor |
| **Sale Reported** | "Great news! Your {product} was reported as sold" | High | 1/sec per vendor |
| **Low Stock Alert** | "⚠️ Low stock: {product} has {count} units left" | Medium | 1/min per vendor |
| **Product Approved** | "✅ Your product {product} is now live" | Medium | 1/min per vendor |
| **Product Rejected** | "❌ Your product {product} needs changes: {reason}" | High | 1/min per vendor |
| **Subscription Expiring** | "⏰ Your {tier} subscription expires in 3 days" | Medium | 1/day per vendor |
| **Payment Failed** | "💳 Payment failed for {tier} subscription. Renew in 3 days." | High | 1/day per vendor |
| **Certification Expiring** | "📜 Your certification expires in 7 days. Renew to keep benefits." | Medium | 1/week per vendor |

### 4.2 Template Definitions (WhatsApp Approved)

| Template Name | Language | Category | Parameters |
|---------------|----------|----------|------------|
| **new_inquiry** | en / fr | UTILITY | {{vendor_name}}, {{product_title}}, {{product_id}} |
| **sale_reported** | en / fr | UTILITY | {{vendor_name}}, {{product_title}}, {{amount}} |
| **low_stock_alert** | en / fr | UTILITY | {{vendor_name}}, {{product_title}}, {{count}} |
| **product_approved** | en / fr | UTILITY | {{vendor_name}}, {{product_title}} |
| **product_rejected** | en / fr | UTILITY | {{vendor_name}}, {{product_title}}, {{reason}} |
| **subscription_expiring** | en / fr | UTILITY | {{vendor_name}}, {{tier}}, {{days}} |
| **payment_failed** | en / fr | UTILITY | {{vendor_name}}, {{tier}}, {{days}} |
| **certification_expiring** | en / fr | UTILITY | {{vendor_name}}, {{certification}}, {{days}} |

**All templates must be pre-approved by WhatsApp before use.**

### 4.3 Notification Routing

```mermaid
flowchart TD
    A[Event Triggered] --> B{Template Approved?}
    B -->|No| C[Queue for Manual Send]
    B -->|Yes| D[Get Vendor WhatsApp Number]
    D --> E[Send via WhatsApp Business API]
    E --> F{API Response}
    F -->|Success| G[Log: notification.sent]
    F -->|Rate Limited| H[Retry with Backoff]
    F -->|Failed| I[Log: notification.failed, Fallback: Email/Push]
    
    H --> E
    C --> J[Admin Review]
    J --> E
    
    style B fill:#d4edda,stroke:#28a745
    style F fill:#e2e3e5,stroke:#6c757d
```

---

## 5. Inquiry Flow

### 5.1 Customer Inquiry Flow

```mermaid
sequenceDiagram
    participant Customer
    participant Platform
    participant WhatsApp
    participant Vendor
    
    Customer->>Platform: Views product
    Customer->>Platform: Clicks "Contact Vendor"
    Platform->>WhatsApp: Opens wa.me link with template
    WhatsApp->>Customer: Opens WhatsApp chat
    Customer->>WhatsApp: Sends message (pre-filled or edited)
    WhatsApp->>Platform: Webhook: message received
    Platform->>Platform: Log inquiry (inquiry.created event)
    Platform->>Vendor: Push/Email/WhatsApp notification
    Vendor->>WhatsApp: Replies via WhatsApp
    WhatsApp->>Platform: Webhook: vendor message sent
    Platform->>Platform: Log vendor response
```

### 5.2 Inquiry Data Model

```json
{
  "inquiry_id": "inq_abc123",
  "product_id": "prd_xyz789",
  "vendor_id": "ven_abc123",
  "customer_id": "usr_xyz789", // may be anonymous
  "customer_whatsapp": "2376XXXXXXXX", // hashed for analytics
  "message": "Is this dashiki available in blue?",
  "status": "new", // new / responded / sale_reported / expired
  "source": "product_detail", // product_detail / storefront / search / feed
  "created_at": "2025-01-15T10:30:00Z",
  "responded_at": null,
  "sale_reported_at": null,
  "expires_at": "2025-01-22T10:30:00Z", // 7-day expiry
  "metadata": {
    "utm_source": "feed",
    "utm_medium": "whatsapp_click",
    "utm_campaign": "organic"
  }
}
```

### 5.3 Inquiry Status Lifecycle

```mermaid
flowchart TD
    A[Created] -->|Vendor Responds| B[Responded]
    A -->|7 Days| C[Expired]
    B -->|Customer Confirms Sale| D[Sale Reported]
    B -->|Vendor Marks Sold| D[Sale Reported]
    C -->|Auto-close| E[Archived]
    D -->|Auto-close| E[Archived]
    
    style A fill:#e3f2fd,stroke:#1976d2
    style B fill:#fff3cd,stroke:#ffc107
    style D fill:#d4edda,stroke:#28a745
    style C fill:#f8d7da,stroke:#dc3545
```

---

## 6. Rate Limits & Error Handling

### 6.1 WhatsApp Rate Limits

| Limit | Value | Action on Exceed |
|-------|-------|------------------|
| **Messages per second** | 1000 | Queue with backoff |
| **Template messages per minute** | 500 | Reject with 429 |
| **Session messages per 24h** | 1000 per conversation | Session expires, use template |
| **Pending messages** | 10000 | Queue with priority |

### 6.2 Error Codes & Handling

| Error Code | Description | Handling |
|------------|-------------|----------|
| **131047** | Template not approved | Log, alert admin, fallback to email |
| **131051** | Template rejected | Log, alert admin, remove template |
| **131048** | Rate limit exceeded | Exponential backoff, queue |
| **131049** | Media upload failed | Retry 3x, then fail |
| **131050** | Invalid phone number | Log, mark vendor WhatsApp invalid |
| **131052** | Account not connected | Alert vendor to reconnect |
| **131053** | Quality rating too low | Alert vendor, pause notifications |

### 6.3 Retry Policy

| Attempt | Delay | Max Attempts |
|---------|-------|--------------|
| 1 | 5 seconds | — |
| 2 | 30 seconds | — |
| 3 | 2 minutes | — |
| 4 | 10 minutes | — |
| 5 | 1 hour | 5 total |
| After 5 | Move to DLQ | Manual review |

---

## 7. Analytics & Metrics

### 7.1 WhatsApp Click Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Click-Through Rate** | WhatsApp clicks / Product views | > 2% |
| **Inquiry Rate** | Inquiries / WhatsApp clicks | > 40% |
| **Response Rate** | Vendor responses / Inquiries | > 80% |
| **Sale Reported Rate** | Sales reported / Inquiries | > 5% |
| **Click-to-Sale Time** | Time from click → sale reported | < 48h (median) |

### 7.2 Vendor Notification Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Delivery Rate** | Delivered / Sent | > 95% |
| **Read Rate** | Read / Delivered | > 70% |
| **Response Time** | Time from notification → vendor reply | < 2 hours (90%) |
| **Template Approval Rate** | Approved / Submitted | 100% |

### 7.3 Quality Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **WhatsApp Quality Rating** | Meta's quality score (Green/Yellow/Red) | Green only |
| **Spam Report Rate** | User reports / Messages sent | < 0.1% |
| **Block Rate** | Users blocking vendor / Messages sent | < 0.5% |

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | WhatsApp endpoints, inquiry APIs |
| [events.md](../03-interfaces/events.md) | `whatsapp.inquiry.*`, `whatsapp.message.*`, `notification.sent` |
| [integrations.md](../03-interfaces/integrations.md) | WhatsApp Business API integration details |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0045–FR-0049 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-0021–BR-0024 (WhatsApp rules) |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for WhatsApp webhooks |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | DEC-0013 (WhatsApp primary channel), ODP-0008 (WhatsApp templates) |
| [../04-capabilities/social-engagement-and-reviews.md](../04-capabilities/social-engagement-and-reviews.md) | Vendor review replies via WhatsApp |
| [../04-capabilities/subscriptions-monetization.md](../04-capabilities/subscriptions-monetization.md) | Subscription notifications via WhatsApp |

---

## 9. Account Codes over WhatsApp (DEC-0042)

**Status**: Confirmed scope (DEC-0042, DEC-0052, FR-0199, FR-0205, NFR-0086). Built. Meta credentials are configured locally; the first live test with a real phone is pending. Buyer–vendor contact (§§2–5) is unchanged: it stays click-to-chat (DEC-0005, DEC-0013).

### 9.1 What is sent

- The platform sends one message type: an 8-digit one-time code for a password reset (FR-0198). The user picks email, SMS or WhatsApp on the forgot-password page (email and SMS go through Brevo since DEC-0057). WhatsApp is offered whenever the channel is configured platform-wide. The user enters their WhatsApp number and confirms it on a second screen; the code is then sent to the account whose stored phone has the same digits, and to that stored number only. Nothing is sent when no account or more than one matches (DEC-0051).
- **Reply mode (default, DEC-0052).** WhatsApp lets a business send free-form text only within 24 hours of the person's last message to it. So after confirming their number, the person taps **Open WhatsApp** (a `wa.me` link to the business number with a ready-made message) and sends it. The webhook matches the sender's number to the newest waiting request for that number (requests last 15 minutes). The code is then sent as a plain text reply to the account whose stored phone has the same digits. The screen watches `GET /api/v1/auth/whatsapp-requests/{id}` and moves on by itself. A number with no active account is told so on WhatsApp; a message without a waiting request gets one short help reply, at most every 10 minutes. Repeated webhook deliveries are ignored.
- **Template mode (`WHATSAPP_CODE_DELIVERY=template`).** The message uses an approved **authentication** template (`WHATSAPP_OTP_TEMPLATE`). The code fills the body parameter and the copy-code button (`sub_type: url`, index `0`).
- Codes are generated, hashed and limited by the identity module, not here: 10-minute lifetime, 5 attempts, 60 s resend cooldown, 5 per hour (DEC-0041). The response never says whether an account or phone number exists.
- Calls to the Graph API (`WHATSAPP_GRAPH_VERSION`, default `v23.0`) time out after 10 s and refuse redirects. A failed send cancels the code and is logged without the code or the phone number. The page shows the same answer either way ("If an account with a phone number matches, we sent a code"), so it cannot reveal accounts; a user who gets nothing can resend by email.

### 9.2 Webhook (handshake and delivery status)

The four endpoints planned in §3.1 are **not** built. One endpoint serves the Meta app subscription:

| Endpoint | Method | Behaviour |
|----------|--------|-----------|
| `/api/v1/webhooks/whatsapp` | GET | Subscription handshake: answers `hub.challenge` only when `hub.mode=subscribe` and `hub.verify_token` matches `WHATSAPP_WEBHOOK_VERIFY_TOKEN` (timing-safe); otherwise 403. |
| `/api/v1/webhooks/whatsapp` | POST | Delivery statuses. The raw body (≤ 1 MB) must carry a valid `X-Hub-Signature-256` HMAC made with `WHATSAPP_APP_SECRET`, or the request is refused with 401. Malformed JSON gets 400. |

- Only statuses for the configured `phone_number_id` are applied. A status never moves backwards (accepted → sent → delivered → read; failed is final). Failed deliveries are written to the audit log as `messaging.whatsapp_delivery_failed`.
- Inbound messages are passed to the identity module's code requests (reply mode) and then dropped: their text is **never stored**, and they are answered only as described in §9.1. Other conversations stay out of scope (§3.2 remains a design for later work; buyer–vendor chat stays click-to-chat).
- The endpoint is rate limited (600 per minute) and has no session or CORS; the signature is the only authentication.

### 9.3 Records and retention

- Table `outbound_messages` (migration 0023): channel, purpose, user, provider message ID, status, error code and timestamps. It stores **no code and no phone number**.
- Table `whatsapp_code_requests` (migration 0026): a keyed digest of the number, a hash of the browser's watch token, status, outcome and times. No number, code or message text. Rows older than 7 days are deleted (**Proposed**).
- Rows older than 90 days are deleted hourly. The 90-day period is **Proposed**: no retention policy has been approved for message records.

### 9.4 Before going live (Open items)

- A Meta Business account, WhatsApp Business phone number, permanent access token and app secret (none are configured in this repository).
- Template mode only: approval of the authentication template in each launch language (ODP-0008). Reply mode needs no template.
- Registering the public webhook URL and verify token in the Meta app dashboard.
- Code: `backend/src/platform/messaging/whatsapp.ts`, `backend/src/modules/messaging/`. Tests: `backend/test/messaging.test.mjs`.

---

*WhatsApp Integration specification evolves with Meta API changes, template approvals, and approved product decisions. Update when WhatsApp rate limits, templates, or notification flows change.*