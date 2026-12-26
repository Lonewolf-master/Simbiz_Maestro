# Analytics & Intelligence Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## Current implementation boundary (updated 2026-12-19, task T9)

The pilot now implements a privacy-bounded analytics slice in `backend/src/modules/analytics/` plus `backend/src/platform/events.ts`:

- **Event ingestion:** `POST /api/v1/events/ingest` accepts the SRS §13.1 versioned envelope, validated against a canonical registry (`EVENT_REGISTRY`, SRS §13.2 names). Properties containing PII/free-text keys (email, phone, message, body, query, password, token, etc.) are rejected with `400 PII_PROPERTY_REJECTED`. Auth is optional; `actor_user_id` comes only from a verified Bearer token and `anonymous_session_id` stays separate (DEC-0011).
- **Emitters:** fire-and-forget emissions are wired for product/store views, search + no-result (result counts only — never query text), follow/like/save/comment/review creates, WhatsApp contact clicks, vendor product create/publish/availability, and vendor-confirmed sale outcomes.
- **Vendor insights (2026-12-26, DEC-0035):** `GET /api/v1/vendor/analytics/insights` feeds the Studio overview dashboard — daily series, period-over-period totals, funnel, ratings distribution and catalogue health measured against the §3.3 Vendor Performance targets. Follower sources are not tracked yet; the Studio card for them shows labelled sample data (FR-0181).
- **Vendor analytics:** `GET /api/v1/vendor/analytics/{overview,products,stores}` returns tenant-scoped metrics (views, contact clicks, inquiries by status, vendor-attested confirmed sales, followers, review counts/averages) scoped via `vendors.user_id` — cross-vendor isolation is enforced in SQL and covered by tests.
- **Admin analytics:** `GET /api/v1/admin/analytics/platform` (permission `admin.analytics_view`, migration 0013) returns aggregates only — entity totals, daily event counts by name, top categories, no-result search trend from `daily_discovery_metrics`, moderation queue depth. No raw event rows or per-user data.
- **Notifications:** `GET /api/v1/notifications`, `POST /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all`, and `GET/PUT /api/v1/users/me/notification-preferences` are implemented; producers (social module) dedupe via `notifications.dedupe_key` and honor `user_profiles.notification_preferences` (migration 0014).
- **Retention:** `src/platform/jobs/retention.ts` runs daily (unref'd, started in `server.ts`): anonymize event actor/session ids after `analytics.events_anonymize_days` (365), purge raw events after `analytics.events_retention_days` (730), purge `contact_clicks` after `retention.contact_clicks_days` (730), purge read notifications after `retention.notifications_read_days` (180). All windows are `platform_config` keys per DEC-0018.

Still NOT implemented (draft target design below remains aspirational): Kafka/ClickHouse/BigQuery pipelines, feed/search ranking analytics, traffic-source funnels, audience demographics, inquiry conversion funnels, analytics export, A/B testing, push/email notification channels, and the remaining SRS §13.2 events (`VENDOR_COMPLETED_TRAINING`, `VENDOR_PURCHASED_SUBSCRIPTION`, `AI_*`, `MODERATION_ACTION_TAKEN` — registered but not yet emitted).

### Implemented metric dictionary (T9)

| Metric | Definition | Source |
|--------|-----------|--------|
| Product views | `USER_VIEWED_PRODUCT` events for the product within `days` (default 30) | `events` |
| Store views | `USER_VIEWED_STORE` events for the store within `days` | `events` |
| Contact clicks | `contact_clicks` rows for owned stores — WhatsApp click-to-chat only; never an inquiry or sale (DEC-0005) | `contact_clicks` |
| Inquiries | `inquiries` rows (not deleted) grouped by pilot status; all-time | `inquiries` |
| Confirmed sales | Inquiries with `status='confirmed_sale'` — vendor-attested, not platform-verified | `inquiries` |
| Followers | Active `follows` on owned stores | `follows` |
| Reviews | Visible product+store reviews on owned stores; raw count/average (public min-review threshold does not apply to own data) | review tables |
| Daily activity | `events` count grouped by day + `event_name` (admin, aggregates) | `events` |
| No-result search trend | `daily_discovery_metrics.no_result`/`requests` per day (admin) | `daily_discovery_metrics` |

---

## 1. Overview

This document defines the analytics and intelligence capability for the Local Goods Discovery & Vendor Commerce Platform. It covers event tracking, data pipelines, dashboard metrics, real-time analytics, and AI-driven insights — built on the Kafka + ClickHouse/BigQuery architecture specified in the platform design.

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| Event tracking (11 Kafka topics) | Ad hoc SQL query generation |
| Real-time dashboards (ClickHouse/BigQuery) | Predictive modeling (outside scope) |
| Feed & search analytics | Marketing attribution across channels |
| Vendor & product performance metrics | Customer sentiment analysis (separate product) |
| A/B test framework & results | Data export / BI integration (future) |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0050** | Event tracking (Kafka topics) |
| **FR-0051** | Real-time analytics dashboards |
| **FR-0052** | Feed health monitoring |
| **FR-0053** | Search analytics & zero-result tracking |
| **FR-0054** | Vendor performance reports |
| **FR-0055** | A/B test framework |
| **CON-0015** | Data retention policy |
| **CON-0016** | PII scrubbing rules |
| **DEC-0012** | Analytics architecture decision (approved) |

---

## 2. Event Pipeline Architecture

### 2.1 Kafka Topic Design (11 Topics)

| Topic | Partition Key | Retention | Key Fields | Consumers |
|-------|--------------|-----------|------------|-----------|
| **user.created** | `user_id` | 90 days | user_id, email_hash, created_at, onboarding_status | Auth service, analytics |
| **user.updated** | `user_id` | 90 days | user_id, updated_fields, previous_status | Auth service, analytics |
| **vendor.onboarding_started** | `vendor_id` | 365 days | vendor_id, onboarding_type, started_at, documents_submitted | Analytics, compliance |
| **vendor.verified** | `vendor_id` | 365 days | vendor_id, tier, verified_at, verification_method | Analytics, feed ranking |
| **vendor.certified** | `vendor_id` | 365 days | vendor_id, certification_level, certified_at, expires_at | Analytics, feed ranking |
| **vendor.status_changed** | `vendor_id` | 365 days | vendor_id, old_status, new_status, reason, changed_at | Analytics, compliance |
| **product.created** | `product_id` | 365 days | product_id, vendor_id, category, price, status, has_ai_content | Search indexer, feed ranker, analytics |
| **product.updated** | `product_id` | 365 days | product_id, vendor_id, changed_fields, previous_status | Search indexer, analytics |
| **feed.generated** | `user_id` | 365 days | user_id, feed_type, items_returned, ranking_score, generation_time | Analytics, performance monitoring |
| **search.performed** | `user_id` | 365 days | user_id, query, filters_applied, results_count, timestamp, has_zero_results | Search analytics, autocomplete improvement |

### 2.2 Event Envelope Structure

```json
{
  "event_id": "evt_xyz789abc123",
  "event_type": "product.created", // one of 11 topics
  "event_version": "1.0",
  "timestamp": "2025-01-15T10:30:00Z",
  "trace_id": "trace_abc123def456",
  "correlation_id": "corr_abc123",
  "causation_id": "caus_xyz789",
  "source": "mobile-app / vendor-dashboard / ai-studio",
  "partition_key": "user_12345 or vendor_789 or product_012",
  "payload": { ... }, // topic-specific fields
  "metadata": {
    "schema_version": "1.0",
    "compatibility": "backward",
    "tags": ["commerce", "vendor", "feed"]
  }
}
```

### 2.3 Versioning & Compatibility

| Version | Released | Breaking Changes | Migration |
|---------|----------|------------------|-----------|
| **1.0** | Initial launch | — | N/A |
| **1.1** | Q2 2025 | Added `has_ai_content` to product.created | Optional field, default null |
| **1.2** | Q3 2025 | Added `trace_id`, `correlation_id` | Backward-compatible (additive) |
| **1.3** | 2026-01-15 | Added `event_version` field | Backward-compatible |

**Rule**: Events are backward-compatible (additive only). No field removal or type change without deprecation cycle (6 months notice).

---

## 3. Analytics Dashboards

### 3.1 Feed Health Dashboard

| Metric | Definition | Target | Data Source |
|--------|------------|--------|-------------|
| **Feed Coverage** | % requests returning ≥10 items | > 99% | `feed.generated` topic |
| **Feed Freshness** | Median age of items in feed | < 24 hours | `feed.generated` + `product.updated` |
| **Category Diversity** | Unique categories per 20 items | ≥ 8 | `feed.generated` |
| **Vendor Diversity** | Unique vendors per 20 items | ≥ 12 | `feed.generated` |
| **Zero-Result Rate** | % searches with 0 results | < 5% | `search.performed` |
| **CTR (Feed)** | Clicks / Impressions | > 8% | `feed.generated` + click events |
| **Inquiry Rate** | Inquiries / Product Views | > 2% | `feed.generated` + `inquiry.created` |

### 3.2 Search Analytics Dashboard

| Metric | Definition | Target | Data Source |
|--------|------------|--------|-------------|
| **Search Volume** | Total searches / day | Track only | `search.performed` |
| **Top Queries** | Top 100 search queries | Track only | `search.performed` |
| **Autocomplete Usage** | % searches using autocomplete | > 40% | `search.performed` |
| **Zero-Result Queries** | Queries with 0 results | Track only | `search.performed` |
| **Filter Usage** | Most applied filters | Track only | `search.performed` |
| **Sort Selection** | Popular sort options | Track only | `search.performed` |
| **Search-to-Inquiry Conversion** | Searches → inquiries | > 5% | `search.performed` + `inquiry.created` |

### 3.3 Vendor Performance Dashboard

| Metric | Definition | Target | Data Source |
|--------|------------|--------|-------------|
| **Active Products** | Products published / vendor | > 10 avg | `product.created` + `product.updated` |
| **Media Completeness** | Products with ≥3 images | > 80% | `product.created` + media events |
| **Variant Coverage** | Products with variants | > 60% | `product.created` |
| **Description Completeness** | Products with desc >100 chars | > 90% | `product.created` |
| **Average Rating** | Mean rating per vendor | > 4.0 | `review.*` events |
| **Inquiry Response Time** | Avg time to respond | < 24h (90%) | `inquiry.*` events |
| **Subscription Status** | Active / canceled / expired | Track only | `vendor.subscription.*` events |
| **Certification Level** | basic / advanced / expert distribution | Track only | `vendor.certified` events |

### 3.4 A/B Test Dashboard

| Metric | Definition | Target |
|--------|------------|--------|
| **Assignment** | User-level, consistent across sessions | — |
| **Bucketing** | Deterministic hash (user_id + experiment_id) | — |
| **Traffic Split** | Configurable (default 50/50) | — |
| **Minimum Duration** | 14 days or statistical significance | — |
| **Guardrail Metrics** | Revenue proxy, error rate, latency | — |

| Experiment | Hypothesis | Variant A | Variant B | Status |
|------------|------------|-----------|-----------|--------|
| **Weight Tuning** | Higher verification weight improves trust | Control | +50% verification weight | Planned |
| **Freshness Boost** | Newer products increase engagement | Control | 2x freshness weight | Planned |
| **Diversity** | More diversity increases session depth | MMR λ=0.7 | MMR λ=0.5 | Planned |
| **Cold Start** | Category onboarding improves retention | Random | Category-based | Planned |
| **AI Label Impact** | Explicit AI labeling reduces CTR | Labeled | Unlabeled (control) | Planned |

---

## 4. Real-Time Analytics

### 4.1 Real-Time Metrics (ClickHouse)

| Metric | Update Frequency | SLA |
|--------|-----------------|-----|
| **Active Feed Users** | Every 30 seconds | < 5s latency |
| **Real-Time Feed CTR** | Every 1 minute | < 10s latency |
| **Current Search QPS** | Every 15 seconds | < 5s latency |
| **Top Trending Queries** | Every 5 minutes | < 30s latency |
| **Live Feed Items** | Every 10 seconds | < 5s latency |

### 4.2 Real-Time Event Processing (Kafka Streams)

| Pattern | Description | Example |
|---------|-------------|---------|
| **Feed Ranker** | Score + rank products per user in real-time | `feed.generated` → ranker → cached feed |
| **Zero-Result Alert** | Alert when query has 0 results for >5 min | `search.performed` → monitor → Slack |
| **Inquiry Spike Detection** | Detect sudden inquiry surges per vendor | `inquiry.created` → monitor → email vendor |
| **Vendor Anomaly** | Flag unusual activity (sudden products, etc.) | `product.created` rate → anomaly detection |

---

## 5. Data Retention & PII

### 5.1 Retention Policy

| Data Type | Retention Period | Purpose |
|-----------|-----------------|---------|
| **Event records (Kafka)** | 90 days | Operational analytics, debugging |
| **ClickHouse tables** | 365 days | Trend analysis, dashboard queries |
| **Aggregated metrics** | 36 months | Long-term reporting, compliance |
| **User identifiers (hashes)** | 36 months | User journey tracking (PII-scrubbed) |
| **Vendor performance** | 36 months | Vendor disputes, compliance |

### 5.2 PII Scrubbing Rules

| Field | Action | Reason |
|-------|--------|--------|
| **email, phone** | Hash with salt (SHA-256) | Anonymize user identity |
| **full name** | Keep only initials (first letter only) | Minimal identification |
| **physical address** | Store only region/city (no street) | Location privacy |
| **payment info** | Never stored in events | PCI-DSS compliance |
| **WhatsApp numbers** | Hash + store only last 4 digits | Communication tracking |

**Scrubbing Pipeline**: All events pass through PII scrubber before ClickHouse ingestion. Fields marked `PII: true` in schema are automatically hashed.

---

## 6. Analytics & Intelligence Metrics

### 6.1 Core Platform Metrics (from SRS 11.x)

| Category | Metric | Definition | Target |
|----------|--------|------------|--------|
| **Feed Health** | Feed Coverage | % requests returning ≥10 items | > 99% |
| | Feed Freshness | Median age of items in feed | < 24 hours |
| | Category Diversity | Unique categories per 20 items | ≥ 8 |
| | Vendor Diversity | Unique vendors per 20 items | ≥ 12 |
| | Zero-Result Rate | % searches with 0 results | < 5% |
| **Engagement** | CTR (Feed) | Clicks / Impressions | > 8% |
| | Inquiry Rate | Inquiries / Product Views | > 2% |
| | Follow Rate | Follows / Store Impressions | > 1% |
| | Save Rate | Saves / Product Views | > 3% |
| | Session Depth | Products viewed per session | > 15 |
| | 7-day Retention | 7-day user retention | > 40% |
| **Ranking Quality** | NDCG@10 | Offline evaluation | > 0.65 |
| | MRR | Mean Reciprocal Rank | > 0.45 |
| | Diversity@20 | Unique categories/vendors | > 0.7 |
| | Freshness@20 | % items < 7 days old | > 30% |
| **Vendor Health** | Active Products per Vendor | > 10 avg | — |
| | Media Completeness | > 80% with ≥3 images | — |
| | Variant Coverage | > 60% | — |
| | Description Completeness | > 90% >100 chars | — |
| | Average Rating | > 4.0 | — |
| **Subscription** | MRR | Total subscription MRR | Track only |
| | Churn Rate | Cancellations / active | < 8% monthly |
| | Trial Conversion | Trial starters / paid | > 25% |

### 6.2 Intelligence & Insights

| Insight Type | Description | Data Source |
|--------------|-------------|-------------|
| **Trending Searches** | Top growing queries (+20% WoW) | `search.performed` |
| **Category Gaps** | Categories with low vendor density | `product.created` |
| **Cold Start Candidates** | New users/products needing affinity signals | `user.created`, `product.created` |
| **Vendor Risk Flags** | Unusual activity patterns | `vendor.status_changed`, `product.*` |
| **Content Decay** | Products losing relevance over time | `feed.generated`, `product.updated` |
| **Seasonal Patterns** | Recurring query patterns per period | `search.performed` (historical) |

---

## 7. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Analytics endpoints, report APIs |
| [events.md](../03-interfaces/events.md) | All 11 Kafka topic definitions |
| [integrations.md](../03-interfaces/integrations.md) | ClickHouse/BigQuery connection, data warehouse |
| [discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md) | Feed health metrics, ranking quality metrics |
| [product-catalogue-and-storefronts.md](../04-capabilities/product-catalogue-and-storefronts.md) | Product performance metrics |
| [vendor-onboarding-verification.md](../04-capabilities/vendor-onboarding-verification.md) | Vendor health metrics |
| [social-engagement-and-reviews.md](../04-capabilities/social-engagement-and-reviews.md) | Social engagement metrics |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0050–FR-0055 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-XXXX analytics rules |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for analytics APIs |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | DEC-0012 (analytics architecture), ODP-0010 (search) |
| [../03-interfaces/ux-ui.md](../03-interfaces/ux-ui.md) | Dashboard UI, widget specifications |

---

*Analytics & Intelligence specification evolves with new metrics, pipeline improvements, and approved architecture decisions. Update when event schemas, dashboard metrics, or retention policies change.*