# Workflows

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the key business workflows for the Local Goods Discovery & Vendor Commerce Platform. Each workflow captures the end-to-end process from initiation to completion, including state changes, required actions, and decision points.

### 1.1 Workflow Conventions

| Symbol | Meaning |
|--------|---------|
| **→** | Transition step |
| **[Decision]** | Point where a choice is made |
| **[Action]** | Required action or operation |
| **[Condition]** | Guard condition that must be satisfied |
| **⟳** | Loop/iteration point |

---

## 2. Vendor Onboarding Workflow

### 2.1 Overview

The vendor onboarding workflow guides a newly registered user through the steps required to become an active vendor on the platform.

### 2.2 Detailed Workflow

```mermaid
flowchart TD
    A[Account Created] --> B[Start Onboarding]
    B --> C[Identity Verification]
    C --> D[Profile Completion]
    D --> E[Add First Product]
    E --> F[Approval/Review]
    F --> G[Active Vendor]
    
    style A fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style G fill:#c8e6c9,stroke:#388e3c,stroke-width:2px
```

### 2.3 Step Details

| Step | Description | Required Inputs | Outputs | Guard/Condition |
|------|-------------|-----------------|---------|-----------------|
| **1. Account Created** | User registers on the platform | email, password | user account (status: unverified) | — |
| **2. Start Onboarding** | Vendor initiates onboarding flow | role selection, business type | onboarding session initiated | user.role = 'vendor' |
| **3. Identity Verification** | Verify email/phone and basic identity | email verification link, phone OTP | identity_verified_at set | verification_token validated |
| **4. Profile Completion** | Fill business details | business name, logo, location, hours | profile_completed_at set | logo dimensions validated; all required fields filled |
| **5. Add First Product** | Add first product to store | product title, description, price, images | product published; product_added_at set | store is_public = true; product passes completeness check |
| **6. Approval/Review** | Platform review (optional for pilot) | vendor details, product review | active status unlocked | admin approval OR auto-transition per DEC-0006 |
| **7. Active Vendor** | Vendor can now list products and receive inquiries | — | vendor_status = active; vendor dashboard accessible | — |

### 2.4 Notes

- Each vendor starts in `PendingVerification` upon account creation (per Vendor Onboarding state machine)
- `ProductAdded` is a hard requirement for `Active` status (per state machine)
- Admins can manually transition any vendor to `Active` with justification
- The workflow is gated by completed form fields, not timers
- Feature flags control whether admin approval is required (CON-0006)

---

## 3. Product Publication Workflow

### 3.1 Overview

The product publication workflow guides a vendor through the process of creating and publishing a product on the platform.

### 3.2 Detailed Workflow

```mermaid
flowchart TD
    A[Product Creation] --> B[Product Edit]
    B --> C[Category Assignment]
    C --> D[Media Upload]
    D → E[Attribute Validation]
    E → F[Publish Request]
    F → G[Moderation/Review]
    G → H[Published]
    G → I[Rejected]
    
    style A fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style H fill:#c8e6c9,stroke:#388e3c,stroke-width:2px
    style I fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
```

### 3.3 Step Details

| Step | Description | Required Inputs | Outputs | Guard/Condition |
|------|-------------|-----------------|---------|-----------------|
| **1. Product Creation** | Vendor creates product draft | title, description, price, category, media | product in Draft state; is_public = false | category must exist and be active |
| **2. Product Edit** | Vendor edits product details | variants, attributes, availability | updated product draft | — |
| **3. Category Assignment** | Assign product to category | category_id | category linked to product | category.is_active = true |
| **4. Media Upload** | Upload product images/videos | media files | media_id linked to product; URLs generated | MIME type validated; size limits enforced; CDN upload |
| **5. Attribute Validation** | Validate dynamic category attributes | attribute values | attributes validated against JSON Schema | JSON Schema validation passes; no errors |
| **6. Publish Request** | Vendor clicks "Publish" | — | publish request initiated; status → PendingReview | product completeness ≥ 70% (SM-0008 target) |
| **7. Moderation/Review** | Moderator reviews product | product details, attributes, media | moderation_status set | — |
| **8a. Published** | Moderator approves | — | is_public = true; published_at set; product visible on platform | — |
| **8b. Rejected** | Moderator rejects | rejection reason | clear(review_started_at); notify_vendor(); status → Draft | — |

### 3.4 Notes

- Default state for new products is `Draft` (per Product Lifecycle state machine)
- `Published` requires product completeness (images, attributes, availability)
- `Archived` retains data; `SoftDeleted` respects soft-delete TTL
- Admins can force any transition with override reason
- Attribute validation uses JSON Schema per CON-0007

---

## 4. Store Lifecycle Workflow

### 4.1 Overview

The store lifecycle workflow manages the creation, activation, suspension, and archival of vendor stores.

### 4.2 Detailed Workflow

```mermaid
flowchart TD
    A[Store Creation] --> B[Profile Completion]
    B → C[Active]
    C → D[Suspension]
    D → E[Active]
    C → F[Archival]
    D → F[Archival]
    
    style A fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style F fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
```

### 4.3 Step Details

| Step | Description | Required Inputs | Outputs | Guard/Condition |
|------|-------------|-----------------|---------|-----------------|
| **1. Store Creation** | Vendor creates store profile | store name, description, logo, location, hours | store in Pending state; is_public = false | vendor must have onboarding_status ≥ ProfileCompleted |
| **2. Profile Completion** | Vendor completes store details | — | store eligibility for activation | all required fields filled |
| **3. Active** | Store goes live on platform | — | is_public = true; store visible; accept inquiries | minimum product requirement met (at least 1 product) |
| **4. Suspension** | Store temporarily hidden | violation reason or vendor request | is_public = false; suspended_at set; vendor notified | — |
| **5a. Reactivation** | Violation resolved | — | clear(suspended_at); is_public = true | violation resolved per policy |
| **5b. Archival** | Permanent closure | — | is_public = false; archived_at set; data retention policy triggered | vendor closes store permanently or violation not resolved |

### 4.4 Notes

- Every vendor must have at least one `Active` store (per Store Lifecycle state machine)
- Suspension is temporary; archival is permanent with data retention
- Admins can suspend/archive with or without vendor consent per policy
- One main store per vendor constraint enforced via trigger (per data model)

---

## 5. User Account Workflow

### 5.1 Overview

The user account workflow manages the full account lifecycle from registration to deletion.

### 5.2 Detailed Workflow

```mermaid
flowchart TD
    A[Account Registration] --> B[Email Confirmation]
    B → C[Active]
    C → D[Suspension]
    D → E[Reactivation]
    C → F[Deletion]
    D → F[Deletion]
    
    style A fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style F fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
```

### 5.3 Step Details

| Step | Description | Required Inputs | Outputs | Guard/Condition |
|------|-------------|-----------------|---------|-----------------|
| **1. Account Registration** | User signs up | email, password | user account (status: unverified) | email not already registered |
| **2. Email Confirmation** | User confirms email/phone | verification link/code | verification_token cleared; status → active | token validated |
| **3. Suspension** | Account temporarily restricted | suspension reason | suspended_at set; login blocked | admin action or policy violation |
| **4. Reactivation** | Violation resolved | — | clear(suspended_at); login restored | violation resolved per policy |
| **5a. User-Initiated Deletion** | User closes account | confirmation | deleted_at set; data anonymized per CON-0024–CON-0028 | user confirms deletion |
| **5b. Admin-Initiated Deletion** | Admin closes account | justification | deleted_at set; data anonymized | admin authorization required |

### 5.4 Notes

- New accounts start as `Unverified` until email confirmation (per User Account state machine)
- Social actions (follows, likes, comments) require `Active` status
- Deletion triggers data anonymization per privacy constraints (CON-0024–CON-0028)
- Admins can suspend with or without user notification per policy

---

## 6. WhatsApp Inquiry Workflow

### 6.1 Overview

The WhatsApp inquiry workflow manages click-to-chat interactions between customers and vendors.

### 6.2 Detailed Workflow

```mermaid
flowchart TD
    A[Wa.me Link Click] --> B[Inquiry Created]
    B → C[Vendor Response]
    C → D[Resolution]
    D → E[Sale Confirmed]
    B → F[Abandoned]
    C → G[Escalation]
    G → H[Closed]
    D → I[Closed]
    
    style A fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style E fill:#c8e6c9,stroke:#388e3c,stroke-width:2px
    style F fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
    style H fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
```

### 6.3 Step Details

| Step | Description | Required Inputs | Outputs | Guard/Condition |
|------|-------------|-----------------|---------|-----------------|
| **1. Wa.me Link Click** | Customer clicks Wa.me link from product/store | entity_type, entity_id | inquiry created (status: pending) | entity_type ∈ {'product', 'store'} |
| **2. Vendor Response** | Vendor sends first message via WhatsApp | — | inquiry status → active; first_response_at set | — |
| **3. Resolution** | Conversation complete | — | inquiry status → resolved; resolved_at set | — |
| **4. Sale Confirmed** | Vendor reports confirmed sale from conversation | sale details | inquiry status → sale_confirmed; sale_confirmed_at set | vendor-reported only; platform records but does not verify |
| **5. Abandoned** | TTL exceeded without response (default 48h) | — | inquiry status → abandoned; abandoned_at set; abandoned_count incremented | TTL check: created_at + 48h < now() |
| **6. Escalation** | User flags conversation for moderator | reason | inquiry status → escalated; escalated_at set; notify_moderator() | user flags conversation |
| **7. Closed** | Manual closure | reason | inquiry status → closed; closed_at set | vendor or user action |

### 6.4 Notes

- `Pending` is the initial state after Wa.me link click (per WhatsApp Inquiry state machine)
- `Abandoned` triggers after configurable TTL (default 48 hours)
- `SaleConfirmed` is vendor-reported; platform records but does not verify
- All transitions are tracked with timestamps for analytics (SM-0017–SM-0021)
- Primary contact method is Wa.me links; WhatsApp Business API optional later (CON-0047)

---

## 7. AI Content Governance Workflow

### 7.1 Overview

The AI content governance workflow manages the generation, review, and publishing of AI-powered marketing content.

### 7.2 Detailed Workflow

```mermaid
flowchart TD
    A[AI Generation] --> B[Labeling]
    B → C[Vendor Review]
    C → D[Published]
    C → E[Rejected]
    A → F[Rejected]
    B → G[Rejected]
    
    style A fill:#e3f2fd,stroke:#1976d2,stroke-width:2px
    style D fill:#c8e6c9,stroke:#388e3c,stroke-width:2px
    style E fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
    style F fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
    style G fill:#ffcdd2,stroke:#b71c1c,stroke-width:2px
```

### 7.3 Step Details

| Step | Description | Required Inputs | Outputs | Guard/Condition |
|------|-------------|-----------------|---------|-----------------|
| **1. AI Generation** | AI generates content (script, poster, voiceover) | prompt, style preferences, vendor context | content in Generated state; generation_count incremented | AI provider API call; credit deducted |
| **2. Labeling** | AI content labeled as AI-generated | — | labeled_at set; AI label applied automatically | auto-transition after generation; unlabeled content blocked from publish per BR-0023 |
| **3a. Vendor Review** | Vendor reviews and approves content | — | vendor_review_ready set; status → VendorReview | — |
| **3b. Publish** | Vendor approves content for publish | — | published_at set; content published on vendor profile | vendor approval required |
| **4. Rejected** | Vendor or system rejects content | rejection reason | rejected_at set; notify_vendor() | vendor rejects; or system detects policy violation |
| **5. Regenerate** | Vendor re-generates with corrections | feedback from rejection | back to Generated state | reset(form_errors); vendor incorporates feedback |

### 7.4 Notes

- Governance engine enforces BR-0023–BR-0026 (rights verification, labeling, vendor review)
- Unlabeled AI content is blocked from publish
- All transitions logged for audit (NFR-0022, SEC-0015)
- AI credit consumption tracked per generation (SM-0033, FR-0089)
- Separate from business verification ("Verified Business" ≠ "Certified Vendor")

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [state-machines.md](../02-domain-design/state-machines.md) | State machines underlying these workflows |
| [business-rules.md](../01-product/business-rules.md) | BR-0023–BR-0026 govern AI content governance |
| [constraints.md](../01-product/constraints.md) | CON-0029 (AI rights verification & labeling) |
| [decision-log.md](../00-governance/decision-log.md) | DEC-0012 (AI governance) |
| [requirements.md](../01-product/requirements.md) | FR-0017, FR-0084–FR-0086 (AI studio endpoints) |
| [traceability.md](../00-governance/traceability.md) | Full requirement traceability |

*Workflows evolve with approved decisions. Update this document when workflow steps or state definitions change.*