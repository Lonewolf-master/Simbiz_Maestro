# Product Scope — In-Scope and Out-of-Scope

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2026-12-12

---

## 1. Purpose

This document defines the explicit boundaries of the Local Goods Discovery & Vendor Commerce Platform. It serves as the authoritative reference for what is included in the product and what is explicitly excluded. These boundaries are based on approved decisions (see [decision-log.md](../00-governance/decision-log.md)) and must not be expanded without explicit Product Owner approval.

---

## 2. In-Scope Capabilities

The following capabilities are **in scope** for the platform. Each maps to functional requirements in [requirements.md](requirements.md) and capability specifications in [../04-capabilities/](../04-capabilities/).

### 2.1 Discovery & Browsing (Anonymous & Authenticated)

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Anonymous Product Browsing** | View products, stores, categories without account | FR-0005 |
| **Anonymous Store Browsing** | View public vendor profiles and storefronts | FR-0005 |
| **Product Search** | Keyword search across product names, descriptions | FR-0039, FR-0071 |
| **Category Exploration** | Browse products by category hierarchy | FR-0039, FR-0071 |
| **For You Feed** | Algorithmic personalized product recommendations (mobile) | FR-0067, FR-0072 |
| **Following Feed** | Chronological feed from followed stores (mobile) | FR-0067 |
| **Trending Products** | Popular/recommended products surfaced in feeds | FR-0072 |
| **Store Discovery** | Find stores by location, category, popularity | FR-0070 |
| **Product Detail View** | Full product info: images, videos, attributes, price, variants | FR-0008, FR-0038 |
| **Store Detail View** | Store profile, products, reviews, contact info | FR-0009, FR-0062 |

### 2.2 Identity & Access

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Unified Registration** | Single account creation (email/phone) | FR-0006, FR-0023, FR-0051 |
| **No Role Selection at Sign-Up** | User not classified as customer/vendor initially | FR-0024, FR-0052 |
| **Anonymous Access** | Browse public content without authentication | FR-0026, FR-0053 |
| **Authenticated Social Actions** | Follow, like, comment, save, review require account | FR-0027, FR-0054 |
| **Vendor Onboarding** | Registered user becomes vendor via onboarding flow | FR-0006, FR-0024, FR-0055 |
| **Vendor Retains User Capabilities** | Vendor can still browse, follow, like, review | FR-0025, FR-0056 |
| **Vendor Capability = Additive** | Not a separate identity system | FR-0024, FR-0057 |

### 2.3 Store Management

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Main Store Creation** | One main store per vendor (overall business identity) | FR-0007, FR-0058, FR-0060 |
| **Sub-Store Creation** | Multiple sub-stores/departments under main store | FR-0007, FR-0059, FR-0061 |
| **Store Profile Management** | Name, description, logo, cover, location, hours, contact | FR-0007 |
| **Public Storefront URLs** | Canonical shareable URLs for main store and sub-stores | FR-0009, FR-0062 |
| **Private Vendor Dashboard** | Manage stores, products, analytics, settings | FR-0063 |

### 2.4 Product Catalogue (Physical Goods Only)

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Product CRUD** | Create, edit, publish, archive, delete products | FR-0008, FR-0037 |
| **Dynamic Category Attributes** | Category-specific attributes via JSONB (validated) | FR-0022, FR-0078, DB-0012 |
| **Product Media** | Multiple images + demonstration videos per product | FR-0008, FR-0035, FR-0068 |
| **Product Variants** | Size, color, etc. with own price, attributes, media, stock | FR-0036, FR-0038 |
| **Availability Status** | In stock, out of stock, limited, made-to-order | FR-0008, FR-0038 |
| **Pricing** | Price in configured currency (FCFA/XAF default) | FR-0038, DB-0030 |
| **Category Management** | Admin-configurable categories; extensible without code changes | FR-0022, FR-0078 |
| **Physical Goods Categories** | Electronics, clothing, groceries, furniture, household, personal-care, agricultural, etc. | FR-0021, FR-0034 |

### 2.5 Social Engagement

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Follow Stores** | User follows vendor stores (main or sub-store) | FR-0010, FR-0069 |
| **Like Products** | User likes individual products | FR-0010, FR-0069 |
| **Comment on Products** | Public comments on product pages | FR-0010 |
| **Save Products** | User saves products for later reference | FR-0010 |
| **Product Reviews** | Rating + text review for purchased/experienced products | FR-0010, FR-0080 |
| **Store Reviews** | Rating + text review for overall store experience | FR-0010, FR-0080 |
| **Review Moderation** | Report, duplicate detection, rate limits, transparent enforcement | BR-0011 |

### 2.6 Promotional Media & Content

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Product Demonstration Videos** | Short-form videos showing product in use | FR-0011, FR-0068 |
| **Vendor Promotional Content** | Brand content, announcements, offers | FR-0011, FR-0073 |
| **Media Upload & Processing** | Image/video upload, transcoding, thumbnail generation | FR-0035, FR-0041 |
| **Content Policies** | Prohibited content, copyright, community guidelines | FR-0019, FR-0047 |

### 2.7 Vendor-Customer Contact (WhatsApp)

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Click-to-Chat Links** | `wa.me` deep links on product/store pages | FR-0012, FR-0042, FR-0065, FR-0066 |
| **Contact Tracking** | Click events recorded as inquiries (not sales) | FR-0013, FR-0042 |
| **Manual Outcome Reporting** | Vendor reports inquiry → confirmed sale | FR-0013 |
| **Authorized WhatsApp API** | Optional: message ingestion, templates, analytics (deferred) | FR-0012, FR-0087, UC-08 |

### 2.8 Analytics & Intelligence

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Vendor Analytics Dashboard** | Views, clicks, follows, inquiries, sales reports per store/product | FR-0014, FR-0079 |
| **Platform Intelligence (Admin)** | Aggregated trends, category performance, vendor adoption | FR-0014, FR-0088 |
| **Privacy-Conscious Events** | Anonymous session IDs separated; no message content stored | SEC-0001–SEC-0006 |
| **Metric Definitions** | Documented definitions to prevent misleading dashboards | SEC-0005 |

### 2.9 Vendor Education & Verification

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Course Catalogue** | Structured learning modules for vendors | FR-0015, FR-0082 |
| **Assessments** | Quizzes, practical evaluations | FR-0015 |
| **Training Certificates** | Awarded on course completion; indicates digital capability | FR-0015, FR-0083 |
| **Business Verification** | Distinct process confirming legal identity/registration | FR-0016, FR-0081 |
| **Separate Trust Signals** | "Verified Business" ≠ "Certified Vendor" (DEC-0007) | BR-0013–BR-0016 |

### 2.10 AI Marketing Studio (Optional, Governed)

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Script/Caption Generation** | AI-generated marketing copy | FR-0017, FR-0086 |
| **Poster Generation** | AI-generated promotional images | FR-0017, FR-0084 |
| **Voiceover Generation** | AI-generated audio for videos | FR-0017, FR-0084 |
| **AI Presenter Videos** | Virtual human presenter videos (deferred from MVP) | FR-0017, FR-0085 |
| **Governance Controls** | Rights verification, labeling, vendor review, reporting | SEC-0019–SEC-0024 |

### 2.11 Monetization (Configurable, Value-First)

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Listing Capacity Limits** | Free allowance + paid tiers for more products | FR-0030, FR-0089 |
| **Subscription Plans** | Premium storefront customization, vendor tools | FR-0031, FR-0089 |
| **Sponsored Placements** | Featured products/stores, clearly labelled | FR-0032, FR-0089 |
| **Advanced Analytics** | Premium insights and benchmarks | FR-0033, FR-0089 |
| **AI Generation Credits** | Packages for AI marketing content | FR-0034, FR-0089 |
| **Creator Campaigns** | Optional promotional campaign management (deferred) | FR-0035, FR-0089 |

### 2.12 Administration & Moderation

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Content Moderation** | Review reports, moderate prohibited listings/content | FR-0019, FR-0047, AC-0007 |
| **User Support** | Support tickets, FAQ, help center | FR-0019, FR-0050 |
| **Notifications** | In-app, email, SMS, push for relevant events | FR-0011, FR-0046 |
| **Audit Logging** | Sensitive admin/business actions logged append-only | SEC-0015 |
| **Platform Configuration** | Feature flags, commercial parameters, category management | FR-0019 |

### 2.13 Platform Experience

| Capability | Description | Requirements |
|------------|-------------|--------------|
| **Responsive PWA** | Works on mobile and desktop browsers | FR-0020, FR-0075 |
| **Installable** | Home screen installation, app-like experience | FR-0020, FR-0075 |
| **Offline Caching** | Core browsing available offline | FR-0049 |
| **Mobile: Social-First** | TikTok-inspired For You/Following feeds | CON-0051, FR-0067 |
| **Desktop: Structured Catalogue** | Traditional commerce browsing experience | CON-0052, FR-0074 |
| **Shared Backend** | Same identity, products, stores, rules, backend | FR-0074 |

---

## 3. Out-of-Scope (Explicitly Excluded)

The following are **explicitly out of scope** and must not be implemented without a formal scope change approved by the Product Owner.

### 3.1 Services (Any Kind)

| Excluded | Examples | Reference |
|----------|----------|-----------|
| **Service Listings** | Barbering, hairdressing, beauty services | CON-0003, CON-0040 |
| | Photography, videography | CON-0003, CON-0040 |
| | Mechanics, vehicle repair | CON-0003, CON-0040 |
| | Electrical installation, plumbing | CON-0003, CON-0040, CON-0041 |
| | Graphic design, web development, consulting | CON-0003, CON-0040, CON-0041 |
| | Repair services (phone, appliance, etc.) | CON-0003, CON-0040 |
| | Tutoring, coaching, training services | CON-0003, CON-0040 |
| | Delivery/logistics services | CON-0003, CON-0040 |
| **Service Booking** | Appointment scheduling, calendar management | CON-0004, CON-0042 |
| **Service Quotations** | Quote requests, estimates, proposals | CON-0004, CON-0042 |
| **Provider Dispatch** | Assigning service providers to jobs | CON-0004, CON-0042 |

### 3.2 Buyer-Facing Transaction Features

| Excluded | Reason | Reference |
|----------|--------|-----------|
| **Shopping Cart** | No multi-product checkout | CON-0005, CON-0044 |
| **Checkout Flow** | No payment processing for goods | CON-0005, CON-0044 |
| **Platform-Managed Orders** | No order lifecycle management | CON-0005, CON-0044 |
| **Payment Processing** | No buyer-to-vendor payments | CON-0005, CON-0044 |
| **Delivery Management** | No shipping, courier assignment, tracking | CON-0006, CON-0044 |
| **Fulfillment** | No pick/pack/ship workflows | CON-0006, CON-0044 |
| **Returns/Refunds** | No return logistics or refund processing | CON-0006, CON-0044 |
| **Order History (Buyer)** | No buyer order records on platform | CON-0005, CON-0044 |

### 3.3 WhatsApp Misconceptions

| Misconception | Reality | Reference |
|---------------|---------|-----------|
| Click = Inquiry | Click tracked separately; inquiry requires vendor confirmation | CON-0007, CON-0033, CON-0046 |
| Click = Sale | Sale requires explicit vendor confirmation | CON-0011, CON-0050 |
| Platform Reads Chats | Click-to-chat gives no access; authorized API required | CON-0008, CON-0048 |
| AI Infers Purchase | AI outputs advisory only; never auto-confirm sales | CON-0011, CON-0050, SEC-0022 |

### 3.4 Trust & Verification Misconceptions

| Misconception | Reality | Reference |
|---------------|---------|-----------|
| Training Certificate = Business Registration | Separate processes, separate signals | CON-0010, CON-0035, CON-0053 |
| Verified Business = Quality Guarantee | No guarantee of product quality/solvency | BR-0016 |
| Certified Vendor = Legal Compliance | Indicates digital capability only | BR-0013–BR-0016 |

### 3.5 Technical Boundaries

| Excluded | Reason | Reference |
|----------|--------|-----------|
| Media Binaries in Relational DB | Use object storage + CDN | CON-0036 |
| Fixed Columns per Category Spec | Use JSONB + attribute definitions | CON-0037 |
| Microservices/K8s Prematurely | Only when justified by scale/ops capability | CON-0038, CON-0055, CON-0056 |
| Hardcoded Commercial Parameters | All prices, limits, credits configurable | CON-0027, CON-0039, CON-0054 |

### 3.6 Other Explicit Exclusions

| Excluded | Reference |
|----------|-----------|
| Digital goods, downloadable products, licenses | SRS §3.4 (physical goods only) |
| Cryptocurrency/blockchain features | Not in requirements |
| Multi-vendor cart (marketplace-style) | CON-0044 |
| Buyer loyalty programs (platform-managed) | Out of scope |
| Vendor-to-vendor wholesale/B2B | Not in scope |
| Franchise/multi-location management | Sub-stores cover departments, not independent locations |
| Real-time chat/messaging (platform-native) | WhatsApp is contact method |
| Live streaming / live selling | Not in scope |

---

## 4. Scope Change Process

Any addition to in-scope capabilities or removal from out-of-scope requires:

1. **Formal Request** — Documented proposal with business justification
2. **Impact Analysis** — Architecture, data model, timeline, cost, risk
3. **Product Owner Approval** — Explicit written approval
4. **Decision Log Entry** — Recorded in [decision-log.md](../00-governance/decision-log.md) with DEC-XXXX ID
5. **Documentation Updates** — All affected documents updated (traceability matrix, requirements, scope, architecture)
6. **Communication** — Stakeholders notified of scope change

---

## 5. MVP Scope (Pilot)

The initial pilot (MVP) includes a subset of in-scope capabilities. See [roadmap-and-releases.md](roadmap-and-releases.md) for phased delivery.

### MVP Exclusions (Deferred to Post-MVP)

| Capability | Deferral Reason | Reference |
|------------|-----------------|-----------|
| AI Presenter Videos | Complexity, cost, governance | CON-0030, SRS §18.1 |
| Creator Campaigns | Requires creator ecosystem | CON-0030, SRS §18.1 |
| Advanced Training/Certification | Core education first | CON-0030, SRS §18.1 |
| Advanced Subscription Billing | Value-first; pilot free | CON-0030, SRS §18.1 |
| Authorized WhatsApp Ingestion | Vendor onboarding, Meta approval | CON-0030, SRS §18.1 |
| Sophisticated Predictive Analytics | Basic analytics first | CON-0030, SRS §18.1 |

---

## 6. Cross-References

| Document | Purpose |
|----------|---------|
| [platform-overview.md](platform-overview.md) | High-level vision and positioning |
| [requirements.md](requirements.md) | Complete functional requirements |
| [constraints.md](constraints.md) | Technical, legal, operational constraints |
| [../04-capabilities/](../04-capabilities/) | Detailed capability specifications |
| [../00-governance/decision-log.md](../00-governance/decision-log.md) | Approved decisions establishing scope |
| [../00-governance/traceability.md](../00-governance/traceability.md) | Requirement traceability |

---

*This document reflects decisions recorded in [decision-log.md](../00-governance/decision-log.md). Any scope change must follow the process in Section 4 and be recorded in the decision log.*