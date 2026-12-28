# Platform Overview

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Product Vision

The Local Goods Discovery & Vendor Commerce Platform (working name: **SiMBBiZ Vitrigo**) enables African local vendors to publish, showcase, demonstrate, and promote their physical goods to nearby and interested customers, and helps customers discover relevant local stores and products.

### 1.1 Core Value Proposition

| For Vendors | For Customers |
|-------------|---------------|
| Create a shareable digital storefront without building a website | Discover relevant physical products and stores nearby |
| Showcase products with photos, videos, and dynamic attributes | Browse personalized feeds (For You / Following) |
| Connect directly with interested buyers via WhatsApp | Contact vendors instantly via click-to-chat |
| Access analytics on store and product engagement | Save products, follow stores, leave reviews |
| Build digital capability through education and training | Explore trending and recommended products |
| Optional AI marketing studio for promotional content | Trust signals: verified business, certified vendor |

### 1.2 Product Positioning

**This platform is a discovery and connection platform, not a marketplace.**

| What We Are | What We Are Not |
|-------------|-----------------|
| Product discovery platform | End-to-end marketplace with checkout |
| Vendor storefront and showcase | Shopping cart / payment processor |
| Customer-vendor connection tool | Order management / fulfillment system |
| Social commerce discovery | Delivery / logistics platform |
| Vendor education and analytics | Service booking platform |

> **Key Principle** (DEC-0002): The actual buyer-to-vendor transaction happens **outside** the platform. Customers contact vendors directly, primarily through WhatsApp. Vendor-to-platform payments (subscriptions, AI credits) are separate from customer goods payments.

---

## 2. Product Scope

### 2.1 In-Scope Capabilities

| Capability | Description | Reference |
|------------|-------------|-----------|
| **Anonymous Discovery** | Browse, search, filter products and stores without account | FR-0005, FR-0064 |
| **Unified Identity** | Single account; vendor capability added via onboarding | FR-0006, FR-0023–FR-0027, FR-0051–FR-0057 |
| **Store Management** | One main store + multiple sub-stores per vendor | FR-0007, FR-0058–FR-0063 |
| **Product Catalogue** | Physical goods with dynamic category attributes, media, variants | FR-0008, FR-0021, FR-0022, FR-0077, FR-0078 |
| **Public Storefronts** | Shareable product/store URLs; public vendor profiles | FR-0009, FR-0062 |
| **Social Engagement** | Follows, likes, comments, saves, product/store reviews | FR-0010, FR-0069, FR-0080 |
| **Promotional Media** | Short-form product demos, vendor promotional content | FR-0011, FR-0068, FR-0073 |
| **WhatsApp Contact** | Click-to-chat links; optional authorized API integration | FR-0012, FR-0042, FR-0065, FR-0066, FR-0087 |
| **Outcome Tracking** | Basic inquiry/sales reporting with vendor confirmation | FR-0013 |
| **Analytics** | Vendor analytics + aggregated platform intelligence | FR-0014, FR-0079, FR-0088 |
| **Education** | Vendor courses, assessments, training certificates | FR-0015, FR-0082, FR-0083 |
| **Verification** | Business identity verification (distinct from training) | FR-0016, FR-0081 |
| **AI Marketing** | Scripts, captions, posters, voiceovers, presenter videos | FR-0017, FR-0084–FR-0086 |
| **Monetization** | Listing limits, subscriptions, promotions, AI credits | FR-0018, FR-0030–FR-0035, FR-0089 |
| **Administration** | Moderation, support, notifications, audit, configuration | FR-0019 |
| **PWA** | Responsive, installable web app for mobile & desktop | FR-0020, FR-0075 |

### 2.2 Out-of-Scope (Explicitly Excluded)

| Excluded Capability | Reason | Reference |
|---------------------|--------|-----------|
| Service listings (any kind) | Different data model, fulfillment, trust | CON-0003, CON-0040 |
| Service booking/appointments | Out of scope for physical goods | CON-0004, CON-0042 |
| Buyer checkout & payment | Platform does not process transactions | CON-0005, CON-0044 |
| Platform-managed delivery/fulfillment | Vendors handle logistics | CON-0006, CON-0044 |
| Returns/logistics management | Outside platform responsibility | CON-0006, CON-0044 |
| "Verified purchase" from WhatsApp click | Click ≠ inquiry ≠ sale | CON-0007, CON-0033, CON-0046 |
| Access to private WhatsApp chats | Requires authorized integration only | CON-0008, CON-0048 |
| Unauthorized third-party video use | Copyright/compliance | CON-0009 |
| Training certificate = business registration | Distinct concepts (DEC-0007) | CON-0010, CON-0035, CON-0053 |
| AI-inferred purchase intent as sale | Requires vendor confirmation | CON-0011, CON-0050 |
| Mixing vendor/platform payments with goods payments | Separate billing domains | CON-0012, CON-0045 |

---

## 3. Business Objectives

| ID | Objective | Description | Status |
|----|-----------|-------------|--------|
| BR-0001 | Vendor Digital Storefront | Enable vendors to create shareable digital storefront without own website | Confirmed |
| BR-0002 | Customer Discovery | Help customers discover relevant physical products, stores, demonstrations | Confirmed |
| BR-0003 | Low-Friction Adoption | Free pilot onboarding; value-first approach | Confirmed |
| BR-0004 | Vendor Education | Improve vendor digital capability through education and training | Confirmed |
| BR-0005 | Useful Analytics | Provide store, product, engagement analytics to vendors | Confirmed |
| BR-0006 | Platform Intelligence | Use aggregated privacy-conscious activity for platform decisions | Confirmed |
| BR-0007 | Configurable Monetization | Optional revenue: listing capacity, subscriptions, AI credits, analytics, promotions | Confirmed |
| BR-0008 | Modular Foundation | Architecture evolvable to independently scalable services | Confirmed |
| BR-0009 | Value-First | Demonstrate value before monetization; pilot vendors not assumed to pay | Confirmed |
| BR-0010 | Tested Willingness to Pay | Paid plans only after value and willingness validated | Confirmed |

---

## 4. Success Measures

> **Status: Open** — To be defined with Product Owner

| Metric Category | Candidate Measures | Target | Status |
|-----------------|-------------------|--------|--------|
| **Vendor Adoption** | Pilot vendors registered & onboarded | 70–80 | Pilot target |
| **Vendor Activation** | Vendors with ≥5 published products | TBD | Open |
| **Customer Engagement** | Monthly active users (browsing) | TBD | Open |
| **Discovery Effectiveness** | Click-to-chat rate per product view | TBD | Open |
| **Vendor Retention** | Active vendors at 30/60/90 days | TBD | Open |
| **Content Quality** | Products with media + complete attributes | TBD | Open |
| **Trust Signals** | Verified Business / Certified Vendor rates | TBD | Open |
| **Platform Health** | API latency, error rates, uptime | TBD | Open |

*See [success-metrics.md](success-metrics.md) for detailed KPI definitions once approved.*

---

## 5. Target Market & Assumptions

| Assumption | Detail | Reference |
|------------|--------|-----------|
| **First Market** | Cameroon | CON-0014 |
| **Pilot Cohort** | ~70–80 vendors agreed to participate | CON-0014 |
| **Vendor Transaction Handling** | Vendors manage conversations & transactions off-platform | CON-0015 |
| **WhatsApp Importance** | Primary but not sole contact method | CON-0016 |
| **Delivery Target** | Responsive PWA installable on mobile/desktop | CON-0017 |
| **Language** | English initial; French and others need confirmation | CON-0018 |
| **Currency** | FCFA/XAF default; multi-currency possible in data model | CON-0019 |

---

## 6. Key Architectural Principles

| Principle | Description | Reference |
|-----------|-------------|-----------|
| **Modular Monolith First** | Clear domain boundaries; extract services only when justified | DEC-0008, ADR-0001 |
| **Configurable Commercial Parameters** | Prices, limits, credits in config, not code | DEC-0006, CON-0027, CON-0039, CON-0054 |
| **Unified Identity** | One account; vendor capability additive | DEC-0001 |
| **Discovery-Only Commerce** | No checkout, payments, delivery | DEC-0002 |
| **Physical Goods Only** | No services | DEC-0003 |
| **PostgreSQL + JSONB + Object Storage** | Relational integrity + flexible attributes | DEC-0009 |
| **PWA Primary Delivery** | Single codebase, mobile + desktop | DEC-0010 |
| **Privacy-First Analytics** | Event-driven, aggregated, anonymous-separated | DEC-0011 |
| **AI Governance** | Rights, labeling, review, reporting | DEC-0012 |

---

## 7. Cross-References

| Document | Purpose |
|----------|---------|
| [product-scope.md](product-scope.md) | Detailed in/out of scope boundaries |
| [stakeholders-roles-permissions.md](stakeholders-roles-permissions.md) | Actors, identity model, permission matrix |
| [requirements.md](requirements.md) | Complete functional requirements (FR-XXXX) |
| [business-rules.md](business-rules.md) | Business rules (BR-XXXX) |
| [constraints.md](constraints.md) | Technical, legal, operational constraints (CON-XXXX) |
| [roadmap-and-releases.md](roadmap-and-releases.md) | Phased delivery plan |
| [../02-domain-design/architecture.md](../02-domain-design/architecture.md) | Logical architecture and module boundaries |
| [../04-capabilities/](../04-capabilities/) | Feature capability specifications |

---

## 8. Open Questions

| Question | Impact | Status |
|----------|--------|--------|
| Final success metrics/KPIs | Defines pilot acceptance | Open |
| Additional languages beyond English | Localization scope | Open |
| Multi-currency requirements | Data model, display | Open |
| Exact pilot vendor count | Capacity planning | ~70–80 (SRS) |

---

*This document reflects decisions recorded in [decision-log.md](../00-governance/decision-log.md) and requirements traced in [traceability.md](../00-governance/traceability.md).*