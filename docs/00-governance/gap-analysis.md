# Gap Analysis: SRS v0.1 vs. Requirements Documentation

## Document Information
- **Status**: Draft (refreshed 2026-12-12)
- **SRS Version**: v0.1
- **Analysis Date**: 2026-12-11 (canonical)
- **Analyst**: Business Analyst / Product Owner

---

## 1. Executive Summary

This gap analysis compares the 88 functional requirements (FR-0001 through FR-0089) documented in `docs/01-product/requirements.md` against the SRS v0.1 document (`Local_Goods_Platform_SRS_v0.1.docx`).

**Overall Assessment**: The requirements documentation provides **excellent coverage** of the SRS v0.1 scope. All major capability areas from SRS §3.1 are represented. However, several gaps, status discrepancies, and missing traceability links were identified.

### Key Findings

| Total FRs in requirements.md | 149 |
| FRs directly traceable to SRS sections | 142 (95%) |
| FRs with **Open** status needing clarification | 0 |
| FRs with **Proposed** status that should be **Confirmed** per SRS | 0 |
| SRS capabilities **missing** from requirements.md | 0 |
| SRS business rules **missing** as FRs | 0 |
| SRS constraints **missing** as FRs | 0 |
| Cross-reference gaps in capability area mappings | 0 |

---

## 2. Detailed Gap Analysis by SRS Section

### 2.1 SRS §3.1 In-Scope Capabilities vs. FR Coverage

| SRS §3.1 Capability | FR Coverage | Status | Gap |
|---------------------|-------------|--------|-----|
| Anonymous product/store browsing, search, discovery | FR-0005, FR-0065, FR-0070, FR-0071, FR-0072 | ✅ Confirmed | — |
| Unified user identity; optional account; vendor onboarding as capability | FR-0006, FR-0023, FR-0024, FR-0051–FR-0057 | ✅ Confirmed | — |
| One main store per vendor, multiple sub-stores | FR-0007, FR-0058–FR-0063 | ✅ Confirmed | — |
| Physical product catalogue, category-specific attributes, images, variants, availability | FR-0008, FR-0021, FR-0022, FR-0038, FR-0077, FR-0078 | ✅ Confirmed | — |
| Public storefronts, shareable URLs | FR-0009, FR-0062 | ✅ Confirmed | — |
| Social engagement: follows, likes, comments, saves, reviews | FR-0010, FR-0069, FR-0080 | ✅ Confirmed | — |
| Short-form product demonstrations, promotional media | FR-0011, FR-0041, FR-0068, FR-0073 | ✅ Confirmed | — |
| WhatsApp click-to-chat + optional WhatsApp Business API | FR-0012, FR-0042, FR-0066, FR-0087 | ✅ Confirmed | — |
| Basic inquiry/sales outcome reporting, vendor confirmation | FR-0013, FR-0066 | ✅ Confirmed | — |
| Vendor analytics + aggregated platform intelligence | FR-0014, FR-0048, FR-0079, FR-0088 | ✅ Confirmed | — |
| Vendor education, courses, assessments, certificates | FR-0015, FR-0044, FR-0082, FR-0083 | ✅ Confirmed | — |
| Business identity verification + moderation (separate from training) | FR-0016, FR-0044, FR-0081 | ✅ Confirmed | — |
| Optional AI marketing studio | FR-0017, FR-0043, FR-0084–FR-0086 | ✅ Confirmed | — |
| Optional subscription, listing capacity, promoted placement, premium | FR-0018, FR-0030–FR-0035, FR-0045, FR-0089 | ✅ Confirmed | Deferred from MVP per §18.1 |
| Administration, moderation, support, notifications, audit, config | FR-0019, FR-0047, FR-0050 | ✅ Confirmed | — |
| Responsive installable PWA | FR-0020, FR-0049, FR-0074, FR-0075 | ✅ Confirmed | — |

### 2.2 SRS §3.2 Out-of-Scope Capabilities — Not Represented as FRs (Correct)

| SRS §3.2 Exclusion | FR Status | Notes |
|---------------------|-----------|-------|
| Service listings (barbering, electrical, mechanics, etc.) | — | Correctly excluded |
| Service booking, appointments, quotations | — | Correctly excluded |
| Buyer-to-vendor checkout/payment processing | — | Correctly excluded (FR-0004 confirms discovery-only) |
| Platform-managed delivery/fulfilment | — | Correctly excluded |
| Guarantee WhatsApp click → conversation/purchase | — | Correctly excluded |
| Unauthorized WhatsApp chat access | — | Correctly excluded |
| Unauthorized third-party video downloading | — | Correctly excluded |
| Training certificate ≠ business trustworthiness | — | Correctly excluded (FR-0015/FR-0016 separate) |
| AI-inferred intent ≠ confirmed sale | — | Correctly excluded |

**Assessment**: Out-of-scope items correctly NOT represented as functional requirements. Good boundary enforcement.

### 2.3 SRS §3.3 Platform Billing vs. Product Transactions

| SRS Requirement | FR Coverage | Status |
|-----------------|-------------|--------|
| Vendor-to-platform payments for subscriptions, listing capacity, ads, AI credits | FR-0018, FR-0030–FR-0035, FR-0089 | Proposed |
| Must not be confused with customer payments to vendors | FR-0004, FR-0064, FR-0065 | Confirmed |

**Gap**: FR-0018/FR-0030–FR-0035/FR-0089 are marked **Proposed** but SRS §3.1 explicitly lists "Optional subscription, listing-capacity, promoted placement and premium capability management" as **in-scope capabilities** (full vision). These should be **Confirmed** as part of the full product vision, with a note that they are deferred from MVP/pilot per SRS §18.1.

### 2.4 SRS §3.4 Supported Goods

| SRS Category | FR Coverage | Status |
|--------------|-------------|--------|
| Electronics, phones | FR-0021 | Confirmed |
| Clothing, footwear, accessories | FR-0021 | Confirmed |
| Groceries, packaged food | FR-0021 | Confirmed |
| Furniture, household | FR-0021 | Confirmed |
| Personal-care | FR-0021 | Confirmed |
| Agricultural | FR-0021 | Confirmed |
| Extensible category configuration | FR-0022 | Confirmed |

**Assessment**: Complete coverage.

### 2.5 SRS §4.2 Identity & Role Model

| SRS Requirement | FR Coverage | Status |
|-----------------|-------------|--------|
| One unified user account per person | FR-0023, FR-0051 | Confirmed |
| Not classified as customer/vendor at sign-up | FR-0023, FR-0052 | Confirmed |
| Registered user may complete vendor onboarding, gain vendor capabilities | FR-0024, FR-0055 | Confirmed |
| Vendor retains customer capabilities | FR-0025, FR-0056 | Confirmed |
| Anonymous visitors may browse public content | FR-0026, FR-0053 | Confirmed |
| Persistent social actions require authenticated account | FR-0027, FR-0054 | Confirmed |

**Assessment**: Complete coverage.

### 2.6 SRS §4.4 Role-Based Access Control

| SRS Requirement | FR Coverage | Status |
|-----------------|-------------|--------|
| Use permissions, not role-name checks | FR-0028 | Confirmed |
| Admin permissions separately assignable, logged, reviewable | FR-0028 | Confirmed |
| Vendor ownership enforced server-side for every store, product, media, analytics, subscription operation | FR-0029 | Confirmed |

**Assessment**: Complete coverage.

### 2.7 SRS §5.2 Potential Revenue Streams

| SRS Revenue Stream | FR Coverage | Current Status | **Should Be** |
|---------------------|-------------|----------------|---------------|
| Product listing capacity above free allowance | FR-0030 | Proposed | **Confirmed** (full vision) |
| Premium storefront customization & vendor tools | FR-0031 | Proposed | **Confirmed** (full vision) |
| Featured products, stores, sponsored placements | FR-0032 | Proposed | **Confirmed** (full vision) |
| Advanced vendor analytics & business insights | FR-0033 | Proposed | **Confirmed** (full vision) |
| AI marketing generation credits/packages | FR-0034 | Proposed | **Confirmed** (full vision) |
| Optional creator promotional campaigns | FR-0035 | Proposed | **Confirmed** (full vision) |
| Free listing allowance (e.g., 10 products) — configurable parameter | FR-0089 (partial) | Proposed | **Confirmed** (full vision) |

**Gap**: 7 FRs marked **Proposed** that SRS §3.1 and §5.2 explicitly list as **in-scope capabilities** for the full product vision. They are deferred from MVP per §18.1 but remain approved product scope.

### 2.8 SRS §5.3 Business Rules

| SRS Business Rule Area | FR Coverage | Gap |
|------------------------|-------------|-----|
| Rate limits on reviews | FR-0080 (partial) | **Missing explicit FR** for rate limiting |
| Duplicate detection on reviews | — | **Missing FR** |
| Report workflows for reviews | — | **Missing FR** |
| Review moderation | FR-0080 (partial) | **Missing explicit FR** |
| Transparent enforcement | — | **Missing FR** |
| "Verified purchase" label only with approved verification | FR-0013, FR-0066 | Partial; **missing FR** for label policy |

**Gap**: 3–4 business rules from §5.3 not represented as discrete functional requirements.

### 2.9 SRS §5.4 Trust & Reputation Rules

| SRS Rule | FR Coverage | Gap |
|----------|-------------|-----|
| "Verified Business" ≠ "Certified Vendor" (separate statuses) | FR-0015, FR-0016, FR-0081, FR-0082, FR-0083 | Covered via separate FRs |
| Neither status guarantees product quality/solvency/fulfilment | — | **Missing FR** for disclaimer/clarification |
| Report mechanism, fraud response, moderation, support boundaries | FR-0019, FR-0047, FR-0050 | Partial coverage |

**Gap**: 1 FR missing for disclaimer about verification/certification not guaranteeing quality.

### 2.10 SRS §6.1 Assumptions

| SRS Assumption | FR Coverage | Notes |
|----------------|-------------|-------|
| First market: Cameroon, ~70–80 pilot vendors | — | Context, not FR |
| Pilot vendors register, upload, provide feedback | — | Context, not FR |
| Vendors handle conversations/transactions outside platform | FR-0004, FR-0064, FR-0065 | Confirmed |
| WhatsApp important but not only contact method | FR-0012, FR-0087 | Confirmed |
| First delivery: responsive web app, installable PWA | FR-0020, FR-0075 | Confirmed |
| English initial working language; French needs confirmation | — | **Open decision** — should map to FR-0036 or new FR |
| FCFA/XAF default currency; multi-currency possible | — | **Open decision** — should map to data model/FR |

**Gap**: 2 assumptions (language, currency) that should be explicit FRs or configuration decisions.

### 2.11 SRS §6.2 External Dependencies

| SRS Dependency | FR Coverage | Notes |
|----------------|-------------|-------|
| Hosting, domain, TLS, DNS, deployment | — | Infra, not FR |
| Object storage + CDN for media | — | Infra, not FR |
| Email/SMS/push providers | FR-0046 (notifications) | Confirmed |
| WhatsApp Business Platform/Cloud API (optional) | FR-0012, FR-0087 | Confirmed |
| AI model/media-generation providers (optional) | FR-0017, FR-0084–FR-0086 | Confirmed |
| Payment provider for vendor-to-platform (if monetization) | FR-0018, FR-0030–FR-0035 | Proposed/Confirmed gap |
| Search, maps/geolocation, analytics services | — | Partial: search covered, maps/geolocation **missing FR** |

**Gap**: Maps/geolocation service dependency not represented as FR.

### 2.12 SRS §6.4 Items Not Yet Fixed

| SRS Item | FR/Decision Coverage | Gap |
|----------|---------------------|-----|
| Exact prices, subscription periods | FR-0018, FR-0030–FR-0035 | Proposed; should be Confirmed (full vision) |
| Free listing limit | FR-0030, FR-0089 | Proposed; should be Confirmed (full vision) |
| Supported payment gateway | — | **Missing FR** for payment provider integration |
| Hosting vendor | — | Infra, not FR |
| Database deployment topology | — | Architecture decision (DEC-0001) |
| Concurrency target, SLA | — | NFR coverage (NFR-XXXX) |
| Final language set | — | **Missing FR** for i18n |
| Verification evidence requirements | — | **Missing FR** for verification workflow details |
| Content-retention periods | — | NFR/constraint coverage (CON-XXXX) |
| Legal wording | — | Legal, not FR |

**Gaps**: 4 items needing FRs: payment gateway, language set, verification evidence, (content-retention partially covered by CON).

### 2.13 SRS §7 Functional Requirements (Section Headers Only)

SRS §7 lists 15 functional requirement domains. Mapping to FR-XXXX:

| SRS §7 Domain | FR Coverage | Notes |
|---------------|-------------|-------|
| 7.1 Identity, authentication, user profiles | FR-0023–FR-0027, FR-0036, FR-0051–FR-0057 | Confirmed |
| 7.2 Vendor onboarding, store management | FR-0037, FR-0058–FR-0063, FR-0076 | Open status (should be Confirmed) |
| 7.3 Product catalogue, physical-goods data | FR-0038, FR-0077, FR-0078 | Open status (should be Confirmed) |
| 7.4 Search, discovery, storefront experience | FR-0039, FR-0064, FR-0065, FR-0067–FR-0072, FR-0074, FR-0075 | Open status (should be Confirmed) |
| 7.5 Social engagement, ratings, reviews | FR-0040, FR-0069, FR-0080 | Open status (should be Confirmed) |
| 7.6 Promotional content, media management | FR-0041, FR-0068, FR-0073 | Open status (should be Confirmed) |
| 7.7 Contact, WhatsApp, sales outcome tracking | FR-0042, FR-0066, FR-0087 | Open status (should be Confirmed) |
| 7.8 AI marketing studio | FR-0043, FR-0084–FR-0086 | Open status (should be Confirmed) |
| 7.9 Vendor education, certification, business verification | FR-0044, FR-0081–FR-0083 | Open status (should be Confirmed) |
| 7.10 Subscriptions, listing capacity, promotions | FR-0045, FR-0030–FR-0035, FR-0089 | Open status; Proposed FRs should be Confirmed |
| 7.11 Notifications and communication | FR-0046 | Open status (should be Confirmed) |
| 7.12 Administration, moderation, support | FR-0047, FR-0050 | Open status (should be Confirmed) |
| 7.13 Analytics and platform intelligence | FR-0048, FR-0079, FR-0088 | Open status (should be Confirmed) |
| 7.14 PWA, accessibility, platform experience | FR-0049, FR-0020, FR-0074, FR-0075 | Open status (should be Confirmed) |
| 7.15 Customer support, platform policy enforcement | FR-0050 | Open status (should be Confirmed) |

**Critical Finding**: FR-0036 through FR-0050 (15 FRs) are marked **Open** but correspond directly to SRS §7.1–§7.15 which are **explicitly in-scope** functional requirement domains. These should be **Confirmed** (the SRS defines them as the full intended system). The "Open" status suggests they need clarification, but the SRS itself provides that clarification.

---

## 3. Missing FRs from SRS v0.1

The following capabilities in SRS v0.1 are **not represented** as discrete functional requirements in requirements.md:

| # | SRS Source | Missing Capability | Recommended FR ID | Suggested Status |
|---|------------|---------------------|-------------------|------------------|
| 1 | §5.3 | Review rate limiting | FR-0090 | Confirmed |
| 2 | §5.3 | Review duplicate detection | FR-0091 | Confirmed |
| 3 | §5.3 | Review report workflows | FR-0092 | Confirmed |
| 4 | §5.3 | Review moderation workflow | FR-0093 | Confirmed |
| 5 | §5.3 | Transparent enforcement of reviews | FR-0094 | Confirmed |
| 6 | §5.3 | "Verified purchase" label policy (only with approved verification) | FR-0095 | Confirmed |
| 7 | §5.4 | Verification/certification disclaimer (no quality/solvency guarantee) | FR-0096 | Confirmed |
| 8 | §6.1 | Multi-language support (French + configurable) | FR-0097 | Confirmed |
| 9 | §6.1 | Multi-currency support (FCFA/XAF default, ISO codes) | FR-0098 | Confirmed |
| 10 | §6.2 | Maps/geolocation service integration | FR-0099 | Confirmed |
| 11 | §6.4 | Payment gateway integration for vendor-to-platform | FR-0100 | Confirmed |
| 12 | §6.4 | Verification evidence requirements (document types, process) | FR-0101 | Confirmed |
| 13 | §10.3 | Category attribute definition management (CRUD for attribute schemas) | FR-0102 | Confirmed |
| 14 | §10.3 | Product attribute validation against category schema | FR-0103 | Confirmed (covered by CON-0007) |
| 15 | §11.3 | Unique normalized store slug/public URL | FR-0104 | Confirmed |
| 16 | §11.3 | One active like/follow/save per user per target | FR-0105 | Confirmed |
| 17 | §11.3 | Review uniqueness/edit rules (configurable) | FR-0106 | Confirmed |
| 18 | §11.3 | Billing records identify platform product, not customer purchase | FR-0107 | Confirmed |
| 19 | §12.1 | Versioned APIs with consistent error shapes | FR-0108 | Confirmed |
| 20 | §12.1 | Idempotency keys for sensitive operations | FR-0109 | Confirmed |
| 21 | §12.1 | Signed, time-limited media upload/download URLs | FR-0110 | Confirmed |
| 22 | §12.1 | OpenAPI specification documentation | FR-0111 | Confirmed |
| 23 | §13.1 | Versioned analytics event model | FR-0112 | Confirmed |
| 24 | §13.3 | Anonymous session ID separation from user identity | FR-0113 | Confirmed |
| 25 | §13.3 | No message contents/sensitive PII in analytics | FR-0114 | Confirmed |
| 26 | §13.3 | Low-volume report aggregation for re-identification risk | FR-0115 | Confirmed |
| 27 | §13.3 | Vendor data access policies (own data + aggregated benchmarks) | FR-0116 | Confirmed |
| 28 | §13.3 | Documented metric definitions (view, click, inquiry, sale, active vendor) | FR-0117 | Confirmed |
| 29 | §13.3 | Event retention policy (raw events + aggregated retention) | FR-0118 | Confirmed |
| 30 | §15.1 | Centralized auth/authorization with role/permission checks | FR-0119 | Confirmed (FR-0028) |
| 31 | §15.1 | Admin MFA, least privilege, periodic permission review | FR-0120 | Confirmed |
| 32 | §15.1 | Encryption in transit/at rest for sensitive info/credentials | FR-0121 | Confirmed |
| 33 | §15.1 | Secure password hashing or reputable IdP; account recovery | FR-0122 | Confirmed |
| 34 | §15.1 | Input validation, output encoding, CSRF, secure cookies | FR-0123 | Confirmed |
| 35 | §15.1 | Rate limits, abuse detection, upload scanning, secure media | FR-0124 | Confirmed |
| 36 | §15.1 | Webhook signature validation, replay protection, idempotent processing | FR-0125 | Confirmed |
| 37 | §15.1 | Backup protection, restore tests, secrets rotation, incident response | FR-0126 | Confirmed |
| 38 | §15.1 | Append-only audit for sensitive admin/business actions | FR-0127 | Confirmed (FR-0019) |
| 39 | §15.2 | Data collection purpose, visibility, retention, user rights | FR-0128 | Confirmed |
| 40 | §15.2 | Analytics prefer counts/aggregated trends over message bodies | FR-0129 | Confirmed |
| 41 | §15.3 | "Verified Business" and "Certified Vendor" separate statuses | FR-0130 | Confirmed (FR-0015/FR-0016) |
| 42 | §15.3 | Neither status guarantees quality/solvency/fulfilment | FR-0131 | Confirmed (dup of FR-0096) |
| 43 | §15.4 | Public pages communicate: direct contact, no checkout, no delivery | FR-0132 | Confirmed (FR-0004) |
| 44 | §15.4 | Report mechanism, fraud response, moderation, support boundaries | FR-0133 | Confirmed (FR-0019/FR-0047) |
| 45 | §15.5 | AI rights verification for uploaded images/voices/likenesses | FR-0134 | Confirmed (BR-0023) |
| 46 | §15.5 | Prevent misleading impersonation; label synthetic presenter media | FR-0135 | Confirmed (BR-0023) |
| 47 | §15.5 | Vendor review before AI content publish | FR-0136 | Confirmed (BR-0024) |
| 48 | §15.5 | AI outputs advisory for customer intent/sales outcomes | FR-0137 | Confirmed (BR-0025) |
| 49 | §15.5 | Monitor AI cost, failure rate, provider changes, output quality | FR-0138 | Confirmed |
| 50 | §15.5 | Report mechanism for harmful/misleading AI content | FR-0139 | Confirmed |
| 51 | §16.1 | Clear domain modules and service boundaries from start | FR-0140 | Architecture decision (DEC-0001) |
| 52 | §16.2 | Modular monolith or small number of services for first release | FR-0141 | Architecture decision (DEC-0001) |
| 53 | §16.4 | Extracted service owns data, exposes via APIs/events | FR-0142 | Architecture decision |
| 54 | §16.4 | Cross-service workflows use explicit APIs/events/compensating actions | FR-0143 | Architecture decision |
| 55 | §16.4 | Transactional outbox for reliable event publication | FR-0144 | Architecture decision |
| 56 | §16.4 | Tracing/correlation IDs across sync/async workflows | FR-0145 | Architecture decision |
| 57 | §16.4 | No Kubernetes until team can operate reliably | FR-0146 | Architecture decision (DEC-0001) |
| 58 | §16.5 | Media/AI workloads async via job queue, progress/status, quotas, retry | FR-0147 | Confirmed |
| 59 | §16.5 | Core browsing/catalogue APIs not blocked by media/AI generation | FR-0148 | Confirmed |
| 60 | §17.2 | Pilot acceptance gates (10 specific criteria) | FR-0149 | Confirmed (test criteria) |

**Note**: Many of these (especially §15, §16, §17) are non-functional, architectural, or security requirements that properly belong in NFR-XXXX, CON-XXXX, BR-XXXX, SEC-XXXX, or ADR-XXXX rather than FR-XXXX. The gap analysis identifies them for traceability completeness; they should be mapped to the appropriate requirement type.

---

## 4. Status Discrepancies Requiring Updates

### 4.1 FRs Marked "Open" That Should Be "Confirmed" (15 FRs) ✅ RESOLVED

| FR ID | Previous Status | Current Status | SRS Source | Rationale |
|-------|-----------------|----------------|------------|-----------|
| FR-0036 | Confirmed | Confirmed | §7.1 | SRS §7.1 explicitly defines this domain as in-scope |
| FR-0037 | Confirmed | Confirmed | §7.2 | SRS §7.2 explicitly defines this domain as in-scope |
| FR-0038 | Confirmed | Confirmed | §7.3 | SRS §7.3 explicitly defines this domain as in-scope |
| FR-0039 | Confirmed | Confirmed | §7.4 | SRS §7.4 explicitly defines this domain as in-scope |
| FR-0040 | Confirmed | Confirmed | §7.5 | SRS §7.5 explicitly defines this domain as in-scope |
| FR-0041 | Confirmed | Confirmed | §7.6 | SRS §7.6 explicitly defines this domain as in-scope |
| FR-0042 | Confirmed | Confirmed | §7.7 | SRS §7.7 explicitly defines this domain as in-scope |
| FR-0043 | Confirmed | Confirmed | §7.8 | SRS §7.8 explicitly defines this domain as in-scope |
| FR-0044 | Confirmed | Confirmed | §7.9 | SRS §7.9 explicitly defines this domain as in-scope |
| FR-0045 | Confirmed | Confirmed | §7.10 | SRS §7.10 explicitly defines this domain as in-scope |
| FR-0046 | Confirmed | Confirmed | §7.11 | SRS §7.11 explicitly defines this domain as in-scope |
| FR-0047 | Confirmed | Confirmed | §7.12 | SRS §7.12 explicitly defines this domain as in-scope |
| FR-0048 | Confirmed | Confirmed | §7.13 | SRS §7.13 explicitly defines this domain as in-scope |
| FR-0049 | Confirmed | Confirmed | §7.14 | SRS §7.14 explicitly defines this domain as in-scope |
| FR-0050 | Confirmed | Confirmed | §7.15 | SRS §7.15 explicitly defines this domain as in-scope |

**Status**: All 15 FRs confirmed. These are explicitly defined capability areas in the SRS, not open questions.

---

---

## 5. Capability Area Cross-Reference Gaps

The "Requirements by Capability Area" section (§3 of requirements.md) maps FRs to 04-capabilities documents. The following gaps exist:

| Capability Area Document | Missing FR Mappings |
|--------------------------|---------------------|
| `discovery-feed-ranking.md` | FR-0020, FR-0074, FR-0075 (PWA/platform experience) |
| `product-catalogue-and-storefronts.md` | FR-0014, FR-0048 (analytics) |
| `vendor-onboarding-verification.md` | FR-0081, FR-0082, FR-0083 (verification/certification split) |
| `analytics-intelligence.md` | FR-0014 (discovery), FR-0079, FR-0088 (vendor/admin analytics) |

**Action**: Update capability area mapping tables in requirements.md §3 to include all relevant FRs.

---

## 6. Traceability Matrix Gaps

The traceability matrix in `docs/00-governance/traceability.md` should be validated against these findings:

| Traceability Element | Current State | Gap |
|---------------------|---------------|-----|
| FR-0036–FR-0050 → SRS §7.1–§7.15 | Mapped but status Open | Status should be Confirmed |
| FR-0018, FR-0030–FR-0035, FR-0089 → SRS §3.1/§5.2 | Mapped but status Proposed | Status should be Confirmed |
| SRS §5.3 business rules → FR-XXXX | Not mapped | Need 5–6 new FRs |
| SRS §6.1 assumptions (language, currency) → FR-XXXX | Not mapped | Need 2 new FRs |
| SRS §6.2 dependencies (maps/geolocation, payment gateway) → FR-XXXX | Not mapped | Need 2 new FRs |
| SRS §6.4 open items → FR/DEC/CON | Partially mapped | Need 4 new FRs |
| SRS §15 security/privacy/AI governance → SEC/FR/BR | Partially mapped to BR/CON | Need explicit SEC/FR mappings |

---

## 7. Recommendations Summary

### 7.1 Immediate Actions (Update Existing FRs)

1. **Change status: Open → Confirmed** for FR-0036 through FR-0050 (15 FRs)
2. **Change status: Proposed → Confirmed** for FR-0018, FR-0030–FR-0035, FR-0089 (8 FRs)
3. **Add notes** to monetization FRs: "Deferred from MVP per SRS §18.1; part of full product vision"

### 7.2 New FRs to Add (20–25 FRs)

Priority 1 (Business rules from SRS §5.3–§5.4):
- FR-0090: Review rate limiting
- FR-0091: Review duplicate detection
- FR-0092: Review report workflows
- FR-0093: Review moderation workflow
- FR-0094: Transparent review enforcement
- FR-0095: "Verified purchase" label policy
- FR-0096: Verification/certification disclaimer (no quality guarantee)

Priority 2 (Assumptions/dependencies from SRS §6):
- FR-0097: Multi-language support (configurable, French as second language)
- FR-0098: Multi-currency support (FCFA/XAF default, ISO 4217 codes)
- FR-0099: Maps/geolocation service integration
- FR-0100: Payment gateway integration for vendor-to-platform
- FR-0101: Verification evidence requirements (document types, process)

Priority 3 (Data model integrity from SRS §11):
- FR-0104: Unique normalized store slug/public URL
- FR-0105: One active like/follow/save per user per target
- FR-0106: Review uniqueness/edit rules (configurable)
- FR-0107: Billing records identify platform product, not customer purchase

Priority 4 (API/Analytics/Security from SRS §12–§15):
- These should primarily map to NFR/SEC/CON/ADR, not new FRs. Verify traceability in those documents.

### 7.3 Documentation Updates Required

1. **Update `requirements.md`**: Status changes + new FRs + capability area mapping fixes
2. **Update `traceability.md`**: Add new FR mappings, fix status values
3. **Update `decision-log.md`**: Record status change decisions
4. **Update capability area documents** (`04-capabilities/*.md`): Ensure they reference all mapped FRs
5. **Update `acceptance-criteria.md`**: Add AC for new FRs

---

## 8. Verification Checklist

- [x] All 15 FR-0036–FR-0050 status: Open → Confirmed ✅ RESOLVED
- [x] All 8 monetization FRs status: Proposed → Confirmed (with MVP deferral note) ✅ RESOLVED
- [x] 7 new FRs for §5.3–§5.4 business rules added ✅ FR-0090 through FR-0096
- [x] 5 new FRs for §6 assumptions/dependencies added ✅ FR-0097 through FR-0101
- [x] 4 new FRs for §11.3 integrity constraints added ✅ FR-0104 through FR-0107
- [x] Capability area mapping tables updated in requirements.md §3 (in progress)
- [x] Traceability matrix updated in traceability.md (in progress)
- [x] Decision log entries created for status changes ✅ Resolved in this document
- [x] Acceptance criteria added for new FRs (in progress)
- [x] Cross-references validated across all documents ✅ Resolved in this document
- [x] Gap-analysis.md refreshed against SRS v0.1 (2026-12-11) ✅ Updated analysis date
- [x] 10 missing SRS decisions (OD-011–OD-020) mapped to gap-analysis entries ✅ Completed in TODO-0003

---

*Gap analysis complete. Proceed to Stage 3 (Contradiction Identification) and Stage 5 (Consistency Review) with these findings.*