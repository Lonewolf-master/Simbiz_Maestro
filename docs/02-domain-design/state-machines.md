# State Machines

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

State machines model the lifecycle of key business entities in the Local Goods Discovery & Vendor Commerce Platform. Each state machine captures valid transitions, guard conditions, and entry/exit actions.

### 1.1 Conventions

| Symbol | Meaning |
|--------|---------|
| **[State]** | Named state |
| **→** | Transition |
| **[Guard]** | Condition that must be true to enable transition |
| **/Action** | Entry/exit action |
| **[Event]** | Triggering event |

---

## 2. Vendor Onboarding State Machine

### 2.1 States & Transitions

```
┌─────────────────────────────────────────────────────────────┐
│                    VENDOR ONBOARDING                        │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   [PendingVerification]                                    │
│        │                                                     │
│   (click "Start Onboarding")                               │
│        ▼                                                   │
│   [IdentityVerified]  ←───────────────────────────────────┘
│        │                     (verify email/phone)        │
│        ▼                                                   │
│   [ProfileCompleted]                                     │
│        │                     (fill business name, logo)   │
│        ▼                                                   │
│   [ProductAdded]                                         │
│        │                     (add first product)           │
│        ▼                                                   │
│   [Active]  ←──────────────────────────────────────────────┤
│        │                                                     │
│   (approve → published)                                    │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 2.2 Vendor Onboarding State Machine Details

| State | Description | Entry Action | Exit Action |
|-------|-------------|--------------|-------------|
| **PendingVerification** | User signed up; vendor onboarding initiated | `set(onboarding_started_at)` | `clear(temp_registration_id)` |
| **IdentityVerified** | Email/phone verified; basic identity confirmed | `send_verification_email()` | `set(identity_verified_at)` |
| **ProfileCompleted** | Business name, logo, location, hours filled | `validate_logo_dimensions()` | `set(profile_completed_at)` |
| **ProductAdded** | At least one product published | `check_minimum_product_requirement()` | `set(product_added_at)` |
| **Active** | Vendor onboarding complete; visible on platform | `unlock_vendor_capabilities()` | — |

### 2.3 Transitions

| From → To | Guard / Trigger | Action |
|-----------|-----------------|--------|
| PendingVerification → IdentityVerified | User clicks verification link | `increment(verification_attempts)` |
| IdentityVerified → ProfileCompleted | All required profile fields filled | `reset(form_errors)` |
| ProfileCompleted → ProductAdded | First product published successfully | `check_store_eligibility()` |
| ProductAdded → Active | Onboarding flow marketer approval (or auto) | `send_welcome_email()` |

### 2.4 Vendor Onboarding — Notes

- Each vendor starts in `PendingVerification` upon account creation
- Transitions are gated by completed form fields, not timers
- `ProductAdded` is a hard requirement for `Active` status
- Admins can manually transition any vendor to `Active` with justification

---

## 3. Product Lifecycle State Machine

### 3.1 States & Transitions

```
┌─────────────────────────────────────────────────────────────┐
│                   PRODUCT LIFECYCLE                         │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   [Draft] ──────► [PendingReview] ──────► [Published]     │
│        │              │              │               │
│        │              │              │               ▼
│        │              │              │       [Unpublished]
│        │              │              │        (vendor action)
│        │              │              │
│        │              │              ▼
│        │              │    [Archived] ←────────────────┘
│        │              │   (vendor or admin action)
│        │              │
│        │              ▼
│        │       [SoftDeleted] ←───────────────────────────┘
│        │   (permanent deletion after archive period)
│        │
│        ▼
│   [Published] ──► [Archived] (vendor hides from browse)
│   [Published] ──► [SoftDeleted] (admin action)
│
└─────────────────────────────────────────────────────────────┘
```

### 3.2 Product States

| State | Description | Entry Action | Exit Action |
|-------|-------------|--------------|-------------|
| **Draft** | Product being edited; not visible to public | `set(is_public=false)` | `clear(published_at)` |
| **PendingReview** | Awaiting moderation (if enabled) | `notify_moderator()` | `set(review_started_at)` |
| **Published** | Visible on platform; discoverable | `set(is_public=true)` | `set(published_at)` |
| **Archived** | Vendor hides from browse; still in DB | `set(is_public=false)` | `set(archived_at)` |
| **SoftDeleted** | Marked for permanent deletion | `set(deleted_at)` | — |

### 3.3 Product Transitions

| From → To | Guard / Trigger | Action |
|-----------|-----------------|--------|
| Draft → PendingReview | Vendor clicks "Publish" | `validate_product_completeness()` |
| PendingReview → Published | Moderator approves | `set(is_public=true); set(published_at)` |
| PendingReview → Draft | Moderator rejects | `clear(review_started_at); notify_vendor()` |
| Published → Archived | Vendor hides product | `set(is_public=false); set(archived_at)` |
| Archived → Published | Vendor restores product | `clear(archived_at)` |
| Published → SoftDeleted | Admin marks for deletion | `set(deleted_at)` |
| Archived → SoftDeleted | Admin marks for deletion | `set(deleted_at)` |

### 3.4 Product — Notes

- Default state for new products is `Draft`
- `Published` requires product completeness (images, attributes, availability)
- `Archived` retains data; `SoftDeleted` respects soft-delete TTL
- Admins can force any transition with override reason

---

## 4. Store Lifecycle State Machine

### 4.1 States & Transitions

```
┌─────────────────────────────────────────────────────────────┐
│                   STORE LIFECYCLE                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   [Pending] ──────► [Active]                                 │
│        │              │                                       │
│        │              ▼                                       │
│        │       [Archived] ←────────────────────────────────┘ │
│        │              ▲                                       │
│        ▼              │                                       │
│   [Suspended] ──────┘                                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 Store States

| State | Description | Entry Action | Exit Action |
|-------|-------------|--------------|-------------|
| **Pending** | Store profile being completed; not yet visible | `set(is_public=false)` | — |
| **Active** | Store visible on platform; accept inquiries | `set(is_public=true); notify_subscribers()` | — |
| **Suspended** | Temporarily hidden; violations or vendor request | `set(is_public=false); set(suspended_at)` | — |
| **Archived** | Permanently closed; retained for history | `set(is_public=false); set(archived_at)` | — |

### 4.3 Store Transitions

| From → To | Guard / Trigger | Action |
|-----------|-----------------|--------|
| Pending → Active | Vendor completes onboarding + adds first product | `check_minimum_product_requirement()` |
| Active → Suspended | Vendor request or policy violation | `set(suspended_at); notify_vendor()` |
| Suspended → Active | Violation resolved; vendor request | `clear(suspended_at)` |
| Active → Archived | Vendor closes store permanently | `set(archived_at); data_retention_policy()` |
| Suspended → Archived | Violation not resolved; vendor request | `set(archived_at); data_retention_policy()` |

### 4.4 Store — Notes

- Every vendor must have at least one `Active` store
- Suspension is temporary; archival is permanent with data retention
- Admins can suspend/archive with or without vendor consent per policy

---

## 5. User Account State Machine

### 5.1 States & Transitions

```
┌─────────────────────────────────────────────────────────────┐
│                   USER ACCOUNT                               │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   [Unverified] ──────► [Active]                              │
│        │              │                                       │
│        │              ▼                                       │
│        │       [Suspended] ←────────────────────────────────┘ │
│        │              ▲                                       │
│        ▼              │                                       │
│   [Deleted] ───────────────────────────────────────────────┘ │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 5.2 User States

| State | Description | Entry Action | Exit Action |
|-------|-------------|--------------|-------------|
| **Unverified** | Account created; email/phone not confirmed | `set(verification_token)` | — |
| **Active** | Account verified; full access | `clear(verification_token); set(last_login)` | — |
| **Suspended** | Temporarily restricted; login blocked | `set(suspended_at); set(suspension_reason)` | — |
| **Deleted** | Account marked for deletion | `set(deleted_at)` | — |

### 5.3 User Transitions

| From → To | Guard / Trigger | Action |
|-----------|-----------------|--------|
| Unverified → Active | User confirms email/phone | `clear(verification_token); send_welcome()` |
| Active → Suspended | Policy violation or admin action | `set(suspended_at); notify_user()` |
| Suspended → Active | Violation resolved; admin review | `clear(suspended_at)` |
| Active → Deleted | User-initiated account closure | `set(deleted_at); anonymize_data()` |
| Suspended → Deleted | Admin-initiated closure | `set(deleted_at); anonymize_data()` |

### 5.4 User — Notes

- New accounts start as `Unverified` until email confirmation
- Social actions (follows, likes, comments) require `Active` status
- Admins can suspend with or without user notification per policy
- Deletion triggers data anonymization per privacy constraints (CON-0024–CON-0028)

---

## 6. WhatsApp Inquiry State Machine

### 6.1 States & Transitions

```
┌─────────────────────────────────────────────────────────────┐
│                 WHATSAPP INQUIRY                             │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   [Pending] ──────► [Active] ──────► [Resolved]             │
│        │              │              │                   │
│        │              ▼              ▼                   │
│        │      [Abandoned]      [Escalated]                │
│        │              ▲                   │              │
│        ▼              │                   ▼              │
│   [Closed] ───────────┘                   │              │
│                                 │              │              │
│                 (vendor marks sale)       │              │
│                                 │              │              │
│                 [SaleConfirmed] ◄──────────┘              │
│                                                           │
└─────────────────────────────────────────────────────────────┘
```

### 6.2 Inquiry States

| State | Description | Entry Action | Exit Action |
|-------|-------------|--------------|-------------|
| **Pending** | Click-to-chat initiated; no vendor response yet | `set(created_at); increment(inquiry_count)` | — |
| **Active** | Vendor has responded; conversation in progress | `set(first_response_at)` | — |
| **Resolved** | Conversation complete; outcome recorded | `set(resolved_at)` | — |
| **Abandoned** | No response within TTL; conversation closed | `set(abandoned_at)` | `increment(abandoned_count)` |
| **Escalated** | User flagged; moderator review required | `set(escalated_at); notify_moderator()` | — |
| **Closed** | Manual closure; no outcome tracked | `set(closed_at)` | — |
| **SaleConfirmed** | Vendor reports confirmed sale | `set(sale_confirmed_at)` | — |

### 6.3 Inquiry Transitions

| From → To | Guard / Trigger | Action |
|-----------|-----------------|--------|
| Pending → Active | Vendor sends first message | `set(first_response_at)` |
| Pending → Abandoned | TTL exceeded (e.g., 48h) without response | `set(abandoned_at)` |
| Active → Resolved | Vendor marks conversation resolved | `set(resolved_at)` |
| Active → Escalated | User flags conversation | `set(escalated_at); notify_moderator()` |
| Resolved → SaleConfirmed | Vendor reports confirmed sale from conversation | `set(sale_confirmed_at)` |
| Any → Closed | Manual closure by vendor/user | `set(closed_at)` |

### 6.4 WhatsApp Inquiry — Notes

- `Pending` is the initial state after Wa.me link click
- `Abandoned` triggers after configurable TTL (default 48 hours)
- `SaleConfirmed` is vendor-reported; platform records but does not verify
- All transitions are tracked with timestamps for analytics (SM-0017–SM-0021)

---

## 7. AI Content Governance State Machine

### 7.1 States & Transitions

```
┌─────────────────────────────────────────────────────────────┐
│               AI CONTENT GOVERNANCE                          │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│   [Generated] ──────► [VendorReview] ──────► [Published]    │
│        │              │              │                   │
│        │              ▼              ▼                   │
│        │    [Rejected] ←────────────────┘                   │
│        │              ▲                                       │
│        │              │                                       │
│        ▼              │                                       │
│   [Labeling] ────────┘                                       │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

### 7.2 AI Content States

| State | Description | Entry Action | Exit Action |
|-------|-------------|--------------|-------------|
| **Generated** | AI content (script, poster, voiceover) produced | `set(generated_at); increment(generation_count)` | — |
| **Labeling** | AI content labeled as AI-generated | `set(labeled_at)` | — |
| **VendorReview** | Vendor reviews and approves/rejects | `set(review_started_at)` | — |
| **Rejected** | Vendor or system rejected content | `set(rejected_at); notify_vendor()` | — |
| **Published** | Content published on vendor profile | `set(published_at)` | — |

### 7.3 AI Content Transitions

| From → To | Guard / Trigger | Action |
|-----------|-----------------|--------|
| Generated → Labeling | Auto-transition after generation | `apply_ai_labeling()` |
| Labeling → VendorReview | Labeling complete; ready for vendor review | `set(vendor_review_ready)` |
| VendorReview → Published | Vendor approves content | `set(published_at)` |
| VendorReview → Rejected | Vendor rejects content | `set(rejected_at); clear(vendor_review_ready)` |
| Generated → Rejected | System detects policy violation | `set(rejected_at); auto_flag()` |
| Rejected → Labeling | Vendor re-generates with corrections | `reset(form_errors)` |

### 7.4 AI Content — Notes

- Governance engine enforces BR-0023–BR-0026 (rights verification, labeling, vendor review)
- Unlabeled AI content is blocked from publish
- All transitions logged for audit (NFR-0022, SEC-0015)
- AI credit consumption tracked per generation (SM-0033, FR-0089)

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [business-rules.md](../01-product/business-rules.md) | BR-0023–BR-0026 govern AI content governance |
| [constraints.md](../01-product/constraints.md) | CON-0029 (AI rights verification & labeling) |
| [decision-log.md](../00-governance/decision-log.md) | DEC-0012 (AI governance) |
| [requirements.md](../01-product/requirements.md) | FR-0017, FR-0084–FR-0086 (AI studio endpoints) |
| [traceability.md](../00-governance/traceability.md) | Full requirement traceability |

*State machines evolve with approved decisions. Update this document when state definitions or transition rules change.*