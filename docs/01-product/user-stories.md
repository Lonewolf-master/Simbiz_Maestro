# User Stories

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document contains user stories (US-XXXX) for the Local Goods Discovery & Vendor Commerce Platform, organized by capability area. Each story follows the standard format and maps to functional requirements in requirements.md and acceptance criteria in acceptance-criteria.md.

### 1.1 Story ID Convention

- **Prefix**: `US` (User Story)
- **Format**: `US-NNNN` (sequential, gaps left for insertions)
- **Stability**: IDs never renumbered; preserved across document moves

### 1.2 Story Format

| Field | Description |
|-------|-------------|
| **Title** | Clear, concise description of the user goal |
| **As a** | User role (anonymous, registered user, vendor) |
| **I want to** | User action/goal |
| **So that** | User benefit / value |
| **Acceptance Criteria** | Links to AC-XXXX |
| **Related FR** | Linked functional requirement FR-XXXX |
| **Priority** | Must have / Should have / Could have / Won't have |

---

## 2. User Stories by Capability Area

### 2.1 Discovery & Browsing

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0001 | Browse products as anonymous visitor | Anonymous | Browse, search, and filter products and stores without authentication | Access local goods discovery without creating an account | AC-0004 | FR-0005 | Must have |
| US-0002 | Search products by keyword | Registered user | Search for products using keywords | Find relevant local products quickly | AC-0004 | FR-0039, FR-0071 | Must have |
| US-0003 | Filter products by category | Registered user | Filter products by category hierarchy | Narrow results to relevant category | AC-0004 | FR-0039, FR-0071 | Must have |
| US-0004 | View For You feed (mobile) | Registered user | See algorithmic personalized product recommendations | Discover new products tailored to interests | AC-0004 | FR-0067, FR-0072 | Must have |
| US-0005 | View Following feed (mobile) | Registered user | See chronological feed from followed stores | Stay updated on favorite stores' new products | AC-0004 | FR-0067 | Must have |
| US-0006 | View trending products | Registered user | See popular/recommended products in feeds | Discover what's trending locally | AC-0004 | FR-0072 | Should have |
| US-0007 | Find stores by location | Registered user | Search for stores in my area | Locate nearby vendors | AC-0004 | FR-0070 | Must have |
| US-0008 | View product detail page | Registered user | See full product information including images, videos, attributes | Evaluate product before contacting vendor | AC-0003 | FR-0008, FR-0038 | Must have |
| US-0009 | View store detail page | Registered user | See store profile, products, reviews, contact info | Evaluate store before contacting vendor | AC-0004 | FR-0009, FR-0062 | Must have |

### 2.2 Identity & Access

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0010 | Register for unified account | Anonymous | Create a single account without being classified as customer or vendor at sign-up | Start using the platform immediately without role selection | AC-0001 | FR-0023, FR-0051 | Must have |
| US-0011 | Browse as anonymous | Registered user | Browse public content without being identified as vendor or customer | Explore the platform before deciding to engage | AC-0004 | FR-0026, FR-0053 | Must have |
| US-0012 | Complete vendor onboarding | Registered user | Go through vendor onboarding flow to gain vendor capabilities | Become a vendor on the platform while retaining user capabilities | AC-0001 | FR-0024, FR-0055 | Must have |
| US-0013 | Continue as user after vendor onboarding | Vendor | Still browse, follow, like, comment, save, and review as an ordinary user after onboarding | Maintain regular user experience while having vendor tools | AC-0001 | FR-0025, FR-0056 | Must have |
| US-0014 | Authenticate for social actions | Registered user | Authenticate to follow, like, comment, save, or review | Persistent social actions require authenticated account | AC-0005 | FR-0027, FR-0054 | Must have |

### 2.3 Store Management

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0015 | Create main store | Vendor | Create a main store representing overall business identity | Establish digital storefront on the platform | AC-0002 | FR-0007, FR-0058 | Must have |
| US-0016 | Create sub-stores/departments | Vendor | Create multiple sub-stores/departments under main store | Organize business into categories or departments | AC-0002 | FR-0007, FR-0059, FR-0061 | Should have |
| US-0017 | Manage store profile | Vendor | Edit store name, description, logo, cover, location, hours, contact | Keep store information current and professional | AC-0004 | FR-0007 | Should have |
| US-0018 | Share store URL | Vendor | Get shareable product/store URLs | Share store with potential customers | AC-0004 | FR-0009, FR-0062 | Must have |
| US-0019 | Access private vendor dashboard | Vendor | Access private dashboard to manage stores, products, analytics, settings | Manage all aspects of vendor business | AC-0001 | FR-0063 | Must have |

### 2.4 Product Catalogue

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0020 | Create product listing | Vendor | Create product with images, videos, dynamic category attributes, variants, pricing | Showcase physical goods to customers | AC-0003 | FR-0008, FR-0037, FR-0077, FR-0078 | Must have |
| US-0021 | Edit product listing | Vendor | Edit existing product information including price, attributes, media, variants, availability | Keep product information current | AC-0003 | FR-0008, FR-0037 | Must have |
| US-0022 | Publish/unpublish product | Vendor | Publish or archive product to control visibility | Manage which products are visible to customers | AC-0003 | FR-0008 | Should have |
| US-0023 | View product with variants | Registered user | See product variants (size, color, etc.) with own price, attributes, media, stock | Evaluate product options | AC-0003 | FR-0038 | Must have |
| US-0024 | Check availability status | Registered user | See if product is in stock, out of stock, limited, or made-to-order | Plan purchase timing | AC-0003 | FR-0038 | Must have |

### 2.5 Social Engagement

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0025 | Follow stores | Registered user | Follow vendor stores (main or sub-store) | Stay updated on favorite store activity | AC-0005 | FR-0010, FR-0069 | Must have |
| US-0026 | Like products | Registered user | Like individual products | Express interest in products | AC-0005 | FR-0010, FR-0069 | Must have |
| US-0027 | Comment on products | Registered user | Leave public comments on product pages | Engage in product discussion | AC-0005 | FR-0010 | Should have |
| US-0028 | Save products | Registered user | Save products for later reference | Build a personal collection of interesting products | AC-0005 | FR-0010 | Must have |
| US-0029 | Leave product review | Registered user | Leave rating + text review for products | Share experience with other customers | AC-0005 | FR-0080 | Should have |
| US-0030 | Leave store review | Registered user | Leave rating + text review for overall store experience | Share overall store experience | AC-0005 | FR-0080 | Should have |
| US-0031 | Moderate reviews | Moderator/admin | Review, flag, or remove inappropriate reviews | Maintain content quality and community standards | AC-0007 | FR-0019 | Should have |

### 2.6 Promotional Media

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0032 | Upload product images | Vendor | Upload multiple product images | Showcase product from different angles | AC-0003 | FR-0035, FR-0041 | Must have |
| US-0033 | Upload demonstration videos | Vendor | Upload short-form product demonstration videos | Show product in use | AC-0003 | FR-0011, FR-0068 | Must have |
| US-0034 | View product media | Registered user | View all product images and videos | Evaluate product visually | AC-0003 | FR-0008 | Must have |
| US-0035 | Generate AI marketing content | Vendor | Use AI marketing studio to generate scripts, captions, posters, voiceovers, presenter videos | Create promotional content quickly | AC-0003 | FR-0017, FR-0084–FR-0086 | Could have |

### 2.7 Vendor-Customer Contact

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0036 | Click-to-chat with vendor | Registered user | Click WhatsApp link on product/store page | Contact vendor directly via WhatsApp | AC-0006 | FR-0012, FR-0042, FR-0065, FR-0066 | Must have |
| US-0037 | Track inquiry from click | Vendor | See click-to-chat events recorded as inquiries | Track customer interest | AC-0006 | FR-0013, FR-0042 | Must have |
| US-0038 | Report sales outcome | Vendor | Report confirmed sale after WhatsApp conversation | Update platform with sales outcome | AC-0006 | FR-0013 | Could have |

### 2.8 Analytics & Intelligence

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0039 | View vendor analytics dashboard | Vendor | View store and product engagement analytics (views, clicks, follows, inquiries) | Understand store performance | AC-0009 | FR-0014, FR-0079 | Must have |
| US-0040 | View platform intelligence (admin) | Admin | View aggregated trends, category performance, vendor adoption | Inform platform decisions | AC-0009 | FR-0014, FR-0088 | Should have |
| US-0041 | Privacy-conscious analytics | Registered user | Know that analytics use anonymous session IDs and aggregated trends | Trust data collection practices | AC-0009 | FR-0079 | Must have |

### 2.9 Vendor Education & Verification

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0042 | Browse course catalogue | Vendor | Browse structured learning modules for vendors | Improve digital capability | AC-0003 | FR-0015, FR-0082 | Should have |
| US-0043 | Complete vendor course | Vendor | Complete course with assessments and practical evaluations | Earn training certificate | AC-0003 | FR-0015, FR-0082, FR-0083 | Should have |
| US-0044 | Get business verification | Vendor | Go through business identity verification (separate from training) | Display "Verified Business" status | AC-0003 | FR-0016, FR-0081 | Should have |
| US-0045 | Get trained certification | Vendor | Complete training and earn training certificate | Indicate digital capability | AC-0003 | FR-0083 | Could have |

### 2.10 AI Marketing Studio

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0046 | Generate marketing script | Vendor | Use AI to generate marketing script for product promotion | Create promotional copy quickly | AC-0003 | FR-0086 | Could have |
| US-0047 | Generate AI poster | Vendor | Use AI to generate promotional poster image | Create visual marketing material | AC-0003 | FR-0084 | Could have |
| US-0048 | Generate voiceover | Vendor | Use AI to generate audio voiceover for product video | Add narration to promotional video | AC-0003 | FR-0084 | Could have |
| US-0049 | Generate AI presenter video | Vendor | Use AI to generate virtual human presenter video | Create video content without appearing on camera | AC-0003 | FR-0085 | Deferred |

### 2.11 Monetization

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0050 | Check listing capacity limits | Vendor | See current product listing allowance and paid tier options | Plan product catalog size | AC-0003 | FR-0030, FR-0089 | Should have |
| US-0051 | Subscribe to premium plan | Vendor | Subscribe to premium plan for enhanced features | Access premium storefront customization and vendor tools | AC-0003 | FR-0031, FR-0089 | Could have |
| US-0052 | Add featured placement | Vendor | Purchase featured product/store placement | Increase product visibility | AC-0003 | FR-0032, FR-0089 | Could have |

### 2.12 Administration & Moderation

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0053 | Report inappropriate content | Registered user | Report content that violates community guidelines | Help maintain platform quality | AC-0007 | FR-0019 | Must have |
| US-0054 | Contact support | Registered user | Contact customer support for assistance | Get help with platform issues | AC-0009 | FR-0050 | Must have |
| US-0055 | Manage platform configuration | Admin | Configure feature flags, commercial parameters, category management | Customize platform behavior | AC-0007 | FR-0019 | Should have |

### 2.13 Platform Experience

| ID | Title | As | I want to | So that | Acceptance Criteria | Related FR | Priority |
|----|-------|---|-----------|---------|---------------------|------------|----------|
| US-0056 | Use PWA on mobile | Registered user | Install and use PWA on mobile browser | Have app-like experience on phone | AC-0008 | FR-0020, FR-0075 | Must have |
| US-0057 | Use PWA on desktop | Registered user | Install and use PWA on desktop browser | Have app-like experience on computer | AC-0008 | FR-0020, FR-0075 | Must have |
| US-0058 | Browse offline | Registered user | Browse previously viewed products and stores without internet | Continue discovery when connectivity is limited | AC-0008 | FR-0049 | Could have |

---

## 3. Cross-References

| Document | Purpose |
|----------|---------|
| [acceptance-criteria.md](acceptance-criteria.md) | Testable acceptance criteria (AC-XXXX) linked to each story |
| [requirements.md](requirements.md) | Functional requirements (FR-XXXX) each story maps to |
| [business-rules.md](business-rules.md) | Business rules (BR-XXXX) affecting story validity |
| [constraints.md](constraints.md) | Technical, legal, operational constraints on stories |
| [non-functional-requirements.md](non-functional-requirements.md) | NFR-XXXX affecting story performance and quality |
| [stakeholders-roles-permissions.md](stakeholders-roles-permissions.md) | User roles and permissions each story depends on |
| [decision-log.md](../00-governance/decision-log.md) | Approved decisions each story implements |

---

*This document reflects requirements from SRS v0.1 and master.prompt.md. User story IDs are stable and preserved across documentation updates.*