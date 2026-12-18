# Architecture

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2026-12-18

---

## 1. Overview

This document describes the system architecture for the Local Goods Discovery & Vendor Commerce Platform. It reflects the approved architectural decisions recorded in [decision-log.md](../00-governance/decision-log.md) and the constraints in [constraints.md](../01-product/constraints.md).

### 1.1 Current Workspace Snapshot (2026-12-18)

The current checkout contains an initial TypeScript/Node.js/Express backend workspace, a React/Vite frontend shell, and a local-only PostgreSQL Compose service. The API composition layer exposes `GET /api/v1/live` and `GET /api/v1/health`. Liveness does not depend on PostgreSQL; readiness checks the database. The frontend proxies relative `/api` requests to the local API.

The backend uses API-first JSON MVC: routes dispatch to controllers, response-view helpers shape JSON, and a PostgreSQL repository adapter is injected at the application composition boundary. The `health` module is infrastructure only. Catalogue has a boundary note but no code, routes, schema, or product behavior. No other business-domain code, migrations, sample data, authentication, catalogue operations, or production hosting are present in this checkout.

The Vite PWA plugin precaches static application assets. API responses and catalogue data are not cached; offline product browsing and browser installation criteria have not been verified. This is scaffold evidence only, not pilot acceptance or a claim that the SRS has been fully implemented.

### 1.2 Architectural Principles

| Principle | Description | Decision |
|-----------|-------------|----------|
| **Modular Monolith First** | Start with a well-structured modular monolith; extract services only when justified by scale or team autonomy | DEC-0008 |
| **Clear Domain Boundaries** | Bounded contexts with explicit interfaces; no shared databases across domains | DEC-0008 |
| **Configurable Over Hardcoded** | All commercial parameters, feature toggles, limits via feature flags | DEC-0006 |
| **Discovery-Only Commerce** | No checkout, payments, delivery; WhatsApp click-to-chat for connection | DEC-0002 |
| **Unified Identity** | Single user account; vendor capability additive via onboarding | DEC-0001 |
| **Privacy by Design** | Anonymous session IDs; aggregated analytics; no message bodies in events | DEC-0011, SEC-0001–SEC-0006 |
| **PWA-First** | Responsive, installable PWA sharing backend across mobile and desktop | DEC-0010 |

### 1.3 Modular Monolith Boundaries

The following bounded domains are in-process modules. They communicate through explicit application interfaces and must not import another domain's database tables or mutate another domain's persistence directly. The API gateway is the only frontend-facing composition point.

| Domain | Owns | Allowed dependencies |
|---|---|---|
| Identity & Access | Users, sessions, roles, permissions | Shared configuration and audit interfaces |
| Vendor & Store | Vendor profiles, main/sub-store hierarchy, vendor settings | Identity user reference, audit interfaces |
| Catalogue | Categories, attributes, products, variants, publication state | Vendor/store interfaces, media metadata interface |
| Discovery | Search, feeds, ranking, public projections | Catalogue and social read interfaces |
| Social & Reviews | Follows, likes, saves, comments, reviews | Identity and public catalogue interfaces |
| Content & Media | Media metadata, upload jobs, moderation state | Catalogue ownership interface, object-storage adapter |
| Contact & Messaging | Contact configuration, click events, inquiry outcomes | Identity, vendor/store, analytics event interface |
| Analytics & Intelligence | Events, aggregates, vendor/platform reports | Versioned event interfaces only |
| Administration & Support | Reports, moderation, support cases, audit review | All domains through explicit interfaces |

New code must preserve these boundaries even while the modules remain deployed as one process. A boundary-check script scans TypeScript/JavaScript module source for relative imports across module folders. The API composition layer may depend on module interfaces; business modules must not reach into one another's implementation or persistence. At present, no business domain is implemented: Catalogue is a documentation-only first boundary, while health is technical infrastructure. All other domain rows are target boundaries, not claims that those modules exist.

### 1.4 Approved Workspace Baseline

The user-approved implementation choices are recorded in [DEC-0021–DEC-0023](../00-governance/decision-log.md):

- TypeScript on Node.js LTS with Express for the backend JSON API; React/Vite for the PWA client.
- The workspace manifests currently require Node.js `>=24.0.0`, and validation used Node `24.15.0`. As of
  2026-12-18, the official Node.js release page lists v22, v24, and v26 as LTS. The engine floor is a current
  implementation compatibility setting, not a decision to support every later Node.js release; review it against
  the supported LTS lines before release. See the [Node.js release schedule](https://nodejs.org/en/about/previous-releases).
- API-first MVC, with JSON response views and module-owned application/domain/persistence responsibilities.
- npm workspaces for `backend/` and `frontend/`.
- Docker Compose PostgreSQL for local development only. The local image currently uses PostgreSQL 16; this does not select a production version or hosting provider.
- Catalogue-first implementation planning. Future bounded contexts remain documented, without empty code modules.

No production hosting, deployment topology, external provider, or full feature scope is approved by these workspace choices.

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              CLIENT LAYER                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────────────┐  │
│  │   Mobile PWA     │  │  Desktop PWA     │  │   Admin Portal (Web)     │  │
│  │  (For You Feed,  │  │  (Catalogue      │  │  (Moderation, Analytics, │  │
│  │   Following Feed)│  │   Browse, Search)│  │   Configuration)         │  │
│  └────────┬─────────┘  └────────┬─────────┘  └────────────┬─────────────┘  │
└───────────┼─────────────────────┼─────────────────────────┼────────────────┘
            │                     │                         │
            ▼                     ▼                         ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           API GATEWAY / BFF                                  │
│                    (Rate limiting, Auth, Routing, Observability)            │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         ▼                       ▼                       ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  IDENTITY &      │  │   CATALOGUE &    │  │   SOCIAL &       │
│  ACCESS DOMAIN   │  │   STOREFRONT     │  │   DISCOVERY      │
│                  │  │   DOMAIN         │  │   DOMAIN         │
│ - Users          │  │                  │  │                  │
│ - Auth (JWT)     │  │ - Products       │  │ - Follows        │
│ - Vendor         │  │ - Variants       │  │ - Likes          │
│   Onboarding     │  │ - Attributes     │  │ - Comments       │
│ - Roles/Perms    │  │ - Media          │  │ - Reviews        │
│ - Sessions       │  │ - Stores         │  │ - Saves          │
│                  │  │ - Categories     │  │ - Feeds          │
└────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘
         │                     │                       │
         └─────────────────────┼───────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SHARED INFRASTRUCTURE                                │
├──────────────────┬──────────────────┬──────────────────┬──────────────────┤
│   POSTGRESQL     │   OBJECT STORAGE │     REDIS        │   MESSAGE BUS    │
│   (Primary DB)   │   (Media/CDN)    │   (Cache/Session)│   (Events/Async) │
└──────────────────┴──────────────────┴──────────────────┴──────────────────┘
                               │
         ┌─────────────────────┼─────────────────────┐
         ▼                     ▼                     ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  ANALYTICS &     │  │  AI MARKETING    │  │  EXTERNAL        │
│  INTELLIGENCE    │  │  STUDIO          │  │  INTEGRATIONS    │
│  DOMAIN          │  │  DOMAIN          │  │                  │
│                  │  │                  │  │ - WhatsApp       │
│ - Vendor Metrics │  │ - Script Gen     │  │ - AI Providers   │
│ - Platform Intel │  │ - Poster Gen     │  │ - Email/SMS      │
│ - Event Pipeline │  │ - Voiceover      │  │ - Webhooks       │
└──────────────────┘  └──────────────────┘  └──────────────────┘
```

---

## 3. Domain Architecture (Bounded Contexts)

### 3.1 Identity & Access Domain

**Responsibilities**: User authentication, vendor onboarding, authorization, sessions, permissions.

| Component | Technology | Notes |
|-----------|------------|-------|
| User Registry | PostgreSQL (users table) | UUID PK; unified identity |
| Auth Provider | JWT (RS256) or OIDC | Argon2 password hashing; refresh tokens |
| Vendor Onboarding | State machine | Tracks onboarding steps; unlocks vendor capabilities |
| Permissions | Policy-based (Cedar/OPA-style) | Resource-level checks; not role-name based |
| Sessions | Redis + DB | Short-lived access tokens; long-lived refresh |

**Key Decisions**: DEC-0001 (Unified Identity), DEC-0015 (Explicit Permissions)

### 3.2 Catalogue & Storefront Domain

**Responsibilities**: Products, variants, category attributes, media, stores, categories.

| Component | Technology | Notes |
|-----------|------------|-------|
| Product Aggregate | PostgreSQL | UUID; JSONB for dynamic attributes |
| Variant Aggregate | PostgreSQL | Own price, attributes, media, stock |
| Category Definitions | PostgreSQL | Hierarchical; attribute schemas (JSON Schema) |
| Store Aggregate | PostgreSQL | Main store + sub-stores; hierarchy |
| Media Management | Cloudinary (approved provider) | Backend-only credentials; store returned public IDs/secure URLs and media metadata in PostgreSQL; defer upload routes until authorized media workflows exist |
| Search Index | PostgreSQL (tsvector) or Elasticsearch/Meilisearch | Full-text + faceted; sync via events |

**Key Decisions**: DEC-0003 (Physical Goods Only), DEC-0004 (Store Hierarchy), CON-0007 (JSONB Attributes)

### 3.3 Social & Discovery Domain

**Responsibilities**: Follows, likes, comments, reviews, saves, feeds, search, recommendations.

| Component | Technology | Notes |
|-----------|------------|-------|
| Social Graph | PostgreSQL | Follows, likes, saves as relations |
| Reviews | PostgreSQL | Product + store reviews; moderation flags |
| Feed Generation | Redis + Background Workers | For You (algorithmic); Following (chrono) |
| Search Service | PostgreSQL/Meilisearch | Keyword + category + geo |
| Trending/Recommended | Background Jobs | Periodic computation; cached |

**Key Decisions**: CON-0015 (Mobile Feeds), CON-0016 (Desktop Catalogue), FR-0067, FR-0071, FR-0072

### 3.4 Analytics & Intelligence Domain

**Responsibilities**: Vendor analytics, platform intelligence, event pipeline, privacy-compliant aggregation.

| Component | Technology | Notes |
|-----------|------------|-------|
| Event Ingestion | Kafka/Redis Streams → ClickHouse/BigQuery | Structured events; no PII in properties |
| Vendor Metrics | Materialized Views / Daily Jobs | Per-vendor aggregated dashboards |
| Platform Intelligence | Aggregated Dashboards (Admin) | No raw data; trends, adoption, categories |
| Privacy Layer | Application-level | Session IDs; cohort thresholds; retention TTL |

**Key Decisions**: DEC-0011 (Privacy-Conscious Analytics), NFR-0024–NFR-0030, CON-0023–CON-0028

### 3.5 AI Marketing Studio Domain

**Responsibilities**: AI content generation, governance workflow, credit management.

| Component | Technology | Notes |
|-----------|------------|-------|
| Generation Orchestrator | Async Workers | Calls external AI providers; manages retries |
| Governance Engine | State Machine | Rights verification → Labeling → Vendor Review → Publish |
| Credit Ledger | PostgreSQL | Tracks AI credit balances; configurable packages |
| Content Store | Cloudinary + PostgreSQL | Generated media assets and metadata; provider remains subject to the relevant feature's upload/governance requirements |

**Key Decisions**: DEC-0012 (AI Governance), CON-0029 (Rights Verification & Labeling)

### 3.6 External Integrations Domain

**Responsibilities**: WhatsApp, AI providers, email/SMS, webhooks.

| Integration | Protocol | Notes |
|-------------|----------|-------|
| WhatsApp Click-to-Chat | Wa.me links (primary) | No auth required; pre-filled message |
| WhatsApp Business API | Meta Graph API (optional) | Authorized vendors only; webhook verification |
| AI Providers | REST APIs (OpenAI, Anthropic, etc.) | API keys encrypted at rest; rate limited |
| Email/SMS | Transactional providers (SendGrid, Twilio) | Templates; opt-out management |
| Webhooks | HTTPS + HMAC | Signature validation (CON-0020) |

**Key Decisions**: CON-0047 (Wa.me Primary), CON-0020 (Webhook Validation)

---

## 4. Data Architecture

### 4.1 Primary Database: PostgreSQL

| Aspect | Decision |
|--------|----------|
| **Version** | PostgreSQL 16+ |
| **Identifiers** | UUIDv7 for all major entities (users, vendors, stores, products, variants) |
| **Timestamps** | UTC storage; `timestamptz`; client converts to locale |
| **Soft Deletion** | `archived_at` timestamp; `deleted_at` for true soft delete |
| **JSONB** | Category attributes validated against JSON Schema before persist |
| **Full-Text Search** | `tsvector` + GIN indexes; trigram for fuzzy |
| **Connection Pool** | PgBouncer; ≥ 100 concurrent (NFR-0007) |
| **Partitioning** | Events table partitioned by month (if high volume) |
| **Audit** | Append-only `audit_log` table; triggers on sensitive tables |

### 4.2 Media Storage and Delivery

| Aspect | Decision |
|--------|----------|
| **Provider** | Cloudinary for product images, transformations, and delivery (DEC-0016) |
| **Metadata** | Keep provider, public ID, secure URL, ownership, and media status in PostgreSQL; never store image binaries in the database |
| **Credentials** | Backend environment only; no Cloudinary API secret in browser bundles or `VITE_*` variables |
| **Upload flow** | Not implemented in the catalogue slice; add only with authenticated authorization, validation, rights confirmation, moderation, and deletion lifecycle |
| **Current demo assets** | Existing third-party sample image URLs remain external references and are not copied/uploaded without confirming rights |
| **Video** | Not implied by the product-image provider decision; video processing requires its own approved implementation and operational review |

### 4.3 Cache Layer: Redis

| Use Case | TTL | Eviction |
|----------|-----|----------|
| Session Store | 30 days (refresh token) | LRU |
| Feed Cache (For You) | 5–15 min | TTL |
| Following Feed | 1 min | TTL |
| Search Results | 5 min | TTL |
| Category Tree | 1 hour | TTL |
| Feature Flags | 1 min (polling) | TTL |
| Rate Limit Counters | Sliding window | Auto-expire |

### 4.4 Message Bus

| Pattern | Use Case | Technology |
|---------|----------|------------|
| **Event Sourcing** | Audit log, analytics events | Kafka / Redis Streams |
| **Command/Async** | Video transcoding, AI generation, email | Redis Streams / RabbitMQ |
| **Domain Events** | Cross-domain notifications | In-process + outbox pattern |

---

## 5. API Architecture

### 5.1 API Style

- **Primary**: RESTful JSON over HTTPS
- **Real-time**: Server-Sent Events (SSE) for feed updates, notifications
- **GraphQL**: Not used (adds complexity; REST + SSE sufficient)
- **Versioning**: URL path `/api/v1/`; additive changes only

### 5.2 API Gateway / BFF

| Responsibility | Implementation |
|----------------|----------------|
| Authentication | JWT validation; short-lived access tokens |
| Rate Limiting | Token bucket per user/IP; configurable via flags |
| Request Routing | Path-based to domain handlers |
| Observability | Request IDs; structured logging; metrics |
| CORS | Configured per environment |
| Compression | Brotli/Gzip for responses > 1KB |

### 5.3 Key Endpoints (Summary)

| Domain | Endpoints |
|--------|-----------|
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/forgot-password` |
| **Users** | `GET /users/me`, `PATCH /users/me`, `GET /users/{id}/profile` |
| **Vendor Onboarding** | `POST /vendor/onboarding/start`, `PATCH /vendor/onboarding/step`, `GET /vendor/onboarding/status` |
| **Stores** | `POST /stores`, `GET /stores/{id}`, `PATCH /stores/{id}`, `GET /stores/{id}/products` |
| **Products** | `POST /products`, `GET /products/{id}`, `PATCH /products/{id}`, `POST /products/{id}/publish` |
| **Discovery** | `GET /products`, `GET /products/search`, `GET /stores/nearby`, `GET /feed/for-you`, `GET /feed/following` |
| **Social** | `POST /follows`, `DELETE /follows/{id}`, `POST /likes`, `POST /comments`, `POST /reviews` |
| **Media** | `POST /media/upload-url`, `POST /media/confirm`, `GET /media/{id}` |
| **WhatsApp** | `GET /contact/whatsapp-link?entity=product&id={id}` |
| **Analytics** | `GET /analytics/vendor/stores`, `GET /analytics/vendor/products`, `GET /analytics/admin/platform` |
| **AI Studio** | `POST /ai/generate/script`, `POST /ai/generate/poster`, `POST /ai/generate/voiceover` |
| **Admin** | `GET /admin/reports`, `POST /admin/moderate`, `PATCH /admin/flags` |

---

## 6. Security Architecture

### 6.1 Authentication & Authorization

| Layer | Mechanism |
|-------|-----------|
| **Transport** | TLS 1.3+ everywhere (NFR-0015) |
| **Passwords** | Argon2id (NFR-0018) |
| **Tokens** | JWT RS256; 15min access; 30d refresh; rotation |
| **Permissions** | Resource-level policies; vendor ownership enforced server-side (FR-0029) |
| **Admin** | Separate assignable permissions; all actions audited (FR-0028) |

### 6.2 Data Protection

| Data Type | Protection |
|-----------|------------|
| **PII** | Encrypted at rest (AES-256); minimal collection (NFR-0016) |
| **Secrets** | Vault/Sealed Secrets; API keys encrypted in DB (NFR-0017) |
| **Analytics** | No message bodies; session IDs not linked to PII without consent (NFR-0024–NFR-0027) |
| **Backups** | Encrypted; access-controlled (NFR-0016) |

### 6.3 Application Security

| Control | Implementation |
|---------|----------------|
| **Input Validation** | Schema validation on all endpoints (NFR-0019) |
| **Rate Limiting** | Per-user/IP; abuse detection (NFR-0020) |
| **Webhook Validation** | HMAC signature verification (NFR-0021, CON-0020) |
| **Audit Logging** | Append-only; sensitive actions (NFR-0022) |
| **CSP/Headers** | Strict CSP; HSTS; X-Frame-Options; Referrer-Policy |

---

## 7. Deployment Architecture

> **Status boundary:** This section contains target-state deployment proposals from the draft architecture. DEC-0008 does not approve Kubernetes, production hosting, or the topology below. Production deployment remains open; the only current Compose service is local PostgreSQL for development.

### 7.1 Environments

| Environment | Purpose | Infrastructure |
|-------------|---------|----------------|
| **Development** | Local dev; feature branches | Docker Compose; local PostgreSQL, Redis, MinIO |
| **Staging** | Integration testing; UAT | Kubernetes (dev cluster); mirrored prod config |
| **Production** | Live traffic | Kubernetes (managed); multi-AZ; auto-scaling |

### 7.2 Kubernetes Topology (Production)

```
┌─────────────────────────────────────────────────────────────────┐
│                      INGRESS (NGINX/Traefik)                    │
│                    TLS Termination | Rate Limit                  │
└────────────────────────────────┬────────────────────────────────┘
                                 │
         ┌───────────────────────┼───────────────────────┐
         ▼                       ▼                       ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│  API DEPLOYMENT  │  │  WORKER DEPLOY   │  │  ADMIN DEPLOY    │
│  (HPA: 3–50)     │  │  (HPA: 1–20)     │  │  (Fixed: 2)      │
│  - Identity      │  │  - Media Proc    │  │  - Moderation    │
│  - Catalogue     │  │  - AI Gen        │  │  - Analytics     │
│  - Social        │  │  - Email/SMS     │  │  - Config        │
│  - Discovery     │  │  - Analytics     │  │                  │
│  - Analytics     │  │  - Webhooks      │  │                  │
└────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘
         │                     │                       │
         └─────────────────────┼───────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                    MANAGED SERVICES                              │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐        │
│  │PostgreSQL│  │  Redis   │  │  Object  │  │  Kafka/  │        │
│  │ (CloudSQL│  │ (Memory- │  │  Storage │  │  Streams │        │
│  │  / RDS)  │  │  store)  │  │ (S3/R2)  │  │          │        │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘        │
└─────────────────────────────────────────────────────────────────┘
```

### 7.3 CI/CD Pipeline

| Stage | Tools | Gates |
|-------|-------|-------|
| **Build** | Docker multi-stage; Go/Node/Python as needed | Unit tests; lint; type check |
| **Test** | Integration tests (Testcontainers); Contract tests | Coverage ≥ 80%; no critical vulns |
| **Staging Deploy** | ArgoCD/Flux; Helm charts | Smoke tests; migration dry-run |
| **Production Deploy** | Blue/Green or Canary; Feature flags | Manual approval; rollback < 5 min |

---

## 8. Observability

### 8.1 Metrics (Prometheus/OpenTelemetry)

| Category | Key Metrics |
|----------|-------------|
| **Request** | `http_requests_total`, `http_request_duration_seconds` (p50, p95, p99) |
| **Business** | `vendors_onboarded`, `products_published`, `inquiries_total`, `ai_generations_total` |
| **System** | `cpu_usage`, `memory_usage`, `db_connections_active`, `redis_memory_used` |
| **Queue** | `job_queue_depth`, `job_duration_seconds`, `job_failed_total` |

### 8.2 Logging

- **Format**: JSON structured; `request_id`, `user_id`, `action`, `outcome`, `duration_ms`
- **Levels**: ERROR, WARN, INFO, DEBUG (DEBUG only in staging)
- **Correlation**: `request_id` propagated through all services
- **Retention**: 30 days hot; 1 year cold (compliance)

### 8.3 Tracing

- **Standard**: OpenTelemetry; W3C Trace Context
- **Sampling**: 10% baseline; 100% for errors; tail-based for latency
- **Spans**: HTTP handlers, DB queries, external calls, async jobs

### 8.4 Alerting

| Alert | Condition | Severity | Runbook |
|-------|-----------|----------|---------|
| **High Error Rate** | 5xx > 1% for 5min | Critical | Check deployment; DB; external deps |
| **High Latency** | p95 > 2s for 5min | Critical | Check DB; cache; queue depth |
| **Low Disk** | > 80% on any volume | Warning | Cleanup; scale storage |
| **Queue Backlog** | > 1000 jobs for 10min | Warning | Scale workers; check dead letters |
| **Cert Expiry** | < 30 days | Warning | Renew TLS certs |

---

## 9. Cross-References

| Document | Purpose |
|----------|---------|
| [decision-log.md](../00-governance/decision-log.md) | All architectural decisions (DEC-XXXX) |
| [constraints.md](../01-product/constraints.md) | Technical, legal, operational constraints |
| [requirements.md](../01-product/requirements.md) | Functional requirements driving architecture |
| [non-functional-requirements.md](../01-product/non-functional-requirements.md) | NFR-XXXX quality attributes |
| [database-schema.md](database-schema.md) | Physical schema details |
| [data-integrity.md](data-integrity.md) | Integrity rules and constraints |
| [permissions-model.md](permissions-model.md) | Authorization model details |
| [deployment-ci-cd.md](../06-operations/deployment-ci-cd.md) | Deployment procedures |
| [backup-recovery.md](../06-operations/backup-recovery.md) | Backup and DR procedures |

---

*This document reflects decisions from DEC-0001 through DEC-0015 and constraints from CON-0001 through CON-0058. Architecture evolves with approved decisions; update this document when decisions change.*
