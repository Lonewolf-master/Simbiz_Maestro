# Event-Driven Architecture Specification

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the event-driven architecture for the Local Goods Discovery & Vendor Commerce Platform. Events enable loose coupling between services, support async processing, and provide audit trails for business operations.

### 1.1 Event Design Principles

| Principle | Description |
|-----------|-------------|
| **Domain Events** | Events represent business facts that have occurred (past tense) |
| **Immutable** | Events are never modified after emission |
| **Single Source of Truth** | Each event type owned by one service/domain |
| **Schema Versioning** | Avro/JSON Schema with semantic versioning |
| **Idempotency** | Consumers handle duplicate events gracefully |
| **Ordering** | Per-aggregate ordering guaranteed; cross-aggregate not guaranteed |
| **Observability** | All events include trace_id, causation_id, correlation_id |

### 1.2 Event Envelope

All events share a common envelope structure:

```json
{
  "event_id": "evt_abc123def456",
  "event_type": "product.created",
  "event_version": "1.0.0",
  "timestamp": "2025-01-15T10:30:00.123Z",
  "trace_id": "req_abc123",
  "correlation_id": "corr_xyz789",
  "causation_id": "cmd_abc123",
  "source": "product-catalogue-service",
  "partition_key": "prd_xyz789",
  "payload": { ... },
  "metadata": {
    "user_id": "usr_abc123",
    "vendor_id": "ven_xyz789",
    "store_id": "sto_abc123",
    "ip_address": "192.168.1.1",
    "user_agent": "Mozilla/5.0..."
  }
}
```

### 1.3 Event Transport

| Transport | Use Case | Guarantees |
|-----------|----------|------------|
| **Kafka** | High-volume domain events, event sourcing | At-least-once, ordered per partition |
| **Redis Streams** | Lower-volume, real-time notifications | At-least-once |
| **Database Outbox** | Transactional event emission (CDC fallback) | Exactly-once within transaction |
| **Webhooks** | External integrations (WhatsApp, AI providers) | At-least-once with retry |

> **Implementation note (task T9, 2026-12-19):** the transport-level domain-event
> design above (Kafka, Avro, outbox, webhook catalog) remains **draft target
> design**. What IS implemented today is the SRS §13 analytics event pipeline
> described in §1.3 below — a single PostgreSQL `events` table with a versioned
> envelope, a canonical registry, one validated writer
> (`backend/src/platform/events.ts`), a public ingest endpoint, fire-and-forget
> module emitters, tenant-scoped vendor analytics, aggregate-only admin
> reporting, and DEC-0018 retention jobs. The §2 domain-event catalog is NOT
> implemented as transport events.

---

## 1.3 Implemented analytics event contract (T9)

### Envelope (as implemented)

`POST /api/v1/events/ingest` accepts and the internal emitter writes:

```json
{
  "event_name": "USER_VIEWED_PRODUCT",
  "event_version": 1,
  "occurred_at": "2026-12-19T10:30:00.000Z",
  "anonymous_session_id": "client-session-id",
  "target_type": "product",
  "target_id": "uuid",
  "store_id": "uuid",
  "vendor_id": "uuid",
  "source_surface": "web",
  "properties": { "result_count": 3, "search_type": "products" }
}
```

- `event_name` — required; must be a key of `EVENT_REGISTRY` (SRS §13.2 names, see below). Unknown → `400 UNKNOWN_EVENT`.
- `event_version` — optional positive integer; defaults to the registry version (1). Invalid → `400 INVALID_VERSION`.
- `occurred_at` — optional ISO-8601; defaults to server time. Invalid → `400 INVALID_OCCURRED_AT`.
- `actor_user_id` — **server-set only** from a verified Bearer token; never trusted from the body.
- `anonymous_session_id` — optional (body field or `x-anonymous-session-id` header, ≤128 safe chars); kept strictly separate from verified identity (DEC-0011). When neither actor nor session is present, a random per-event `evt-<uuid>` is generated to satisfy the actor-or-session invariant without linkable identity.
- `target_type`/`target_id` — optional; `product`/`store` targets get `store_id`+`vendor_id` resolved server-side (client values ignored/nulled when unresolvable).
- `source_surface` — optional label, default `api` (emitters use `web`/`vendor_portal`).
- `properties` — optional constrained object (≤4 KB, depth ≤4). Keys matching the PII denylist (email, phone, message, body, query, password, token, secret, ip, address, etc., case-insensitive, recursive) → `400 PII_PROPERTY_REJECTED`. **Query text and message bodies are never stored.**

Response: `202 { "accepted": true, "event_id": "..." }`. Rate-limited: 120 req/min per client.

### Registry (`EVENT_REGISTRY` in `backend/src/platform/events.ts`)

All SRS §13.2 examples are registered; `emitted` marks which a module produces today:

| Event | Emitted by (T9) |
|-------|-----------------|
| `USER_VIEWED_PRODUCT` | discovery product detail |
| `USER_VIEWED_STORE` | vendor public store profile |
| `USER_SEARCHED_PRODUCT` | discovery search + `?q=` browse (counts only) |
| `SEARCH_RETURNED_NO_RESULTS` | same, when result count is 0 |
| `USER_FOLLOWED_STORE` | social follow create |
| `USER_LIKED_PRODUCT` | social like create |
| `USER_COMMENTED` | social comment create |
| `USER_SAVED_PRODUCT` | social save create |
| `USER_SUBMITTED_REVIEW` | social product/store review create |
| `USER_CLICKED_WHATSAPP` | contact click (created only; click ≠ inquiry/sale) |
| `VENDOR_CREATED_PRODUCT` | catalogue product create |
| `VENDOR_PUBLISHED_PRODUCT` | catalogue publish → `published` |
| `VENDOR_UPDATED_AVAILABILITY` | catalogue availability change |
| `VENDOR_CONFIRMED_SALE` | inquiry → `confirmed_sale` (vendor-attested) |
| `VENDOR_COMPLETED_TRAINING` | registered, not yet emitted (education wave) |
| `VENDOR_PURCHASED_SUBSCRIPTION` | registered, not yet emitted (billing wave) |
| `AI_GENERATION_REQUESTED` / `AI_GENERATION_COMPLETED` | registered, not yet emitted (AI wave) |
| `MODERATION_ACTION_TAKEN` | registered, not yet emitted (moderation wave) |

### Consumers

- Vendor analytics: `GET /api/v1/vendor/analytics/{overview,products,stores}` — tenant-scoped via `vendors.user_id`; see `docs/04-capabilities/analytics-intelligence.md` metric dictionary.
- Admin analytics: `GET /api/v1/admin/analytics/platform` — aggregates only (`admin.analytics_view`).
- Daily discovery aggregates: `daily_discovery_metrics` (date + category + counters; written fire-and-forget by discovery).
- Retention: `backend/src/platform/jobs/retention.ts` — anonymize at `analytics.events_anonymize_days` (365), purge at `analytics.events_retention_days` (730), `contact_clicks` at `retention.contact_clicks_days` (730), read notifications at `retention.notifications_read_days` (180); all `platform_config` keys per DEC-0018.

---

## 2. Domain Events

### 2.1 User & Identity Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `user.registered` | New user account created | `user_id`, `email`, `phone`, `full_name`, `preferred_language` |
| `user.profile_updated` | User updates profile | `user_id`, `changed_fields` |
| `user.email_verified` | Email verification completed | `user_id`, `email` |
| `user.phone_verified` | Phone verification completed | `user_id`, `phone` |
| `user.deactivated` | Account deactivated | `user_id`, `reason` |
| `user.reactivated` | Account reactivated | `user_id` |

### 2.2 Vendor & Store Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `vendor.onboarding_initiated` | User starts vendor onboarding | `user_id`, `vendor_id`, `business_name`, `categories` |
| `vendor.onboarding_submitted` | Onboarding form submitted | `vendor_id`, `documents_submitted`, `submitted_at` |
| `vendor.verification_status_changed` | Admin updates verification | `vendor_id`, `old_status`, `new_status`, `reviewed_by`, `review_notes` |
| `vendor.certification_earned` | Vendor completes course | `vendor_id`, `course_id`, `certificate_id`, `earned_at` |
| `store.created` | New store created (main or sub) | `store_id`, `vendor_id`, `name`, `is_main`, `categories` |
| `store.updated` | Store details updated | `store_id`, `changed_fields` |
| `store.archived` | Sub-store archived | `store_id`, `archived_by` |

### 2.3 Product Catalogue Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `product.created` | Product published | `product_id`, `store_id`, `vendor_id`, `title`, `category`, `price_cents`, `currency`, `status` |
| `product.updated` | Product details changed | `product_id`, `changed_fields`, `previous_values` |
| `product.status_changed` | Status transition (draft→active, active→archived) | `product_id`, `old_status`, `new_status` |
| `product.variant_added` | New variant created | `product_id`, `variant_id`, `sku`, `price_cents`, `attributes` |
| `product.variant_updated` | Variant updated | `product_id`, `variant_id`, `changed_fields` |
| `product.variant_deleted` | Variant removed | `product_id`, `variant_id` |
| `product.media_attached` | Media linked to product | `product_id`, `media_id`, `is_primary` |
| `product.media_detached` | Media unlinked | `product_id`, `media_id` |
| `product.featured_changed` | Featured status toggled | `product_id`, `is_featured`, `featured_until` |

### 2.4 Discovery & Feed Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `feed.product_scored` | Ranking algorithm scores product for user | `user_id`, `product_id`, `score`, `signals`, `feed_type` |
| `feed.generated` | Feed batch generated for user | `user_id`, `feed_type`, `product_ids`, `generated_at` |
| `search.performed` | User executes search | `user_id`, `query`, `filters`, `result_count`, `took_ms` |
| `search.click` | User clicks search result | `user_id`, `search_id`, `product_id`, `position` |

### 2.5 Social Engagement Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `product.liked` | User likes product | `user_id`, `product_id`, `store_id`, `vendor_id` |
| `product.unliked` | User unlikes product | `user_id`, `product_id` |
| `store.followed` | User follows store | `user_id`, `store_id`, `vendor_id` |
| `store.unfollowed` | User unfollows store | `user_id`, `store_id` |
| `product.saved` | User saves product | `user_id`, `product_id`, `collection_id` |
| `product.unsaved` | User unsaves product | `user_id`, `product_id` |
| `review.created` | Product/store review posted | `review_id`, `user_id`, `target_type`, `target_id`, `rating`, `is_verified_purchase` |
| `review.updated` | Review edited | `review_id`, `changed_fields` |
| `review.reported` | Review reported | `review_id`, `reporter_id`, `reason` |
| `review.moderated` | Admin moderates review | `review_id`, `action`, `moderator_id`, `reason` |

### 2.6 WhatsApp & Inquiry Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `inquiry.created` | Customer initiates WhatsApp chat | `inquiry_id`, `customer_id`, `vendor_id`, `store_id`, `product_id`, `message`, `whatsapp_url` |
| `inquiry.status_changed` | Vendor updates inquiry status | `inquiry_id`, `old_status`, `new_status`, `changed_by` |
| `inquiry.sale_reported` | Vendor reports sale outcome | `inquiry_id`, `sale_amount_cents`, `currency`, `confirmed` |
| `inquiry.expired` | Inquiry TTL expired | `inquiry_id`, `reason` |
| `whatsapp.message_received` | Inbound WhatsApp message (if authorized integration) | `message_id`, `vendor_id`, `customer_phone`, `content`, `media_urls` |
| `whatsapp.message_sent` | Outbound WhatsApp message | `message_id`, `vendor_id`, `customer_phone`, `template_name` |

### 2.7 AI Marketing Studio Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `ai.generation_requested` | Vendor requests AI content | `generation_id`, `vendor_id`, `type`, `product_id`, `parameters`, `credits_estimated` |
| `ai.generation_started` | AI provider begins processing | `generation_id`, `provider`, `model`, `started_at` |
| `ai.generation_completed` | AI generation successful | `generation_id`, `result_url`, `result_metadata`, `credits_used`, `completed_at` |
| `ai.generation_failed` | AI generation failed | `generation_id`, `error_code`, `error_message`, `retryable` |
| `ai.content_approved` | Vendor approves generated content | `generation_id`, `approved_by`, `approved_at` |
| `ai.content_rejected` | Vendor rejects generated content | `generation_id`, `rejected_by`, `reason` |
| `ai.content_published` | Approved content used in product/store | `generation_id`, `entity_type`, `entity_id`, `published_at` |

### 2.8 Media & Content Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `media.upload_initiated` | Presigned URL generated | `media_id`, `entity_type`, `entity_id`, `filename`, `content_type`, `size_bytes` |
| `media.upload_completed` | Upload confirmed, processing queued | `media_id`, `storage_path`, `checksum` |
| `media.processing_started` | Processing pipeline begins | `media_id`, `operations` |
| `media.processing_completed` | All variants generated | `media_id`, `variants`, `c2pa_manifest`, `watermarked` |
| `media.processing_failed` | Processing error | `media_id`, `error_code`, `error_message` |
| `media.moderated` | Content moderation decision | `media_id`, `status`, `flags`, `moderator_id` |
| `media.deleted` | Soft delete | `media_id`, `deleted_by` |

### 2.9 Education & Certification Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `course.enrolled` | Vendor enrolls in course | `enrollment_id`, `vendor_id`, `course_id` |
| `course.module_completed` | Module marked complete | `enrollment_id`, `module_id`, `completed_at` |
| `course.assessment_submitted` | Assessment answers submitted | `assessment_id`, `enrollment_id`, `score`, `passed` |
| `course.completed` | All requirements met | `enrollment_id`, `vendor_id`, `course_id`, `completed_at` |
| `certificate.issued` | Certificate generated | `certificate_id`, `vendor_id`, `course_id`, `issued_at`, `expires_at`, `verification_url` |
| `certificate.revoked` | Certificate revoked | `certificate_id`, `reason`, `revoked_by` |

### 2.10 Subscription & Monetization Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `subscription.created` | Vendor starts subscription | `subscription_id`, `vendor_id`, `plan_id`, `billing_cycle`, `amount_cents`, `currency` |
| `subscription.renewed` | Successful renewal | `subscription_id`, `period_start`, `period_end`, `amount_cents` |
| `subscription.upgraded` | Plan upgraded | `subscription_id`, `old_plan_id`, `new_plan_id`, `prorated_amount_cents` |
| `subscription.downgraded` | Plan downgraded | `subscription_id`, `old_plan_id`, `new_plan_id`, `effective_at` |
| `subscription.cancelled` | Subscription cancelled | `subscription_id`, `cancelled_by`, `reason`, `access_until` |
| `subscription.payment_failed` | Payment retry failed | `subscription_id`, `attempt`, `error_code`, `next_retry_at` |
| `usage.limit_approaching` | Vendor nearing limit (80%) | `vendor_id`, `limit_type`, `current_usage`, `limit`, `percentage` |
| `usage.limit_exceeded` | Vendor exceeded limit | `vendor_id`, `limit_type`, `current_usage`, `limit` |

### 2.11 Notification Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `notification.created` | Notification generated for user | `notification_id`, `user_id`, `type`, `title`, `body`, `deep_link`, `priority` |
| `notification.read` | User marks as read | `notification_id`, `user_id`, `read_at` |
| `push.subscription_added` | User subscribes to push | `subscription_id`, `user_id`, `endpoint`, `platform` |
| `push.subscription_removed` | User unsubscribes | `subscription_id`, `user_id` |
| `push.notification_sent` | Push dispatched to provider | `notification_id`, `subscription_id`, `provider_message_id` |
| `push.notification_delivered` | Provider confirms delivery | `notification_id`, `subscription_id`, `delivered_at` |
| `push.notification_clicked` | User clicks push notification | `notification_id`, `subscription_id`, `deep_link` |

### 2.12 Administration & Moderation Events

| Event | Trigger | Payload Key Fields |
|-------|---------|-------------------|
| `admin.user_suspended` | Admin suspends user | `user_id`, `reason`, `suspended_by`, `duration` |
| `admin.user_unsuspended` | Admin lifts suspension | `user_id`, `unsuspended_by` |
| `admin.product_moderated` | Admin moderates product | `product_id`, `action`, `moderator_id`, `reason` |
| `admin.review_moderated` | Admin moderates review | `review_id`, `action`, `moderator_id`, `reason` |
| `admin.vendor_verification_reviewed` | Admin reviews verification | `vendor_id`, `decision`, `moderator_id`, `notes` |
| `config.feature_flag_changed` | Feature flag toggled | `flag_key`, `old_value`, `new_value`, `changed_by` |
| `config.platform_setting_changed` | Platform setting updated | `setting_key`, `old_value`, `new_value`, `changed_by` |

---

## 3. Event Schema Definitions

### 3.1 Schema Registry

Events use JSON Schema with the following conventions:
- Stored in schema registry (Confluent Schema Registry or similar)
- Subject naming: `{event-type}-value` (e.g., `product.created-value`)
- Compatibility: `BACKWARD` (consumers can read old events with new schema)
- Versioning: Semantic (major.minor.patch) in `event_version` field

### 3.2 Example Schema: product.created

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "$id": "https://schemas.simbiz-vitrigo.com/product.created/1.0.0.json",
  "title": "Product Created Event",
  "type": "object",
  "required": ["event_id", "event_type", "event_version", "timestamp", "trace_id", "payload"],
  "properties": {
    "event_id": { "type": "string", "pattern": "^evt_[a-z0-9]{24}$" },
    "event_type": { "const": "product.created" },
    "event_version": { "const": "1.0.0" },
    "timestamp": { "type": "string", "format": "date-time" },
    "trace_id": { "type": "string" },
    "correlation_id": { "type": "string" },
    "causation_id": { "type": "string" },
    "source": { "type": "string" },
    "partition_key": { "type": "string" },
    "payload": {
      "type": "object",
      "required": ["product_id", "store_id", "vendor_id", "title", "category", "price_cents", "currency", "status"],
      "properties": {
        "product_id": { "type": "string", "pattern": "^prd_[a-z0-9]+$" },
        "store_id": { "type": "string", "pattern": "^sto_[a-z0-9]+$" },
        "vendor_id": { "type": "string", "pattern": "^ven_[a-z0-9]+$" },
        "title": { "type": "string", "maxLength": 200 },
        "description": { "type": "string" },
        "category": { "type": "string" },
        "subcategory": { "type": "string" },
        "price_cents": { "type": "integer", "minimum": 0 },
        "currency": { "type": "string", "pattern": "^[A-Z]{3}$" },
        "stock_quantity": { "type": "integer", "minimum": 0 },
        "stock_status": { "type": "string", "enum": ["in_stock", "low_stock", "out_of_stock", "pre_order"] },
        "attributes": { "type": "object" },
        "variants": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["variant_id", "sku", "price_cents", "attributes"],
            "properties": {
              "variant_id": { "type": "string" },
              "sku": { "type": "string" },
              "price_cents": { "type": "integer", "minimum": 0 },
              "stock_quantity": { "type": "integer", "minimum": 0 },
              "attributes": { "type": "object" }
            }
          }
        },
        "media_ids": { "type": "array", "items": { "type": "string" } },
        "tags": { "type": "array", "items": { "type": "string" } },
        "status": { "type": "string", "enum": ["draft", "active", "archived", "pending_review"] },
        "is_featured": { "type": "boolean" }
      }
    },
    "metadata": {
      "type": "object",
      "properties": {
        "user_id": { "type": "string" },
        "ip_address": { "type": "string" },
        "user_agent": { "type": "string" }
      }
    }
  }
}
```

---

## 4. Consumer Patterns

### 4.1 Event Consumers by Domain

| Consumer | Events Consumed | Purpose |
|----------|-----------------|---------|
| **Search Indexer** | `product.*`, `store.*`, `vendor.verification_status_changed` | Update Elasticsearch/Meilisearch |
| **Feed Ranker** | `product.created`, `product.updated`, `product.status_changed`, `user.registered`, `store.followed` | Recalculate feed scores |
| **Analytics Pipeline** | All events (via Kafka) | Materialized views, dashboards, ML features |
| **Notification Service** | `inquiry.created`, `inquiry.status_changed`, `ai.generation_completed`, `certificate.issued`, `review.created` | Generate user notifications |
| **Email/SMS Service** | `user.registered`, `vendor.verification_status_changed`, `subscription.payment_failed` | Transactional communications |
| **WhatsApp Integration** | `inquiry.created`, `whatsapp.message_received` | Sync with WhatsApp Business API |
| **AI Provider Gateway** | `ai.generation_requested` | Route to AI providers, track credits |
| **Moderation Queue** | `product.created`, `review.created`, `media.upload_completed` | Queue for human/AI review |
| **Billing Service** | `subscription.*`, `usage.limit_exceeded`, `ai.generation_completed` | Metering, invoicing, limit enforcement |
| **Audit Logger** | All events | Immutable audit trail (S3/Blob storage) |

### 4.2 Consumer Implementation Patterns

#### Pattern 1: Idempotent Projection (Read Models)
```python
async def handle_product_created(event: ProductCreatedEvent):
    # Upsert into read model (idempotent by product_id)
    await search_index.upsert(ProductDocument(
        id=event.payload.product_id,
        store_id=event.payload.store_id,
        vendor_id=event.payload.vendor_id,
        title=event.payload.title,
        category=event.payload.category,
        price_cents=event.payload.price_cents,
        currency=event.payload.currency,
        status=event.payload.status,
        verification_status=await get_vendor_verification(event.payload.vendor_id),
        created_at=event.timestamp
    ))
```

#### Pattern 2: Saga Orchestration (Multi-step Processes)
```python
async def handle_vendor_onboarding_submitted(event: VendorOnboardingSubmittedEvent):
    # Step 1: Create verification task
    verification_task = await create_verification_task(event.payload.vendor_id)
    
    # Step 2: Notify admin team
    await notification_service.send_admin_alert(
        "New Vendor Verification Required",
        f"Vendor {event.payload.business_name} submitted documents"
    )
    
    # Step 3: Schedule follow-up reminder
    await scheduler.schedule_in(
        "verification_reminder",
        timedelta(days=2),
        {"vendor_id": event.payload.vendor_id}
    )
```

#### Pattern 3: Event Sourcing (Aggregate Reconstruction)
```python
class ProductAggregate:
    def __init__(self):
        self.events = []
    
    def apply(self, event):
        if event.event_type == "product.created":
            self.id = event.payload.product_id
            self.title = event.payload.title
            self.status = event.payload.status
        elif event.event_type == "product.updated":
            for field, value in event.payload.changed_fields.items():
                setattr(self, field, value)
        elif event.event_type == "product.status_changed":
            self.status = event.payload.new_status
    
    @classmethod
    async def from_event_store(cls, product_id: str) -> "ProductAggregate":
        aggregate = cls()
        events = await event_store.get_events(f"product-{product_id}")
        for event in events:
            aggregate.apply(event)
        return aggregate
```

---

## 5. Event Processing Guarantees

### 5.1 Delivery Semantics

| Criticality | Events | Semantic | Implementation |
|-------------|--------|----------|----------------|
| **Financial** | `subscription.*`, `ai.generation_completed` (credits), `inquiry.sale_reported` | Exactly-once | Outbox pattern + idempotent consumers |
| **User-facing** | `notification.created`, `inquiry.created`, `ai.generation_completed` | At-least-once | Retry with dead-letter queue |
| **Analytics** | All events | At-least-once | Batch processing, deduplication in warehouse |
| **Search Index** | `product.*`, `store.*` | At-least-once | Upsert operations (idempotent) |

### 5.2 Dead Letter Handling

```yaml
# Dead letter queue configuration
dlq:
  max_retries: 7
  backoff: exponential
  initial_delay_seconds: 60
  max_delay_seconds: 86400  # 24 hours
  alert_threshold: 100  # Alert if >100 messages in DLQ
  retention_days: 30
  reprocess_endpoint: /admin/events/dlq/reprocess
```

### 5.3 Event Replay

- **Full Replay**: Admin-triggered, processes all events from beginning (for new projections)
- **Selective Replay**: By event type, date range, or aggregate ID
- **Compaction**: Kafka log compaction by `partition_key` for current state

---

## 6. Event Versioning & Migration

### 6.1 Versioning Rules

| Change Type | Example | Version Bump | Compatibility |
|-------------|---------|--------------|---------------|
| Add optional field | Add `discount_cents` to product.created | Minor (1.1.0) | BACKWARD |
| Add required field | Require `subcategory` | Major (2.0.0) | NONE |
| Remove field | Remove deprecated `legacy_id` | Major (2.0.0) | NONE |
| Rename field | `price` → `price_cents` | Major (2.0.0) | NONE |
| Change enum values | Add `pending_review` to status | Minor (1.1.0) | BACKWARD |

### 6.2 Migration Strategy

1. **Add new version** of event schema to registry
2. **Deploy producers** to emit new version (with feature flag)
3. **Deploy consumers** to handle both versions
4. **Migrate historical data** if needed (backfill script)
5. **Deprecate old version** after consumer migration complete
6. **Remove old version** after support window

---

## 7. Observability & Debugging

### 7.1 Required Event Metadata

| Field | Purpose |
|-------|---------|
| `trace_id` | Distributed trace (W3C TraceContext) |
| `correlation_id` | Business transaction ID (e.g., order ID) |
| `causation_id` | Command/event that caused this event |
| `source` | Service that emitted the event |
| `partition_key` | Kafka partition key for ordering |

### 7.2 Key Metrics

| Metric | Description | Alert Threshold |
|--------|-------------|-----------------|
| `event.produced.total` | Events emitted by type | N/A |
| `event.consumed.total` | Events processed by consumer | N/A |
| `event.consumer.lag` | Consumer lag (messages behind) | > 10,000 for 5 min |
| `event.processing.duration` | End-to-end processing time | p99 > 30s |
| `event.dlq.size` | Dead letter queue depth | > 100 |
| `event.schema.validation_errors` | Schema validation failures | > 0 |

### 7.3 Debugging Tools

- **Event Catalog**: Web UI to browse event types, schemas, consumers
- **Event Stream Inspector**: Real-time event tail with filtering
- **Replay Console**: Trigger selective replays with dry-run option
- **Correlation Tracker**: Trace event chains by `correlation_id`

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](api.md) | REST API contracts (webhooks emit events) |
| [requirements.md](../01-product/requirements.md) | FR-0036–FR-0048 (implementation requirements) |
| [business-rules.md](../01-product/business-rules.md) | BR-XXXX validation rules that emit events |
| [../04-capabilities/](../04-capabilities/) | Capability specifications reference events |
| [../05-security-quality/audit-and-observability.md](../05-security-quality/audit-and-observability.md) | Audit logging, monitoring |
| [../06-operations/runbook.md](../06-operations/runbook.md) | Event replay, DLQ handling procedures |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0004 (hosting affects event infra), ODP-0009 (AI events) |

---

*Event specification evolves with domain changes. Update when new business capabilities are added, event schemas change, or consumer patterns are refined.*