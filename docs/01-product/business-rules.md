# Business Rules

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document contains business rules (BR-XXXX) for the Local Goods Discovery & Vendor Commerce Platform. Business rules define the operational constraints and behavioral policies that govern system operation, distinct from functional requirements (what the system does) and technical constraints (how it's implemented).

### 1.1 Rule ID Convention

- **Prefix**: `BR` (Business Rule)
- **Format**: `BR-NNNN` (sequential, gaps left for insertions)
- **Stability**: IDs never renumbered; preserved across document moves

### 1.2 Rule Format

| Field | Description |
|-------|-------------|
| **Rule** | Clear statement of the business rule |
| **Rationale** | Why this rule exists (source reference) |
| **Effect** | What the rule enables or restricts |
| **Related FR** | Linked functional requirement FR-XXXX |
| **Related DEC** | Linked architectural decision DEC-XXXX |
| **Status** | Confirmed / Proposed / Open / Deferred / Rejected |

---

## 2. Business Rules by Category

### 2.1 Identity & Account

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0001 | One unified user account per person | SRS §4.2, MP §2.2 | Users not permanently classified as customer/vendor at sign-up | FR-0023, FR-0051 | DEC-0001 | Confirmed |
| BR-0002 | Vendor capability is additive, not separate identity | SRS §4.2, MP §2.2 | Registered user who completes onboarding retains all ordinary user capabilities | FR-0024, FR-0056 | DEC-0001 | Confirmed |
| BR-0003 | Anonymous visitors may browse public content | SRS §4.2, MP §2.2 | No authentication required for public browse, search, filter | FR-0026, FR-0053 | DEC-0001 | Confirmed |
| BR-0004 | Persistent social actions require authenticated account | SRS §4.2, MP §2.2 | Follows, likes, comments, saves, reviews require login | FR-0027, FR-0054 | DEC-0001 | Confirmed |

### 2.2 Store Model

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0005 | Each vendor has exactly one main store | SRS §3.1, MP §2.3 | Main store represents overall business identity | FR-0007, FR-0058 | DEC-0004 | Confirmed |
| BR-0006 | Vendors may create multiple sub-stores/departments | SRS §3.1, MP §2.3 | Sub-stores organize different product categories or business departments | FR-0007, FR-0059, FR-0061 | DEC-0004 | Confirmed |
| BR-0007 | Main store represents overall business identity | SRS §3.1, MP §2.3 | Public vendor profile reflects the complete business | FR-0060 | DEC-0004 | Confirmed |
| BR-0008 | Sub-stores organize categories or departments | SRS §3.1, MP §2.3 | Logical grouping; not independent business entities | FR-0061 | DEC-0004 | Confirmed |

### 2.3 Commerce Model

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0009 | Platform is discovery-only; no checkout/payments/delivery | SRS §2.2, MP §2.4 | Customers contact vendors directly via WhatsApp; transactions off-platform | FR-0004, FR-0064, FR-0065 | DEC-0002 | Confirmed |
| BR-0010 | Click-to-chat click = inquiry, not sale | SRS §3.1, MP §2.5 | Click tracked separately; requires vendor confirmation for sale | FR-0013, FR-0042, FR-0066 | DEC-0002 | Confirmed |
| BR-0011 | Manual sales outcome reporting by vendor | SRS §3.1, MP §2.5 | Vendor confirms sale after WhatsApp conversation; platform records outcome | FR-0013 | — | Confirmed |
| BR-0012 | Vendor-to-platform payments separate from goods payments | SRS §3.1, MP §2.8 | Subscriptions, AI credits, listing limits billed separately; no goods payments on platform | FR-0018, FR-0089 | DEC-0006 | Confirmed |

### 2.4 Physical Goods & Categories

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0013 | Physical goods only; no services | SRS §3.4, CON-0003, DEC-0003 | Electronics, clothing, groceries, furniture, household, personal-care, agricultural only | FR-0021, FR-0034 | DEC-0003 | Confirmed |
| BR-0014 | Training certificate ≠ Business registration | SRS §3.1, MP §2.7, DEC-0007 | "Certified Vendor" indicates digital capability; "Verified Business" confirms legal identity | FR-0015, FR-0016, FR-0081, FR-0083 | DEC-0007 | Confirmed |
| BR-0015 | "Verified Business" ≠ "Quality Guarantee" | BR-0014, BR-0016 | Verified Business signals legal registration; does not guarantee product quality or solvency | — | BR-0016 | Confirmed |
| BR-0016 | "Certified Vendor" indicates digital capability only | DEC-0007, BR-0014 | Certification signals completion of training/courses; does not indicate legal compliance | — | DEC-0007 | Confirmed |

### 2.5 Social Engagement & Reviews

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0017 | Vendors cannot review own products/stores | Anti-abuse control | Prevents self-enhancement; review reciprocity patterns flagged | FR-0010, FR-0080 | — | Confirmed |
| BR-0018 | No automated/fake engagement | Anti-abuse control | Rate limits on follows/likes; sock puppet detection enabled | FR-0069 | — | Confirmed |
| BR-0019 | Review reciprocity patterns flagged | Anti-abuse control | Suspicious reciprocal review patterns between vendors investigated | FR-0080 | — | Confirmed |

### 2.6 Trust & Verification

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0020 | Business verification process separate from training certification | DEC-0007, SRS §3.1, MP §2.7 | Two distinct processes: "Verified Business" (legal) vs "Certified Vendor" (digital) | FR-0016, FR-0081 | DEC-0007 | Confirmed |
| BR-0021 | "Verified Business" displayed on vendor profile | DEC-0007, SEC-0019 | Separate signal from training certificate; visible in public profile | FR-0081 | DEC-0007 | Confirmed |
| BR-0022 | "Certified Vendor" displayed on vendor profile | DEC-0007, SEC-0020 | Separate signal from business verification; visible in public profile | FR-0083 | DEC-0007 | Confirmed |

### 2.7 AI Marketing & Content

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0023 | AI-generated content requires rights verification | DEC-0012, SEC-0019 | Vendor must verify rights before AI content publishes; labeling required | FR-0017, FR-0084–FR-0086 | DEC-0012 | Confirmed |
| BR-0024 | AI content must be labeled as AI-generated | DEC-0012, SEC-0021 | Clear labeling so users know content is AI-generated | FR-0084–FR-0086 | DEC-0012 | Confirmed |
| BR-0025 | Vendor must review AI content before publish | DEC-0012, SEC-0022 | Vendor reviews and approves all AI-generated marketing content | FR-0084–FR-0086 | DEC-0012 | Confirmed |
| BR-0026 | Platform may report non-compliant AI use | DEC-0012, SEC-0023 | Reporting mechanism for AI rights violations, unlabeled content | FR-0017 | DEC-0012 | Confirmed |

### 2.8 Monetization & Commercial

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0027 | All commercial parameters configurable, not hardcoded | DEC-0006, CON-0027 | Prices, listing limits, subscription costs, AI credit amounts all in config | FR-0018, FR-0030–FR-0035, FR-0089 | DEC-0006 | Confirmed |
| BR-0028 | Pilot is free; paid plans only after value validated | DEC-0006, BR-0008, BR-0009 | No vendor pays during pilot; monetization only after willingness validated | FR-0089 | DEC-0006 | Confirmed |
| BR-0029 | Feature flags control all configurable parameters | DEC-0006, CON-0027 | Prices, limits, credits controlled via feature flags, not code changes | FR-0049, FR-0050 | DEC-0006 | Confirmed |

### 2.9 Platform Experience

| ID | Rule | Rationale | Effect | Related FR | Related DEC | Status |
|----|------|-----------|--------|------------|-------------|--------|
| BR-0030 | PWA responsive and installable on mobile and desktop | SRS §3.1, MP §2.6 | Single codebase works across form factors; home screen install | FR-0020, FR-0075 | DEC-0010 | Confirmed |
| BR-0031 | Mobile: TikTok-inspired For You/Following feeds | CON-0051, FR-0067 | Mobile experience algorithmically personalized and chronological | FR-0067 | CON-0051 | Confirmed |
| BR-0032 | Desktop: Structured catalogue browsing | CON-0052, FR-0074 | Desktop experience traditional commerce browsing | FR-0074 | CON-0052 | Confirmed |
| BR-0033 | Shared backend across mobile and desktop | FR-0074 | Same identity, products, stores, business rules, backend for both | FR-0074 | DEC-0010 | Confirmed |

---

## 3. Cross-References

| Document | Purpose |
|----------|---------|
| [requirements.md](requirements.md) | Functional requirements (FR-XXXX) each rule relates to |
| [constraints.md](constraints.md) | Technical constraints (CON-XXXX) each rule relates to |
| [decision-log.md](../00-governance/decision-log.md) | Architectural decisions (DEC-XXXX) each rule implements |
| [product-scope.md](product-scope.md) | Scope boundaries each rule enforces |
| [stakeholders-roles-permissions.md](stakeholders-roles-permissions.md) | Identity and permission rules each rule supports |

---

*This document reflects decisions recorded in [decision-log.md](../00-governance/decision-log.md) and requirements traced in [traceability.md](../00-governance/traceability.md). Business rule IDs are stable and preserved across documentation updates.*