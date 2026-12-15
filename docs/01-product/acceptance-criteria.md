# Acceptance Criteria

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document contains acceptance criteria (AC-XXXX) for the Local Goods Discovery & Vendor Commerce Platform. Each criterion is testable, measurable, and maps to a functional requirement FR-XXXX and/or user story US-XXXX.

### 1.1 Acceptance Criteria ID Convention

- **Prefix**: `AC` (Acceptance Criterion)
- **Format**: `AC-NNNN` (sequential, gaps left for insertions)
- **Stability**: IDs never renumbered; preserved across document moves

### 1.2 Criteria Format

| Field | Description |
|-------|-------------|
| **Criterion** | Clear, testable statement of the required behavior |
| **When** | Context/precondition for the test |
| **Then** | Expected outcome |
| **Mapped FR** | Linked functional requirement FR-XXXX |
| **Mapped US** | Linked user story US-XXXX |
| **Priority** | Must have / Should have / Could have |

---

## 2. Acceptance Criteria by Capability Area

### 2.1 Discovery & Browsing

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0001 | Anonymous visitor can browse products without authentication | Visitor lands on product browse page | Product list displays without login required | FR-0005 | US-0001 | Must have |
| AC-0002 | Product search returns relevant results | User enters keyword in search field | Search results page shows matching products with scores | FR-0039, FR-0071 | US-0002 | Must have |
| AC-0003 | Category filter narrows results | User selects a category from filter options | Product list shows only products in selected category | FR-0039, FR-0071 | US-0003 | Must have |
| AC-0004 | For You feed displays personalized recommendations | Registered user opens For You feed | Feed shows algorithmically selected products based on engagement history | FR-0067, FR-0072 | US-0004 | Must have |
| AC-0005 | Following feed displays followed stores | Registered user opens Following feed | Feed shows chronological posts from followed stores only | FR-0067 | US-0005 | Must have |
| AC-0006 | Trending products appear in feeds | Platform calculates engagement metrics | Popular products surfaced in For You/Following feeds | FR-0072 | US-0006 | Should have |
| AC-0007 | Store discovery shows nearby stores | User enters location or selects area | List of stores in that geographic area displayed | FR-0070 | US-0007 | Must have |
| AC-0008 | Product detail page shows complete info | User views product detail | Images, videos, dynamic attributes, pricing, variants, availability displayed | FR-0008, FR-0038 | US-0008 | Must have |
| AC-0009 | Store detail page shows full profile | User views store detail | Store name, description, logo, products, reviews, contact info displayed | FR-0009, FR-0062 | US-0009 | Must have |

### 2.2 Identity & Access

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0010 | Unified account registration without role selection | Anonymous clicks Sign Up | Account created; user not classified as customer/vendor initially | FR-0023, FR-0051 | US-0010 | Must have |
| AC-0011 | Anonymous browsing works without account | Visitor navigates platform | Full browse, search, filter functionality available without login | FR-0026, FR-0053 | US-0011 | Must have |
| AC-0012 | Vendor onboarding flow completes | Registered user completes onboarding | Vendor capabilities unlocked; user retains all ordinary user capabilities | FR-0024, FR-0055 | US-0012 | Must have |
| AC-0013 | Vendor retains user capabilities after onboarding | User becomes vendor | Can still browse, follow, like, comment, save, review as before | FR-0025, FR-0056 | US-0013 | Must have |
| AC-0014 | Social actions require authentication | Unauthenticated user tries to follow | Follow dialog prompts login; action not persisted without account | FR-0027, FR-0054 | US-0014 | Must have |

### 2.3 Store Management

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0015 | Main store creation succeeds | Vendor completes store creation flow | Main store created with overall business identity; shareable URL generated | FR-0007, FR-0058 | US-0015 | Must have |
| AC-0016 | Sub-store/department creation works | Vendor creates sub-store | Sub-store created under main store; can organize by product category or department | FR-0007, FR-0059, FR-0061 | US-0016 | Should have |
| AC-0017 | Store profile editing works | Vendor updates store profile | Store name, description, logo, cover, location, hours, contact updated and persisted | FR-0007 | US-0017 | Should have |
| AC-0018 | Shareable store URL generated | Vendor requests shareable URL | Canonical URL for main store or sub-store generated and shareable | FR-0009, FR-0062 | US-0018 | Must have |
| AC-0019 | Private vendor dashboard accessible | Vendor logs in | Dashboard shows store management, products, analytics, settings sections | FR-0063 | US-0019 | Must have |

### 2.4 Product Catalogue

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0020 | Product creation with all fields | Vendor creates new product | Product includes images, videos, dynamic category attributes, variants with own price/attributes/media/stock, pricing, availability status | FR-0008, FR-0037, FR-0077, FR-0078 | US-0020 | Must have |
| AC-0021 | Product editing works | Vendor edits existing product | All product fields (price, attributes, media, variants, availability) update and persist | FR-0008, FR-0037 | US-0021 | Must have |
| AC-0022 | Publish/unpublish controls visibility | Vendor toggles publish status | Published products appear in browse; archived products removed from browse but retain data | FR-0008 | US-0022 | Should have |
| AC-0023 | Product variants display correctly | User views product with variants | Variants show size/color options with individual pricing, attributes, media, stock levels | FR-0038 | US-0023 | Must have |
| AC-0024 | Availability status shown | User views product | In stock, out of stock, limited, made-to-order status clearly indicated | FR-0038 | US-0024 | Must have |

### 2.5 Social Engagement

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0025 | Follow store works | User clicks Follow on store page | Store added to user's Following feed; follow count increments | FR-0010, FR-0069 | US-0025 | Must have |
| AC-0026 | Like product works | User clicks Like on product | Like count increments; like recorded against user/product | FR-0010, FR-0069 | US-0026 | Must have |
| AC-0027 | Comment on product works | User submits comment | Comment appears on product page with user display name and timestamp | FR-0010 | US-0027 | Should have |
| AC-0028 | Save product works | User clicks Save | Product saved to user's saved collection; accessible later | FR-0010 | US-0028 | Must have |
| AC-0029 | Product review posted | User submits rating + text | Review appears on product page with rating, text, user display name, and timestamp | FR-0080 | US-0029 | Should have |
| AC-0030 | Store review posted | User submits rating + text | Review appears on store page with rating, text, user display name, and timestamp | FR-0080 | US-0030 | Should have |
| AC-0031 | Review moderation removes inappropriate content | Moderator flags review | Inappropriate review removed; user notified; reason logged | FR-0019 | US-0031 | Should have |

### 2.6 Promotional Media

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0032 | Product images upload and display | Vendor uploads images | Images optimized, delivered via CDN, displayed on product page | FR-0035, FR-0041 | US-0032 | Must have |
| AC-0033 | Demonstration videos upload and display | Vendor uploads video | Video transcoded to multiple resolutions, thumbnail generated, plays on product page | FR-0011, FR-0068 | US-0033 | Must have |
| AC-0034 | Product media gallery displays | User views product | All product images and videos displayed in gallery thumbnails | FR-0008 | US-0034 | Must have |
| AC-0035 | AI marketing content generated | Vendor uses AI studio | Script/caption/poster/voiceover/presenter video generated per governance controls | FR-0017, FR-0084–FR-0086 | US-0035 | Could have |

### 2.7 Vendor-Customer Contact

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0036 | WhatsApp click-to-chat link works | User clicks Wa.me link on product/store | WhatsApp app opens (or web.whatsapp.com) with pre-filled message to vendor | FR-0012, FR-0042, FR-0065, FR-0066 | US-0036 | Must have |
| AC-0037 | Inquiry click tracked | Vendor views analytics | Click-to-chat event recorded as inquiry (not sale) in vendor dashboard | FR-0013, FR-0042 | US-0037 | Must have |
| AC-0038 | Sales outcome can be reported | Vendor reports confirmed sale | Sale outcome recorded against the inquiry; platform updates accordingly | FR-0013 | US-0038 | Could have |

### 2.8 Analytics & Intelligence

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0039 | Vendor analytics dashboard displays metrics | Vendor opens analytics dashboard | Views, clicks, follows, inquiries per store/product displayed with charts/tables | FR-0014, FR-0079 | US-0039 | Must have |
| AC-0040 | Platform intelligence (admin) displays aggregated trends | Admin views platform intelligence | Aggregated trends, category performance, vendor adoption shown; no raw data | FR-0014, FR-0088 | US-0040 | Should have |
| AC-0041 | Analytics use privacy-conscious events | Any user interacts with platform | Only anonymous session IDs; no message bodies or sensitive personal details stored | SEC-0001–SEC-0006 | US-0041 | Must have |

### 2.9 Vendor Education & Verification

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0042 | Course catalogue browsable | Vendor opens course catalogue | Structured learning modules displayed with descriptions, durations, assessments | FR-0015, FR-0082 | US-0042 | Should have |
| AC-0043 | Course completion awards certificate | Vendor completes course with assessment | Training certificate generated and displayed in vendor profile | FR-0083 | US-0043 | Should have |
| AC-0044 | Business verification process works | Vendor submits business verification | "Verified Business" status displayed on vendor profile (distinct from training certificate) | FR-0016, FR-0081 | US-0044 | Should have |
| AC-0045 | Training certificate shows digital capability | Vendor has training certificate | Certificate displayed indicating completion of courses and assessments | FR-0083 | US-0045 | Could have |

### 2.10 AI Marketing Studio

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0046 | Marketing script generated | Vendor requests script generation | AI generates marketing script for product promotion; vendor can edit/reject | FR-0086 | US-0046 | Could have |
| AC-0047 | AI poster generated | Vendor requests poster generation | AI generates promotional poster image; vendor can edit/reject | FR-0084 | US-0047 | Could have |
| AC-0048 | Voiceover generated | Vendor requests voiceover | AI generates audio voiceover for product video; vendor can edit/reject | FR-0084 | US-0048 | Could have |
| AC-0049 | AI presenter video generated | Vendor requests presenter video | AI generates virtual human presenter video; vendor can edit/reject (deferred from MVP) | FR-0085 | US-0049 | Deferred |

### 2.11 Monetization

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0050 | Listing capacity limits displayed | Vendor views account | Current free allowance and paid tier options shown with product counts | FR-0030, FR-0089 | US-0050 | Should have |
| AC-0051 | Premium plan subscription works | Vendor subscribes to premium plan | Plan activated; premium storefront customization and vendor tools unlocked | FR-0031, FR-0089 | US-0051 | Could have |
| AC-0052 | Featured placement purchased | Vendor buys featured placement | Product/store marked as featured with clear "sponsored" label | FR-0032, FR-0089 | US-0052 | Could have |

### 2.12 Administration & Moderation

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0053 | Report inappropriate content works | User reports content | Report submitted; moderator receives notification; action taken per moderation rules | FR-0019 | US-0053 | Must have |
| AC-0054 | Support contact works | User contacts support | Support ticket created; response SLA begins; user receives ticket ID | FR-0050 | US-0054 | Must have |
| AC-0055 | Platform configuration manageable | Admin adjusts feature flags, commercial parameters | Changes applied immediately or per config refresh; all parameters configurable via flags | FR-0019 | US-0055 | Should have |

### 2.13 Platform Experience

| ID | Criterion | When | Then | Mapped FR | Mapped US | Priority |
|----|-----------|------|------|-----------|-----------|----------|
| AC-0056 | PWA installs on mobile | User clicks Install on mobile browser | PWA installed to home screen; app-like experience launches | FR-0020, FR-0075 | US-0056 | Must have |
| AC-0057 | PWA installs on desktop | User clicks Install on desktop browser | PWA installed; runs in its own window separate from browser tab | FR-0020, FR-0075 | US-0057 | Must have |
| AC-0058 | Offline browsing works | User opens PWA without internet | Previously viewed products and stores accessible from cache | FR-0049 | US-0058 | Could have |

---

## 3. Cross-References

| Document | Purpose |
|----------|---------|
| [requirements.md](requirements.md) | Functional requirements (FR-XXXX) each criterion maps to |
| [user-stories.md](user-stories.md) | User stories (US-XXXX) each criterion supports |
| [business-rules.md](business-rules.md) | Business rules (BR-XXXX) affecting criterion validity |
| [constraints.md](constraints.md) | Technical, legal, operational constraints on criteria |
| [non-functional-requirements.md](non-functional-requirements.md) | NFR-XXXX affecting criterion performance and quality |
| [stakeholders-roles-permissions.md](stakeholders-roles-permissions.md) | User roles and permissions each criterion depends on |
| [decision-log.md](../00-governance/decision-log.md) | Approved decisions each criterion implements |

---

*This document reflects requirements from SRS v0.1 and master.prompt.md. Acceptance criterion IDs are stable and preserved across documentation updates.*