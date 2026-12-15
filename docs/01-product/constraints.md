# Constraints

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document contains all constraints (CON-XXXX) for the Local Goods Discovery & Vendor Commerce Platform. Constraints are imposed limitations that restrict design choices, implementation approaches, or operational parameters. They differ from requirements (what the system must do) and business rules (operational policies) by being externally imposed or architecturally binding.

### 1.1 Constraint ID Convention

- **Prefix**: `CON` (Constraint)
- **Format**: `CON-NNNN` (sequential, gaps left for insertions)
- **Stability**: IDs never renumbered; preserved across document moves

### 1.2 Constraint Format

| Field | Description |
|-------|-------------|
| **Constraint** | Clear statement of the limitation |
| **Type** | Technical / Legal / Operational / Business / Organizational |
| **Source** | Origin: SRS section, regulation, architecture decision, organizational policy |
| **Impact** | What design/implementation choices are restricted |
| **Related FR/BR/DEC** | Linked requirements, business rules, or decisions |
| **Status** | Confirmed / Proposed / Open / Deferred / Rejected |

---

## 2. Constraints by Category

### 2.1 Technical Constraints

| ID | Constraint | Type | Source | Impact | Related FR/BR/DEC | Status |
|----|------------|------|--------|--------|-------------------|--------|
| CON-0001 | Modular monolith architecture first; microservices/K8s only when justified by scale or team autonomy | Technical | DEC-0008, SRS §6.2 | No premature service decomposition; clear domain boundaries required for future extraction | FR-0049, DEC-0008 | Confirmed |
| CON-0002 | PostgreSQL as primary relational database | Technical | SRS §10.1, DEC-0009 | All structured data in PostgreSQL; no alternative primary data store | FR-0037, DEC-0009 | Confirmed |
| CON-0003 | Physical goods only; no services categories | Technical/Business | DEC-0003, SRS §3.4 | Category system only supports physical goods; no appointment/booking/service schemas | FR-0021, BR-0013, DEC-0003 | Confirmed |
| CON-0004 | Discovery-only commerce model; no checkout, payments, delivery | Technical/Business | DEC-0002, MP §2.4 | No payment integration, order management, fulfillment, or shipping logic | FR-0004, BR-0009, DEC-0002 | Confirmed |
| CON-0005 | Unified user identity model; no separate customer/vendor accounts at registration | Technical | DEC-0001, MP §2.2 | Single users table; vendor capabilities additive via onboarding completion flag | FR-0023, BR-0001, DEC-0001 | Confirmed |
| CON-0006 | One main store per vendor + multiple sub-stores | Technical | DEC-0004, MP §2.3 | Store hierarchy enforced in database; no vendor without main store | FR-0007, BR-0005, DEC-0004 | Confirmed |
| CON-0007 | Category attributes stored as JSONB validated against definitions | Technical | SRS §10.3, DB-0012, DB-0013 | Dynamic attributes per category; schema validated before publish | FR-0078, DB-0031 | Confirmed |
| CON-0008 | Product images in object storage; metadata in PostgreSQL | Technical | SRS §10.1, DB-0005, NFR-0041 | No binaries in database; CDN delivery required | FR-0035, NFR-0041 | Confirmed |
| CON-0009 | Demonstration videos transcoded to multiple resolutions | Technical | SRS §7.6, NFR-0042 | Video processing pipeline required; adaptive streaming | FR-0011, NFR-0042 | Confirmed |
| CON-0010 | Max product image 20MB; max video 100MB | Technical | NFR-0043, SRS §3.1 | Upload validation and rejection for oversized files | FR-0035, NFR-0043 | Confirmed |
| CON-0011 | UUID identifiers for all major entities | Technical | NFR-0055, SRS §10.2 | No sequential IDs in public APIs; UUIDv7 preferred | FR-0037, NFR-0055 | Confirmed |
| CON-0012 | UTC timestamps for storage; locale conversion for display | Technical | NFR-0058, SRS §10.2 | All timestamps stored in UTC; client handles timezone | FR-0037, NFR-0058 | Confirmed |
| CON-0013 | Soft deletion/archival for business entities | Technical | NFR-0059, SRS §10.2, DB-0008 | No hard deletes for stores, products, reviews; archived flag | FR-0037, NFR-0059 | Confirmed |
| CON-0014 | PWA responsive and installable on mobile + desktop | Technical | FR-0020, MP §2.6, DEC-0010 | Single codebase; service worker; manifest; home screen install | FR-0075, DEC-0010 | Confirmed |
| CON-0015 | Mobile: For You/Following feeds (TikTok-inspired) | Technical | CON-0051, FR-0067 | Algorithmic feed for mobile; different UX from desktop | FR-0067, CON-0051 | Confirmed |
| CON-0016 | Desktop: Structured catalogue browsing | Technical | CON-0052, FR-0074 | Traditional browse UX for desktop; same backend | FR-0074, CON-0052 | Confirmed |
| CON-0017 | Offline caching for core browsing (last viewed products/stores) | Technical | NFR-0039, MP §2.6 | Service worker caches recent views; stale-while-revalidate | FR-0049, NFR-0039 | Proposed |
| CON-0018 | Feature flags control all configurable parameters | Technical | DEC-0006, CON-0027, NFR-0049 | No hardcoded prices, limits, credits; all via flags | FR-0018, BR-0027, DEC-0006 | Confirmed |
| CON-0019 | Rate limiting per user/IP with abuse detection | Technical | NFR-0020, SRS §15.1 | API protection layer; token bucket or sliding window | FR-0019, NFR-0020 | Confirmed |
| CON-0020 | Webhook signature validation for all external integrations | Technical | NFR-0021, SRS §15.1 | WhatsApp, AI providers, payment webhooks verified | FR-0012, NFR-0021 | Confirmed |

### 2.2 Legal & Regulatory Constraints

| ID | Constraint | Type | Source | Impact | Related FR/BR/DEC | Status |
|----|------------|------|--------|--------|-------------------|--------|
| CON-0021 | Data retention schedules require qualified legal review | Legal | NFR-0025, SRS §15.2, SEC-0018 | Retention policy not finalized without legal sign-off | NFR-0025 | Open |
| CON-0022 | Privacy design must define: why collected, who sees, retention, user rights | Legal | NFR-0023, SRS §15.2, SEC-0016 | Data inventory and privacy impact assessment required | NFR-0023 | Confirmed |
| CON-0023 | Analytics prefer aggregated trends over message bodies | Legal/Privacy | NFR-0024, SRS §13.3, SEC-0017 | No raw message content in analytics; event counts only | NFR-0024 | Confirmed |
| CON-0024 | Separate anonymous session IDs from verified identity where possible | Legal/Privacy | NFR-0026, SRS §13.3, SEC-0001 | Analytics use session IDs; no PII linkage without consent | NFR-0026 | Confirmed |
| CON-0025 | No message contents or sensitive personal details in analytics properties | Legal/Privacy | NFR-0027, SRS §13.3, SEC-0002 | Analytics schema excludes message bodies, contact details | NFR-0027 | Confirmed |
| CON-0026 | Aggregate low-volume reports to reduce re-identification risk | Legal/Privacy | NFR-0028, SRS §13.3, SEC-0003 | Minimum threshold for reporting; suppress small cohorts | NFR-0028 | Confirmed |
| CON-0027 | Vendors see only own data + aggregated benchmarks | Legal/Privacy | NFR-0029, SRS §13.3, SEC-0004 | No cross-vendor raw data access; benchmarks anonymized | NFR-0029 | Confirmed |
| CON-0028 | Raw events retained for defined period; only aggregates afterward | Legal/Privacy | NFR-0030, SRS §13.3, SEC-0006 | Event store TTL policy; automatic aggregation job | NFR-0030 | Confirmed |
| CON-0029 | AI-generated content requires rights verification & labeling | Legal | DEC-0012, SEC-0019–SEC-0023 | Governance workflow before AI content publishes | FR-0017, BR-0023–BR-0026, DEC-0012 | Confirmed |
| CON-0030 | Business verification process separate from training certification | Legal/Business | DEC-0007, BR-0014, BR-0020 | Two distinct verification paths; different evidence, different signals | FR-0016, BR-0020, DEC-0007 | Confirmed |

### 2.3 Operational Constraints

| ID | Constraint | Type | Source | Impact | Related FR/BR/DEC | Status |
|----|------------|------|--------|--------|-------------------|--------|
| CON-0031 | Pilot cohort: 70–80 vendors with ~1,000 products each | Operational | SRS §6.1, NFR-0010 | Initial scale targets; no over-engineering for launch | NFR-0010 | Confirmed |
| CON-0032 | Pilot is free; monetization only after value validated | Operational | DEC-0006, BR-0028 | No billing integration for pilot; feature flags for paid features | FR-0089, BR-0028, DEC-0006 | Confirmed |
| CON-0033 | All commercial parameters configurable via feature flags | Operational | DEC-0006, CON-0018, BR-0027, BR-0029 | Prices, limits, credits change without deployment | FR-0018, BR-0027, DEC-0006 | Confirmed |
| CON-0034 | Backup: daily automated PostgreSQL backups retained 30 days | Operational | NFR-0045, SRS §15.5 | Backup infrastructure required; retention policy | NFR-0045 | Open |
| CON-0035 | Backup: weekly full + daily incremental strategy | Operational | NFR-0046, SRS §15.5 | Backup job scheduling; storage planning | NFR-0046 | Open |
| CON-0036 | Backup restore tests quarterly | Operational | NFR-0047, SRS §15.5 | Operational runbook; test calendar | NFR-0047 | Open |
| CON-0037 | Disaster recovery: RPO ≤ 1 hour, RTO ≤ 4 hours | Operational | NFR-0012, NFR-0048, SRS §15.5 | DR plan documented; infrastructure redundancy | NFR-0012, NFR-0048 | Open |
| CON-0038 | CI/CD pipeline deploys to staging and production | Operational | NFR-0051, SRS §6.2, §16.3 | Automated deployment; environment promotion | NFR-0051 | Confirmed |
| CON-0039 | Health checks and monitoring for all critical services | Operational | NFR-0052, SRS §6.2 | Observability stack; alerting on SLO breach | NFR-0052 | Confirmed |
| CON-0040 | Logging includes request IDs, user context, action outcomes | Operational | NFR-0053, SRS §6.2 | Structured logging; correlation IDs; audit trail | NFR-0053 | Confirmed |
| CON-0041 | Metrics exposed: request latency, error rates, active users, vendor actions | Operational | NFR-0054, SRS §6.2 | Prometheus/OpenTelemetry metrics; dashboards | NFR-0054 | Confirmed |
| CON-0042 | Append-only audit records for sensitive admin/business actions | Operational | NFR-0022, SRS §15.1, SEC-0015 | Immutable audit log; tamper-evident storage | NFR-0022 | Confirmed |

### 2.4 Business Constraints

| ID | Constraint | Type | Source | Impact | Related FR/BR/DEC | Status |
|----|------------|------|--------|--------|-------------------|--------|
| CON-0043 | No services categories (barbering, photography, mechanics, electrical, graphic design, consulting, repair, appointments, bookings) | Business | DEC-0003, MP §2.1, SRS §3.4 | Category taxonomy excludes all service types | FR-0021, BR-0013, DEC-0003 | Confirmed |
| CON-0044 | No platform-managed checkout, shopping carts, buyer payments | Business | DEC-0002, MP §2.4 | No cart, checkout, payment gateway, order management | FR-0004, BR-0009, DEC-0002 | Confirmed |
| CON-0045 | No delivery/fulfillment management | Business | DEC-0002, MP §2.4 | No shipping, tracking, pickup scheduling | FR-0004, BR-0009, DEC-0002 | Confirmed |
| CON-0046 | No service listings or appointments/booking features | Business | DEC-0003, MP §2.1 | No calendar, availability slots, service booking | FR-0021, BR-0013, DEC-0003 | Confirmed |
| CON-0047 | WhatsApp click-to-chat is primary contact; authorized integration optional | Business | MP §2.5, FR-0012 | Wa.me links standard; Business API only if vendor authorized | FR-0012, FR-0087 | Confirmed |
| CON-0048 | Click-to-chat = inquiry, not sale; vendor confirms sale manually | Business | MP §2.5, BR-0010 | Analytics track inquiries separately; sales require vendor action | FR-0013, BR-0010 | Confirmed |
| CON-0049 | Vendor-to-platform payments (subscriptions, AI credits) separate from goods payments | Business | BR-0012, DEC-0006 | No goods payments on platform; only platform fees | FR-0018, BR-0012, DEC-0006 | Confirmed |
| CON-0050 | "Verified Business" ≠ "Quality Guarantee" | Business | BR-0015, DEC-0007 | Verification signals legal identity only; no product quality claim | BR-0015, DEC-0007 | Confirmed |
| CON-0051 | "Certified Vendor" indicates digital capability only | Business | BR-0016, DEC-0007 | Certification signals training completion; not legal compliance | BR-0016, DEC-0007 | Confirmed |

### 2.5 Platform Compatibility Constraints

| ID | Constraint | Type | Source | Impact | Related FR/BR/DEC | Status |
|----|------------|------|--------|--------|-------------------|--------|
| CON-0052 | PWA installs on Chrome, Edge, Firefox (latest 2 versions mobile + desktop) | Platform | NFR-0036, SRS §3.1, MP §2.6 | Browser support matrix; no Safari PWA install on iOS | FR-0020, NFR-0036 | Confirmed |
| CON-0053 | Responsive breakpoints: 320px, 375px, 768px, 1024px, 1440px+ | Platform | NFR-0040, SRS §3.1 | CSS breakpoint strategy; fluid between breakpoints | FR-0075, NFR-0040 | Proposed |
| CON-0054 | WCAG 2.1 Level AA for mobile and desktop | Platform | NFR-0031, SRS §3.1, §7.14, MP §2.6 | Accessibility compliance required; testing in CI | FR-0049, NFR-0031 | Proposed |
| CON-0055 | All interactive elements keyboard-navigable | Platform | NFR-0032, SRS §7.14 | Focus management; skip links; tab order | NFR-0032 | Proposed |
| CON-0056 | Color contrast 4.5:1 minimum for normal text | Platform | NFR-0033, SRS §7.14 | Design system contrast tokens; automated checks | NFR-0033 | Proposed |
| CON-0057 | Alternative text required for all product images | Platform | NFR-0034, SRS §3.1, §7.6 | Vendor required to provide alt text; validation on upload | FR-0035, NFR-0034 | Confirmed |
| CON-0058 | Text transcripts required for demonstration videos | Platform | NFR-0035, SRS §3.1, §7.6 | Vendor provides transcript; displayed with video | FR-0011, NFR-0035 | Confirmed |

---

## 3. Cross-References

| Document | Purpose |
|----------|---------|
| [requirements.md](requirements.md) | Functional requirements (FR-XXXX) constrained |
| [business-rules.md](business-rules.md) | Business rules (BR-XXXX) related |
| [non-functional-requirements.md](non-functional-requirements.md) | NFR-XXXX driving constraints |
| [decision-log.md](../00-governance/decision-log.md) | Architectural decisions (DEC-XXXX) establishing constraints |
| [product-scope.md](product-scope.md) | Out-of-scope items become constraints |
| [stakeholders-roles-permissions.md](stakeholders-roles-permissions.md) | Permission model constraints |

---

*This document reflects constraints from SRS v0.1, master.prompt.md, and approved architectural decisions. Constraint IDs are stable and preserved across documentation updates.*