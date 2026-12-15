# External Integrations Specification

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines all external service integrations for the Local Goods Discovery & Vendor Commerce Platform. Each integration specifies the provider, API contracts, authentication, error handling, rate limits, and fallback behavior.

### 1.1 Integration Principles

| Principle | Description |
|-----------|-------------|
| **Resilience** | Circuit breakers, retries with exponential backoff, graceful degradation |
| **Observability** | Structured logging, metrics, distributed tracing for every integration call |
| **Security** | Secrets in vault, least-privilege credentials, request/response validation |
| **Versioning** | Pin provider API versions; test against staging before production upgrades |
| **Compliance** | Data processing agreements where required; audit trails for personal data |

---

## 2. Integration Inventory

| Integration | Purpose | Criticality | Protocol | Status |
|-------------|---------|-------------|----------|--------|
| **WhatsApp Business API** | Customer-vendor messaging via click-to-chat | Critical | HTTPS REST + Webhooks | Confirmed |
| **Maps/Geolocation** | Location search, "near me", vendor mapping | High | HTTPS REST | Open (ODP-0006) |
| **AI Content Generation** | Marketing studio (images, video, copy, voice) | High | HTTPS REST + Webhooks | Open (ODP-0009) |
| **Payment Gateway** | Subscription billing (future) | Medium | HTTPS REST + Webhooks | Open (ODP-0003) |
| **Email Service** | Transactional emails (verification, receipts) | High | HTTPS REST + Webhooks | Confirmed |
| **SMS Service** | Phone verification, critical alerts | Medium | HTTPS REST | Confirmed |
| **CDN/Object Storage** | Media assets, PWA static assets | Critical | S3-compatible + HTTPS | Confirmed |
| **Search Engine** | Full-text search, faceted filtering | High | HTTPS REST | Open (ODP-0010) |
| **Analytics/Event Pipeline** | Event streaming, warehousing | High | Kafka/HTTPS | Confirmed |
| **Error Tracking** | Exception monitoring, alerting | Medium | HTTPS | Confirmed |

---

## 3. WhatsApp Business API Integration

### 3.1 Overview

| Aspect | Specification |
|--------|---------------|
| **Provider** | Meta (WhatsApp Business Platform) |
| **Base URL** | `https://graph.facebook.com/v20.0/` |
| **Auth** | Bearer token (System User access token) |
| **Webhook URL** | `https://api.simbiz-vitrigo.com/webhooks/whatsapp` |
| **Verify Token** | Configured in Meta Developer Console |
| **App ID** | Stored in secrets manager |
| **Phone Number ID** | Per vendor (onboarded via Meta Business Manager) |

### 3.2 Click-to-Chat Flow (Primary)

```mermaid
sequenceDiagram
    participant Customer
    participant Platform
    participant WhatsApp
    participant Vendor
    
    Customer->>Platform: Clicks "Chat on WhatsApp" button
    Platform->>Platform: Generate wa.me link with prefilled message
    Platform-->>Customer: Redirect to wa.me/{vendor_phone}?text={encoded_msg}
    Customer->>WhatsApp: Opens WhatsApp with prefilled message
    Customer->>Vendor: Sends message
    Vendor->>WhatsApp: Replies
    WhatsApp->>Platform: Webhook (message received)
    Platform->>Platform: Creates inquiry record, notifies vendor
```

**WA.me Link Format:**
```
https://wa.me/{vendor_phone_e164}?text={url_encoded_prefill}
```

**Prefill Template:**
```
Hi! I'm interested in "{product_title}" (ƒ{price}). 
Is it available? My name is {customer_name}.
```

### 3.3 Webhook Events (Inbound)

| Event | Payload Key Fields | Platform Action |
|-------|-------------------|-----------------|
| `messages` (text) | `from`, `id`, `timestamp`, `text.body` | Create/update inquiry, notify vendor |
| `messages` (image/video/document) | `from`, `id`, `timestamp`, `media.mime_type`, `media.sha256`, `media.id` | Download media, attach to inquiry |
| `messages` (location) | `from`, `id`, `timestamp`, `location.latitude`, `location.longitude` | Store customer location |
| `contacts` | `profile.name`, `wa_id` | Enrich customer profile |
| `statuses` | `id`, `status` (sent/delivered/read/failed), `recipient_id` | Update message delivery status |

### 3.4 Outbound Messaging (Vendor-Initiated)

**Template Messages Only** (per WhatsApp policy):

| Template | Use Case | Variables |
|----------|----------|-----------|
| `inquiry_reply` | Vendor replies to customer | `{{1}}` = vendor message |
| `order_confirmation` | Vendor confirms sale | `{{1}}` = product, `{{2}}` = amount, `{{3}}` = pickup details |
| `verification_update` | Platform notifies vendor | `{{1}}` = status, `{{2}}` = details |

```json
{
  "messaging_product": "whatsapp",
  "to": "2376XXXXXXXX",
  "type": "template",
  "template": {
    "name": "inquiry_reply",
    "language": { "code": "en" },
    "components": [
      { "type": "body", "parameters": [{ "type": "text", "text": "Thanks for your interest! The item is available for pickup tomorrow." }] }
    ]
  }
}
```

### 3.5 Rate Limits & Quotas

| Limit | Value | Handling |
|-------|-------|----------|
| **Messages/day** | 1,000 (Tier 1) → 100,000 (Tier 4) | Auto-tier upgrade via quality rating |
| **Template messages** | 256 per 24h per user | Queue and retry |
| **Media upload** | 64MB (images), 100MB (video) | Validate before upload |
| **Webhook retries** | Exponential backoff (5s, 10s, 30s, 1m, 5m, 15m) | Max 7 retries, then DLQ |

### 3.6 Error Handling

| Error Code | Description | Action |
|------------|-------------|--------|
| `131009` | Message undeliverable (user blocked) | Mark inquiry failed, notify vendor |
| `131042` | Template not approved | Alert admin, fallback to click-to-chat |
| `131047` | Rate limited | Exponential backoff, queue |
| `130429` | Phone number not registered | Vendor onboarding incomplete |

---

## 4. Maps & Geolocation Integration

### 4.1 Provider Options (ODP-0006)

| Provider | Pros | Cons | Cost Estimate |
|----------|------|------|---------------|
| **Mapbox** | Rich styling, offline maps, good Africa coverage | Cost at scale | $500-2000/mo |
| **Google Maps Platform** | Best POI data, Places API | Expensive, strict TOS | $1000-5000/mo |
| **OpenStreetMap + Nominatim** | Free, open data | Self-hosted, rate limits, less POI | Infrastructure cost |
| **MapLibre + Self-hosted Tiles** | Full control, no vendor lock-in | Operational complexity | Infrastructure cost |

### 4.2 Required Capabilities

| Capability | API Endpoint | Parameters |
|------------|--------------|------------|
| **Geocode Address** | `/geocode` | `q`: address string, `limit`: 5 |
| **Reverse Geocode** | `/reverse` | `lat`, `lon` |
| **Place Autocomplete** | `/autocomplete` | `q`: partial query, `proximity`: lat,lon |
| **Nearby Search** | `/places/nearby` | `lat`, `lon`, `radius`, `categories` |
| **Static Map Image** | `/static` | `center`, `zoom`, `markers`, `size` |
| **Distance Matrix** | `/distance` | `origins[]`, `destinations[]` |

### 4.3 Integration Interface

```typescript
interface GeolocationProvider {
  geocode(query: string): Promise<GeocodeResult[]>;
  reverseGeocode(lat: number, lon: number): Promise<Address>;
  autocomplete(query: string, proximity?: { lat: number; lon: number }): Promise<Suggestion[]>;
  nearbySearch(params: NearbySearchParams): Promise<Place[]>;
  staticMap(params: StaticMapParams): Promise<string>; // URL
  calculateDistance(origins: Coord[], destinations: Coord[]): Promise<DistanceMatrix>;
}
```

### 4.4 Data Privacy

- **No PII sent to provider** beyond coordinates
- **Customer locations** only used for "near me" radius; not stored long-term
- **Vendor locations** stored as business address (public)
- **IP-based fallback** only with consent (ODP-0001)

---

## 5. AI Content Generation Integration

### 5.1 Provider Options (ODP-0009)

| Capability | Primary Provider | Fallback Provider | Model Examples |
|------------|------------------|-------------------|----------------|
| **Image Generation** | Fal.ai / Replicate | OpenAI DALL-E 3 | Flux, SDXL, Midjourney API |
| **Video Generation** | Fal.ai / Runway | Luma Dream Machine | Gen-3, Kling, Sora (when available) |
| **Text/Copy Generation** | OpenAI | Anthropic / Mistral | GPT-4o, Claude 3.5, Mixtral |
| **Text-to-Speech** | ElevenLabs | OpenAI TTS | ElevenLabs v2, OpenAI TTS-1 |
| **Presenter Video** | HeyGen / D-ID | Synthesia | HeyGen Instant Avatar |

### 5.2 Integration Architecture

```mermaid
flowchart LR
    Vendor[Vendor Dashboard] -->|Request| Gateway[AI Gateway]
    Gateway -->|Route by type| ImageProvider[Image Provider]
    Gateway -->|Route by type| VideoProvider[Video Provider]
    Gateway -->|Route by type| TextProvider[Text Provider]
    Gateway -->|Route by type| TTSProvider[TTS Provider]
    Gateway -->|Route by type| AvatarProvider[Avatar Provider]
    ImageProvider -->|Webhook/Callback| Gateway
    VideoProvider -->|Webhook/Callback| Gateway
    Gateway -->|Store result| ObjectStorage[(Object Storage)]
    Gateway -->|Notify| Platform[Platform Event Bus]
    Platform -->|Event| Vendor
```

### 5.3 Request/Response Contracts

#### Image Generation Request
```json
{
  "generation_id": "gen_abc123",
  "vendor_id": "ven_xyz789",
  "type": "product_poster",
  "product_id": "prd_123",
  "parameters": {
    "prompt": "Professional product photo of {product_title}, clean background, studio lighting",
    "aspect_ratio": "4:5",
    "style": "photorealistic",
    "negative_prompt": "watermark, text, blur, low quality",
    "seed": 42
  },
  "credits_estimated": 4,
  "webhook_url": "https://api.simbiz-vitrigo.com/webhooks/ai/image"
}
```

#### Video Generation Request
```json
{
  "generation_id": "gen_abc123",
  "vendor_id": "ven_xyz789",
  "type": "product_video",
  "product_id": "prd_123",
  "parameters": {
    "prompt": "Cinematic product showcase of {product_title}, 360° rotation, soft lighting",
    "duration_seconds": 10,
    "aspect_ratio": "9:16",
    "motion_bucket_id": 40
  },
  "credits_estimated": 50,
  "webhook_url": "https://api.simbiz-vitrigo.com/webhooks/ai/video"
}
```

#### Copy Generation Request
```json
{
  "generation_id": "gen_abc123",
  "vendor_id": "ven_xyz789",
  "type": "marketing_copy",
  "product_id": "prd_123",
  "parameters": {
    "format": "whatsapp_broadcast",
    "tone": "friendly",
    "language": "en",
    "key_points": ["50% off this week", "Free delivery in Douala", "Limited stock"],
    "cta": "Chat to order"
  },
  "credits_estimated": 1,
  "webhook_url": "https://api.simbiz-vitrigo.com/webhooks/ai/copy"
}
```

#### Webhook Response (All Types)
```json
{
  "generation_id": "gen_abc123",
  "status": "completed",
  "result": {
    "url": "https://cdn.simbiz-vitrigo.com/ai/gen_abc123_result.mp4",
    "thumbnail_url": "https://cdn.simbiz-vitrigo.com/ai/gen_abc123_thumb.jpg",
    "metadata": {
      "model": "kling-v1",
      "duration_seconds": 10,
      "resolution": "1280x720",
      "file_size_bytes": 5242880,
      "c2pa_manifest": "https://cdn.simbiz-vitrigo.com/ai/gen_abc123_c2pa.json"
    }
  },
  "credits_used": 48,
  "completed_at": "2025-01-15T10:35:22Z"
}
```

### 5.4 Governance & Compliance

| Requirement | Implementation |
|-------------|----------------|
| **Rights Verification** | Check vendor owns product media before training/generation |
| **C2PA Labeling** | Embed C2PA manifest in all AI outputs; display "AI-Generated" badge |
| **Vendor Review** | Mandatory human approval before publish (FR-0073) |
| **Content Moderation** | Auto-scan for policy violations (CSAM, hate, misleading) |
| **Audit Trail** | Immutable log of all generations with parameters, results, approvals |

### 5.5 Rate Limits & Cost Control

| Limit | Value | Enforcement |
|-------|-------|-------------|
| **Concurrent generations** | 3 per vendor | Queue excess requests |
| **Daily credit limit** | Per subscription tier | Hard stop at limit |
| **Provider timeout** | 300s (video), 60s (image), 30s (text) | Cancel, refund credits |
| **Retry policy** | 2 retries with different seed/params | Exponential backoff |

---

## 6. Payment Gateway Integration

### 6.1 Provider Options (ODP-0003)

| Provider | Regions | Methods | Settlement | Notes |
|----------|---------|---------|------------|-------|
| **Flutterwave** | Africa-wide | Card, Mobile Money, Bank Transfer | T+1 | Strong Cameroon presence |
| **Paystack** | Nigeria, Ghana, SA, Kenya | Card, Bank, Mobile Money | T+1 | Limited Cameroon |
| **Stripe** | Global (not Cameroon directly) | Card, Wallets | T+2 | Requires entity in supported country |
| **Orange Money / MTN MoMo** | Cameroon | Mobile Money | Instant | Direct integration |

### 6.2 Subscription Billing Flow (Future)

```mermaid
sequenceDiagram
    participant Vendor
    participant Platform
    participant Gateway
    participant Webhook
    
    Vendor->>Platform: Selects plan, confirms
    Platform->>Gateway: Create subscription (plan_id, customer_id)
    Gateway-->>Platform: Subscription ID, client_secret
    Platform->>Vendor: Redirect to payment page / show mobile money prompt
    Vendor->>Gateway: Completes payment
    Gateway->>Webhook: payment.succeeded / invoice.paid
    Webhook->>Platform: Activate subscription, grant features
    Platform->>Vendor: Confirmation email/push
```

### 6.3 Webhook Events

| Event | Action |
|-------|--------|
| `invoice.paid` | Activate/renew subscription |
| `invoice.payment_failed` | Retry schedule, notify vendor |
| `customer.subscription.deleted` | Cancel subscription, revoke features |
| `charge.refunded` | Process refund, adjust credits |

---

## 7. Email Service Integration

### 7.1 Provider: Resend (or SendGrid/Postmark)

| Aspect | Specification |
|--------|---------------|
| **Base URL** | `https://api.resend.com` |
| **Auth** | Bearer token (API key) |
| **Domain** | `simbiz-vitrigo.com` (verified) |
| **From Address** | `noreply@simbiz-vitrigo.com` |
| **Reply-To** | `support@simbiz-vitrigo.com` |
| **Webhook URL** | `https://api.simbiz-vitrigo.com/webhooks/email` |

### 7.2 Transactional Templates

| Template ID | Trigger | Variables |
|-------------|---------|-----------|
| `welcome` | User registration | `first_name`, `verify_email_url` |
| `email_verification` | Email verification request | `verify_url`, `expires_hours` |
| `vendor_onboarding_received` | Onboarding submitted | `business_name`, `review_timeline_days` |
| `vendor_verification_approved` | Verification approved | `business_name`, `verification_badge_url` |
| `vendor_verification_rejected` | Verification rejected | `business_name`, `reasons`, `resubmit_url` |
| `inquiry_received` | New WhatsApp inquiry | `customer_name`, `product_title`, `inbox_url` |
| `inquiry_resolved` | Inquiry marked resolved | `product_title`, `resolution_note` |
| `certification_earned` | Course completed | `course_name`, `certificate_url`, `badge_url` |
| `subscription_renewal` | Subscription renewed | `plan_name`, `amount`, `period_end`, `invoice_url` |
| `subscription_payment_failed` | Payment retry failed | `plan_name`, `retry_date`, `update_payment_url` |
| `ai_content_ready` | AI generation complete | `content_type`, `review_url` |
| `password_reset` | Password reset request | `reset_url`, `expires_hours` |

### 7.3 Email Events (Webhooks)

| Event | Platform Action |
|-------|-----------------|
| `delivered` | Log success |
| `bounced` (hard) | Suppress email, flag user |
| `bounced` (soft) | Retry (max 3) |
| `complained` | Suppress email, review list hygiene |
| `opened` | Track engagement (optional) |
| `clicked` | Track engagement (optional) |

---

## 8. SMS Service Integration

### 8.1 Provider: Twilio (or Termii/Arkesel for Africa)

| Aspect | Specification |
|--------|---------------|
| **Base URL** | `https://api.twilio.com/2010-04-01` |
| **Auth** | Basic Auth (Account SID + Auth Token) |
| **From Number** | Verified sender ID or long code |
| **Webhook URL** | `https://api.simbiz-vitrigo.com/webhooks/sms` |

### 8.2 SMS Templates

| Template | Trigger | Variables |
|----------|---------|-----------|
| `phone_verification` | Phone verification | `code` (6-digit), `expires_minutes` |
| `verification_status` | Vendor verification update | `status`, `details_url` |
| `critical_alert` | Security/login alert | `action`, `time`, `device` |

### 8.3 Rate Limits

| Limit | Value |
|-------|-------|
| **Per second** | 30 messages (Twilio default) |
| **Per day** | 10,000 (configurable) |
| **Per user/hour** | 5 verification codes |

---

## 9. CDN & Object Storage Integration

### 9.1 Provider: Cloudflare R2 (S3-compatible) + Cloudflare CDN

| Aspect | Specification |
|--------|---------------|
| **Storage** | Cloudflare R2 (zero egress fees) |
| **CDN** | Cloudflare (automatic with R2 custom domain) |
| **Custom Domain** | `cdn.simbiz-vitrigo.com` |
| **Regions** | Automatic (global) |
| **Auth** | S3-compatible credentials (Access Key + Secret) |

### 9.2 Bucket Structure

```
simbiz-vitrigo-assets/
├── pwa/                    # PWA static assets (manifest, icons, SW)
│   ├── manifest.json
│   ├── sw.js
│   └── icons/
├── media/                  # User/vendor uploaded media
│   ├── products/
│   │   ├── {product_id}/
│   │   │   ├── original.{ext}
│   │   │   ├── webp/
│   │   │   │   ├── 400w.webp
│   │   │   │   ├── 800w.webp
│   │   │   │   └── 1200w.webp
│   │   │   ├── avif/
│   │   │   └── thumbnails/
│   ├── stores/
│   │   └── {store_id}/
│   │       ├── logo.{ext}
│   │       └── banner.{ext}
│   ├── avatars/
│   │   └── {user_id}.{ext}
│   └── ai-generated/
│       └── {generation_id}/
│           ├── result.{ext}
│           ├── thumbnail.{ext}
│           └── c2pa.json
├── documents/              # Verification documents (private)
│   └── {vendor_id}/
│       ├── business_registration.pdf
│       └── tax_certificate.pdf
└── backups/                # Database backups (encrypted)
    └── {date}/
```

### 9.3 Upload Flow (Presigned URLs)

```mermaid
sequenceDiagram
    participant Client
    participant Platform
    participant R2
    
    Client->>Platform: POST /api/media/upload/initiate
    Platform->>Client: Presigned PUT URL + media_id
    Client->>R2: PUT object to presigned URL
    Client->>Platform: POST /api/media/upload/complete
    Platform->>Platform: Queue processing job
    Platform->>Client: 202 Accepted (processing)
```

### 9.4 Processing Pipeline

| Stage | Operation | Tools |
|-------|-----------|-------|
| **Validation** | MIME type, size, magic bytes | libmagic |
| **Virus Scan** | ClamAV scan | ClamAV |
| **Image Processing** | Resize, WebP/AVIF convert, thumbnail | Sharp / ImageMagick |
| **Video Processing** | Transcode (H.264/H.265), thumbnail, preview | FFmpeg |
| **Watermarking** | AI content: invisible watermark | Custom / Steganography |
| **C2PA Manifest** | Embed provenance for AI content | C2PA SDK |
| **Moderation** | NSFW, policy violation check | Sightengine / AWS Rekognition |
| **CDN Invalidation** | Purge old variants on update | Cloudflare API |

---

## 10. Search Engine Integration

### 10.1 Provider Options (ODP-0010)

| Provider | Type | Pros | Cons |
|----------|------|------|------|
| **Meilisearch** | Self-hosted | Fast, typo-tolerance, faceted, open source | Operational overhead |
| **Elasticsearch** | Self-hosted/Managed | Mature, powerful analytics | Resource intensive |
| **Typesense** | Self-hosted/Cloud | Fast, simple, typo-tolerance | Less advanced analytics |
| **Algolia** | SaaS | Managed, excellent relevance, analytics | Cost at scale, vendor lock-in |
| **OpenSearch** | Self-hosted/Managed | Elasticsearch-compatible, open | Similar to ES |

### 10.2 Index Schema

```json
{
  "index": "products",
  "primary_key": "product_id",
  "searchable_attributes": [
    "title",
    "description",
    "category",
    "subcategory",
    "tags",
    "vendor_name",
    "store_name",
    "location_city"
  ],
  "filterable_attributes": [
    "category",
    "subcategory",
    "vendor_id",
    "store_id",
    "price_cents",
    "currency",
    "stock_status",
    "verification_status",
    "certification_status",
    "location_city",
    "location_region",
    "is_featured",
    "status",
    "created_at"
  ],
  "sortable_attributes": [
    "price_cents",
    "created_at",
    "view_count",
    "inquiry_count",
    "rating_average"
  ],
  "ranking_rules": [
    "words",
    "typo",
    "proximity",
    "attribute",
    "sort",
    "exactness",
    "verification_status:desc",
    "is_featured:desc",
    "rating_average:desc",
    "recency:desc"
  ],
  "distinct_attribute": "product_id"
}
```

### 10.3 Sync Strategy

| Trigger | Action | Latency Target |
|---------|--------|----------------|
| `product.created` | Add document | < 5s |
| `product.updated` | Update document | < 5s |
| `product.status_changed` | Update/remove | < 5s |
| `vendor.verification_status_changed` | Update all vendor products | < 30s |
| `store.updated` | Update store products | < 30s |
| **Full Reindex** | Weekly (Sunday 02:00) | N/A |

---

## 11. Analytics & Event Pipeline Integration

### 11.1 Provider: Kafka (Self-hosted or Confluent Cloud) + ClickHouse/BigQuery

| Component | Specification |
|-----------|---------------|
| **Event Transport** | Apache Kafka (topic per domain) |
| **Schema Registry** | Confluent Schema Registry (Avro) |
| **Stream Processing** | Kafka Streams / Flink (for real-time aggregations) |
| **Warehouse** | ClickHouse (self-hosted) or BigQuery |
| **Visualization** | Grafana / Metabase / Superset |
| **Retention** | Kafka: 7 days hot, 90 days cold (S3); Warehouse: 2 years |

### 11.2 Topic Design

| Topic | Partitions | Retention | Key |
|-------|------------|-----------|-----|
| `user.events` | 24 | 7 days | user_id |
| `vendor.events` | 24 | 7 days | vendor_id |
| `product.events` | 48 | 7 days | product_id |
| `store.events` | 24 | 7 days | store_id |
| `inquiry.events` | 24 | 7 days | inquiry_id |
| `ai.events` | 12 | 7 days | generation_id |
| `media.events` | 12 | 7 days | media_id |
| `subscription.events` | 12 | 7 days | subscription_id |
| `notification.events` | 12 | 7 days | user_id |
| `admin.events` | 6 | 90 days | — |
| `analytics.raw` | 48 | 7 days | session_id |

---

## 12. Error Tracking Integration

### 12.1 Provider: Sentry

| Aspect | Specification |
|--------|---------------|
| **DSN** | Per environment (dev/staging/prod) |
| **Sample Rate** | 100% errors, 10% transactions |
| **PII Scrubbing** | Enabled (emails, phones, IPs) |
| **Source Maps** | Uploaded on build (CI/CD) |
| **Release Tracking** | Tagged with git commit SHA |

### 12.2 Alert Rules

| Alert | Condition | Severity | Notification |
|-------|-----------|----------|--------------|
| **Error Spike** | > 50 errors/min for 5 min | Critical | PagerDuty + Slack |
| **New Error** | First occurrence of error type | High | Slack |
| **API Latency p99** | > 5s for 5 min | High | Slack |
| **DLQ Growth** | > 100 messages | High | Slack |
| **Payment Failures** | > 5% failure rate | Critical | PagerDuty + Slack |

---

## 13. Integration Testing & Mocking

### 13.1 Test Strategy

| Integration | Unit Tests | Integration Tests | Contract Tests | Load Tests |
|-------------|------------|-------------------|----------------|------------|
| WhatsApp | Mock webhook handler | Sandbox number | Pact (webhook schema) | 100 msg/s |
| Maps | Mock provider | Staging API key | Schema validation | 50 req/s |
| AI Providers | Mock responses | Test credentials | Request/response schema | 10 concurrent |
| Payment | Mock webhook | Test mode | Webhook schema | 20 req/s |
| Email/SMS | Mock provider | Test credentials | Template rendering | 100/sec |
| CDN/Storage | LocalStack (S3) | Staging bucket | — | 500 ops/s |
| Search | Test instance | Staging index | Index schema | 100 qps |
| Kafka | Testcontainers | Staging cluster | Avro schema | 10k events/s |

### 13.2 Local Development

```yaml
# docker-compose.override.yml for local integrations
services:
  localstack:
    image: localstack/localstack
    ports: ["4566:4566"]
    environment:
      - SERVICES=s3
  
  meilisearch:
    image: getmeili/meilisearch:v1.9
    ports: ["7700:7700"]
    environment:
      - MEILI_MASTER_KEY=dev-key
  
  kafka:
    image: confluentinc/cp-kafka:7.5.0
    ports: ["9092:9092"]
    environment:
      - KAFKA_ZOOKEEPER_CONNECT=zookeeper:2181
      - KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://localhost:9092
```

---

## 14. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](api.md) | Webhook endpoints for all integrations |
| [events.md](events.md) | Domain events emitted by integrations |
| [../04-capabilities/whatsapp-integration.md](../04-capabilities/whatsapp-integration.md) | WhatsApp capability deep-dive |
| [../04-capabilities/ai-capabilities.md](../04-capabilities/ai-capabilities.md) | AI studio capability deep-dive |
| [../04-capabilities/discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md) | Search integration for feed |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0036–FR-0048 (integrations) |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-XXXX validation rules |
| [../01-product/constraints.md](../01-product/constraints.md) | CON-XXXX technical constraints |
| [../05-security-quality/security-privacy.md](../05-security-quality/security-privacy.md) | Data handling, encryption |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0003, ODP-0006, ODP-0009, ODP-0010 |

---

*Integration specifications evolve with provider API changes, approved vendor selections, and platform requirements. Update when providers change, new integrations are added, or contracts are modified.*