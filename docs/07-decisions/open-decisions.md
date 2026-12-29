# Open Decisions Requiring Approval

This document tracks decisions that have been identified but not yet approved. Each entry includes the decision context, options, recommendation, and the authority needed for approval.

## Open Decision Template

| Field | Description |
|-------|-------------|
| **Decision ID** | Unique identifier (e.g., ODP-0001) |
| **Date Identified** | Date the decision was recognized as open (YYYY-MM-DD) |
| **Title** | Short descriptive title |
| **Status** | Open / Under Review / Approved / Rejected / Deferred |
| **Context** | Background and problem statement |
| **Options** | Alternative approaches with pros/cons |
| **Recommendation** | Recommended approach with rationale |
| **Authority Required** | Who must approve (Product Owner, Tech Lead, Legal, etc.) |
| **Impact** | Documents, features, or timelines affected |
| **Deadline** | Target date for resolution |
| **Traceability** | Links to SRS, requirements, or other sources |

---

## Open Decisions

### ODP-0001: Supported Languages at Launch
- **Date Identified**: 2026-12-12
- **Title**: Confirm launch-language support and remaining language operations
- **Status**: Under Review
- **Context**: The Product Owner confirmed English and French as launch languages on 2026-12-11. Translation ownership, user-generated text handling, and fallback behavior still need an explicit policy before TODO-0007 can close.
- **Options**:
  1. **English only at launch, French post-pilot** — Simpler MVP, add French after validation
  2. **English + French at launch** — Better for Cameroon market, more upfront work
  3. **Configurable i18n framework from start, enable English only** — Build infrastructure, activate languages later
- **Decision (partial)**: English and French are both required at launch. This does not authorize automatic translation of user-generated content. **Still open:** who owns/approves translations, how user-authored content is displayed or translated, and fallback behavior when a locale string is missing.
- **Implementation proposal**: Build locale-ready UI resources and a user-selectable English/French interface. Keep both languages enabled for the launch build; do not defer French behind a post-pilot flag.
- **Authority Required**: Product Owner
- **Impact**: 
  - `03-interfaces/ux-ui.md` (localization)
  - `03-interfaces/media-content.md` (content language)
  - `06-operations/configuration.md` (feature flags)
  - FR-0036, FR-0097 (new FR from gap analysis)
- **Deadline**: Before pilot vendor onboarding
- **Traceability**: SRS §6.1, MP §2.6, CON-0015, gap analysis FR-0097

---

### ODP-0003: Payment Gateway for Vendor-to-Platform Billing
- **Date Identified**: 2026-12-12
- **Title**: Select payment provider for subscriptions, AI credits, listing capacity
- **Status**: Open
- **Context**: SRS §6.4 lists "Supported payment gateway" as not yet fixed. Monetization (DEC-0006) requires payment processing for vendor-to-platform transactions.
- **Options**:
  1. **Stripe** — Global, good API, supports FCFA via local entity
  2. **Flutterwave** — African focus, supports XAF, mobile money
  3. **Paystack** — African focus, now part of Stripe
  4. **Manual invoicing for pilot, integrate later** — Simplest for pilot, defer integration
- **Recommendation**: Option 4 for pilot (manual invoicing per DEC-0006 "pilot free"), Option 2 or 3 for post-pilot production. Build payment abstraction layer (interface) so provider can be swapped.
- **Authority Required**: Product Owner / Tech Lead
- **Impact**:
  - `04-capabilities/subscriptions-monetization.md`
  - `03-interfaces/api.md` (payment webhook endpoints)
  - `06-operations/configuration.md` (payment provider config)
  - FR-0100 (new FR from gap analysis)
- **Deadline**: Before monetization features enabled (post-pilot)
- **Traceability**: SRS §5.2, §6.4, DEC-0006, gap analysis FR-0100

---

### ODP-0004: Hosting Provider and Deployment Topology
- **Date Identified**: 2026-12-12
- **Title**: Select cloud provider and database deployment model
- **Status**: Open
- **Context**: SRS §6.4 lists "Hosting vendor" and "Database deployment topology" as not yet fixed. DEC-0008 (Modular Monolith First) implies single-region deployment initially.
- **Options**:
  1. **AWS (RDS PostgreSQL, ECS/Fargate, S3, CloudFront)** — Mature, team familiarity
  2. **Google Cloud (Cloud SQL, Cloud Run, Cloud Storage, Cloud CDN)** — Strong managed services
  3. **Azure (Azure Database, Container Apps, Blob Storage, CDN)** — Enterprise integration
  4. **Hetzner/DigitalOcean + self-managed PostgreSQL** — Lower cost, more ops burden
- **Recommendation**: Option 1 or 2 — Managed PostgreSQL (RDS/Cloud SQL) for operational simplicity per DEC-0008. Single region (closest to Cameroon: EU-West or Africa if available). Multi-AZ for HA.
- **Authority Required**: Tech Lead / DevOps
- **Impact**:
  - `06-operations/deployment-ci-cd.md`
  - `06-operations/backup-recovery.md`
  - `02-domain-design/architecture.md` (deployment section)
  - `02-domain-design/database-schema.md` (connection pooling)
- **Deadline**: Before staging environment setup
- **Traceability**: SRS §6.4, §16.2, DEC-0008, DEC-0009

---

### ODP-0005: Verification Evidence Requirements
- **Date Identified**: 2026-12-12
- **Title**: Define documents and process for "Verified Business" status
- **Status**: Open
- **Context**: SRS §6.4 lists "Verification evidence requirements" as not yet fixed. DEC-0007 separates business verification from training certification.
- **Options**:
  1. **Cameroon-specific: Trade register extract, tax ID, ID card** — Local compliance
  2. **Generic: Government-issued business registration, tax certificate, authorized signatory ID** — Extensible
  3. **Tiered: Basic (self-declared), Standard (document upload), Enhanced (in-person/3rd party)** — Progressive trust
- **Recommendation**: Option 2 with Option 3 tiering — Generic document types configurable per market; tiered levels for future trust signals. Pilot: self-declared + admin review.
- **Authority Required**: Product Owner / Legal
- **Impact**:
  - `04-capabilities/vendor-onboarding-verification.md`
  - `02-domain-design/database-schema.md` (verification_documents table or JSONB)
  - `01-product/business-rules.md` (BR-0013, BR-0014)
  - FR-0101 (new FR from gap analysis)
- **Deadline**: Before vendor verification feature built
- **Traceability**: SRS §6.4, §15.3, DEC-0007, gap analysis FR-0101

---

### ODP-0006: Maps/Geolocation Service Provider
- **Date Identified**: 2026-12-12
- **Title**: Select maps/geolocation service for store locations and discovery
- **Status**: Open
- **Context**: SRS §6.2 lists "Maps/geolocation" as external dependency. Gap analysis identified missing FR-0099.
- **Options**:
  1. **Google Maps Platform** — Comprehensive, expensive at scale
  2. **Mapbox** — Developer-friendly, good pricing
  3. **OpenStreetMap + self-hosted (Nominatim, TileServer)** — Free, ops burden
  4. **Defer to post-pilot; use simple lat/lng + text location for MVP** — No external dependency initially
- **Recommendation**: Option 4 for MVP (store location as text + optional lat/lng columns in DB); integrate Mapbox or OSM post-pilot for radius search and map display.
- **Authority Required**: Tech Lead / Product Owner
- **Impact**:
  - `02-domain-design/database-schema.md` (stores table lat/lng columns)
  - `03-interfaces/ux-ui.md` (map display)
  - `04-capabilities/discovery-feed-ranking.md` (location-based ranking)
  - FR-0099 (new FR from gap analysis)
- **Deadline**: Before location-based discovery features
- **Traceability**: SRS §6.2, gap analysis FR-0099

---

### ODP-0009: AI Provider Selection for Marketing Studio
- **Date Identified**: 2026-12-12
- **Title**: Select AI model providers for text, image, video generation
- **Status**: Open
- **Context**: SRS §6.2 lists "AI model/media-generation providers" as external dependency. DEC-0012 requires governance. Gap analysis FR-0084–FR-0086.
- **Options**:
  1. **OpenAI (GPT-4o, DALL-E 3, Sora when available)** — Leading capabilities, high cost
  2. **Anthropic (Claude) + Stability AI (Stable Diffusion) + Runway (video)** — Best-of-breed, multi-vendor
  3. **Open-source self-hosted (Llama, Stable Diffusion, CogVideo)** — Data sovereignty, high GPU cost
  4. **Abstraction layer supporting multiple providers, start with one** — Vendor flexibility, avoid lock-in
- **Recommendation**: Option 4 — Build provider abstraction (interface) from start; pilot with single provider (Option 1 or 2); enable multi-provider routing post-pilot. Governance (DEC-0012) applies regardless of provider.
- **Authority Required**: Tech Lead / Product Owner / Legal
- **Impact**:
  - `04-capabilities/ai-capabilities.md`
  - `03-interfaces/api.md` (AI generation endpoints)
  - `06-operations/configuration.md` (AI provider config)
  - FR-0084–FR-0086
- **Deadline**: Before AI studio development starts
- **Traceability**: SRS §6.2, §7.8, §15.5, DEC-0012, gap analysis FR-0084–FR-0086

---

### ODP-0010: Search Service Implementation
- **Date Identified**: 2026-12-12
- **Title**: Choose search technology for product and store discovery
- **Status**: Open
- **Context**: SRS §6.2 lists "Search" as external dependency. Discovery feeds (FR-0067–FR-0072) require search/indexing.
- **Options**:
  1. **PostgreSQL full-text search + pg_trgm** — Simple, no extra infra, good for pilot
  2. **Elasticsearch / OpenSearch** — Powerful, scales, extra ops
  3. **Meilisearch / Typesense** — Developer-friendly, lighter than ES
  4. **Algolia** — Managed, expensive at scale
- **Recommendation**: Option 1 for pilot (PostgreSQL FTS + trigram indexes); evaluate Option 2 or 3 for production if search relevance/scale demands it. Avoids premature infra.
- **Authority Required**: Tech Lead
- **Impact**:
  - `02-domain-design/database-schema.md` (indexes, search vectors)
  - `04-capabilities/discovery-feed-ranking.md`
  - `03-interfaces/api.md` (search endpoints)
- **Deadline**: Before discovery feed implementation
- **Traceability**: SRS §6.2, §7.4, FR-0067–FR-0072

---

### ODP-0011: Social Sign-In (Google)
- **Date Identified**: 2026-12-26
- **Title**: Whether to offer "Continue with Google" sign-in
- **Status**: Approved — resolved by DEC-0043 (2026-12-29): the product owner asked for Google sign-in, sign-up and sign-out with account linking (option 2).
- **Context**: The earlier auth screens showed a "Continue with Google" button that only dispatched a browser event: no OAuth flow, provider configuration or account-linking rules exist. No SRS requirement or approved decision covers social sign-in. Under AGENTS.md rule 3, the button was removed on 2026-12-26 instead of being left as a non-working control.
- **Options**:
  1. **Email/phone + password only** (current): no new provider dependency.
  2. **Add Google OAuth**: needs a provider set-up, account-linking rules for an existing email or phone, privacy notice updates and tests.
- **Recommendation**: Keep option 1 for the pilot; reconsider when identity requirements are next reviewed.
- **Authority Required**: Product Owner
- **Impact**: `frontend/src/features/auth/AuthPages.tsx`, identity module, `03-interfaces/integrations.md`
- **Deadline**: Before public launch
- **Traceability**: UI brief (auth palette reference, §1); identity requirements; AGENTS.md §3

---

### ODP-0012: Media Moderation Operating Mode for the Pilot
- **Date Identified**: 2026-12-26
- **Title**: How uploaded media gets approved before it appears publicly
- **Status**: Open
- **Context**: Uploads (product photos, logos, avatars, post media) are stored `pending`. Only `approved` media can be linked publicly. The moderation API exists (`GET /admin/media`, `PATCH /admin/media/:id`, permission `media.moderate`), but there is **no admin screen** for it yet. `MEDIA_AUTO_APPROVE=true` bypasses the gate and is documented as dev/test only. As things stand, vendors see "awaiting review" on every new upload until a moderator acts through the API.
- **Options**:
  1. **Build a moderation queue screen** (pre-moderation, current rule).
  2. **Auto-approve with post-moderation** for verified vendors during the pilot.
  3. **Auto-approve in non-production only** (current documented rule), and accept the delay in production.
- **Recommendation**: Option 1 before the pilot. Use option 3 for local demos.
- **Authority Required**: Product Owner + Trust & Safety
- **Impact**: media module, Studio product/branding uploads, composers, `06-operations/configuration.md`
- **Deadline**: Before pilot vendor onboarding
- **Traceability**: DEC-0016; moderation requirements (FR-0019); UI brief §1 (product image upload)

---

## Decision Status Summary

This table lists unresolved decisions only. Approved decisions have been moved to the [decision log](../00-governance/decision-log.md) as DEC-0017 (currency), DEC-0018 (retention), and DEC-0019 (capacity/SLA).

| Decision ID | Title | Status | Deadline |
|-------------|-------|--------|----------|
| ODP-0001 | Launch Languages and Remaining Language Operations | Under Review | Before pilot onboarding |
| ODP-0003 | Payment Gateway for Vendor Billing | Open | Before monetization (post-pilot) |
| ODP-0004 | Hosting Provider & Deployment | Open | Before staging setup |
| ODP-0005 | Verification Evidence Requirements | Open | Before verification feature |
| ODP-0006 | Maps/Geolocation Service | Open | Before location-based discovery |
| ODP-0009 | AI Provider Selection | Open | Before AI studio development |
| ODP-0010 | Search Service Implementation | Open | Before discovery feed |
| ODP-0011 | Social Sign-In (Google) | Approved (DEC-0043) | Before public launch |
| ODP-0012 | Media Moderation Operating Mode | Open | Before pilot onboarding |

---

## Resolution Process

1. **Identify**: Document the open decision using the template above
2. **Research**: Gather requirements, constraints, and stakeholder input
3. **Propose**: Write recommendation with options analysis
4. **Review**: Circulate to required authorities
5. **Approve**: Record decision in `decision-log.md` with DEC-XXXX ID
6. **Update**: Modify all affected documents to reflect decision
7. **Close**: Update this file — move resolved decision to decision-log.md

---

*This document is the working register of unresolved decisions. Decisions approved by the appropriate authority are moved to the Decision Log (`decision-log.md`) and this file is updated accordingly.*