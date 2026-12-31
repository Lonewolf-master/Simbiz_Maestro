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
- **Related**: DEC-0042 (2026-12-29) sends account codes from the platform over the WhatsApp Cloud API; buyer–vendor contact is unchanged.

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
- **Status**: Superseded by DEC-0045 (95%, 2026-12-29). Applying the scale only to screens of 768 px and wider remains **Proposed**.
- **Context**: After viewing the site at 90% browser zoom, the product owner asked that this display size be the default for the whole platform.
- **Decision**: At 768 px and wider, the document root gets `zoom: 0.9` (`--ui-zoom`). This scales every length uniformly, as browser zoom does. Viewport-unit sizes (full-height sidebars, drawers, reels, the status viewer, auth pages, the 20% side panel) divide by `--ui-zoom`, so they still fill the screen. Users' text-size preference still applies on top.
- **Proposed detail**: Phones (< 768 px) stay at 100%. At 90%, primary touch targets would fall below the 44 px minimum (NFR-0063), and the phone density pass (NFR-0064) already reduced sizes there.
- **Authority**: Product Owner (feedback, 2026-12-26)
- **Affected Code**: `frontend/src/index.css` (display scale), viewport-unit sizes in `index.css`, `components/components.css`, `styles/app.css`
- **Traceability**: NFR-0062; NFR-0063; NFR-0064; NFR-0069

### DEC-0033: Unique Products, Isolated Test Data and a Demo Catalogue
- **Date**: 2026-12-26
- **Title**: Product names are unique per store; tests no longer write to the development database; development data uses a 100-product demo catalogue with images
- **Status**: Confirmed (removing duplicates and enforcing uniqueness). **Proposed**: uniqueness scoped per store, the separate test database, and DummyJSON as the image source
- **Context**: The backend tests ran against the development database. Each run added products with the same names (for example 50 "T7 Bamboo Cutting Board" rows), so the app showed the same products over and over, and six discovery tests failed with `SLUG_EXHAUSTED` once a name's 50 numbered slugs were used up. The product owner asked to remove the duplicated products, "enforce unique products completely", and load 100 mock products with images taken from large e-commerce stores, before the Cloudinary pipeline.
- **Decision**:
  1. A store cannot have two non-deleted products with the same name, compared case-insensitively with surrounding spaces ignored. The API returns `409 DUPLICATE_PRODUCT`; migration 0019 soft-deletes existing in-store duplicates (keeping the earliest) and adds the `products_store_name_unique` index. Different stores may use the same name, as different sellers of the same item (**Proposed** scope).
  2. Generated slugs fall back to a random suffix after `-2` … `-50`, so they never run out.
  3. `npm test` recreates and migrates its own `<name>_test` database each run (`TEST_DATABASE_URL` overrides). Test fixtures never reach the data the app shows (**Proposed**).
  4. `npm run db:seed-demo` loads 100 published products with 1–3 images each into six invented demo stores. Products and images come from DummyJSON, a free mock e-commerce API whose CDN images are meant for demo apps. Images are linked as `media_assets` with provider `mock`, not copied. Images were not taken from Amazon, Jumia or similar stores: their photos are copyrighted, their terms forbid scraping, and they block hotlinking (**Proposed** substitute for the requested source).
- **Not included**: demo stores have no WhatsApp number or phone, so no real person's number is published; demo accounts have no password and cannot sign in. Cloudinary uploads replace the linked images later.
- **Authority**: Product Owner (request, 2026-12-26); scope and source choices by the implementing agent, pending approval
- **Affected Code**: `backend/db/migrations/0019_unique_product_names.*.sql`; `backend/src/modules/catalogue/catalogue.controller.ts`, `catalogue.repository.ts`; `backend/test/support/`; `backend/package.json`; `backend/src/platform/database/seeds/seed-demo-catalogue.ts`
- **Traceability**: FR-0174; NFR-0070; NFR-0071; DEC-0013; DEC-0014; DEC-0016; DEC-0017

---

### DEC-0034: Store Approval by Super Admin, Vendor Draft/Publish Only, Owner Deletion
- **Date**: 2026-12-26
- **Title**: Store status belongs to the super admin; vendors only hide or show an approved store, and can delete their own store after typing its name
- **Status**: Confirmed (items 1–6 and 8). **Proposed**: the defaults and limits marked below. **Open**: two-factor confirmation for deletion
- **Context**: Vendors could move their own store between draft, active, suspended and closed. A vendor closed "UI/UX combi" by mistake. The product owner asked that vendors no longer suspend, close or activate a store, that the vendor account be active immediately while each store waits for super-admin approval, that vendors only draft (hide) or publish (show) an approved store, that super admins get a list of all stores and a PATCH to activate, suspend for a given time or close down (not delete) a store, that owners can delete their store after a warning dialog and typing the store name, that the closed store be reopened, and that the status and reels screens follow the selected theme.
- **Decision**:
  1. **Vendor active on onboarding.** The vendor account is `active` at once; `VENDOR_AUTO_ACTIVATE` is removed. This replaces the T5 rule that kept new vendors `pending` (vendor module README). Vendor application review (ODP-0005, Wave K) is unchanged but no longer blocks selling; whether verification should later gate store approval is **Open**.
  2. **Store `status` is admin-only**: `pending → active → suspended | closed`, with `closed → active` and `suspended → active` to reopen. New stores start `pending`. Vendors sending `status` get `403 STORE_STATUS_ADMIN_ONLY`. Migration 0020 maps the old `draft` to `pending` and old vendor-set `suspended` to `active` + `draft` visibility.
  3. **Store `visibility` is the vendor's switch**: `published` (shown) or `draft` (hidden), changeable only while the store is `active`. A store is public only when `active` and `published`; every public read applies both. Publishing products or posts needs an `active` store; a pending store can be prepared with draft products.
  4. **Super admin store API**: `GET /admin/stores`, `GET /admin/stores/{id}`, `PATCH /admin/stores/{id}` under the new permission `admin.stores_manage`, granted to `super_admin` only. Suspension needs a duration (`duration_days`) or an end time (`suspended_until`); closing never deletes. Changes are audited and the owner is notified. All of it is documented in Swagger.
  5. **Owner deletion**: `DELETE /vendor/stores/{id}` needs `confirm_name` equal to the store name. The web app shows the consequences and a copyable store name to paste. Stores with live sub-stores cannot be deleted.
  6. **Data fix**: "UI/UX combi" was reopened (`active`, `published`) with an audit record.
  7. **Proposed defaults**: visibility defaults to `published`, so an approved store goes live at once; deleting a store soft-deletes its products (replacing the old `409 STORE_HAS_PRODUCTS` block); suspensions are capped at 365 days; expired suspensions are lifted by a 60-second background job and on vendor/admin reads; reason text up to 500 characters.
  8. **Theme**: the status viewer and the Reels screen use theme colours (NFR-0072, NFR-0073); text and icons laid over photos and videos stay white on a dark shade.
- **Not included**: an admin web screen for store review (super admins use Swagger at `/api-docs` for now); two-factor confirmation for deletion (**Open**, announced by the product owner as coming soon).
- **Alternatives Considered**: one combined status field with vendor-reachable values (rejected: it let vendors suspend or close); hard delete (rejected: soft delete keeps audit history and the shared retention rules).
- **Authority**: Product Owner (request, 2026-12-26); items under 7 by the implementing agent, pending approval
- **Affected Code**: `backend/db/migrations/0020_store_approval_visibility.*.sql`; `backend/src/modules/vendor/` (controller, repository, routes, validators, view, `vendor.jobs.ts`); public reads in `contact`, `discovery`, `posts`, `social`; `catalogue.controller.ts` and `posts.controller.ts` publish checks; `platform/authz/permissions.ts`; `platform/config/config.ts`; `platform/http/openapi.ts`; `server.ts`; `frontend/src/features/vendor/` (StoreStateSection, StoreManagePage, Studio pages); `frontend/src/styles/app.css`
- **Supersedes**: the T5 vendor-initiated store state machine and `VENDOR_AUTO_ACTIVATE` (vendor module README, `06-operations/configuration.md`)
- **Traceability**: FR-0175; FR-0176; FR-0177; FR-0178; NFR-0072; NFR-0073; DEC-0001; DEC-0015; ODP-0005

---

### DEC-0035: Fox Bright Theme, Owner-Only Controls Removed, Studio Insights Dashboard
- **Date**: 2026-12-26
- **Title**: Add a bright cream-and-orange theme; remove controls an owner can never use on their own store; give the Studio overview a full analytics dashboard
- **Status**: Confirmed (items 1–6 as requested). **Proposed**: the choices marked below. **Deferred**: real follower-source tracking
- **Context**: The product owner asked for (a) a theme based on the GrantFox bright-mode palette, (b) controls that an owner would never use on their own store, such as following it or reviewing it, to be removed completely, (c) the Live state in Store settings to show only a green dot instead of an all-green panel, (d) the delete-store dialog to lose its scroll border, (e) professional analytics on the Studio overview (charts, statistics, SRS as reference), and (f) a followers section showing people who followed through a social link such as WhatsApp, mocked for now.
- **Decision**:
  1. **Theme "Fox Bright"** (`data-theme="fox"`): cream `#f2f0e4` background, near-black text, orange accents. Values were taken from GrantFox's published stylesheet (cream `#f2f0e4`, black, orange `#f24403`, `#f35a04`, `#f28705`). The button orange is deepened to `#d83a00` so white labels reach 4.6:1 (WCAG AA); `#f24403` is kept for the theme swatch. **Proposed**: the label "Fox Bright" instead of the third-party brand name, and the deepened button orange.
  2. **Owner controls removed** on the owner's own store, products and reels: Follow, Chat on WhatsApp, Save, Report, and the Write a review composer (the reviews themselves stay readable). The store page shows Manage store and Insights instead; the product page shows Edit product. The API refuses a self-follow (`403 FOLLOW_NOT_ALLOWED`); self-reviews were already refused (BR-0017). Following and reviewing are the requested examples (Confirmed); hiding contact, save and report on one's own items applies the same rule (**Proposed**).
  3. **Store state banner** is neutral in every state; only the dot carries the colour (green = live).
  4. **Dialogs**: only the dialog body scrolls, inside the rounded panel, with a transparent track and a thin thumb (all dialogs).
  5. **Studio insights** on the overview: one filter row (store, 7/30/90 days) scoping stat tiles with deltas and sparklines (views, WhatsApp chats, engagement, followers), reach over time, the views → chats → inquiries → confirmed sales funnel, engagement mix, follower growth, ratings distribution, catalogue health meters against the Vendor Performance Dashboard targets (`04-capabilities/analytics-intelligence.md` §3.3: photos 80%, descriptions 90%, variants 60%), and top products. Every chart has a table view. New endpoint `GET /vendor/analytics/insights`. **Proposed**: UTC days, the 180-day cap, the 90% target for "published and available", and the chart palette (validated categorical slots per theme).
  6. **Followers section**: real follower totals, new and lost followers and growth over time; a "How people found you" card (WhatsApp link, browsing SiMBBiZ, shared store link, other) shows **sample data**, labelled as such on the card, with shares only and no counts. **Proposed**: the sample shares (46 / 31 / 15 / 8%). **Deferred**: tracking real follow sources (`GET /vendor/analytics/traffic`, planned).
- **Not included**: no change to who may like or comment on their own posts; no admin analytics screen.
- **Authority**: Product Owner (request, 2026-12-26); Proposed items by the implementing agent, pending approval
- **Affected Code**: `frontend/src/index.css`, `frontend/src/app/theme.ts`, `frontend/index.html`; `frontend/src/app/ownership.ts`; `frontend/src/features/catalogue/StorePage.tsx`, `ProductPage.tsx`; `frontend/src/features/discovery/ReelsPage.tsx`, `ProductCard.tsx`; `frontend/src/features/social/SocialSections.tsx`; `frontend/src/components/components.css`; `frontend/src/features/vendor/insights/`; `frontend/src/features/vendor/StudioOverviewPage.tsx`; `frontend/src/styles/app.css`; `backend/src/modules/analytics/`; `backend/src/modules/social/social.controller.ts`; `backend/src/platform/http/openapi.ts`
- **Traceability**: FR-0179; FR-0180; FR-0181; NFR-0074; NFR-0075; BR-0017; DEC-0005; DEC-0034

### DEC-0036: Brand Spelling "SiMBBiZ" and a Wordmark-Only Logo
- **Date**: 2026-12-26
- **Title**: Spell the brand "SiMBBiZ" everywhere; the logo is the wordmark alone, set in a typeface matched to the GrantFox logotype
- **Status**: Confirmed (spelling, S badge removed, typeface direction). **Proposed**: the typeface and weight chosen, and the identifiers left unchanged (below)
- **Context**: The product owner said the brand had been misspelled as "Simbiz" across the platform and that the correct spelling is "SiMBBiZ". They asked for the "S" badge before the name to be removed so that the logo is the word "SiMBBiZ" alone, and for the logo to use the font style of the GrantFox logo (image supplied). The SRS (`Local_Goods_Platform_SRS_v0.1.md`) does not name the brand, so there was no conflict with it.
- **Decision**:
  1. **Spelling.** Every place a person reads the brand says "SiMBBiZ": app text, page titles, the web app manifest (`name`, `short_name`), the HTML title and description, the API title in Swagger, the WhatsApp prefill messages ("SiMBBiZ" instead of "Simbiz Maestro") and the project docs. Historical changelog entries are left as written.
  2. **Logo.** The "S" badge is removed. The logo is the word "SiMBBiZ" in the shell sidebar, the phone top bar, the sign-in and sign-up pages, and Vendor Studio, where a small "Studio" tag follows it. The collapsed tablet rail shows the word at a smaller size instead of hiding it. The app icon (storefront shape) had no "S" and is unchanged.
  3. **Design.** The wordmark takes the design of the GrantFox logotype: heavy geometric letters, a perfectly round "o", angled stroke ends and small stencil-like notches where curves meet stems. The GrantFox logotype is an image, not a published font; **Righteous** (SIL Open Font License 1.1) is the open typeface with the same construction. "SiMBBiZ" is set in Righteous and converted to vector outlines (`frontend/src/components/Wordmark.tsx`, standalone asset `frontend/public/brand/simbbiz-wordmark.svg`), so no web font loads, it stays sharp at every size and it takes the theme text colour. The OFL permits logos made from outlined glyphs. Sizes: 21px high in the sidebar, phone top bar, auth pages and Studio; 10px in the collapsed tablet rail. A first attempt with Poppins SemiBold text was rejected by the product owner on review the same day because it did not match the GrantFox design. **Proposed**: Righteous as the match.
  4. **Not renamed (Proposed).** Machine identifiers keep their lowercase spelling because changing them would break stored data, sessions or integrations: localStorage keys (`simbiz-prefs`, `simbiz-active-store`, `simbiz-recent`), the `simbiz:create` event, `@simbiz/*` package names, database names, the JWT issuer `simbiz-api`, the media folder `simbiz/`, the HTTP headers `X-Simbiz-Signature` and `X-Simbiz-Event-ID`, the domain `simbiz-vitrigo.com`, the social handle `@SimbizVitrigo`, and repository names and paths.
- **Authority**: Product Owner (request, 2026-12-26); Proposed items by the implementing agent, pending approval
- **Affected Code**: `frontend/src/components/Wordmark.tsx`, `frontend/public/brand/simbbiz-wordmark.svg`, `frontend/src/styles/app.css`; `frontend/src/app/AppShell.tsx`; `frontend/src/features/auth/AuthPages.tsx`; `frontend/src/features/vendor/StudioLayout.tsx`; `frontend/src/components/Navigation.tsx`; `frontend/index.html`; `frontend/vite.config.ts`; user-facing text across `frontend/src/features/`; `backend/src/modules/contact/contact.controller.ts`; `backend/src/app.ts`; `backend/src/platform/http/openapi.ts`; project docs
- **Traceability**: NFR-0076; NFR-0077; DEC-0026; DEC-0035

### DEC-0037: Cloudinary Upload Pipeline Connected; 30-Second Video Limit
- **Date**: 2026-12-26
- **Title**: Connect the signed Cloudinary upload flow for testing so images and videos persist, and limit post and status videos to 30 seconds
- **Status**: Confirmed (connect for testing; 30-second limit). **Proposed**: the implementation choices marked below. **Deferred**: the production-readiness items listed below. **Open**: ODP-0012 (moderation operating mode) is unchanged
- **Context**: The product owner asked for the Cloudinary pipeline to be connected with the credentials in `backend/.env`, for testing, so that image and video uploads persist and every operation that depends on an upload works. Post and status videos are limited to 30 seconds for now. The PO noted that more is needed before production. Investigation found that no upload had ever been confirmed against Cloudinary: the server verified uploads through the Admin API using an upload-style signature, which the Admin API rejects (401; it needs HTTP Basic auth). In addition, `media_assets.duration_sec` was an integer column, so the fractional durations Cloudinary reports could not be stored.
- **Decision**:
  1. **Verification** uses Cloudinary's signed Upload API `explicit` call (`type=upload`; `media_metadata=true` for video). It is signed like an upload, returns 404 for a missing asset, reports the measured video duration, and is not subject to the Admin API's hourly limit. **Proposed** (implementation choice).
  2. **30-second limit** for videos (posts and statuses; products take no video). The composer reads the video's length in the browser and refuses a longer file before uploading. The API refuses a declared length over the limit at `upload-url` and, authoritatively, refuses at `confirm` when Cloudinary's measured length is over the limit; the rejected file is deleted from Cloudinary. Setting `MEDIA_MAX_VIDEO_SECONDS` (default 30). **Proposed**: 0.5 s tolerance, so a clip a phone shows as 0:30 (often 30.0–30.4 s) is accepted.
  3. **Hardening, Proposed**: upload tickets sign `allowed_formats` (images jpg/png/webp/gif, videos mp4/webm/mov), so Cloudinary itself refuses other files; `confirm` accepts only public ids under the API's own folder (`simbiz/`); a Cloudinary video whose length cannot be read is refused.
  4. **Storage**: migration `0021` changes `media_assets.duration_sec` to `numeric(8,3)` (exact lengths, needed at the limit).
  5. **Frontend**: uploads show progress; Cloudinary's error text is shown when an upload fails; the drop zone states the limits. The composer upload queue started each upload inside a React state updater, which React runs twice in development (StrictMode), so every picked file was uploaded and registered twice; uploads now start outside the updater.
  6. **Moderation for testing**: `MEDIA_AUTO_APPROVE=true` is set in the local development `.env` so uploads can be attached and published while there is no moderation screen. This does not decide ODP-0012, which remains **Open**; production keeps the flag unset.
- **Deferred to production readiness** (not part of this change):
  - Moderation screen or post-moderation policy (ODP-0012); `MEDIA_AUTO_APPROVE` off.
  - Delivery transformations: `f_auto,q_auto` and sized thumbnails for images; MP4/H.264 delivery or eager transcoding for MOV/HEVC phone videos, which not every browser plays; video posters.
  - Cleanup of orphaned uploads (files uploaded but never confirmed, and tickets that expire unused), for example a scheduled job or upload webhooks.
  - Binding each ticket to its uploader (e.g. a signed tag or context checked at confirm) and per-user upload quotas.
  - Credential rotation and secret storage outside `.env`; monitoring of Cloudinary plan limits (file size, transformations, bandwidth).
  - Removing leftover development rows whose `res.cloudinary.com` URLs point to no file (written by older test runs before tests had their own database).
- **Authority**: Product Owner (request, 2026-12-26); Proposed items by the implementing agent, pending approval
- **Affected Code**: `backend/src/modules/media/media.provider.ts`, `media.controller.ts`, `index.ts`; `backend/src/platform/config/config.ts`; `backend/src/platform/http/openapi.ts`; `backend/db/migrations/0021_media_duration_precision.{up,down}.sql`; `backend/test/media-cloudinary.test.mjs`, `backend/test/media.test.mjs`; `frontend/src/features/api.ts`, `frontend/src/features/types.ts`; `frontend/src/features/social/use-media-uploads.ts`, `MediaPickers.tsx`, `ComposerPages.tsx`; `backend/.env.example`
- **Traceability**: FR-0182; FR-0183; NFR-0078; DEC-0016; ODP-0012; SRS FR-MEDIA-005

---

### DEC-0038: Sharing the Web App Through an ngrok Tunnel; CORS Allowlist

- **Status**: Confirmed (share the app through ngrok for testing; allow CORS for the tunnel URL; read the live tunnel URL from ngrok instead of configuring it). **Proposed**: the implementation choices marked below.
- **Context**: The product owner asked to serve the web app through ngrok for testing, to have the frontend reach the backend through the tunnel URL, and to allow CORS for that URL on the server. Until now the API sent no CORS headers, Vite refused requests for unknown host names, and every proxied request reached the API from `127.0.0.1`, so all visitors would share one rate-limit bucket.
- **Decision**:
  1. **One tunnel to the web app** (`ngrok http 5173`, or `4173` for the production preview). The browser calls `/api/v1` on the tunnel's own origin and Vite forwards it to the API, so the API needs no tunnel of its own.
  2. **Optional API origin**: `VITE_API_ORIGIN` in `frontend/.env.local` points the app at an API on another origin (for example its own tunnel to `4001`). Unset by default. **Proposed**.
  3. **CORS allowlist**: `CORS_ALLOWED_ORIGINS` lists exact origins (comma-separated). Listed origins get `Access-Control-Allow-Origin`, and preflights are answered `204`. Others get no CORS headers. No wildcards, and credentials are never allowed (auth uses Bearer tokens, not cookies). **Proposed**: exact origins only.
  3a. **Live tunnel discovery** (product owner, 2026-12-28: allow ngrok without entering the URL each time). With `CORS_ALLOW_NGROK=true` the API asks the local ngrok agent (`NGROK_API_URL`, default `http://127.0.0.1:4040`, `GET /api/tunnels`) which tunnels it is serving and allows exactly those https origins, so a URL that changes when ngrok restarts needs no configuration. **Proposed**: other ngrok sites are refused rather than allowing every ngrok domain; the agent is asked only for an unknown ngrok origin or a list older than 60 s, at most once every 3 s, with a 1.5 s timeout; when the agent is not running nothing is allowed. Refused when `NODE_ENV=production`. The local `.env` uses this instead of a fixed URL.
  4. **Vite host check and CORS** (`vite` and `vite preview`; product owner, 2026-12-28: do the same for the frontend): a Vite plugin (`frontend/config/ngrok-access.ts`) reads the live tunnels from the same local ngrok agent and accepts exactly those host names, plus Vite's defaults (localhost, `*.localhost`, IP addresses). Other ngrok sites and unknown hosts get 403. The same live tunnels and localhost are the allowed CORS origins. It replaces Vite's fixed `allowedHosts` list, which first listed every ngrok domain; the HMR WebSocket keeps Vite's token check. **Proposed**: the same refresh limits as the API.
  5. **ngrok warning page**: the app adds `ngrok-skip-browser-warning` to API calls when the API host is an ngrok domain, so calls are not answered with ngrok's interstitial page. Visitors still see the warning once, when they first open the link.
  6. **Per-visitor rate limits**: `TRUST_PROXY=loopback` makes the API take the client address from `X-Forwarded-For` when the request comes from this machine (Vite or the ngrok agent). It is set in the local `.env`. **Proposed**.
  7. **Production preview for sharing** (`npm run share:web`, port 4173). The development server sends each source file separately, about 87 requests for a first page. Through a free tunnel some of those connections are dropped, and one lost module leaves the page blank. The production build needs about 27. **Proposed** as the recommended way to share; the development server also works but can need a reload.
- **Not decided here**: production hosting, domains and CORS policy remain open; the tunnel is for testing only.
- **Authority**: Product Owner (requests, 2026-12-26 and 2026-12-28); Proposed items by the implementing agent, pending approval
- **Affected Code**: `backend/src/platform/http/cors.ts`, `ngrok-origins.ts`; `backend/src/platform/config/config.ts`; `backend/src/app.ts`; `backend/test/cors.test.mjs`, `backend/test/ngrok-origins.test.mjs`, `backend/test/config.test.mjs`; `backend/.env.example`; `frontend/src/app/api.ts`; `frontend/src/env.d.ts`; `frontend/vite.config.ts`, `frontend/config/ngrok-access.ts` (moved to `tooling/vite/ngrok-access.ts` by DEC-0047), `frontend/tsconfig.node.json`; `frontend/.env.example`; `frontend/package.json`, `package.json`
- **Traceability**: NFR-0079; FR-0183

### DEC-0039: Numbered Pages, Wider Desktop Layout, Clarity Themes, Collapsible Sidebar and Material Symbols Icons

- **Status**: Confirmed (numbered pages for the Updates section and other long lists; a 10% wider desktop content area; larger product tiles; a Google-style bright and dark theme in Appearance; a menu button after the logo that opens and closes the desktop sidebar; Google-style icons replacing the Lucide-based set). **Proposed**: the implementation choices marked below.
- **Context**: The product owner asked (2026-12-28) to "enforce pagination in areas of this system that needs it", naming the Updates section; to widen the desktop content by an additional 10% and enlarge product tiles; to add "the google bright and dark theme" to Appearance; to toggle the desktop sidebar with "Gemini's toggle icon (after the logo)"; and to replace the current icons with "google-like icons", as a step towards a production-ready system.
- **Decision**:
  1. **Numbered pages** (FR-0188). The Updates section (New products, 12 per page; Posts, 10 per page) uses a numbered pager with "Showing 13–24 of 102 products". The page number is kept in the URL (`?page=`), so reload, shared links and Back return to it; a new tab, scope, sort or filter starts again at page 1; the previous page stays visible, dimmed, while the next loads; the next page is prefetched; a page past the end falls back to the last page; changing page scrolls to the top of the list. **Proposed**: the same pager on Explore (products and stores, 24 per page), the storefront (products 24, posts 10), Saved (24) and Studio → Posts & status (12). Reels, comment threads, notifications, the home page's new arrivals and the followed-stores list keep continuous loading, because they are read in sequence rather than browsed.
  2. **Wider desktop layout** (FR-0191). At 1200 px and wider the content column grows from 76rem to 83.6rem (+10%); the narrower desktop columns (Updates post feed, notifications, storefront posts, search field, Studio content) grow by the same 10%. **Proposed**: product grids stay at 4 columns on desktop instead of 5 from 1440 px, so each tile is larger, with larger title, price and store text and a larger save button; product rails use 248 px tiles on desktop.
  3. **Clarity Light and Clarity Dark themes** (FR-0189). Two themes based on the colours of Google's Material 3 products: blue `#0b57d0` on white, and pale blue `#a8c7fa` on charcoal `#131314`. All text tokens meet WCAG 2.2 AA (4.5:1) on their backgrounds. **Proposed**: the generic names "Clarity Light" and "Clarity Dark" instead of "Google", so no third-party brand appears in the product; the product owner may rename them.
  4. **Collapsible desktop sidebar** (FR-0190). On desktop a menu button (the three-line menu icon Gemini uses) sits after the logo and collapses the labelled sidebar to the icon rail, or expands it again. The choice is a device preference (`sidebarCollapsed`), applied before first paint as `<html data-sidebar>`, so it survives reloads without a flash. **Proposed**: tablets keep the always-collapsed rail with no button; the button has `aria-expanded`/`aria-controls` and a tooltip. **Open**: whether Vendor Studio's sidebar should collapse too (it is not changed).
  5. **Material Symbols icons** (NFR-0081). All 82 icons are now Google's Material Symbols (Rounded style, weight 400), inlined as SVG path data from `@material-symbols/svg-400@0.51.0` under the Apache License 2.0, a copy of which is kept in `frontend/third-party/material-symbols-LICENSE.txt` (and, since 2026-12-29, `packages/ui-theme/third-party/`, where the icons now live so the admin portal shares them). Icon names in the code are unchanged. Outline glyphs are the default; active navigation items, pressed toggles (like, save, view switches) and filled ratings use Google's filled glyph. **Proposed**: inlining rather than loading the icon font (no extra request or font flash; about 13 kB gzip added to the main bundle); the symbol chosen for each name, notably Updates/status → `motion_photos_on`, sparkles → `star_shine`, smartphone → `mobile`, package → `package_2`.
- **Name mapping (NFR-0081)**: home→home, search→search, compass→explore, heart→favorite, bookmark→bookmark, chat→chat_bubble, store→store, user→person, plus→add, bell→notifications, share→share, star→star, check→check, x→close, menu→menu, grid→grid_view, list→view_list, camera→photo_camera, image→image, play→play_arrow, map-pin→location_on, phone→call, moon→dark_mode, sun→light_mode, chevron-down→keyboard_arrow_down, chevron-up→keyboard_arrow_up, chevron-left→chevron_left, chevron-right→chevron_right, arrow-left→arrow_back, arrow-right→arrow_forward, globe→language, filter→filter_list, sliders→tune, settings→settings, shield-check→verified_user, sparkles→star_shine, help→help, shopping-bag→shopping_bag, logout→logout, edit→edit, package→package_2, wifi-off→wifi_off, eye→visibility, eye-off→visibility_off, more→more_horiz, more-vertical→more_vert, trash→delete, upload→upload, bar-chart→bar_chart, lock→lock, palette→palette, type→text_fields, trending→trending_up, clock→schedule, video→videocam, message→chat, send→send, volume→volume_up, volume-x→volume_off, pause→pause, external→open_in_new, users→group, layers→layers, zap→bolt, refresh→refresh, copy→content_copy, alert→warning, info→info, monitor→desktop_windows, smartphone→mobile, tag→sell, layout→dashboard, accessibility→accessibility_new, shield→shield, flag→flag, file-text→description, circle-alert→error, check-circle→check_circle, megaphone→campaign, store-front→storefront, circle-dashed→motion_photos_on, expand→open_in_full.
- **Not decided here**: the Wordmark and the charts keep their own drawings; Vendor Studio's sidebar collapse (Open).
- **Authority**: Product Owner (request, 2026-12-28); Proposed items by the implementing agent, pending approval
- **Affected Code**: `frontend/src/app/use-paged-list.ts`; `frontend/src/components/PagedListFooter.tsx`, `Navigation.tsx` (existing `Pagination`); `frontend/src/features/discovery/UpdatesPage.tsx`, `ExplorePage.tsx`, `SavedPage.tsx`; `frontend/src/features/catalogue/StorePage.tsx`; `frontend/src/features/vendor/StudioPostsPage.tsx`; `frontend/src/index.css`, `frontend/index.html`, `frontend/src/app/theme.ts`; `frontend/src/app/AppShell.tsx`; `frontend/src/components/icons.tsx`, `RatingStars.tsx`, `Cards.tsx`, `MediaLightbox.tsx`; `frontend/src/features/catalogue/ProductPage.tsx`; `frontend/src/features/social/SocialSections.tsx`; `frontend/src/styles/app.css`, `frontend/src/components/components.css`; `frontend/third-party/material-symbols-LICENSE.txt`
- **Traceability**: FR-0188, FR-0189, FR-0190, FR-0191; NFR-0081


### DEC-0040: Separate Admin Portal with Staff Sign-In, Authenticator-App MFA, Monitoring and Analytics

- **Date**: 2026-12-29
- **Status**: Confirmed (a separate admin application; sign-in only, no sign-up; Super Admin and Admin roles get portal access; analytics with high-definition charts; audit logging and monitoring of every account; the web app's Appearance themes; two-factor authentication with an authenticator app). **Proposed**: the implementation choices marked below.
- **Context**: The product owner asked (2026-12-29) for an admin portal "as a different app", built from the SRS (§7.12 FR-ADM-001…009, §7.13 FR-AN-004, NFR-SEC-003, §15.1), with a sign-in screen only, a "Register staff" tab for the Super Admin, analytics "with massive high-definition visualization", audit logging and account monitoring, and the same customizable Appearance themes. Answers of 2026-12-29: use an authenticator app for 2FA (answer 5); only Admin and Super Admin get portal access (answer 6).
- **Decision**:
  1. **Separate app** `admin/` (React + Vite, port 5174, never shared through ngrok), sharing themes and icons with the web app through the new `packages/ui-theme` workspace package.
  2. **Sign-in**: email and password, then a 6-digit authenticator-app code (RFC 6238 TOTP). The first sign-in enrolls the authenticator (QR code drawn locally, never sent to a third party) and shows 10 one-time recovery codes. Only accounts holding `admin.portal_access` (Super Admin, Admin) can start. Password resets and staff activation use 8-digit codes (DEC-0041).
  3. **Sessions**: a 10-minute access token kept in memory only; an HttpOnly, SameSite=Strict refresh cookie scoped to `/api/v1/admin/auth`; 8 hours absolute and 30 minutes idle, with a warning one minute before; refresh-token rotation with reuse detection (a reused token ends the whole session family and raises a stolen-session alarm). Tabs share one session and sign out together.
  4. **Pages**: Overview; Analytics (presets, custom range, granularity, chart and table views, CSV export); Accounts (search, filters, detail with activity, sign-ins and sessions; suspend, reactivate, end sessions, unlock); Staff (Super Admin only); Reports; Media review; Security (sign-in outcomes, top failing addresses and accounts, locked accounts, event log); Audit log (filters, details, CSV export); Stores; Categories (moved from the web app, whose old `/admin/categories` page was removed); Settings; Appearance; My account; Ambassadors (coming soon).
  5. **Monitoring**: every web and portal sign-in attempt is recorded (`auth_events`) with outcome, reason, address and device for 180 days; identifiers are stored only as keyed hashes. Opening an account's details is itself audited.
- **Proposed**: the 10-minute / 8-hour / 30-minute session values; a 30-second grace in which a refresh answer lost in transit (page reload, closed tab) can be retried by the same browser without raising the alarm; the chart palette validated for colour-vision deficiency with legend, tooltip and table view on every chart; the page set above; CSV exports neutralize spreadsheet formulas.
- **Not decided here**: support tickets (FR-ADM-006), appeals (FR-ADM-009) and verification workflows (FR-ADM-004) are **Deferred**; moderation assignment and escalation (FR-ADM-003) and warnings (FR-ADM-005) are not built (**Open**).
- **Authority**: Product Owner (request and answers, 2026-12-29); Proposed items by the implementing agent, pending approval
- **Affected Code**: `admin/`; `packages/ui-theme/`; `backend/src/modules/identity/` (`admin-auth.controller.ts`, `security.repository.ts`, `staff.*`); `backend/src/modules/administration/`; `backend/src/platform/security/`; `backend/db/migrations/0022_admin_portal_auth.*`
- **Traceability**: FR-0192, FR-0195, FR-0196, FR-0197; NFR-0084; SRS FR-ADM-001/002/003/005/007/008, FR-AN-004, NFR-SEC-003; SEC-0008
- **Amended (2026-12-29)**: item 2 (authenticator app required at every sign-in) is superseded by DEC-0046 (optional by default); "never shared through ngrok" in item 1 is superseded by DEC-0047; the portal's logo follows DEC-0048.

### DEC-0041: Staff and Ambassador Accounts, Mandatory Activation and 8-Digit One-Time Codes

- **Date**: 2026-12-29
- **Status**: Confirmed (only the Super Admin creates admin and ambassador accounts; the code goes to the account's own email; the owner must set their own password before first use; the Super Admin gets a confirmation; forgot password sends an 8-digit code by email or WhatsApp, on the web app too; ambassadors use the main app with every feature except opening a store, and their own features are "coming soon"). **Proposed**: the values marked below.
- **Context**: Product owner request and answers 3 and 4 of 2026-12-29.
- **Decision**:
  1. The Super Admin registers staff (name, email, role Admin or Ambassador) in the portal. The account is created as `pending_activation` with no password, and an 8-digit activation code is emailed to it. The owner activates in the portal or the web app (“Activate an account”) with email, code and a new password. The Super Admin sees a confirmation and can resend the code.
  2. **Codes**: 8 digits from a cryptographic random source, stored only as a keyed HMAC; a new code replaces older ones; single use; 5 wrong tries lock the code; per-account cooldown and hourly cap plus per-address rate limits; a code whose message failed is withdrawn at once. Answers never reveal whether an account exists.
  3. **Ambassador role**: ordinary user permissions without `vendor.onboard`. The API refuses onboarding and the web app hides every "Open a store" entry for them.
- **Proposed**: activation codes last 24 hours and reset codes 10 minutes; resend cooldown 60 seconds; at most 5 reset codes an hour and 10 activation codes a day; until an email provider is connected, development writes emails to the server log and production refuses to create staff (503) rather than create accounts nobody can activate.
- **Authority**: Product Owner (request and answers, 2026-12-29); Proposed items by the implementing agent, pending approval
- **Affected Code**: `backend/src/modules/identity/` (`one-time-codes.ts`, `recovery.controller.ts`, `staff.controller.ts`); `backend/src/platform/messaging/email.ts`; `admin/src/auth/RecoveryPages.tsx`, `admin/src/pages/StaffPage.tsx`; `frontend/src/features/auth/RecoveryPages.tsx`; `frontend/src/app/auth-context.ts` (`canOpenStore`)
- **Traceability**: FR-0193, FR-0194, FR-0198; NFR-0085

### DEC-0042: Account Codes over the WhatsApp Cloud API

- **Date**: 2026-12-29
- **Status**: Confirmed (an OTP generator and a WhatsApp webhook that receives and verifies the handshake, for password resets). **Proposed**: the implementation choices marked below. **Open**: Meta credentials and an approved template (none are configured yet).
- **Context**: The product owner asked for reset codes "via email or WhatsApp" and for the WhatsApp webhook. DEC-0005 keeps buyer–vendor contact on click-to-chat links and defers the Business API for vendors; this decision concerns only messages from the platform to an account holder.
- **Decision**: Codes are sent as Meta "authentication" template messages (the code in the body and the copy-code button, nothing else). The webhook `GET/POST /api/v1/webhooks/whatsapp` answers Meta's subscription handshake with the verify token, accepts callbacks only with a valid `X-Hub-Signature-256` HMAC over the raw body, ignores other business numbers, and records delivery statuses that only move forward. Messages people send to the number are dropped unread. The channel is off unless every required `WHATSAPP_*` setting is present; a partial setup stops the server at start-up.
- **Proposed**: `outbound_messages` keeps account, purpose, Meta message id and status for 90 days, and never the phone number or code; a failed delivery is audited (`messaging.whatsapp_delivery_failed`); Graph API version `v23.0` by default; codes go to the phone number on the account even when it was never verified (no phone-verification flow exists yet).
- **Relationship**: Narrows DEC-0005 (vendor contact unchanged; no conversation content is read).
- **Authority**: Product Owner (request, 2026-12-29); Proposed items by the implementing agent, pending approval
- **Affected Code**: `backend/src/platform/messaging/whatsapp.ts`; `backend/src/modules/messaging/`; `backend/src/app.ts` (raw body); `backend/db/migrations/0023_whatsapp_messages.*`
- **Traceability**: FR-0199; NFR-0086

### DEC-0043: Google Sign-In through Firebase, with Account Linking and a First-Sign-Up Device Check

- **Date**: 2026-12-29
- **Status**: Confirmed (Google sign-in, sign-up and sign-out on the web app using the project's Firebase configuration; the Google button on the auth screens; an unregistered Google account that tries to sign in is told the account is not found in this system unless it signs up; a matching Google account takes priority and is linked to the existing account with all its resources; a first sign-up shows a number to confirm on another device, and people with only one device go straight through). Resolves ODP-0011. **Proposed**: the implementation choices marked below.
- **Context**: Product owner request and answers 1, 2 and 7 of 2026-12-29.
- **Decision**:
  1. The browser signs in with Google through Firebase in a popup, sends the ID token once, and signs Firebase out; only the SiMBBiZ session is kept. The API verifies the token with the Firebase Admin SDK (signature, audience, expiry, revocation) and requires the Google provider, a verified email and a sign-in within the last 5 minutes.
  2. A linked Google account signs in. A Google account whose email matches an existing account is linked to it and signs in. An unknown Google account gets `ACCOUNT_NOT_FOUND` on sign-in; on sign-up the device check starts.
  3. **Device check**: the new device shows a two-digit number, a link and a QR code; on another device signed in with the same Google account the person picks that number from three (one try). "I only have this device" creates the account at once and is logged (`auth.google_signup_second_device_skipped`). Requests expire after 5 minutes.
  4. Sign-out uses the normal session sign-out.
- **Proposed**: when a linked account's email was never verified, its password is removed and every session ends, because whoever set that password may not own the address (the owner can set a new one with "Forgot password?"); accounts awaiting activation, suspended accounts and accounts already linked to another Google account are refused; accounts created with Google have no password until the owner sets one; the Firebase web config moves to `VITE_FIREBASE_*` variables and the server reads the key from `FIREBASE_SERVICE_ACCOUNT_PATH` (development falls back to `backend/firebase-admin/firebaseConfig.json`); the old `backend/firebase-admin/initializeFirebase.js` was replaced by a typed loader; the button follows Google's sign-in branding in light and dark themes.
- **Operations**: every host that serves the web app (localhost, ngrok domains, production) must be an authorized domain in the Firebase console.
- **Authority**: Product Owner (request and answers, 2026-12-29); Proposed items by the implementing agent, pending approval
- **Affected Code**: `backend/src/platform/firebase/google-verifier.ts`; `backend/src/modules/identity/google-auth.controller.ts`, `google.repository.ts`; `backend/db/migrations/0024_google_sign_in.*`; `frontend/src/app/google.ts`; `frontend/src/features/auth/GoogleAuth.tsx`, `GoogleConfirmPage.tsx`, `useGoogleSignInReady.ts`
- **Traceability**: FR-0200, FR-0201; NFR-0086; ODP-0011

### DEC-0044: Light Glassmorphism and Transparent Borders in the Web App

- **Date**: 2026-12-29
- **Status**: Confirmed (light glassmorphism in the style of product pages; borders transparent, with colour telling surfaces apart). **Proposed**: the implementation choices marked below.
- **Context**: Product owner request of 2026-12-29 (frontend UI).
- **Decision**: Fixed chrome (top bar, bottom bar, Studio bar) and floating panels (dialogs, drawers, menus, toasts) are frosted glass: a see-through tint of the theme with blur and extra saturation. Borders keep their width but are transparent; cards are told apart by fill and a soft lift, and outlined controls (fields, secondary buttons, chips) get a fill. Hairline dividers between rows remain. Solid colours return without `backdrop-filter` support or when the person asks for less transparency; transparent borders still draw in Windows high-contrast mode.
- **Proposed**: 70–72% tint for chrome and 78–80% for panels; outlines kept where they carry meaning (toggle tracks, radio checks, dashed upload areas, chart axes, step progress, error and success states). Field boundaries now rely on a fill rather than a 3:1 outline (WCAG 1.4.11); labels stay visible — **Open** for the product owner's acceptance.
- **Authority**: Product Owner (request, 2026-12-29); Proposed items by the implementing agent, pending approval
- **Affected Code**: `frontend/src/styles/glass.css`; `frontend/src/styles/app.css`, `frontend/src/components/components.css` (divider and outline tokens); `frontend/index.html`, `frontend/src/app/theme.ts` (`data-tone`)
- **Traceability**: NFR-0082

### DEC-0045: 95% Display Scale on Tablet and Desktop

- **Date**: 2026-12-29
- **Status**: Confirmed. Supersedes DEC-0032 (90%).
- **Context**: Product owner request of 2026-12-29: "change the 90% display scale to 95%".
- **Decision**: At 768 px and wider the root zoom (`--ui-zoom`) is 0.95. Everything else from DEC-0032 is unchanged, including phones at 100% (still **Proposed**).
- **Authority**: Product Owner (request, 2026-12-29)
- **Affected Code**: `frontend/src/index.css`
- **Traceability**: NFR-0083 (supersedes NFR-0069)

### DEC-0046: Authenticator App Optional for Portal Sign-In (Password First)

- **Date**: 2026-12-29
- **Status**: Confirmed. Supersedes DEC-0040 item 2 and the product owner's answer 5 of the same day, in part.
- **Context**: Product owner request of 2026-12-29: "for simplicity, … allow admins to sign in without using the authenticator app; from the auth screen provide them the option to sign in with email and password. They can then decide to bind to authenticator app in the security tab."
- **Decision**:
  1. A portal account **without** an authenticator app signs in with email and password and gets a session straight away.
  2. An account **with** the app on still needs a 6-digit code (or a recovery code) after the password. Turning the app on is therefore permanent for that person until the Super Admin resets it.
  3. The Security page has a "Your two-step sign-in" card. Setting the app up there needs the **current password**, then a code from the app, then shows 10 recovery codes once.
  4. `ADMIN_MFA_REQUIRED=true` restores the DEC-0040 rule (every account must set up the app at sign-in). The default is `false`.
- **Conflict flagged**: SRS NFR-SEC-003 and SEC-0008 call for multi-factor authentication on admin accounts. This newer product-owner decision takes precedence for the product as built. **Open**: whether production should run with `ADMIN_MFA_REQUIRED=true`.
- **Proposed**: requiring the current password before set-up (so someone at an unattended screen cannot bind their own phone); no self-service removal (the Super Admin's reset stays the only way to remove the app).
- **Authority**: Product Owner (request, 2026-12-29); Proposed items by the implementing agent, pending approval
- **Affected Code**: `backend/src/modules/identity/admin-auth.controller.ts`, `identity.routes.ts`; `backend/src/platform/config/config.ts`; `backend/src/platform/http/openapi.ts`; `backend/.env.example`; `admin/src/auth/SignInPage.tsx`; `admin/src/pages/AuthenticatorCard.tsx`, `SecurityPage.tsx`, `AccountPage.tsx`; `admin/src/components/mfa.tsx`; `admin/src/lib/endpoints.ts`; `backend/test/admin-auth.test.mjs`, `config.test.mjs`
- **Traceability**: NFR-0084 (amended); FR-0192

### DEC-0047: Admin Portal Reachable Through the Local ngrok Tunnel

- **Date**: 2026-12-29
- **Status**: Confirmed (testing only, like DEC-0038). Supersedes "never shared through ngrok" in DEC-0040 item 1.
- **Context**: Product owner request of 2026-12-29: "allow the admin end to accept the ngrok url coming from our local machine so that we don't hardcode a specific ngrok url."
- **Decision**: The portal's dev and preview servers use the same host check and CORS plugin as the web app, moved to `tooling/vite/ngrok-access.ts`: localhost and exactly the tunnels the local ngrok agent reports as live are accepted; other hosts get 403. `ngrok http 5174` needs no URL in any file. API calls stay on the tunnel's origin through the portal's `/api` proxy (the refresh cookie stays SameSite=Strict, and is marked Secure when `TRUST_PROXY=loopback` lets the API see the tunnel's HTTPS) and send `ngrok-skip-browser-warning` on tunnel hosts.
- **Amendment (2026-12-29, Confirmed)**: product owner request to keep the two tunnels apart when `ngrok http 5173` and `ngrok http 5174` run at the same time. Each separately started ngrok runs its own agent API (4040, then 4041, …), so the plugin and the API read every agent on ports 4040–4044 (or the comma-separated `NGROK_API_URL`). Each dev or preview server accepts only the tunnels that forward to its own port: the web app answers only on the 5173 tunnel's URL and the portal only on the 5174 tunnel's URL; the other tunnel's host gets 403. The API allows the origins of both, because it serves both apps. No URL is configured anywhere. (Proposed: the 4040–4044 range.)
- **Risk noted**: a tunnel makes the staff sign-in page reachable from the internet while it runs. With DEC-0046 an account without the authenticator app is protected by its password and the sign-in lockout only.
- **Authority**: Product Owner (request, 2026-12-29)
- **Affected Code**: `tooling/vite/ngrok-access.ts` (moved from `frontend/config/`); `admin/vite.config.ts`, `admin/tsconfig.node.json`, `admin/src/lib/api.ts`; `frontend/vite.config.ts`, `frontend/tsconfig.node.json`; amendment: `backend/src/platform/http/ngrok-origins.ts`, `backend/src/platform/config/config.ts` (`ngrokApiUrls`), `backend/src/app.ts`, tests in `backend/test/ngrok-origins.test.mjs`, `config.test.mjs`
- **Traceability**: NFR-0079 (amended)

### DEC-0048: Admin Portal Uses the SiMBBiZ Wordmark with an "Admin" Tag

- **Date**: 2026-12-29
- **Status**: Confirmed
- **Context**: Product owner request of 2026-12-29: use the same SiMBBiZ logo as the web app, with the same font, and give "Admin" the same pill style as the Studio tag.
- **Decision**: The wordmark (DEC-0036) moves to the shared package (`@simbiz/ui-theme/wordmark`) and is used by both apps. The portal shows it in the sidebar, the sign-in screens and the loading screen, followed by an "ADMIN" tag styled like the web app's Studio tag. The collapsed sidebar keeps a small wordmark and hides the tag. The app icon is no longer used as the portal's logo.
- **Authority**: Product Owner (request, 2026-12-29)
- **Affected Code**: `packages/ui-theme/src/wordmark.tsx`, `packages/ui-theme/package.json`; `frontend/src/components/Wordmark.tsx` (re-export); `admin/src/shell/Shell.tsx`, `admin/src/auth/AuthLayout.tsx`, `admin/src/App.tsx`, `admin/src/styles.css`
- **Traceability**: DEC-0036; FR-0192

### DEC-0049: Google Material Look for the Admin Portal, with Bright, Dark and Match-Device Modes

- **Date**: 2026-12-29
- **Status**: Confirmed (direction); Proposed (font, icon style, colours, motion values, mode names and the "Google's Material colours" wording)
- **Context**: Product owner request of 2026-12-29: the portal should use Google-like elements, icons, badges and UI/UX whatever theme is chosen; the sign-in form should be borderless like the web app's; pop-up boxes and forms looked unprofessional; transitions and animations are "needed highly"; elements in the main areas must be placed so they do not look off; and Appearance should offer Google's dark and bright modes. The request says "lucide-react icons" give an off tone. Neither app uses lucide-react: both already drew Material Symbols (Rounded, DEC-0039). This decision changes the portal to the Outlined style used in Google's consoles.
- **Decision**:
  1. **Look.** The portal follows Material 3 in every theme. The sidebar and top bar sit flat on the page colour; the top bar tints once the page scrolls. Navigation uses Gmail-style pills, with the active item filled in the tonal colour and shown in bold. Buttons are 40 px pills (filled, tonal, text, danger) with hover and press state layers and a ripple. Icon buttons are 40 px circles. Cards have 16 px corners and no border or shadow. Badges are 8 px-corner chips, and segmented controls are outlined pill groups whose active segment shows a check mark. Fields are 48 px filled boxes with 12 px corners and a 2 px focus ring. Tables have plain sentence-case headers. Headings use a regular weight.
  2. **Icons.** The portal uses Material Symbols **Outlined**, filled when the item is selected. The SVG paths come from `@material-symbols/svg-400` (Apache-2.0) and are inlined in the shared package as `@simbiz/ui-theme/icons-outlined`, with the same names as the Rounded set. The web app keeps Rounded (DEC-0039).
  3. **Font.** The portal uses Google Sans (`@fontsource-variable/google-sans`, SIL OFL 1.1) in place of Geist. The web app followed the same day (DEC-0050).
  4. **Sign-in.** The sign-in screens are borderless and centred, with no panel or glow, matching the web app's sign-in.
  5. **Dialogs and notices.** Dialogs have 28 px corners, a raised container colour and a 32% backdrop. They animate both in and out: the content stays rendered while the dialog closes. Notices are snackbars at the bottom left, on the inverse surface.
  6. **Motion.** Material easing (standard, emphasized decelerate and accelerate) at 120, 200, 300 and 450 ms. Animations cover page entry, the drawer and scrim, menus, dialogs, snackbars, chart fade and bar growth, switches and the ripple. All of them are turned off when the device asks for reduced motion; forced-colours mode keeps visible outlines.
  7. **Layout.** Every page shares the same left edge (*superseded for narrow pages by DEC-0056: they are centred*). Narrow pages (Appearance, My account) cap the width of their content, not of the page. Overview queue tiles have a wider minimum width, so labels do not break mid-phrase. On small screens the top bar shows the logo and the avatar only.
  8. **Bright and dark mode.** Appearance has a "Bright and dark mode" card with three choices: Bright (the Clarity Light theme), Dark (Clarity Dark) and Match device. Match device follows the device's light or dark setting and updates live when that setting changes; it is off by default. The colour themes stay available below the card, and picking one turns Match device off. The choice is stored on the device only, as before.
- **Authority**: Product Owner (request, 2026-12-29); the specific values above are the implementer's proposal.
- **Flags**: The Appearance card's subtitle names Google ("Google's Material colours"). Using a third-party brand name in the product UI is Proposed, not approved; it can be reworded on request. Google Sans and the Material Symbols are used under their open licences (OFL 1.1 and Apache-2.0); no Google logo is used.
- **Affected Code**: `packages/ui-theme/src/icons-outlined.tsx`, `packages/ui-theme/package.json`, `packages/ui-theme/README.md`; `admin/package.json`, `admin/index.html`, `admin/src/main.tsx`, `admin/src/styles.css`, `admin/src/lib/ripple.ts`, `admin/src/lib/prefs.ts`, `admin/src/lib/providers.tsx`, `admin/src/components/ui.tsx`, `admin/src/auth/AuthLayout.tsx`, `admin/src/shell/Shell.tsx`, `admin/src/pages/AppearancePage.tsx`, `admin/src/pages/OverviewPage.tsx`; every portal file that imports icons
- **Traceability**: DEC-0039; DEC-0040; DEC-0048; FR-0192; FR-0203; NFR-0087

### DEC-0050: Google Sans in the Web App, Pill Follow Buttons and a Tidier Explore Filter Panel

- **Date**: 2026-12-29
- **Status**: Confirmed
- **Context**: Product owner request of 2026-12-29: the Follow button's edges on the Home store tiles should be fully rounded (an oval); the Explore filter section should have its elements properly placed and spaced; the web app should use Google Sans too, keeping everything else as it is.
- **Decision**:
  1. **Font.** The web app uses Google Sans (`@fontsource-variable/google-sans`, SIL OFL 1.1, weights 400 to 700) in place of Geist. The change is made once, in the shared `--font-sans` token, so both apps use the same font. Sizes, weights and the type scale are unchanged. Geist is no longer a dependency. The wordmark is unchanged: it is drawn as SVG outlines (DEC-0036).
  2. **Follow button.** The Home store tile's Follow, Following and "Your store" buttons are full pills (`--radius-full`) instead of 14 px corners.
  3. **Explore filters.** The Category, Availability and Price groups have the same structure: a label, an 8 px gap, then the control. Groups are 20 px apart, and all of them start on one left edge. Availability and Price are labelled groups (`role="group"` with `aria-labelledby`) instead of fieldsets, because a fieldset's legend sat 2 px off the other labels and ignored the gap. "Reset filters" is a full-width tonal button at the foot of the panel. In the phone sheet it sits directly above "Show results". The filters and the URL state are unchanged.
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: the "Geist type scale" wording in NFR-0061 (the type scale itself is kept)
- **Affected Code**: `packages/ui-theme/themes.css`; `frontend/package.json`, `frontend/src/main.tsx`; `frontend/src/styles/app.css`; `frontend/src/features/discovery/ExplorePage.tsx`
- **Traceability**: DEC-0049; NFR-0061; FR-0161; FR-0202; NFR-0088

---

### DEC-0051: Forgot Password Starts with a Channel Choice; Email Coming Soon; WhatsApp Number Confirmed Before Sending

- **Date**: 2026-12-29
- **Status**: Confirmed (the flow, in the web app and the admin portal). **Proposed**: the implementation choices marked below. **Open**: Meta credentials and an approved authentication template are still not configured (DEC-0042); they were not in `backend/.env` when this was built.
- **Context**: Product owner request of 2026-12-29: when someone taps "Forgot password", a screen should ask whether to receive the code by email or WhatsApp, with each channel's icon inside its button. The email route is not implemented yet, so it should show a "coming soon" page. The WhatsApp button should lead to a screen that slides in and asks the person to confirm that the number entered is their WhatsApp number, or to enter a different one; once confirmed, the code is sent on WhatsApp. This applies to the web app and the admin portal.
- **Decision**:
  1. **Channel choice.** "Reset your password" shows two buttons: Email (envelope icon) and WhatsApp (the WhatsApp logo). WhatsApp is shown as "Not available right now" and cannot be chosen while the API reports the channel off.
  2. *(Superseded by DEC-0057: email reset codes are sent through Brevo, and SMS is a third channel.)* **Email is coming soon.** Choosing Email shows "Email reset is coming soon" with "Use WhatsApp instead" and "Back". The screens never send an email reset code, even where the API could (`EMAIL_DELIVERY=log` in development). Emailed activation codes (DEC-0041) are unchanged.
  3. **WhatsApp.** The person enters their WhatsApp number with the country code. The next screen slides in: "Is this your WhatsApp number?", the number, "Yes, send the code" and "Use a different number" (which returns to the number field, cleared). Only after "Yes" is the code requested. The code and new-password steps are unchanged.
  4. **Privacy unchanged.** The reply is the same whether or not an account uses the number.
- **Proposed** (implementation choices):
  - A WhatsApp reset takes a phone number only: an email address is refused with 400 `VALIDATION_ERROR`. This makes sure the code goes to the number the person confirmed.
  - The number is matched against the digits of the stored phone number, so spacing and punctuation do not matter. When more than one account has the same digits, nothing is sent. Code verification matches a phone number the same way.
  - Migration 0025 adds an index on those digits.
  - The WhatsApp logo is a third-party trademark. It is drawn from Simple Icons path data (CC0-1.0), in WhatsApp green or one neutral colour, only to name the channel (`@simbiz/ui-theme/brand-icons`).
  - The wording "Email reset is coming soon", "Is this your WhatsApp number?" and "Code requested for …".
  - The slide is 300 ms, from the right going forward and from the left going back; it is off when the device asks for reduced motion.
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: the email/WhatsApp segmented switch on the forgot-password screens (FR-0198, DEC-0041)
- **Affected Code**: `frontend/src/features/auth/RecoveryPages.tsx`; `admin/src/auth/RecoveryPages.tsx`; `frontend/src/styles/app.css`; `admin/src/styles.css`; `packages/ui-theme/src/brand-icons.tsx`, `icons.tsx`, `icons-outlined.tsx`; `backend/src/modules/identity/recovery.controller.ts`, `identity.repository.ts`; `backend/db/migrations/0025_phone_digits_lookup.*.sql`; tests in `backend/test/messaging.test.mjs`, `admin-auth.test.mjs`
- **Traceability**: DEC-0041; DEC-0042; FR-0198; FR-0199; FR-0204; NFR-0085

---

### DEC-0052: WhatsApp Codes by Reply: the Person Messages SiMBBiZ First

- **Date**: 2026-12-29
- **Status**: Confirmed (codes are sent as a plain WhatsApp reply after the person writes to the business number; no message template is needed). **Proposed**: the implementation choices marked below. **Open**: whether to return to templates once the business is verified (the template path is kept, switched off).
- **Context**: Product owner, 2026-12-29: the SiMBBiZ WhatsApp business account has no approved message templates, so a "default message" should start the conversation, after which the OTP can be sent to the user's WhatsApp. WhatsApp's rule is that a business can send a free-form message only within 24 hours of the person's last message to it; anything else needs an approved template. So the first message has to come from the person. This changes DEC-0042, which sent codes as authentication templates.
- **Decision**:
  1. After the person confirms their WhatsApp number (DEC-0051), the screen shows "Message us on WhatsApp" with an **Open WhatsApp** button. It opens a chat with the SiMBBiZ business number, with a ready-made message ("Hello SiMBBiZ, please send me a code to reset my password.").
  2. When that message reaches the webhook, the sender's number is matched to the newest waiting request for that number. The code is then sent as a plain text reply to the account whose stored phone has the same digits. A message that WhatsApp delivers from a number proves the person controls it.
  3. The screen checks every few seconds, and as soon as the person returns to the tab. When the reply has gone out, it moves on to "Enter the code". The rest of the flow is unchanged.
  4. The browser never learns whether an account exists: every answered request looks the same. A number with no active account is told so on WhatsApp only, which is the number owner's own chat.
  5. Template sending (DEC-0042) stays available behind `WHATSAPP_CODE_DELIVERY=template`. The default is `reply`.
- **Proposed** (implementation choices):
  - A request lasts 15 minutes, and a new one replaces the waiting one for the same number.
  - The browser watches with a one-time token. Only a keyed digest of the number is stored, never the number, the code or the message text. Rows are deleted after 7 days (migration 0026).
  - A repeated webhook delivery of the same message is ignored.
  - A message from a number with no waiting request gets one short help reply, at most every 10 minutes.
  - The wording of the ready-made message, the code reply, the "no account" reply and the help reply.
  - The business number comes from `WHATSAPP_BUSINESS_NUMBER`, or is read from Meta (`display_phone_number`) when that is not set. Without it, WhatsApp is not offered (503).
  - The screen checks every 3 s, plus when the tab becomes visible again.
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: in DEC-0042, "codes are sent as Meta authentication template messages … nothing else" and "inbound customer messages are counted but not stored or answered" (now: answered only as part of code requests, never stored)
- **Affected Code**: `backend/src/platform/messaging/whatsapp.ts`; `backend/src/platform/config/config.ts`; `backend/src/modules/messaging/` (`index.ts`, `webhook.controller.ts`, `whatsapp-codes.ts`); `backend/src/modules/identity/` (`whatsapp-requests.controller.ts`, `whatsapp-requests.repository.ts`, `recovery.controller.ts`, `one-time-codes.ts`, `identity.routes.ts`, `index.ts`); `backend/src/api/v1/router.ts`; `backend/db/migrations/0026_whatsapp_code_requests.*.sql`; `frontend/src/features/auth/RecoveryPages.tsx`; `admin/src/auth/RecoveryPages.tsx`, `admin/src/lib/api.ts`, `admin/src/lib/endpoints.ts`; both apps' styles; tests in `backend/test/messaging.test.mjs`
- **Traceability**: DEC-0005; DEC-0042; DEC-0051; FR-0198; FR-0199; FR-0204; FR-0205; NFR-0085; NFR-0086

---

### DEC-0053: Phone Numbers Entered as Country Code + Number

- **Date**: 2026-12-29
- **Status**: Confirmed (a country-code picker, e.g. +237, beside the number field, so people type only their own number; on account creation and forgot password, in the web app and the admin portal). **Proposed**: the implementation choices marked below. **Open**: whether the other phone fields should use the same picker (vendor onboarding WhatsApp, store contact phone, the "Email or phone" sign-in field), and whether the API should also require strict international format.
- **Context**: Product owner, 2026-12-29: "enforce the country code dropdown e.g +237, so that the user selects that and just enters the number (both during account creation and on forget password for the admin and frontend), to save them the stress." Until now people typed the whole number with its code in one free-text field.
- **Decision**:
  1. The phone field has a country-code picker and a number field. Cameroon (+237) is chosen by default (CON-0014) and listed first; every other country follows by name.
  2. People type only their own number. The app sends one international number (e.g. `+237671234567`), which is what the API stores and matches (DEC-0051).
  3. Applies to: web sign-up (Phone (WhatsApp), still optional), forgot password → WhatsApp number (web app and admin portal), and the admin portal's Register staff (Phone, optional), which is how staff accounts are created.
- **Proposed** (implementation choices):
  - Country codes, allowed number lengths, the leading trunk digit people type at home (the "0" in 0803…, dropped automatically) and the sample number in the placeholder come from a table generated from libphonenumber-js metadata (MIT; Google libphonenumber, Apache-2.0), kept in `@simbiz/ui-theme/phone`. There is no new runtime dependency.
  - A number whose length does not fit the chosen country is stopped before sending, with "Check the number: numbers in Cameroon (+237) have 8 or 9 digits after the code."
  - A number typed or pasted with its own code (`+44 …`, `00237 …`, or filled in by the browser) switches the picker to that country.
  - The confirm screen shows the number grouped like the country's sample, e.g. `+237 6 71 23 45 67`.
  - Country names come from the browser in its language. The picker is the system's own list (a native select), so it is searchable by typing on desktop and scrollable on phones.
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: none (refines DEC-0051's "enters their WhatsApp number with the country code")
- **Affected Code**: `packages/ui-theme/src/phone.ts` (export `@simbiz/ui-theme/phone`); `frontend/src/components/FormControls.tsx` (`PhoneInput`), `frontend/src/components/components.css`, `frontend/src/styles/glass.css`, `frontend/src/features/auth/AuthPages.tsx`, `frontend/src/features/auth/RecoveryPages.tsx`; `admin/src/components/ui.tsx` (`PhoneField`), `admin/src/styles.css`, `admin/src/pages/StaffPage.tsx`, `admin/src/auth/RecoveryPages.tsx`
- **Traceability**: CON-0014; DEC-0051; DEC-0052; FR-0204; FR-0206

---

### DEC-0054: Deleting Accounts and Stores from the Admin Portal, Several at a Time

- **Date**: 2026-12-29
- **Status**: Confirmed (admins and the Super Admin can delete accounts from the portal; on the Accounts and Stores lists a long press on a row shows a "select all" checkbox and a checkbox on each row, so several items can be ticked and deleted at once). **Proposed**: the implementation choices marked below. **Open**: whether admins (not only the Super Admin) should also delete stores (today only `admin.stores_manage`, held by the Super Admin, reaches the store list, DEC-0034); whether deleted accounts should ever be erased for good (hard delete) after a retention period.
- **Context**: Product owner, 2026-12-29: "give the admin/super admin the possibility to remove/delete accounts from their portal. To make things faster, when they long press on an account/store, it should show the select all check box and the individual boxes to check and delete the items." The same message asked to remove the never-activated staff account "ADMIN #1" in the development database completely; that was a one-off data fix (the row was erased), not a portal feature.
- **Decision**:
  1. **Selecting.** On Accounts and Stores, pressing and holding a row (touch or mouse, half a second) turns on selection with that row ticked. A checkbox column appears, with "select all on this page" in the header. A tap then ticks or unticks a row instead of opening it. A **Select** button in the toolbar does the same for keyboard and mouse users. Cancel or Escape leaves selection.
  2. **Deleting.** A bar shows "N selected" with **Delete**. The confirm dialog lists the items and asks for a reason, which is kept in the audit log (for stores, it is also sent to the owner).
  3. **Accounts** (`users.manage`: Admin and Super Admin). Nobody can delete their own account or a Super Admin. Other admins can be deleted only with `staff.manage` (the Super Admin). Their checkboxes are disabled, and the server checks again.
  4. **Stores** (`admin.stores_manage`: Super Admin).
  5. Items that cannot be deleted are listed back with the reason; the rest are deleted.
- **Proposed** (implementation choices):
  - Deletion is a soft delete (DEC-0014). A deleted account cannot sign in, its tokens stop working, and its email and phone are free for a new account. Its posts, comments, likes, saves, follows and reviews leave the platform. A vendor's profile, stores, products and store posts go with it. The rows stay for the audit trail.
  - Store deletion works like an owner deleting their own store (DEC-0034): the store and its products leave every public surface. A store with live sub-stores is skipped unless its sub-stores are in the same request (they are removed first). The owner gets a `store.deleted` notification with the reason.
  - Endpoints: `POST /api/v1/admin/users/delete` and `POST /api/v1/admin/stores/delete`, body `{ ids (1–100), reason (5–500 characters) }`, answer `{ deleted, skipped: [{ id, reason }], products_removed }`. Rate limited to 30 a minute. Audited as `user.deleted_by_admin` and `store.deleted` (`by: 'admin'`).
  - Selection covers the rows on the current page (*superseded by DEC-0060: **Select all** now reaches every page*); changing page or filter drops choices that are no longer shown. Long press is 500 ms, cancelled by a 10 px move (a scroll).
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: in DEC-0034, "close down (not delete) a store" as the only admin action on a store: closing still never deletes, and deleting is now a separate action
- **Affected Code**: `backend/src/platform/http/bulk.ts`; `backend/src/modules/administration/` (`administration.controller.ts`, `administration.repository.ts`, `administration.routes.ts`); `backend/src/modules/vendor/` (`vendor.controller.ts`, `vendor.routes.ts`); `backend/src/platform/http/openapi.ts`; `admin/src/components/use-row-selection.ts`, `admin/src/components/BulkDelete.tsx`, `admin/src/pages/UsersPage.tsx`, `admin/src/pages/StoresPage.tsx`, `admin/src/lib/endpoints.ts`, `admin/src/styles.css`; tests in `backend/test/administration.test.mjs`, `backend/test/vendor.test.mjs`
- **Traceability**: DEC-0014; DEC-0034; DEC-0040; FR-0207

### DEC-0055: Bulk Delete on Every Portal List with Removable Items; Short Pages; Pinned Category Editor

- **Date**: 2026-12-29
- **Status**: Confirmed (bulk delete with long press on the other portal lists that hold removable items; short pages instead of long scrolling; the category edit/manage panel stays in place while scrolling; inactive categories removed and the default categories present; moving from mock data to real data step by step). **Proposed**: the implementation choices marked below, including which lists count as deletable. **Open**: when and how the remaining demo data (the DEC-0033 demo catalogue and its demo vendors) leaves the development database — it is removed only when the product owner asks.
- **Context**: Product owner, 2026-12-29: "do so for all the other tabs that have data/ items that can be deleted. From here on out, we would start removing mock data and transition to real data as we proceed. Secondly, in the categories section, remove all the inactive categories and at once place in the default categories inside the categories table if not yet implemented. The edit and manage section for categories should be fixed so that scrolling doesn't move it. Also enforce proper pagination so that users don't get to scroll for long."
- **Decision**:
  1. **Bulk delete** (same long press, **Select**, select-all, reason and skipped list as DEC-0054) now also on **Staff**, **Media review** and **Categories**.
  2. **Short pages.** Every portal list shows 10 rows per page by default, with a **Per page** choice (10, 25, 50) next to the page buttons.
  3. **Pinned category editor.** On Categories, the edit/manage panel stays where it is while the tree beside it scrolls; on narrow screens the two stack and scroll normally.
  4. **Category data (development database, one-off fix).** The 474 inactive categories (all leftovers from automated test runs; every product and store that used them was already deleted) were erased. The 46 default categories from migration 0011 were already present and active, so nothing had to be added.
- **Proposed** (implementation choices):
  - **Not deletable**: Reports (*superseded by DEC-0061: reports can now be deleted, as a soft delete*), Audit log and Security events. They are the moderation and security history (DEC-0014, DEC-0018, DEC-0040). Reports are closed by resolving or dismissing them, not deleted.
  - **Staff**: uses the account delete of DEC-0054 (`POST /admin/users/delete`), so the same rules apply: never yourself or a Super Admin.
  - **Media review** (`media.moderate`): `POST /api/v1/admin/media/delete` soft-deletes the files like an owner deletion, and removes them from Cloudinary on a best-effort basis. The list is now paged (`limit`, `offset`) and returns `total`.
  - **Categories** (`admin.catalogue_manage`): `POST /api/v1/admin/categories/delete` erases categories for good, since the table has no soft delete. A category still used by live products or stores is skipped ("Move them to another category first"). A parent is skipped unless all its subcategories go with it; ticking a parent ticks its subcategories. The tree pages by top-level category.
  - The per-page choice is remembered in the browser for all lists.
  - Both new endpoints take `{ ids (1–100), reason (5–500) }`, answer `{ deleted, skipped: [{ id, reason }] }`, are rate limited to 30 a minute, and are audited (`media.deleted` with `by: 'admin'`; `admin.category_deleted`).
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: none (extends DEC-0054; the "Load more" button on Media review is replaced by pages)
- **Affected Code**: `backend/src/modules/media/` (`media.controller.ts`, `media.repository.ts`, `media.routes.ts`); `backend/src/modules/catalogue/` (`catalogue.controller.ts`, `catalogue.repository.ts`, `catalogue.routes.ts`); `backend/src/platform/http/openapi.ts`; `admin/src/components/use-page-size.ts`, `use-row-selection.ts`, `ui.tsx` (`Pager`); `admin/src/pages/StaffPage.tsx`, `MediaPage.tsx`, `CataloguePage.tsx`, and the other list pages (page size); `admin/src/lib/endpoints.ts`, `admin/src/lib/catalogue.ts`; `admin/src/styles.css`; tests in `backend/test/media.test.mjs`, `backend/test/catalogue.test.mjs`
- **Traceability**: DEC-0013; DEC-0014; DEC-0033; DEC-0040; DEC-0054; FR-0208

### DEC-0056: Platform Pages Centred in the Main Area

- **Date**: 2026-12-29
- **Status**: Confirmed
- **Context**: Product owner, 2026-12-29: "the tabs inside the platform section are displayed to the left on the main area. Centrally display them as the rest of the tabs before them."
- **Decision**: The Platform pages of the admin portal (Settings, Ambassadors, Appearance, My account) keep their narrower content width (880 px at most) but sit in the centre of the main area, like the pages above them in the menu. On screens narrower than that, nothing changes.
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: DEC-0049 item 7, "Every page shares the same left edge" for narrow pages. The rest of DEC-0049 stands.
- **Affected Code**: `admin/src/styles.css` (`.page--narrow`)
- **Traceability**: DEC-0049; FR-0203; FR-0209

### DEC-0057: Account Emails and SMS through Brevo; Email Verification by Link and Number Match; Welcome Email

- **Date**: 2026-12-29
- **Status**: Confirmed (Brevo for email and SMS; reset codes by email and SMS on the forgot-password screens of the web app and the admin portal; the welcome email when an account is first created; email styled in the Google Clarity look, bright by day and dark by night, with the SiMBBiZ wordmark, for both apps; accounts made with email and password confirm their email through a link that opens the same number-match screen as the Google check, after which the sign-up screen continues to the platform by itself; shared components rather than copies). **Proposed**: the implementation choices marked below. **Open**: SMS credits and sender registration; a domain sender; a public address for the email logo in production (see below).
- **Context**: Product owner, 2026-12-29: "Now that we have our brevo API key set, configure the email endpoint and implement the sms endpoint as well (since brevo supports both in our current API key) for the forget password otp, reset account password (email and sms) and the welcome email (first time upon account creation). … for the email template that would be sent, customize and style it with the google clarity for bright and dark mode, that would be sent based on the system (day time use bright and night time use dark mode) with the SiMBBiZ logo styled as it is on the platform. this should be enforced both for the admin and the frontend. To verify non-google accounts (email and password), when the account is created, a verify account link should be sent to that email, such that when the link is clicked, it displays the same screen that allows you to select the number displayed on the auth screen where the account is being created. when the account is verified, it should then route you automatically to the platform. reuse the components perfectly well to avoid boilerplates too much."
- **Decision**:
  1. **Brevo delivers account email and SMS.** Transactional email (`POST /v3/smtp/email`) and transactional SMS (`POST /v3/transactionalSMS/send`) use the `BREVO_API_KEY` in `backend/.env`. The key never leaves the API.
  2. **Forgot password: email, SMS and WhatsApp.** On the web app and the admin portal, "Reset your password" offers Email, SMS and WhatsApp. Email sends the 8-digit code by email. SMS asks for the number (country-code picker, DEC-0053), confirms it on the slide-in screen, then sends the code by text message. A channel the API reports off is shown as "Not available right now". The reply never reveals whether an account exists.
  3. **Email look.** Every account email uses the Google Clarity colours of the platform (bright: page #f0f4f9, card #ffffff, primary #0b57d0; dark: page #131314, card #1e1f20, primary #a8c7fa), Google Sans, a rounded card and pill button (*card and borders superseded by DEC-0058: no frame, everything centred*), and the SiMBBiZ wordmark as drawn on the platform. The tone follows the reader's local time: bright by day, dark by night. Both apps send the same templates.
  4. **Email verification for email-and-password sign-ups.** After "Create account", the screen shows a number and says a link was sent. The link opens `/auth/verify-email`, which shows three numbers; picking the one on the sign-up screen confirms the email. The sign-up screen notices it, signs the person in and opens the platform without a click. A wrong pick cancels the check. Google sign-ups keep their own device check (DEC-0043).
  5. **Welcome email**, sent once per account, the first time it is ready: after email verification; at once for a Google sign-up; after activation for staff and ambassadors (staff get a portal version).
- **Proposed** (implementation choices):
  - **Day and night.** Bright from 06:00 to 17:59 in the reader's time zone, dark otherwise. Both apps send the device time zone in an `X-Time-Zone` header; without it the API uses `DEFAULT_TIME_ZONE` (default Africa/Douala). The email does not switch later with the reader's mail app, because many mail apps ignore that.
  - **Logo.** Two PNG versions of the wordmark (dark ink for bright, light ink for dark), 418 × 84 px with a transparent background, served by the API at `/api/v1/brand/email/wordmark-{light,dark}.png`. The alt text "SiMBBiZ" shows where images are blocked.
  - **Links in emails** go to `WEB_APP_URL` / `ADMIN_APP_URL` when set; otherwise to the address the request came from, only if the API trusts it (its CORS list, localhost outside production, or the live ngrok tunnel); otherwise to localhost. A request from an untrusted origin never chooses the link.
  - **Verification values.** The link and the number screen are valid for 30 minutes; one pick only; "Send again" after 60 seconds (a new link; the old one stops working). Signing in before confirming starts a new check (the sign-in is recorded as blocked, `email_unverified`). Only accounts created after this change need it (`auth_credentials.email_verification_required`), so existing accounts are not locked out. `EMAIL_VERIFICATION=off` turns it off; it is on by default whenever email delivery is on. The number is never in the email, so the email alone cannot confirm the account. Tokens are stored as SHA-256 hashes. Audited as `auth.email_verified` and `auth.email_verification_denied`.
  - **"Your password was changed"** notice by email (and SMS when SMS is on and the account has a phone) after a reset or a change in the web app or the portal. Best effort: a failed notice never undoes the change.
  - **Addresses never sent to Brevo**: reserved test domains (`.test`, `.example`, `.invalid`, `.localhost`, `example.com/.net/.org`). They are logged instead.
  - **Sender.** `EMAIL_FROM_ADDRESS` / `EMAIL_FROM_NAME` when set; otherwise the first active sender of the Brevo account.
  - **Delivery switches.** `EMAIL_DELIVERY` (`brevo`, `log`, `disabled`) defaults to `brevo` when the key is set (`log` in tests). `SMS_DELIVERY` defaults to `disabled`, because the Brevo account has no SMS credits; `SMS_SENDER` (default "SiMBBiZ") is the sender name. Production refuses `SMS_DELIVERY=log`.
  - Text messages stay under 160 characters. Every email has a plain-text part. Brevo tags: `email-verification`, `welcome`, `welcome-staff`, `password-reset`, `account-activation`, `password-changed`.
  - The wording of the emails, SMS and screens.
- **Open**:
  - **SMS credits.** The Brevo account (free plan, 300 email credits a day) has no SMS credits. SMS is built and tested but off until credits are bought and `SMS_DELIVERY=brevo` is set. Some countries, Cameroon included, may require a registered sender name.
  - **Domain sender.** Mail is sent from the verified Gmail sender of the Brevo account. A sender on a SiMBBiZ domain with SPF, DKIM and DMARC would land in inboxes more reliably.
  - **Logo address in production.** Mail apps load the logo from the internet, so it shows only when the API is reachable at a public address (`EMAIL_ASSET_BASE_URL`, or the ngrok tunnel in development).
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: DEC-0051 item 2 ("Email is coming soon"); the email reset is now live. The rest of DEC-0051 stands.
- **Affected Code**: `backend/src/platform/messaging/` (`brevo.ts`, `email.ts`, `email-layout.ts`, `sms.ts`); `backend/src/platform/http/` (`delivery-context.ts`, `brand-assets.ts`, `cors.ts`, `openapi.ts`); `backend/assets/email/`; `backend/src/platform/config/config.ts`; `backend/src/modules/identity/` (`account-messages.ts`, `email-verification.controller.ts`, `email-verification.repository.ts`, `number-match.ts`, `identity.controller.ts`, `recovery.controller.ts`, `one-time-codes.ts`, `google-auth.controller.ts`, `admin-auth.controller.ts`, `staff.controller.ts`, `identity.routes.ts`, `index.ts`); `backend/db/migrations/0027_email_verification_sms.*.sql`; `backend/.env.example`; `frontend/src/app/api.ts`, `email-verification.ts`, `auth.tsx`, `App.tsx`; `frontend/src/features/auth/` (`NumberMatch.tsx`, `number-match.ts`, `EmailVerification.tsx`, `AuthPages.tsx`, `GoogleAuth.tsx`, `GoogleConfirmPage.tsx`, `RecoveryPages.tsx`); `admin/src/lib/api.ts`, `endpoints.ts`; `admin/src/auth/RecoveryPages.tsx`; styles in both apps; tests in `backend/test/account-messaging.test.mjs`, `admin-auth.test.mjs`, `identity.test.mjs`
- **Traceability**: DEC-0041; DEC-0043; DEC-0051; DEC-0053; FR-0198; FR-0201; FR-0210; FR-0211; FR-0212; FR-0213; DEC-0058

### DEC-0058: Email Layout without a Frame, Centred like the Auth Screens

- **Date**: 2026-12-29
- **Status**: Confirmed (no card frame and no borders; the logo centred horizontally; full width; Google Sans with varied sizes; the button centred; simple and clean like the web app's auth screens; one layout for every email the system sends; then, the same day, every text size reduced by 5% and a smaller code area so the content does not look extra large). **Proposed**: the sizes and spacing below.
- **Context**: Product owner, 2026-12-29, on the first DEC-0057 emails: "The email template is bad. It is compressed and form borders which are not appreciated is present. … centrally display the logo on the horizontal axis. Display the with fully 100% and use the same google sans for the font with varied sizing where appropriate. remove the frame and the form border and keep it simple and clean just as the auth screens for the frontend/ mobile app. centralize the button as well. redesign this email screen that would be used as the template for all the other email calls within the system."
- **Decision**: Every account email (verification link, reset and activation codes, welcome, password changed) uses one layout. The page colour fills the whole email (white by day, #131314 by night). There is no card, frame or border. The SiMBBiZ wordmark is centred at the top. The heading, text, button, code and small print are centred below it, on the page colour, as on the auth screens.
- **Proposed** (values):
  - The content column spans the full width up to 600 px (it was a 560 px card with 36 px inner padding), with 24 px side margins (20 px on phones).
  - Sizes (reduced by 5% at the product owner's request, same day): wordmark 160 × 32 px; heading 28.5 px bold (22.8 px on phones); first paragraph 16.2 px as a lead; other text 14.3 px; button 15.2 px; small print 12.4 px; footer and link note 11.4 px.
  - Pill button 45 px tall, at least 190 px wide, with the plain link below it.
  - The code sits on a soft Clarity surface fill (#f0f4f9 / #1e1f20), with no border. At the product owner's request the code area was made smaller: at most 320 px wide (it was 420 px), less padding, and 26 px digits (it was 36 px).
  - Google Sans is loaded from Google Fonts where the mail app allows web fonts (Apple Mail, iOS Mail and others). Elsewhere, such as Gmail and Outlook, the system sans-serif (Roboto, Segoe UI, Helvetica, Arial) is used. Mail apps that load it make a request to Google Fonts.
- **Authority**: Product Owner (requests, 2026-12-29: the redesign, then "reduce the font sizing of the overall email template by 5% and reduce the activation code area sizing as well so that the contents don't seem to be extra large")
- **Supersedes**: the "rounded card" of DEC-0057 item 3. The Clarity colours, the day and night tones and the wordmark stand.
- **Affected Code**: `backend/src/platform/messaging/email-layout.ts`; `backend/test/account-messaging.test.mjs`
- **Traceability**: DEC-0057; FR-0212

### DEC-0059: Link Previews for Shared Product and Store Links

- **Date**: 2026-12-29
- **Status**: Confirmed (a shared product or store link, for example on WhatsApp, shows an image that identifies the item: the product image or the store cover). **Proposed**: the implementation choices below. **Open**: how the production web host adds the tags (no production host is chosen yet).
- **Context**: Product owner, 2026-12-29: "when we click the share button for the product / store, and we share via whatsapp for example, it should display an image recognizing the link from the platform for that particular item (store/product). it could be the store cover image or the product image, so as to give the link some level of identification as professionalism."
- **Decision**: Links to `/product/{slug}` and `/store/{slug}` carry Open Graph and Twitter-card tags, so WhatsApp and other apps show a preview card with the item's image, its name and a short description.
  - A product shows its main image. Without one, it shows the store cover, then the store logo.
  - A store shows its cover, then its logo.
  - When there is no image, or the item is not public, the card is the SiMBBiZ brand card.
- **Proposed** (implementation choices):
  - **Data.** The API's public `GET /api/v1/link-preview?path=` returns `{ kind, path, title, description, image }`. It applies the same visibility rules as the public pages (published products; active, published stores of active vendors; sub-stores behind `feature.substores`) and answers 404 otherwise. It is rate limited (240 a minute), cached for 5 minutes, and not counted as a product view.
  - **Wording.** Product: name, and "price · Out of stock (when so) · store — description". Store: name, and "N products · city, country — description" (or "Browse {store} on SiMBBiZ and contact the store directly."). Descriptions are capped at about 180 characters.
  - **Images.** Cloudinary images are cut to 1200 × 630 (logos to 600 × 600), as JPEG with automatic quality and a white background behind transparency. The 1200 × 630 size follows the media spec (`03-interfaces/media-content.md` §4.1, og:image). The format does not: the spec says WebP 85, but WhatsApp does not show WebP previews reliably, so JPEG is used (a measured product card was 42 KB, under WhatsApp's limit of about 300 KB). Images on other hosts (for example the demo catalogue's) are passed on unchanged.
  - **Brand card.** `frontend/public/brand/share-card.png`, 1200 × 630, 143 KB: the white wordmark on the Midnight background with a soft purple glow, "Local stores, one place" and "Browse products · Follow stores · Contact vendors on WhatsApp".
  - **Where the tags are added.** Link-preview apps read the HTML and do not run the app, so the web server adds the tags (`tooling/vite/link-preview.ts`, in the dev server and `vite preview`). Absolute links use `SIMBIZ_PUBLIC_WEB_URL` when set, otherwise the address the request came to. Other pages keep the default title and description.
  - The share buttons are unchanged: they already share `/product/{slug}` and `/store/{slug}`.
- **Open**:
  - **Production host.** The production host that serves the built app must add the same tags, from the same endpoint. No production host is chosen yet.
  - **Localhost links.** A link to `localhost` cannot be previewed, because WhatsApp cannot reach it. Sharing works through the ngrok tunnel or a public address.
- **Authority**: Product Owner (request, 2026-12-29)
- **Supersedes**: none. The output format differs from the og:image WebP row of `media-content.md` §4.1, as noted above.
- **Affected Code**: `backend/src/modules/discovery/link-preview.ts`, `discovery.controller.ts`, `discovery.repository.ts`, `discovery.routes.ts`; `backend/src/platform/http/openapi.ts`; `tooling/vite/link-preview.ts`; `frontend/vite.config.ts`; `frontend/public/brand/share-card.png`; tests in `backend/test/discovery.test.mjs`
- **Traceability**: SRS FR-STORE-005; SRS §"Public storefronts and shareable product/store URLs"; DEC-0016; DEC-0036; FR-0214

### DEC-0060: Select All Matching Items across Pages in Portal Bulk Delete

- **Date**: 2026-12-30
- **Status**: Confirmed (in portal bulk delete, a page select that ticks the rows on the current page, for example "Select page (10)", and a **Select all** button that selects every item in the list across all pages, so deleting after Select all clears the whole list; on every bulk-delete list, including Media review). **Proposed**: the implementation choices below.
- **Context**: Product owner, 2026-12-30: "the select all should select all products as in all product and not just for that pagination. so include select all 10, and the select all button, so that deleting from select all clears the entire list. add this feature as well to the media review section. this would make querying faster"
- **Decision**: In selection mode, the bar shows **Select page (N)** (or **Clear page**) and, when the list has more items than the page shows, **Select all {total}**. Select all selects every item that matches the list's current search and filters, on every page. **Delete** then deletes all of them in one request. This applies to Accounts, Staff, Stores, Media review and Categories.
- **Proposed** (implementation choices):
  - **What "all" means.** All items that match the filters on screen: Accounts (search, status, role), Staff (search, role, status; staff accounts only), Stores (status, visibility, search), Media review (status tab). Categories has no filter, so all means every category.
  - **Request.** The delete endpoints also take `{ all: true, filters, expected, reason }` instead of `{ ids, reason }`. `expected` is the count the screen showed. The server finds the items through the list's own query, so the filters mean exactly what they mean on screen. Each item goes through the same checks as before, and items that cannot be deleted are listed back. The dialog then groups them by reason with a count.
  - **Guard against change.** If more items match when the request arrives than the screen showed, nothing is deleted and the answer is `409 SELECTION_CHANGED` ("N items match now, not M. Nothing was deleted. Reload the list and try again.").
  - **Cap.** At most 5,000 items in one select-all delete (`400 TOO_MANY`). The ids form stays at 1–100.
  - **Selection behaviour.** Select all is dropped when the search or a filter changes, and by **Clear selection**. Unticking one row drops back to a page selection without that row. The page checkbox in the table header ticks the page only. The confirm dialog says "all N …" instead of listing names.
  - **Media files.** Removal from Cloudinary for deleted media now runs after the answer, 4 files at a time, best effort, so a large delete does not keep the portal waiting.
- **Authority**: Product Owner (request, 2026-12-30)
- **Supersedes**: in DEC-0054, "Selection covers the rows on the current page" (Proposed). A page selection still covers the current page; Select all now reaches every page.
- **Affected Code**: `backend/src/platform/http/bulk.ts`; `backend/src/modules/administration/administration.controller.ts`, `administration.repository.ts`; `backend/src/modules/vendor/vendor.controller.ts`; `backend/src/modules/media/media.controller.ts`; `backend/src/modules/catalogue/catalogue.controller.ts`; `backend/src/platform/http/openapi.ts`; `admin/src/components/use-row-selection.ts`, `BulkDelete.tsx`; `admin/src/lib/endpoints.ts`, `catalogue.ts`; `admin/src/pages/UsersPage.tsx`, `StaffPage.tsx`, `StoresPage.tsx`, `MediaPage.tsx`, `CataloguePage.tsx`; tests in `backend/test/administration.test.mjs`, `vendor.test.mjs`, `media.test.mjs`, `catalogue.test.mjs`
- **Traceability**: DEC-0054; DEC-0055; FR-0215

### DEC-0061: Reports Can Be Deleted from the Portal, Several at a Time or All

- **Date**: 2026-12-30
- **Status**: Confirmed (the Reports list gets the same selection and delete as the other portal lists, including **Select page** and **Select all** across pages, DEC-0060). **Proposed**: the implementation choices below.
- **Context**: Product owner, 2026-12-30, after DEC-0060: "add this feature to the reports section as well. proceed"
- **Decision**: On Reports, pressing and holding a report (or **Select**) turns on selection. The bar offers **Select page (N)** and **Select all {total}**, and **Delete** asks for a reason. Select all covers every report that matches the status tab and the content type, on all pages.
- **Proposed** (implementation choices):
  - **Soft delete.** Reports are moderation history (DEC-0014, DEC-0018: soft deletion where moderation needs history). A deleted report leaves the list, the status counts, the "N reports on this" count and the Reports queue badge. Its row stays with who deleted it, when and why (`deleted_at`, `deleted_by`, `delete_reason`; migration 0028). It can no longer be reviewed, resolved or dismissed.
  - **Content unchanged.** Deleting a report does not hide or remove the reported content. The dialog says so: to act on the content, decide on the report instead.
  - **Open cases.** A moderation case still open for the report (for example "in review") is closed, with "Report deleted: {reason}" added to its notes.
  - **Who.** `moderation.review`, the permission that handles reports. In the portal this is the Admin and the Super Admin today, because only they have portal access (DEC-0040).
  - **Endpoint.** `POST /api/v1/admin/reports/delete`, with `{ ids (1–100), reason }` or `{ all: true, filters: { status, target_type }, expected, reason }`, and the DEC-0060 guards (409 `SELECTION_CHANGED`, 5,000 cap). Audited as `report.deleted` with the reason. 30 a minute.
  - **Counts that keep deleted reports.** "Reports filed" on an account counts reports that were filed, so deleted reports still count there. (*The reports trend in Analytics no longer counts them: superseded by DEC-0062.*)
- **Authority**: Product Owner (request, 2026-12-30)
- **Supersedes**: in DEC-0055, Reports in the "Not deletable" list (Proposed). The Audit log and Security events stay not deletable.
- **Affected Code**: `backend/db/migrations/0028_reports_soft_delete.*.sql`; `backend/src/modules/administration/administration.controller.ts`, `administration.repository.ts`, `administration.routes.ts`; `backend/src/modules/analytics/analytics.repository.ts`; `backend/src/platform/http/openapi.ts`; `admin/src/pages/ReportsPage.tsx`; `admin/src/lib/endpoints.ts`; `admin/src/styles.css`; tests in `backend/test/administration.test.mjs`
- **Traceability**: DEC-0014; DEC-0018; DEC-0055; DEC-0060; FR-0216

### DEC-0062: The Platform Counts Only Real Accounts and Items That Still Exist

- **Date**: 2026-12-30
- **Status**: Confirmed (after the demo products and stores were removed, every count and list in the admin portal and the web app reflects only the activity of real accounts on items that still exist: products, vendors, likes, follows, comments, contact clicks and the rest). **Proposed**: the rules and implementation choices below.
- **Context**: Product owner, 2026-12-30: "now that we have removed all demo data in the system, synchronize the entire system to read only real values i.e., Products, Vendors, likes, follows, comments, contact clicks etc, should be reinitialized to only the activities of real accounts in this system. this is both for the admin and the frontend. proceed"
- **Decision**:
  1. **One-time sync of the development database** (2026-12-30). A row stays only when the account behind it is live (or it is anonymous) and the item it points at still exists. A backup was taken first (`backend/db/backups/dev-before-real-data-sync-2026-12-30.dump`, not committed). The run is recorded in the audit log as `platform.real_data_sync` with the row counts.
  2. **From now on, deleting a store or a product ends the activity on it**: the store's follows, reviews and posts, and the likes, saves, comments and reviews on its products and posts. This applies when an owner deletes a store or product and when an admin deletes an account.
  3. **Admin counts** of contact clicks (Overview total, trend, breakdown) count only clicks on stores that still exist. The reports trend counts only reports that are not deleted.
- **Proposed** (rules and implementation choices):
  - **Who is real.** The 7 live accounts. All 3,716 `@example.test` accounts (automated test runs) and the 6 `demo.simbiz.test` accounts were already deleted.
  - **Soft or hard.** Tables with `deleted_at` were soft-deleted (DEC-0014): vendors (2,105), product variants (45), posts (173), comments (103), product reviews (206), store reviews (70), likes (42), saves (18), follows (167), inquiries (109). Tables without it were cleared of those rows: product image links (504), post images links (159), status views (19), contact clicks (241), notifications (1,280 of deleted accounts, plus 9 of real accounts that linked to removed items), events (3,487 on removed items or by deleted accounts).
  - **Test traffic in analytics.** Anonymous events that point at nothing cannot be traced to an account, so they were judged by origin: those marked as tests (`source_surface = 'test'`, `t…` test sessions), dated before the first real account, or recorded on the four days when test runs created 100+ test accounts each were removed (6,321). The search metrics of those days were removed too (25 rows). One anonymous search on another day was kept.
  - **Kept as history**: the audit log, sign-in and security events (DEC-0040, DEC-0055), and deleted rows of soft-deleted tables. So the Security page and "failed sign-ins" still include earlier test sign-ins.
  - **Helper.** `backend/src/platform/database/end-activity.ts` (`endActivityOn`), called from account deletion, store deletion and product deletion.
  - **Not repeated automatically.** The sync script is a one-off, kept out of the repository (in this delivery it ran from a scratch folder). A production or staging database would need its own reviewed run.
- **Authority**: Product Owner (request, 2026-12-30)
- **Supersedes**: in DEC-0061, "the reports trend in Analytics counts deleted reports" (Proposed). "Reports filed" on an account still counts them.
- **Affected Code**: `backend/src/platform/database/end-activity.ts`; `backend/src/modules/administration/administration.repository.ts`; `backend/src/modules/vendor/vendor.repository.ts`; `backend/src/modules/catalogue/catalogue.repository.ts`; `.gitignore` (`backend/db/backups/`); tests in `backend/test/activity-cleanup.test.mjs`
- **Traceability**: DEC-0014; DEC-0018; DEC-0054; DEC-0061; FR-0217

### DEC-0063: Vercel Web and Admin Deployment with Production API in Protected Previews

- **Date**: 2026-12-31
- **Status**: Confirmed (Vercel-provided domains, separate web/admin projects, and Production API routing in protected Previews); project configuration and deployment verification pending.
- **Context**: Product owner, 2026-12-31, requested deployment of the frontend and admin after the Production API was confirmed healthy. When asked whether Preview deployments should use the Production API or wait for staging, the product owner chose `production_api`.
- **Decision**:
  - Deploy the public frontend and staff admin portal as separate Vercel projects using Vercel-provided domains.
  - Rewrite `/api/v1/*` on each app origin to `https://simbizapi.vercel.app/api/v1/*`. Keep API requests same-origin in each browser; this preserves the admin portal's HttpOnly refresh-cookie behavior.
  - Production and Preview deployments use the Production API. Vercel Preview Deployment Protection must remain enabled; Preview users can still change Production data.
  - The public app's `/api/preview` function remains local to the frontend deployment and fetches link-preview data from the Production API.
- **Rationale**: This uses the healthy API already deployed, avoids cross-origin browser calls, and preserves the admin authentication cookie model. Separate staging API/database infrastructure is not provisioned.
- **Alternatives Considered**: Use a separate staging API/database for Previews (deferred); call the API directly cross-origin from the admin portal (not selected because the portal is designed for same-origin refresh cookies).
- **Authority**: Product Owner (request and explicit Preview routing choice, 2026-12-31)
- **Affected Documents**:
  - `06-operations/configuration.md`
  - `06-operations/deployment-ci-cd.md`
- **Affected Code**:
  - `frontend/vercel.json`
  - `admin/vercel.json`
- **Traceability**: SRS §6.2; DEC-0040; DEC-0059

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
| DEC-0032 | 90% Display Scale on Tablet and Desktop | Superseded by DEC-0045 | 2026-12-26 |
| DEC-0033 | Unique Products, Isolated Test Data and a Demo Catalogue | Confirmed (per-store scope, test database, DummyJSON source Proposed) | 2026-12-26 |
| DEC-0034 | Store Approval by Super Admin, Vendor Draft/Publish Only, Owner Deletion | Confirmed (defaults Proposed, deletion 2FA Open) | 2026-12-26 |
| DEC-0035 | Fox Bright Theme, Owner-Only Controls Removed, Studio Insights Dashboard | Confirmed (naming, defaults and sample shares Proposed; source tracking Deferred) | 2026-12-26 |
| DEC-0036 | Brand Spelling "SiMBBiZ" and a Wordmark-Only Logo | Confirmed (Righteous as the match and unchanged identifiers Proposed) | 2026-12-26 |
| DEC-0037 | Cloudinary Upload Pipeline Connected; 30-Second Video Limit | Confirmed (implementation choices Proposed; production items Deferred; ODP-0012 Open) | 2026-12-26 |
| DEC-0038 | Sharing the Web App Through an ngrok Tunnel; CORS Allowlist | Confirmed (implementation choices Proposed) | 2026-12-26 |
| DEC-0039 | Numbered Pages, Wider Desktop Layout, Clarity Themes, Collapsible Sidebar and Material Symbols Icons | Confirmed (lists beyond Updates, 4-column tiles, theme names, symbol choices and inlining Proposed; Studio sidebar Open) | 2026-12-28 |
| DEC-0040 | Separate Admin Portal with Staff Sign-In, Authenticator-App MFA, Monitoring and Analytics | Confirmed (session values, refresh grace and page set Proposed; FR-ADM-004/006/009 Deferred) | 2026-12-29 |
| DEC-0041 | Staff and Ambassador Accounts, Mandatory Activation and 8-Digit One-Time Codes | Confirmed (code lifetimes, limits and email fallback Proposed) | 2026-12-29 |
| DEC-0042 | Account Codes over the WhatsApp Cloud API | Confirmed (storage, retention and defaults Proposed; Meta credentials Open); template-only sending superseded by DEC-0052 | 2026-12-29 |
| DEC-0043 | Google Sign-In through Firebase, with Account Linking and a First-Sign-Up Device Check | Confirmed (password removal on unverified links, refusals, config locations Proposed) | 2026-12-29 |
| DEC-0044 | Light Glassmorphism and Transparent Borders in the Web App | Confirmed (tints and kept outlines Proposed; field-boundary contrast Open) | 2026-12-29 |
| DEC-0045 | 95% Display Scale on Tablet and Desktop | Confirmed; supersedes DEC-0032 | 2026-12-29 |
| DEC-0046 | Authenticator App Optional for Portal Sign-In (Password First) | Confirmed; supersedes DEC-0040 item 2 | 2026-12-29 |
| DEC-0047 | Admin Portal Reachable Through the Local ngrok Tunnel | Confirmed (testing only) | 2026-12-29 |
| DEC-0048 | Admin Portal Uses the SiMBBiZ Wordmark with an "Admin" Tag | Confirmed | 2026-12-29 |
| DEC-0049 | Google Material Look for the Admin Portal, with Bright, Dark and Match-Device Modes | Confirmed (direction); font, icon style, colours, motion values and the Google-named wording Proposed; narrow-page left edge superseded by DEC-0056 | 2026-12-29 |
| DEC-0050 | Google Sans in the Web App, Pill Follow Buttons and a Tidier Explore Filter Panel | Confirmed | 2026-12-29 |
| DEC-0051 | Forgot Password Starts with a Channel Choice; Email Coming Soon; WhatsApp Number Confirmed Before Sending | Confirmed (implementation choices Proposed; Meta credentials Open); item 2 superseded by DEC-0057 | 2026-12-29 |
| DEC-0052 | WhatsApp Codes by Reply: the Person Messages SiMBBiZ First | Confirmed (implementation choices Proposed; return to templates Open) | 2026-12-29 |
| DEC-0053 | Phone Numbers Entered as Country Code + Number | Confirmed (implementation choices Proposed; other phone fields and strict API format Open) | 2026-12-29 |
| DEC-0054 | Deleting Accounts and Stores from the Admin Portal, Several at a Time | Confirmed (implementation choices Proposed; store deletion by admins and hard delete Open); page-only selection superseded by DEC-0060 | 2026-12-29 |
| DEC-0055 | Bulk Delete on Every Portal List with Removable Items; Short Pages; Pinned Category Editor | Confirmed (implementation choices and the deletable-list set Proposed; demo data removal Open); Reports exclusion superseded by DEC-0061 | 2026-12-29 |
| DEC-0056 | Platform Pages Centred in the Main Area | Confirmed; supersedes DEC-0049 item 7 for narrow pages | 2026-12-29 |
| DEC-0057 | Account Emails and SMS through Brevo; Email Verification by Link and Number Match; Welcome Email | Confirmed (implementation choices Proposed; SMS credits, domain sender and production logo address Open); supersedes DEC-0051 item 2; card layout superseded by DEC-0058 | 2026-12-29 |
| DEC-0058 | Email Layout without a Frame, Centred like the Auth Screens | Confirmed (sizes and spacing Proposed); supersedes the card of DEC-0057 item 3 | 2026-12-29 |
| DEC-0059 | Link Previews for Shared Product and Store Links | Confirmed (implementation choices Proposed; production host Open) | 2026-12-29 |
| DEC-0060 | Select All Matching Items across Pages in Portal Bulk Delete | Confirmed (implementation choices Proposed); supersedes DEC-0054 page-only selection | 2026-12-30 |
| DEC-0061 | Reports Can Be Deleted from the Portal, Several at a Time or All | Confirmed (implementation choices Proposed); supersedes the Reports exclusion of DEC-0055; reports-trend rule superseded by DEC-0062 | 2026-12-30 |
| DEC-0062 | The Platform Counts Only Real Accounts and Items That Still Exist | Confirmed (rules and implementation choices Proposed); one-time development database sync done 2026-12-30 | 2026-12-30 |
| DEC-0063 | Vercel Web and Admin Deployment with Production API in Protected Previews | Confirmed (project configuration and deployment verification pending) | 2026-12-31 |

---

## Open Decisions Requiring Approval

*See [open-decisions.md](../07-decisions/open-decisions.md) for currently unresolved decisions.*

---

*This decision log is the authoritative record of approved decisions. All documentation must reflect these decisions. Propose new decisions via the decision log process.*