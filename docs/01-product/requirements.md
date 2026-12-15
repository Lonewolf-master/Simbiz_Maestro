# Functional Requirements

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2026-12-12

---

## 1. Overview

This document contains all functional requirements (FR-XXXX) for the Local Goods Discovery & Vendor Commerce Platform, traced from the SRS v0.1 and master prompt decisions. Each requirement includes a unique stable ID, testable statement, source reference, status, and acceptance criteria link.

### 1.1 Requirement ID Convention

- **Prefix**: `FR` (Functional Requirement)
- **Format**: `FR-NNNN` (sequential, gaps left for insertions)
- **Stability**: IDs never renumbered; preserved across document moves

### 1.2 Status Values

| Status | Meaning |
|--------|---------|
| **Confirmed** | Explicitly approved in SRS or by Product Owner |
| **Proposed** | Suggested but not yet approved |
| **Open** | Requires clarification or decision |
| **Deferred** | Accepted for future work, not in current scope |
| **Rejected** | Explicitly declined |
| **Superseded** | Replaced by later decision |
| **Out of scope** | Intentionally excluded |

---

## 2. Functional Requirements

### 2.1 Discovery & Browsing

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0001 | The system shall enable local vendors to publish, showcase, and demonstrate physical goods to customers | SRS §1.1 | Confirmed | AC-0003, AC-0004 |
| FR-0002 | The system shall help customers discover relevant local stores and products | SRS §1.1 | Confirmed | AC-0004 |
| FR-0003 | The system shall provide vendor storefronts, product catalogues, social discovery, promotional media, education, analytics, and AI marketing capabilities | SRS §2.1 | Confirmed | AC-0001–AC-0010 |
| FR-0004 | The system shall operate as a discovery and connection platform; customers contact vendors directly via WhatsApp; no checkout, payments, or delivery | SRS §2.2, MP §2.4 | Confirmed | AC-0006 |
| FR-0005 | Anonymous visitors shall be able to browse, search, and filter products and stores without authentication | SRS §3.1, MP §2.2, §2.6 | Confirmed | AC-0004 |
| FR-0006 | The system shall provide a unified user identity; optional account creation; vendor onboarding as additional capability | SRS §3.1, MP §2.2 | Confirmed | AC-0001 |
| FR-0007 | Each vendor shall have exactly one main store and may create multiple subordinate stores/departments | SRS §3.1, MP §2.3 | Confirmed | AC-0002 |
| FR-0008 | Vendors shall manage physical product catalogues with category-specific attributes, images, variants, and availability | SRS §3.1, MP §2.7 | Confirmed | AC-0003 |
| FR-0009 | The system shall provide public storefronts and shareable product/store URLs | SRS §3.1, MP §2.3 | Confirmed | AC-0004 |
| FR-0010 | The system shall support social engagement: follows, likes, comments, saves, product reviews, store reviews | SRS §3.1, MP §2.6, §2.7 | Confirmed | AC-0005 |
| FR-0011 | The system shall support short-form product demonstrations and vendor promotional media | SRS §3.1, MP §2.6, §2.7 | Confirmed | AC-0003, AC-0004 |
| FR-0012 | The system shall provide WhatsApp click-to-chat and support optional authorized WhatsApp Business integration | SRS §3.1, MP §2.5 | Confirmed | AC-0006 |
| FR-0013 | The system shall support basic inquiry/sales outcome reporting with vendor confirmation | SRS §3.1 | Confirmed | AC-0006 |
| FR-0014 | The system shall provide vendor analytics and aggregated platform intelligence for administrators | SRS §3.1, MP §2.7 | Confirmed | AC-0009 |
| FR-0015 | The system shall provide vendor education, courses, assessments, and training certificates | SRS §3.1, MP §2.7 | Confirmed | — |
| FR-0016 | The system shall provide business identity verification and moderation, separate from training certification | SRS §3.1, MP §2.7 | Confirmed | — |
| FR-0017 | The system shall provide an optional AI marketing studio (scripts, captions, posters, voiceovers, AI-presenter videos) | SRS §3.1, MP §2.7 | Confirmed | — |
| FR-0018 | The system shall support optional subscription, listing-capacity, promoted placement, and premium capability management | SRS §3.1, MP §2.8 | Confirmed | — |
| FR-0019 | The system shall provide administration, moderation, support, notifications, audit, and platform configuration | SRS §3.1 | Confirmed | AC-0007, AC-0009 |
| FR-0020 | The system shall be a responsive, installable PWA for supported mobile and desktop browsers | SRS §3.1, MP §2.6, §2.9 | Confirmed | AC-0008 |

### 2.2 Supported Goods & Categories

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0021 | The system shall support physical goods categories: electronics, phones, clothing, footwear, accessories, groceries, packaged food, furniture, household, personal-care, agricultural | SRS §3.4 | Confirmed | AC-0003 |
| FR-0022 | Category configuration shall be extensible without core product model changes | SRS §3.4, §10.3 | Confirmed | — |

### 2.3 Identity & Authentication

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0023 | The system shall maintain one unified user account per person; not permanently classified as customer or vendor at sign-up | SRS §4.2, MP §2.2 | Confirmed | AC-0001 |
| FR-0024 | A registered user may complete vendor onboarding and gain vendor capabilities while retaining customer capabilities | SRS §4.2, MP §2.2 | Confirmed | AC-0001, AC-0002 |
| FR-0025 | A vendor may browse, follow, like, comment, save, and review as an ordinary user (subject to anti-abuse) | SRS §4.2, MP §2.2 | Confirmed | — |
| FR-0026 | Anonymous visitors may browse public content | SRS §4.2, MP §2.2 | Confirmed | AC-0004 |
| FR-0027 | Persistent social actions (follow, like, comment, save, review) shall require authenticated account | SRS §4.2, MP §2.2 | Confirmed | AC-0005 |

### 2.4 Authorization & Permissions

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0028 | Authorization shall use explicit permissions, not role-name checks; admin permissions separately assignable, logged, reviewable | SRS §4.4, DEC-0015 | Confirmed | — |
| FR-0029 | Vendor ownership shall be enforced server-side for every store, product, media, analytics, subscription operation | SRS §4.4, DEC-0015 | Confirmed | — |

### 2.5 Vendor Onboarding & Store Management

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0030 | The system shall enforce product listing capacity limits above a configurable free allowance | SRS §5.2 | Proposed | — |
| FR-0031 | The system shall support premium storefront customization and vendor tools | SRS §5.2 | Proposed | — |
| FR-0032 | The system shall support featured products, featured stores, and clearly labelled sponsored placements | SRS §5.2 | Proposed | — |
| FR-0033 | The system shall provide advanced vendor analytics and business insights | SRS §5.2 | Proposed | — |
| FR-0034 | The system shall support AI marketing generation credits or packages | SRS §5.2 | Proposed | — |
| FR-0035 | The system shall support optional creator promotional campaigns and campaign management | SRS §5.2 | Proposed | — |
| FR-0036 | The system shall implement identity, authentication, and user profile management | SRS §7.1 | Open | — |
| FR-0037 | The system shall implement vendor onboarding and store management | SRS §7.2 | Open | AC-0001, AC-0002 |
| FR-0038 | The system shall implement product catalogue and physical-goods data management | SRS §7.3 | Open | AC-0003 |
| FR-0039 | The system shall implement search, discovery, and storefront experience | SRS §7.4 | Open | AC-0004 |
| FR-0040 | The system shall implement social engagement, ratings, and reviews | SRS §7.5 | Open | AC-0005 |
| FR-0041 | The system shall implement promotional content and media management | SRS §7.6 | Open | AC-0003 |
| FR-0042 | The system shall implement contact, WhatsApp, and sales outcome tracking | SRS §7.7 | Open | AC-0006 |
| FR-0043 | The system shall implement AI marketing studio capabilities | SRS §7.8 | Open | — |
| FR-0044 | The system shall implement vendor education, certification, and business verification | SRS §7.9 | Open | — |
| FR-0045 | The system shall implement subscriptions, listing capacity, and promotions management | SRS §7.10 | Open | — |
| FR-0046 | The system shall implement notifications and communication | SRS §7.11 | Open | AC-0009 |
| FR-0047 | The system shall implement administration, moderation, and support | SRS §7.12 | Open | AC-0007 |
| FR-0048 | The system shall implement analytics and platform intelligence | SRS §7.13 | Open | AC-0009 |
| FR-0049 | The system shall implement PWA, accessibility, and platform experience | SRS §7.14 | Open | AC-0008 |
| FR-0050 | The system shall implement customer support and platform policy enforcement | SRS §7.15 | Open | AC-0009 |

### 2.6 Identity & Account (Master Prompt Additions)

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0051 | The system shall provide one unified user identity | MP §2.2 | Confirmed | AC-0001 |
| FR-0052 | Users shall not be required to select customer/vendor at registration | MP §2.2 | Confirmed | AC-0001 |
| FR-0053 | Anonymous visitors may browse public content | MP §2.2 | Confirmed | AC-0004 |
| FR-0054 | Authentication shall be required for persistent interactions (follows, likes, comments, reviews, saved products) | MP §2.2 | Confirmed | AC-0005 |
| FR-0055 | Existing users shall be able to become vendors through vendor onboarding | MP §2.2 | Confirmed | AC-0001 |
| FR-0056 | Vendors shall continue using platform as ordinary users | MP §2.2 | Confirmed | — |
| FR-0057 | Vendor functionality shall be additional capability, not separate identity system | MP §2.2 | Confirmed | — |

### 2.7 Store Structure (Master Prompt Additions)

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0058 | Each vendor shall have one main store | MP §2.3 | Confirmed | AC-0002 |
| FR-0059 | Vendors may organize business through multiple sub-stores/departments | MP §2.3 | Confirmed | AC-0002 |
| FR-0060 | Main store shall represent overall business identity | MP §2.3 | Confirmed | AC-0002 |
| FR-0061 | Sub-stores shall organize different product categories or business departments | MP §2.3 | Confirmed | AC-0002 |
| FR-0062 | Public vendor profiles shall serve as storefronts | MP §2.3 | Confirmed | AC-0004 |
| FR-0063 | Private vendor dashboards shall manage the business | MP §2.3 | Confirmed | AC-0001 |

### 2.8 Commerce Model (Master Prompt Additions)

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0064 | The platform shall primarily be a product discovery, showcase, and vendor-customer connection platform | MP §2.4 | Confirmed | AC-0004 |
| FR-0065 | Customers shall discover products and contact vendors directly, primarily through WhatsApp | MP §2.4 | Confirmed | AC-0006 |

### 2.9 Social & Discovery (Master Prompt Additions)

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0066 | The system shall support manual sales reporting followed by optional authorized integration | MP §2.5 | Confirmed | AC-0006 |
| FR-0067 | The system shall provide For You and Following discovery feeds | MP §2.6 | Confirmed | AC-0004 |
| FR-0068 | The system shall support product photographs and demonstration videos | MP §2.6 | Confirmed | AC-0003 |
| FR-0069 | The system shall support likes, comments, reviews, follows, saved products | MP §2.6 | Confirmed | AC-0005 |
| FR-0070 | The system shall support store and product discovery | MP §2.6 | Confirmed | AC-0004 |
| FR-0071 | The system shall support product search and category exploration | MP §2.6 | Confirmed | AC-0004 |
| FR-0072 | The system shall support trending and recommended products | MP §2.6 | Confirmed | AC-0004 |
| FR-0073 | The system shall support vendor promotional content | MP §2.6 | Confirmed | AC-0003 |
| FR-0074 | Both mobile and desktop experiences shall share same underlying identity, product, store, business rules, backend | MP §2.6 | Confirmed | AC-0008 |
| FR-0075 | The system shall be a responsive, installable PWA | MP §2.6 | Confirmed | AC-0008 |

### 2.10 Vendor & AI Capabilities (Master Prompt Additions)

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0076 | The system shall provide vendor onboarding | MP §2.7 | Confirmed | AC-0001 |
| FR-0077 | The system shall provide product catalogue management | MP §2.7 | Confirmed | AC-0003 |
| FR-0078 | The system shall provide dynamic category-specific product attributes | MP §2.7 | Confirmed | AC-0003 |
| FR-0079 | The system shall provide vendor analytics | MP §2.7 | Confirmed | AC-0009 |
| FR-0080 | The system shall provide store and product reviews | MP §2.7 | Confirmed | AC-0005 |
| FR-0081 | The system shall provide business verification | MP §2.7 | Confirmed | — |
| FR-0082 | The system shall provide vendor education and training | MP §2.7 | Confirmed | — |
| FR-0083 | The system shall provide vendor training certificates | MP §2.7 | Confirmed | — |
| FR-0084 | The system shall provide AI-generated promotional content | MP §2.7 | Confirmed | — |
| FR-0085 | The system shall provide AI marketing videos with virtual human presenters | MP §2.7 | Confirmed | — |
| FR-0086 | The system shall provide AI-generated scripts, captions, other marketing materials | MP §2.7 | Confirmed | — |
| FR-0087 | The system shall provide optional authorized WhatsApp intelligence | MP §2.7 | Confirmed | — |
| FR-0088 | The system shall provide administrative analytics and platform intelligence | MP §2.7 | Confirmed | AC-0009 |

### 2.11 Monetization (Master Prompt Additions)

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| FR-0089 | Potential monetization: product listing capacity, subscriptions, premium features, advertising, AI generation, advanced analytics | MP §2.8 | Proposed | — |

---

## 3. Requirements by Capability Area

### 3.1 Discovery & Feed Ranking
*See [../04-capabilities/discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md)*
- FR-0001, FR-0002, FR-0004, FR-0005, FR-0009, FR-0011, FR-0020, FR-0021, FR-0022
- FR-0038, FR-0039, FR-0041, FR-0064, FR-0065, FR-0067, FR-0068, FR-0070, FR-0071, FR-0072, FR-0073, FR-0074, FR-0075

### 3.2 Product Catalogue & Storefronts
*See [../04-capabilities/product-catalogue-and-storefronts.md](../04-capabilities/product-catalogue-and-storefronts.md)*
- FR-0003, FR-0007, FR-0008, FR-0009, FR-0011, FR-0013, FR-0014, FR-0021, FR-0022
- FR-0037, FR-0038, FR-0041, FR-0058–FR-0063, FR-0076, FR-0077, FR-0078

### 3.3 Social Engagement & Reviews
*See [../04-capabilities/social-engagement-and-reviews.md](../04-capabilities/social-engagement-and-reviews.md)*
- FR-0010, FR-0014, FR-0039, FR-0040, FR-0069, FR-0070, FR-0080

### 3.4 Vendor Onboarding & Verification
*See [../04-capabilities/vendor-onboarding-verification.md](../04-capabilities/vendor-onboarding-verification.md)*
- FR-0006, FR-0007, FR-0015, FR-0016, FR-0036, FR-0037, FR-0044
- FR-0051–FR-0057, FR-0058–FR-0063, FR-0076, FR-0081, FR-0082, FR-0083

### 3.5 Subscriptions & Monetization
*See [../04-capabilities/subscriptions-monetization.md](../04-capabilities/subscriptions-monetization.md)*
- FR-0018, FR-0030–FR-0035, FR-0045, FR-0089

### 3.6 AI Capabilities
*See [../04-capabilities/ai-capabilities.md](../04-capabilities/ai-capabilities.md)*
- FR-0017, FR-0043, FR-0084–FR-0086

### 3.7 Education & Certification
*See [../04-capabilities/education-certification.md](../04-capabilities/education-certification.md)*
- FR-0015, FR-0016, FR-0044, FR-0082, FR-0083

### 3.8 Analytics & Intelligence
*See [../04-capabilities/analytics-intelligence.md](../04-capabilities/analytics-intelligence.md)*
- FR-0014, FR-0048, FR-0079, FR-0088

### 3.9 WhatsApp Integration
*See [../04-capabilities/whatsapp-integration.md](../04-capabilities/whatsapp-integration.md)*
- FR-0012, FR-0013, FR-0042, FR-0066, FR-0087

### 3.10 Advertising & Creator Campaigns
*See [../04-capabilities/advertising-and-creator-campaigns.md](../04-capabilities/advertising-and-creator-campaigns.md)*
- FR-0032, FR-0035, FR-0089

### 3.11 Media & Content
*See [../03-interfaces/media-content.md](../03-interfaces/media-content.md)*
- FR-0011, FR-0041, FR-0068, FR-0073

### 3.12 Administration & Moderation
*See [../05-security-quality/moderation-trust-safety.md](../05-security-quality/moderation-trust-safety.md)*
- FR-0019, FR-0047, FR-0050

---

## 4. Traceability Summary

| Category | Count | Confirmed | Proposed | Open | Deferred |
|----------|-------|-----------|----------|------|----------|
| Discovery & Browsing | 20 | 18 | 2 | 0 | 0 |
| Identity & Auth | 7 | 7 | 0 | 0 | 0 |
| Authorization | 2 | 2 | 0 | 0 | 0 |
| Vendor Onboarding | 19 | 10 | 6 | 3 | 0 |
| Social & Discovery | 15 | 15 | 0 | 0 | 0 |
| Vendor & AI Capabilities | 14 | 14 | 0 | 0 | 0 |
| Monetization | 11 | 1 | 10 | 0 | 0 |
| **Total** | **88** | **67** | **18** | **3** | **0** |

---

## 5. Cross-References

| Document | Purpose |
|----------|---------|
| [acceptance-criteria.md](acceptance-criteria.md) | Testable acceptance criteria (AC-XXXX) |
| [user-stories.md](user-stories.md) | User stories (US-XXXX) linked to requirements |
| [business-rules.md](business-rules.md) | Business rules (BR-XXXX) |
| [constraints.md](constraints.md) | Constraints (CON-XXXX) |
| [non-functional-requirements.md](non-functional-requirements.md) | NFR-XXXX |
| [../00-governance/traceability.md](../00-governance/traceability.md) | Full traceability matrix |
| [../04-capabilities/](../04-capabilities/) | Detailed capability specifications |

---

*This document reflects requirements from SRS v0.1 and master.prompt.md. Requirement IDs are stable and preserved across documentation updates.*