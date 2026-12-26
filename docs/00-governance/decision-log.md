# Decision Log

This log records all approved product and architectural decisions for the Local Goods Discovery & Vendor Commerce Platform. Each entry includes the decision, rationale, approval authority, and links to affected documentation.

## Decision Record Template

| Field | Description |
|-------|-------------|
| **Decision ID** | Unique identifier (e.g., DEC-0001) |
| **Date** | Date decision was approved (YYYY-MM-DD) |
| **Title** | Short descriptive title |
| **Status** | Confirmed / Superseded / Rejected |
| **Context** | Background and problem statement |
| **Decision** | What was decided |
| **Rationale** | Why this decision was made |
| **Alternatives Considered** | Other options evaluated |
| **Authority** | Who approved (Product Owner, Tech Lead, etc.) |
| **Affected Documents** | Links to documents that must reflect this decision |
| **Supersedes / Superseded By** | Links to related decisions |

---

## Decisions

### DEC-0001: Unified User Identity Model
- **Date**: 2025-01-15
- **Title**: Single account for customers and vendors; vendor capability added via onboarding
- **Status**: Confirmed
- **Context**: Need to define identity model for users who may be both customers and vendors
- **Decision**: One unified user account. Users are not classified as customer or vendor at registration. Vendor capabilities are added through a separate onboarding flow. Vendors retain all ordinary user capabilities.
- **Rationale**: Reduces friction for vendor adoption; existing customers can become vendors without new account; simplifies identity management and social features
- **Alternatives Considered**: Separate customer and vendor accounts with linking
- **Authority**: Product Owner
- **Affected Documents**: 
  - `01-product/stakeholders-roles-permissions.md`
  - `01-product/platform-overview.md`
  - `02-domain-design/permissions-model.md`
  - `02-domain-design/data-model.md`
- **Traceability**: SRS §4.2, MP §2.2, FR-0023, FR-0024, FR-0025, FR-0026, FR-0027, FR-0051–FR-0057

---

### DEC-0002: Discovery-Only Commerce Model (No Checkout/Payments/Delivery)
- **Date**: 2025-01-15
- **Title**: Platform facilitates discovery and contact; transactions happen outside platform
- **Status**: Confirmed
- **Context**: Define scope of commerce capabilities
- **Decision**: Platform is a discovery and connection platform only. Customers contact vendors directly via WhatsApp click-to-chat. No shopping cart, checkout, payment processing, order management, delivery, fulfillment, or returns. Vendor-to-platform payments (subscriptions, AI credits) are separate.
- **Rationale**: Reduces regulatory/compliance burden; aligns with vendor workflows; lower operational complexity for MVP; validates core value proposition first
- **Alternatives Considered**: Full marketplace with checkout; hybrid with optional checkout
- **Authority**: Product Owner
- **Affected Documents**:
  - `01-product/product-scope.md`
  - `01-product/platform-overview.md`
  - `01-product/constraints.md`
  - `05-security-quality/legal-compliance.md`
  - `04-capabilities/whatsapp-integration.md`
- **Traceability**: SRS §2.2, §3.2, §3.3, MP §2.1, §2.4, CON-0001, CON-0003–CON-0007, CON-0012, CON-0040–CON-0046, FR-0004, FR-0064, FR-0065

---

### DEC-0003: Physical Goods Only — No Services
- **Date**: 2025-01-15
- **Title**: Platform supports only physical goods categories; services explicitly excluded
- **Status**: Confirmed
- **Context**: Define product scope boundaries
- **Decision**: Only physical goods (electronics, clothing, groceries, furniture, household, personal-care, agricultural, etc.). No service listings of any kind: barbering, photography, mechanics, electrical installation, graphic design, consulting, repair, appointments, bookings, quotations.
- **Rationale**: Different data model, fulfillment, trust requirements; keeps MVP focused; avoids scope creep
- **Alternatives Considered**: Include services with separate category
- **Authority**: Product Owner
- **Affected Documents**:
  - `01-product/product-scope.md`
  - `01-product/constraints.md`
  - `04-capabilities/product-catalogue-and-storefronts.md`
- **Traceability**: SRS §3.2, §3.4, MP §2.1, CON-0003, CON-0004, CON-0040–CON-0042, FR-0021, FR-0022

---

### DEC-0004: Store Model — One Main Store + Multiple Sub-Stores
- **Date**: 2025-01-15
- **Title**: Each vendor has exactly one main store; may create multiple sub-stores/departments
- **Status**: Confirmed
- **Context**: Define store hierarchy for vendor businesses
- **Decision**: Each vendor has one main store representing overall business identity. Vendor may create multiple sub-stores to organize different product categories or departments. Main store and sub-stores have distinct public URLs. Root store per vendor is unique.
- **Rationale**: Supports businesses with multiple lines; clear hierarchy; simple ownership enforcement
- **Alternatives Considered**: Multiple independent stores per vendor; flat store structure
- **Authority**: Product Owner
- **Affected Documents**:
  - `04-capabilities/vendor-onboarding-verification.md`
  - `04-capabilities/product-catalogue-and-storefronts.md`
  - `02-domain-design/data-model.md`
  - `02-domain-design/data-integrity.md`
- **Traceability**: SRS §3.1, §4.2, MP §2.3, FR-0007, FR-0058–FR-0063, DB-0024

---

### DEC-0005: WhatsApp Integration — Click-to-Chat Primary, Authorized API Optional
- **Date**: 2025-01-15
- **Title**: WhatsApp contact via wa.me links; authorized Business API integration deferred
- **Status**: Confirmed
- **Context**: Define WhatsApp integration approach
- **Decision**: Primary contact mechanism is WhatsApp click-to-chat deep links (wa.me). These do not give platform access to conversation content. Authorized WhatsApp Business Platform/Cloud API integration is optional and deferred to post-MVP. Requires vendor consent and Meta authorization. AI must not infer sales from clicks alone.
- **Rationale**: Click-to-chat works immediately with zero integration; authorized API requires vendor onboarding, Meta approval, compliance; defer complexity
- **Alternatives Considered**: Mandatory authorized API from launch
- **Authority**: Product Owner
- **Affected Documents**:
  - `04-capabilities/whatsapp-integration.md`
  - `01-product/constraints.md`
  - `05-security-quality/legal-compliance.md`
  - `04-capabilities/ai-capabilities.md`
- **Traceability**: SRS §3.1, §3.2, §7.7, §12.3, MP §2.5, CON-0007, CON-0008, CON-0047–CON-0050, FR-0012, FR-0042, FR-0066, FR-0087

---

### DEC-0006: Value-First Monetization — Pilot Free, Configurable Parameters
- **Date**: 2025-01-15
- **Title**: No compulsory charges for pilot; all commercial parameters configurable
- **Status**: Confirmed
- **Context**: Define monetization approach for pilot and launch
- **Decision**: Pilot vendors participate without compulsory payment. Monetization features (listing limits, subscriptions, promotions, AI credits, analytics) are built as configurable capabilities. Prices, limits, periods, payment gateways are configuration, not hardcoded. Do not assume willingness to pay.
- **Rationale**: Validates value proposition first; reduces adoption barrier; allows iteration on pricing without code changes
- **Alternatives Considered**: Freemium from day one; fixed pricing tiers
- **Authority**: Product Owner
- **Affected Documents**:
  - `04-capabilities/subscriptions-monetization.md`
  - `01-product/business-rules.md`
  - `01-product/constraints.md`
  - `06-operations/configuration.md`
- **Traceability**: SRS §5.1, §5.2, §5.3, §6.4, MP §2.8, BR-0009, BR-0010, BR-0018, BR-0019, CON-0013, CON-0027, CON-0054, FR-0030–FR-0035, FR-0089

---

### DEC-0007: Business Verification ≠ Training Certification
- **Date**: 2025-01-15
- **Title**: Verified Business and Certified Vendor are separate, distinct statuses
- **Status**: Confirmed
- **Context**: Clarify trust signals for vendors
- **Decision**: "Verified Business" = completed distinct business/identity verification process. "Certified Vendor" = completed education course/assessment. Neither guarantees product quality, solvency, or fulfillment. Never present as equivalent. Never use training certificate as proof of business registration.
- **Rationale**: Different purposes, different processes, different trust signals; legal/compliance clarity
- **Alternatives Considered**: Single "Verified" badge combining both
- **Authority**: Product Owner
- **Affected Documents**:
  - `05-security-quality/moderation-trust-safety.md`
  - `04-capabilities/vendor-onboarding-verification.md`
  - `04-capabilities/education-certification.md`
  - `01-product/constraints.md`
- **Traceability**: SRS §15.3, MP §2.7, BR-0013–BR-0016, CON-0010, CON-0035, CON-0053, FR-0016, FR-0081, FR-0082

---

### DEC-0008: Modular Monolith First — Microservices Deferred
- **Date**: 2025-01-15
- **Title**: Start with modular monolith; extract services only when justified
- **Status**: Confirmed
- **Context**: Define architectural approach for initial release
- **Decision**: First release uses modular monolith or small number of independently deployable services. Clear domain boundaries from start. Microservices and Kubernetes are future options, not reason for premature infrastructure complexity. No K8s until team can operate deployments, networking, secrets, observability, backup, incident response.
- **Rationale**: Lower operational burden; faster initial development; clear evolution path; avoids over-engineering
- **Alternatives Considered**: Full microservices from start; serverless functions
- **Authority**: Tech Lead / Product Owner
- **Affected Documents**:
  - `02-domain-design/architecture.md`
  - `06-operations/deployment-ci-cd.md`
  - `01-product/constraints.md`
- **Traceability**: SRS §16.1, §16.3, §16.4, MP §2.9, ADR-0001, ADR-0003, ADR-0004–ADR-0008, ADR-0011–ADR-0013, CON-0038, CON-0055, CON-0056

---

### DEC-0009: Database — PostgreSQL with JSONB for Dynamic Attributes
- **Date**: 2025-01-15
- **Title**: PostgreSQL for transactional data; JSONB for category-specific product attributes; object storage for media
- **Status**: Confirmed
- **Context**: Choose data platform
- **Decision**: PostgreSQL for relational data (users, vendors, stores, products, reviews, social, permissions, audit). JSONB for product attributes validated against category definitions. Media binaries are stored in an external media provider; DEC-0016 selects Cloudinary and supersedes the earlier S3-compatible provider alternatives. Media identifiers and metadata remain in PostgreSQL.
- **Rationale**: PostgreSQL maturity, JSONB flexibility, relational integrity, team familiarity; avoids schema changes for new categories
- **Alternatives Considered**: MongoDB; DynamoDB; separate attribute tables
- **Authority**: Tech Lead
- **Affected Documents**:
  - `02-domain-design/database-schema.md`
  - `02-domain-design/data-model.md`
  - `04-capabilities/product-catalogue-and-storefronts.md`
- **Traceability**: SRS §10.1, §10.2, §10.3, DB-0001–DB-0013, CON-0036, CON-0037

---

### DEC-0010: PWA as Primary Delivery — Responsive, Installable
- **Date**: 2025-01-15
- **Title**: Responsive, installable Progressive Web App for mobile and desktop
- **Status**: Confirmed
- **Context**: Define platform delivery mechanism
- **Decision**: Single responsive PWA codebase. Mobile: TikTok-inspired For You/Following feeds. Desktop: structured catalogue experience. Both share same backend, identity, business rules. Installable where supported. Offline caching for core browsing.
- **Rationale**: Single codebase; no app store gatekeeping; works on all browsers; installable; lower distribution friction
- **Alternatives Considered**: Native mobile apps; separate mobile/desktop web apps
- **Authority**: Product Owner / Tech Lead
- **Affected Documents**:
  - `03-interfaces/responsive-pwa.md`
  - `03-interfaces/ux-ui.md`
  - `01-product/platform-overview.md`
- **Traceability**: SRS §3.1, §7.14, §16.1, MP §2.6, FR-0020, FR-0075, CON-0017

---

### DEC-0011: Event-Driven Analytics with Privacy Protections
- **Date**: 2025-01-15
- **Title**: Versioned event model; separate anonymous from verified identity; aggregate low-volume reports
- **Status**: Confirmed
- **Context**: Define analytics and event architecture
- **Decision**: Events use defined envelope (event_id, event_name, event_version, occurred_at, actor, target, vendor/store, source, properties). Separate anonymous session IDs from verified user identity. No message contents or sensitive personal data in analytics properties. Aggregate low-volume reports. Vendors see only own data + aggregated benchmarks. Raw events retained for defined period; only aggregates retained after.
- **Rationale**: Privacy by design; regulatory compliance; prevents re-identification; clear data governance
- **Alternatives Considered**: Direct database analytics; user-level tracking without aggregation
- **Authority**: Tech Lead / Product Owner
- **Affected Documents**:
  - `03-interfaces/events.md`
  - `04-capabilities/analytics-intelligence.md`
  - `05-security-quality/security-privacy.md`
- **Traceability**: SRS §13.1, §13.2, §13.3, EVT-0001, EVT-0002, SEC-0001–SEC-0006

---

### DEC-0012: AI Marketing Studio — Governance Required
- **Date**: 2025-01-15
- **Title**: AI-generated content requires rights verification, labeling, vendor review, and reporting
- **Status**: Confirmed
- **Context**: Define governance for AI marketing capabilities
- **Decision**: AI marketing studio (scripts, captions, posters, voiceovers, presenter videos) is optional and governed. Must: verify rights to uploaded images/voices/likenesses/branded assets; prevent misleading impersonation; label synthetic presenter media; require vendor review before publish; keep AI outputs advisory for intent/sales interpretation; monitor cost/failure/quality; provide harmful content reporting.
- **Rationale**: Legal/ethical risk mitigation; vendor trust; brand safety; compliance with emerging AI regulations
- **Alternatives Considered**: No AI capabilities; unrestricted AI generation
- **Authority**: Product Owner / Legal
- **Affected Documents**:
  - `04-capabilities/ai-capabilities.md`
  - `05-security-quality/security-privacy.md`
  - `03-interfaces/media-content.md`
- **Traceability**: SRS §7.8, §15.5, MP §2.7, FR-0017, FR-0084–FR-0086, SEC-0019–SEC-0024

---

### DEC-0013: Dynamic Category Attributes — JSONB Validated Against Definitions
- **Date**: 2025-01-15
- **Title**: Category attribute definitions drive product attribute validation; no fixed columns per category
- **Status**: Confirmed
- **Context**: Support extensible product categories without schema migrations
- **Decision**: `category_attribute_definitions` table defines attribute name, type, required, allowed values, unit, display order, filterability. Product service validates `product.attributes` JSONB against selected category definition before publication. Frequently filtered attributes may get expression indexes or search index later.
- **Rationale**: New categories/attributes without migrations; validated flexibility; query performance via indexes when needed
- **Alternatives Considered**: EAV model; separate table per category; fixed columns
- **Authority**: Tech Lead
- **Affected Documents**:
  - `02-domain-design/database-schema.md`
  - `04-capabilities/product-catalogue-and-storefronts.md`
  - `02-domain-design/data-integrity.md`
- **Traceability**: SRS §10.3, §11.3, DB-0012, DB-0013, DB-0031

---

### DEC-0014: Soft Deletion / Archival for Audit and Moderation
- **Date**: 2025-01-15
- **Title**: Use soft deletion or archival where business/moderation/audit needs require
- **Status**: Confirmed
- **Context**: Define data deletion strategy
- **Decision**: Soft deletion (archival) for entities where business, moderation, or audit needs require history retention. Hard deletion only where no retention requirement exists. Retention/deletion policies for personal data must be defined and documented.
- **Rationale**: Preserves audit trail; supports moderation appeals; enables analytics on historical data; regulatory compliance
- **Alternatives Considered**: Hard delete everything; archive to separate tables
- **Authority**: Tech Lead
- **Affected Documents**:
  - `02-domain-design/data-integrity.md`
  - `05-security-quality/security-privacy.md`
  - `05-security-quality/audit-and-observability.md`
- **Traceability**: SRS §10.2, DB-0008

---

### DEC-0015: Permission-Based Authorization (Not Role-Name Checks)
- **Date**: 2025-01-15
- **Title**: Enforce permissions explicitly; admin permissions separately assignable and audited
- **Status**: Confirmed
- **Context**: Define authorization model
- **Decision**: Implementation uses permissions, not role-name checks. Admin permissions are separately assignable, logged, and reviewable. Vendor ownership enforced server-side for every store, product, media, analytics, subscription operation.
- **Rationale**: Fine-grained control; auditability; prevents privilege escalation; supports future RBAC evolution
- **Alternatives Considered**: Role-based checks (isAdmin, isVendor); simple ownership checks
- **Authority**: Tech Lead
- **Affected Documents**:
  - `02-domain-design/permissions-model.md`
  - `02-domain-design/architecture.md`
  - `05-security-quality/security-privacy.md`
- **Traceability**: SRS §4.4, FR-0028, FR-0029, DB-0009

---

### DEC-0016: Cloudinary for Product Media
- **Date**: 2026-12-11
- **Title**: Cloudinary is the selected provider for product image storage, transformations, and delivery
- **Status**: Confirmed
- **Context**: The existing object-storage decision left the provider open among S3-compatible options. The user selected Cloudinary for this project.
- **Decision**: Use Cloudinary for product-media storage and delivery. Keep Cloudinary credentials exclusively in backend environment configuration; never expose the API secret through Vite/browser variables. Store Cloudinary public IDs and secure URLs as media metadata in PostgreSQL. Do not upload the current third-party sample image URLs without confirming usage rights. The authenticated upload route and moderation workflow remain future work.
- **Rationale**: Provides managed image storage, transformations, and delivery while keeping secrets server-side.
- **Alternatives Considered**: The S3-compatible provider options previously listed under DEC-0009.
- **Authority**: Product Owner (user direction, 2026-12-11)
- **Affected Documents**:
  - `02-domain-design/architecture.md`
  - `02-domain-design/database-schema.md`
  - `03-interfaces/media-content.md`
  - `06-operations/configuration.md` (planned)
- **Supersedes / Superseded By**: Supersedes only the provider alternatives for media storage in DEC-0009; PostgreSQL, JSONB, and the database decision remain unchanged.

---
### DEC-0017: Currency and Money Representation
- **Date**: 2026-12-12
- **Title**: XAF default currency with ISO 4217 multi-currency framework; safe integer-based money representation
- **Status**: Confirmed
- **Context**: SRS §6.1 states "FCFA/XAF default currency; multi-currency possible." ODP-0002 required approval for currency approach.
- **Decision**: XAF (ISO 4217 code: XAF) is the default display and pricing-entry currency for the pilot. All monetary values stored as integer minor units (e.g., price_cents for XAF, no decimals since XAF has no subunit). ISO 4217 three-letter currency codes used throughout data model and API. Multi-currency framework built in; additional currencies enabled via feature flags and configuration. No hard-coding of XAF in business logic — currency is a configurable parameter per DEC-0006.
- **Rationale**: Matches pilot market (Cameroon uses XAF) while building extensible foundation for future markets. Integer minor-unit storage avoids floating-point precision issues. Aligns with SRS §6.1 "configurable parameter" principle and DEC-0006 value-first monetization.
- **Authority**: Product Owner / Tech Lead
- **Affected Documents**:
  - `02-domain-design/database-schema.md` (price_cents integer, currency CHAR(3) columns)
  - `04-capabilities/product-catalogue-and-storefronts.md` (pricing display, formatting)
  - `06-operations/configuration.md` (currency config, feature flags)
  - FR-0098, BR-0014
- **Traceability**: SRS §6.1, MP §2.8, CON-0014, gap analysis FR-0098, DEC-0006, ODP-0002

---
### DEC-0018: Data Retention and Deletion Schedules
- **Date**: 2026-12-12
- **Title**: Business-aligned retention with configurable per-entity policies
- **Status**: Confirmed
- **Context**: SRS §6.4 lists "Content-retention periods" as not yet fixed. DEC-0014 (Soft Deletion) and privacy constraints (CON-0024–CON-0028) require defined policies. ODP-0008 required approval.
- **Decision**: Base policy: 2 years active retention, 5 years archive, anonymized after. Per-entity configurable retention policies via configuration. Soft deletion (DEC-0014) applied where audit/moderation needs require history retention. Aligns with Cameroon OHADA (7-year accounting records), GDPR (right to erasure), and platform business needs.
- **Rationale**: Balances analytics value, privacy compliance, and operational simplicity. Configurable per entity allows future market adaptation without code changes.
- **Authority**: Legal / Product Owner / Tech Lead
- **Affected Documents**:
  - `05-security-quality/security-privacy.md`
  - `05-security-quality/audit-and-observability.md`
  - `06-operations/backup-recovery.md`
  - `02-domain-design/data-integrity.md` (audit log retention)
  - CON-0024–CON-0028
- **Traceability**: SRS §6.4, §10.2, §15.2, DEC-0014, CON-0024–CON-0028, ODP-0008

---
### DEC-0019: Concurrency Targets and SLA Definitions
- **Date**: 2026-12-12
- **Title**: Data-driven SLA definition via pilot load testing
- **Status**: Confirmed
- **Context**: SRS §6.4 lists "Concurrency target, SLA" as not yet fixed. NFR requirements need concrete values. ODP-0007 required approval.
- **Decision**: Pilot with observability instrumented (NFR-XXXX); load test with simulated traffic during pilot; define SLA targets for production based on measured baselines. Avoids premature optimization.
- **Pilot Capacity Objectives** (for planning, not commitments):
  - Traffic: ~100 concurrent users, ~1,000 daily active users
  - Media: ~500 product uploads/day, ~2 GB/day media ingestion
  - Latency: <500ms p95 API (measured via observability)
  - Availability: 99.5% (excluding planned maintenance)
  - Backup: RPO 1 hour, RTO 4 hours (managed PostgreSQL)
  - Incident coverage: Business hours (WAT) with on-call escalation
- **Rationale**: Data-driven approach avoids premature optimization; observability investment pays off for production; pilot scale allows safe experimentation.
- **Authority**: Tech Lead / Product Owner
- **Affected Documents**:
  - `01-product/non-functional-requirements.md` (NFR-XXXX values)
  - `06-operations/deployment-ci-cd.md` (capacity planning)
  - `05-security-quality/audit-and-observability.md` (monitoring thresholds)
  - `06-operations/configuration.md` (capacity config)
- **Traceability**: SRS §6.4, §8, §14, §16, MP §2.9, DEC-0008, ODP-0007

### DEC-0020: English and French at Launch
- **Date**: 2026-12-11
- **Title**: English and French are required for the initial launch experience
- **Status**: Confirmed
- **Context**: ODP-0001 required Product Owner confirmation of launch languages for the Cameroon market.
- **Decision**: The initial launch interface must support both English and French. This approval selects languages only; translation ownership, handling of user-generated text, and missing-string fallback remain open under ODP-0001. Automatic translation of user-generated content is not authorized by this decision.
- **Rationale**: Supports the language needs of the Cameroon launch while keeping translation operations and content handling explicitly reviewable.
- **Authority**: Product Owner (user direction, 2026-12-11)
- **Affected Documents**:
  - `01-product` language policy
  - `03-interfaces/ux-ui.md`
  - `06-operations/configuration.md`
- **Traceability**: SRS §6.1, ODP-0001, TODO-0007

---

### DEC-0021: TypeScript API and React/Vite PWA Workspace
- **Date**: 2026-12-18
- **Title**: Use a TypeScript Node.js LTS/Express JSON API and a React/Vite PWA client
- **Status**: Confirmed
- **Context**: The SRS establishes platform capabilities and the project architecture describes API-first MVC, but the application framework and language were not prescribed.
- **Decision**: The initial application workspace uses TypeScript on Node.js LTS with Express for the backend JSON API and React with Vite for the PWA client. The backend follows API-first JSON MVC: routes dispatch to controllers, application/domain logic stays behind module boundaries, persistence is accessed through repositories/adapters, and response views serialize JSON rather than render server-side pages.
- **Rationale**: Establishes one typed language across the web client and modular-monolith API while retaining the documented MVC boundary and PWA delivery direction.
- **Alternatives Considered**: The SRS does not prescribe a language or framework. No comparative framework evaluation is recorded as an approved decision; the user selected this stack during workspace planning.
- **Authority**: Product Owner (user direction, 2026-12-18)
- **Affected Documents**:
  - `README.md`
  - `02-domain-design/architecture.md`
  - `06-operations/configuration.md`
  - `08-delivery/implementation-todo.md`
- **Traceability**: Product Owner direction (2026-12-18); SRS §§16.1–16.4; DEC-0008, DEC-0010

---

### DEC-0022: npm Workspaces and Local PostgreSQL Development
- **Date**: 2026-12-18
- **Title**: Use npm workspaces and Docker Compose for local PostgreSQL only
- **Status**: Confirmed
- **Context**: A reproducible developer workspace needs package boundaries and a local database without preselecting a production topology.
- **Decision**: Manage `backend/` and `frontend/` as npm workspaces. Use Docker Compose to run PostgreSQL for local development only. Production hosting, database hosting, deployment containers, and production topology remain open and are not selected by this decision.
- **Rationale**: Provides a consistent local setup while preserving the explicit production-hosting decision gate.
- **Alternatives Considered**: No alternative package manager or production topology was approved.
- **Authority**: Product Owner (user direction, 2026-12-18)
- **Affected Documents**:
  - `README.md`
  - `compose.dev.yaml`
  - `02-domain-design/architecture.md`
  - `06-operations/configuration.md`
  - `08-delivery/implementation-todo.md`
- **Traceability**: Product Owner direction (2026-12-18); SRS §§10.1, 16.1–16.4; DEC-0008, DEC-0009

---

### DEC-0023: Catalogue-First Workspace Scope
- **Date**: 2026-12-18
- **Title**: Scaffold Catalogue first and keep future domains as documented boundaries
- **Status**: Confirmed
- **Context**: The user requested a professional modular-monolith workspace while keeping unresolved product behavior out of implementation.
- **Decision**: Catalogue is the first planned business module. Document future domain boundaries, but do not create empty code modules or implement Catalogue behavior until its requirements and acceptance scope are traced and approved. The current scaffold may contain shared platform/health infrastructure only.
- **Rationale**: Keeps the first implementation bounded and avoids implying unapproved or unimplemented product capabilities.
- **Alternatives Considered**: No broader multi-domain implementation scope was approved.
- **Authority**: Product Owner (user direction, 2026-12-18)
- **Affected Documents**:
  - `README.md`
  - `02-domain-design/architecture.md`
  - `backend/src/modules/catalogue/README.md`
  - `frontend/src/features/catalogue/README.md`
  - `08-delivery/implementation-todo.md`
- **Traceability**: Product Owner direction (2026-12-18); SRS §§3, 7, 10–11; DEC-0002, DEC-0003, DEC-0008, DEC-0009

---

### DEC-0024: Vendor-Only, Store-Authored Posting
- **Date**: 2026-12-26
- **Title**: Only vendors publish posts and statuses, always as one of their stores
- **Status**: Confirmed
- **Context**: The UI enhancement brief (`UI_ENHANCEMENT.md` §2–§3) asked for "Share a photo" and WhatsApp-style "Post a status" screens and an "add status" placeholder on Updates. It did not say who may post.
- **Decision**: Posts (photos, videos, announcements) and statuses are published only by vendors, through a store they own. Shoppers never post, and there is no person-to-person chat: the product is business-only. Non-vendors who tap "Add status" or "Share" are routed to vendor onboarding.
- **Rationale**: Product Owner answer D1: "Only vendors should make a post through their store … this is not a chatting app like whatsapp — its solely business."
- **Alternatives Considered**: Personal statuses for all users (rejected by D1); in-app chats (rejected; the WhatsApp contact path remains, DEC-0005).
- **Authority**: Product Owner (answer D1, 2026-12-26)
- **Affected Documents / Code**:
  - `frontend/src/features/social/ComposerPages.tsx`, `StatusViewerPage.tsx`, `PostCard.tsx`
  - `frontend/src/features/discovery/UpdatesPage.tsx` (the Chats tab was removed)
- **Traceability**: UI brief §2, §3; DEC-0002, DEC-0005; FR-0150, FR-0151, FR-0154

---

### DEC-0025: Popular and Trending Ranking Signals
- **Date**: 2026-12-26
- **Title**: Rank "Popular" and "Trending" from engagement, with fresh listings mixed in
- **Status**: Proposed
- **Context**: The brief (§5–§6) asked for professional e-commerce sections on Home and Explore. It also noted that the personalised discovery engine is "yet to be built".
- **Decision (proposed)**: The `popular` product sort ranks by all-time likes + 2 × saves + 2 × comments, then by recency. The `trending` collection uses 14-day engagement decayed by age. `popular_placeholder` remains a legacy alias, and `sort=trending` links map to popular. There is no personalisation.
- **Rationale**: Uses only signals the platform already records. It is transparent, cheap to compute, and easy to replace once the discovery engine exists.
- **Alternatives Considered**: Newest only (weak discovery); personalised ranking (deferred, because the engine is not built).
- **Authority Required**: Product Owner, for the weights and whether fresh-listing mixing stays.
- **Affected Code**: `backend/src/modules/discovery/discovery.repository.ts`, `index.ts`; Home "Trending now"; Explore "Popular"
- **Traceability**: UI brief §5, §6; ODP-0010 (search service); FR-0158

---

### DEC-0026: Purple Reserved for Primary Actions
- **Date**: 2026-12-26
- **Title**: Neutral button system; purple only on the single primary action
- **Status**: Confirmed
- **Context**: The brief §1 asked for black buttons with white text and grey/white oval borders. It also said "Purple buttons should be used really here", which was ambiguous.
- **Decision**: Default and secondary buttons are black (or the surface colour) with white text and grey pill borders. Purple is used only for the primary action of a view (for example Publish, Follow, Create, Sign in). It is not used for selection states, pagination, filters or tabs, which stay neutral (white-on-black).
- **Authority**: Product Owner (answer D2, 2026-12-26): "the purple button is primary buttons, but shouldn't be used for all occasions."
- **Affected Code**: `frontend/src/styles/app.css`, `frontend/src/components/components.css` (pagination), `Button` variants
- **Traceability**: UI brief §1; NFR-0061

---

### DEC-0027: Responsive Mobile, Tablet and Desktop Layouts
- **Date**: 2026-12-26
- **Title**: Keep the mobile layout; reposition elements for tablet and desktop
- **Status**: Confirmed
- **Decision**: Mobile (<768 px) keeps the bottom navigation with a centred Create button. Tablet (768–1199 px) uses an icon rail, and desktop (≥1200 px) a labelled sidebar. Pages reflow rather than scale: filter sidebars appear from 1024 px, product grids grow from 2 to 5 columns, and the Studio sidebar appears from 900 px. There is no phone-frame look on desktop.
- **Authority**: Product Owner (answer D3, 2026-12-26)
- **Affected Code**: `frontend/src/app/AppShell.tsx`, `frontend/src/styles/app.css`
- **Traceability**: UI brief §1 (studio responsiveness), "overall" note; DEC-0010; FR-0020; NFR-0062

---

### DEC-0028: Vendor Studio Always Uses the Deep-Black Palette
- **Date**: 2026-12-26
- **Title**: Studio renders in the "midnight" palette regardless of the user's app theme
- **Status**: Superseded by DEC-0031 (2026-12-26). The product owner rejected the fixed palette: the studio must pick up the user's appearance changes.
- **Context**: The brief §1 asks for a studio with a deep black background, grey and white text, matching the auth and profile palette. Users can now pick an app theme, including a light one (§4). The brief does not say whether the studio should follow that choice.
- **Decision (proposed)**: The studio wrapper sets `data-theme="midnight"`, so it is always deep black, while the rest of the app follows the user's theme.
- **Alternatives**: The studio follows the user's theme.
- **Authority Required**: Product Owner
- **Affected Code**: `frontend/src/features/vendor/StudioLayout.tsx`, studio section of `app.css`
- **Traceability**: UI brief §1, §4

---

### DEC-0029: People Follow and Like Stores, Never Other People
- **Date**: 2026-12-26
- **Title**: Social graph targets stores; owner totals roll up to the owning account
- **Status**: Confirmed
- **Decision**: Follow, like and review actions target stores and their products and posts, never user profiles. A user's profile shows whom they follow and what they saved, not follower counts. Engagement totals on stores roll up to the vendor account that owns them (shown in the Studio).
- **Authority**: Product Owner (UI brief §4: "users are not the one getting followed or liked — their store(s) is").
- **Affected Code**: `frontend/src/features/social/SocialSections.tsx`, `features/auth/AccountPage.tsx`, `features/catalogue/StorePage.tsx`
- **Traceability**: UI brief §4; FR-0010; FR-0155

---

### DEC-0030: Vendor-Selected Post Placements
- **Date**: 2026-12-26
- **Title**: Feeds hold photos and videos; vendors choose where each post appears
- **Status**: Confirmed
- **Decision**: A post can hold photos or videos and carries one or more placements: `community` (Updates → Community and the store's Posts tab), `reels` (the full-screen Reels feed and Home reels) and `status` (the 24-hour status rail). The vendor picks placements in the composer. "Share a photo" defaults to reels and community; "Post a status" publishes to status only.
- **Authority**: Product Owner (answer D4, 2026-12-26)
- **Affected Code**: posts module (`placements`), `ComposerPages.tsx`, `ReelsPage.tsx`, `UpdatesPage.tsx`, `StorePage.tsx`
- **Traceability**: UI brief §2, §3; FR-0011; FR-0151

### DEC-0031: Vendor Studio Follows the User's Appearance Theme
- **Date**: 2026-12-26
- **Title**: The studio uses the same theme as the rest of the app
- **Status**: Confirmed
- **Context**: DEC-0028 (Proposed) fixed the studio to the midnight palette. After review, the product owner reported that the studio "seems not to sync the appearance changes" and asked that it pick up those changes "to keep the app in sync".
- **Decision**: The studio wrapper no longer sets its own `data-theme`. It inherits the theme from the document root, like every other screen, and studio colours use theme tokens only. The Appearance setting says that it applies to Vendor Studio too.
- **Supersedes**: DEC-0028
- **Authority**: Product Owner (feedback, 2026-12-26)
- **Affected Code**: `frontend/src/features/vendor/StudioLayout.tsx`, studio section of `frontend/src/styles/app.css`, `features/auth/AccountPage.tsx`
- **Traceability**: UI brief §1, §4; FR-0166; FR-0163

### DEC-0032: 90% Display Scale on Tablet and Desktop
- **Date**: 2026-12-26
- **Title**: The interface renders at the size of the browser's 90% zoom by default
- **Status**: Confirmed (applying it only to screens of 768 px and wider is **Proposed**)
- **Context**: After viewing the site at 90% browser zoom, the product owner asked that this display size be the default for the whole platform.
- **Decision**: At 768 px and wider, the document root gets `zoom: 0.9` (`--ui-zoom`). This scales every length uniformly, as browser zoom does. Viewport-unit sizes (full-height sidebars, drawers, reels, the status viewer, auth pages, the 20% side panel) divide by `--ui-zoom`, so they still fill the screen. Users' text-size preference still applies on top.
- **Proposed detail**: Phones (< 768 px) stay at 100%. At 90%, primary touch targets would fall below the 44 px minimum (NFR-0063), and the phone density pass (NFR-0064) already reduced sizes there.
- **Authority**: Product Owner (feedback, 2026-12-26)
- **Affected Code**: `frontend/src/index.css` (display scale), viewport-unit sizes in `index.css`, `components/components.css`, `styles/app.css`
- **Traceability**: NFR-0062; NFR-0063; NFR-0064; NFR-0069

---

## Decision Index

| Decision ID | Title | Status | Date |
|-------------|-------|--------|------|
| DEC-0001 | Unified User Identity Model | Confirmed | 2025-01-15 |
| DEC-0002 | Discovery-Only Commerce Model | Confirmed | 2025-01-15 |
| DEC-0003 | Physical Goods Only — No Services | Confirmed | 2025-01-15 |
| DEC-0004 | Store Model — One Main Store + Sub-Stores | Confirmed | 2025-01-15 |
| DEC-0005 | WhatsApp Integration Approach | Confirmed | 2025-01-15 |
| DEC-0006 | Value-First Monetization | Confirmed | 2025-01-15 |
| DEC-0007 | Business Verification ≠ Training Certification | Confirmed | 2025-01-15 |
| DEC-0008 | Modular Monolith First | Confirmed | 2025-01-15 |
| DEC-0009 | PostgreSQL + JSONB + Object Storage | Confirmed; media provider superseded by DEC-0016 | 2025-01-15 |
| DEC-0010 | PWA as Primary Delivery | Confirmed | 2025-01-15 |
| DEC-0011 | Event-Driven Analytics with Privacy | Confirmed | 2025-01-15 |
| DEC-0012 | AI Marketing Studio Governance | Confirmed | 2025-01-15 |
| DEC-0013 | Dynamic Category Attributes | Confirmed | 2025-01-15 |
| DEC-0014 | Soft Deletion / Archival | Confirmed | 2025-01-15 |
| DEC-0015 | Permission-Based Authorization | Confirmed | 2025-01-15 |
| DEC-0016 | Cloudinary for Product Media | Confirmed | 2026-12-11 |
| DEC-0017 | Currency and Money Representation | Confirmed | 2026-12-12 |
| DEC-0018 | Data Retention and Deletion Schedules | Confirmed | 2026-12-12 |
| DEC-0019 | Concurrency Targets and SLA Definitions | Confirmed | 2026-12-12 |
| DEC-0020 | English and French at Launch | Confirmed | 2026-12-11 |
| DEC-0021 | TypeScript API and React/Vite PWA Workspace | Confirmed | 2026-12-18 |
| DEC-0022 | npm Workspaces and Local PostgreSQL Development | Confirmed | 2026-12-18 |
| DEC-0023 | Catalogue-First Workspace Scope | Confirmed | 2026-12-18 |
| DEC-0024 | Vendor-Only, Store-Authored Posting | Confirmed | 2026-12-26 |
| DEC-0025 | Popular and Trending Ranking Signals | Proposed | 2026-12-26 |
| DEC-0026 | Purple Reserved for Primary Actions | Confirmed | 2026-12-26 |
| DEC-0027 | Responsive Mobile, Tablet and Desktop Layouts | Confirmed | 2026-12-26 |
| DEC-0028 | Vendor Studio Always Deep Black | Superseded by DEC-0031 | 2026-12-26 |
| DEC-0029 | People Follow and Like Stores, Never People | Confirmed | 2026-12-26 |
| DEC-0030 | Vendor-Selected Post Placements | Confirmed | 2026-12-26 |
| DEC-0031 | Vendor Studio Follows the User's Theme | Confirmed | 2026-12-26 |
| DEC-0032 | 90% Display Scale on Tablet and Desktop | Confirmed (phone exclusion Proposed) | 2026-12-26 |

---

## Open Decisions Requiring Approval

*See [open-decisions.md](../07-decisions/open-decisions.md) for currently unresolved decisions.*

---

*This decision log is the authoritative record of approved decisions. All documentation must reflect these decisions. Propose new decisions via the decision log process.*