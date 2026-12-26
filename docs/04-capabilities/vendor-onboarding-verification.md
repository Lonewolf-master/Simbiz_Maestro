# Vendor Onboarding & Verification Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

> **Implementation note (task T5, backend):** Vendor onboarding application, vendor profile, store management, dashboard, and the anonymous public storefront read API are implemented in `backend/src/modules/vendor/` (see `docs/03-interfaces/api.md` §4.2 for the implemented contract). Onboarding currently captures **self-declared** business information only — verification evidence policy remains **Open (ODP-0005)** and admin review of vendor applications is a later task (Wave K). **Update (DEC-0034, 2026-12-26):** the vendor account is `active` as soon as onboarding completes; approval moved to the store — every new store starts `pending` and a super admin approves, suspends (for a set time), closes or reopens it through `/api/v1/admin/stores`. Vendors only switch an approved store between published and draft, and can delete their own store after typing its name. `VENDOR_AUTO_ACTIVATE` was removed. Sub-store creation and public sub-store URLs are gated by the `feature.substores` platform flag (default disabled; pilot exposure Open — TODO-0005).

---

## 1. Overview

This document defines the vendor onboarding and verification capability for the Local Goods Discovery & Vendor Commerce Platform. It covers the vendor registration flow, verification tiers, status lifecycle, and governance.

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| Vendor onboarding flow (individual & business) | Legal entity registration beyond business verification |
| Business verification (status: verified, certified) | Tax registration or licensing (per local law) |
| Vendor profile management | Product catalog creation (separate workflow) |
| Verification document collection | Payment processing setup (outside scope) |
| Verification status lifecycle | Storefront design customization |
| C2PA labeling for vendor-generated content | WhatsApp Business API setup (handled in integrations) |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0005** | Vendor onboarding flow (individual & business) |
| **FR-0006** | Business verification with status tiers |
| **FR-0007** | Vendor profile management |
| **BR-0013** | Business verification ≠ Training certification |
| **BR-0014** | Verified vendor product eligibility |
| **BR-0015** | Certified vendor premium placement |
| **CON-0009** | Onboardable goods categories |
| **CON-0010** | Prohibited vendor categories |

---

## 2. Vendor Onboarding Flow

### 2.1 Onboarding Types

| Type | Target | Description | SLA |
|------|--------|-------------|-----|
| **Individual Onboarding** | Sole proprietors, informal traders | Simplified KYC, basic verification | 48 hours |
| **Business Onboarding** | Registered businesses, companies | Full KYC, document review | 5 business days |
| **Government Onboarding** | Government-affiliated sellers | Enhanced verification, compliance | 10 business days |

### 2.2 Onboarding Steps

```mermaid
flowchart TD
    A[Start Onboarding] --> B{User Type}
    B -->|Individual| C[Collect Basic Info: name, phone, location]
    B -->|Business| D[Collect Business Info: RC, tax ID, address]
    B -->|Government| E[Collect: RC, tax ID, compliance docs, governance approval]
    
    C --> F[Set Up Unified User Account]
    D --> F
    E --> F
    
    F --> G[Upload Verification Documents]
    G --> H[AI Document Screening]
    H --> I[Human Review (if AI flagged)]
    I --> J{Verification Outcome}
    
    J -->|Approved| K[Set vendor.status = verified / certified]
    J -->|Rejected| L[Notify Applicant, Re-open Application]
    J -->|Deferred| M[Request Additional Docs, Restart from G]
    
    K --> N[Issue Vendor Onboarding Complete]
    L --> O[User Re-attempts Onboarding]
    M --> P[Upload Additional Docs]
    P --> H
```

### 2.3 Required Documents

| Document Type | Individual | Business | Government |
|---------------|-----------|----------|------------|
| **Government-issued ID** | ✓ (National ID, Passport) | ✓ (Company registration) | ✓ (All above + official) |
| **Proof of Address** | Optional | ✓ (Utility bill, lease) | ✓ |
| **Business Registration** | ✗ | ✓ (Certificate, RC) | ✓ |
| **Tax Identification** | ✓ (Tax ID, TIN) | ✓ (VAT number) | ✓ |
| **Product Photos** | ✓ (Up to 20 per product) | ✓ | ✓ |
| **Bank Account** | Optional | ✓ (For payouts) | ✓ |
| **Compliance Certificates** | ✗ | ✓ (If applicable) | ✓ |

---

## 3. Verification Tiers & Status Lifecycle

### 3.1 Verification Statuses

| Status | Code | Description | Privileges | Duration |
|--------|------|-------------|------------|----------|
| **Unverified** | `unverified` | Initial state, no docs submitted | No product publish | Until docs submitted |
| **Business Verified** | `verified` | Business docs validated | Publish products, no boost | 12 months (renewable) |
| **Certified** | `certified` | Verified + training/compliance | +15% feed boost, featured eligibility | 12 months (renewable) |
| **Suspended** | `suspended` | Verification failed or ToS violation | No product publish, removed from feeds | Until resolved |
| **Banned** | `banned` | Repeated violations, fraud | Permanent removal | Permanent |

### 3.2 Status Transition Diagram

```mermaid
flowchart TD
    A[unverified] -->|Submit docs| B[verified]
    B -->|Complete training| C[certified]
    B -->|Violation| D[suspended]
    C -->|Violation| D[suspended]
    D -->|Appeal/Pay fine| B[verified]
    D -->|Resolved| A[unverified]
    B -->|12m renewal expired| A[unverified (re-verify)]
    C -->|12m renewal expired| B[verified (re-verify)]
    
    style A fill:#f8d7da,stroke:#dc3545
    style B fill:#d4edda,stroke:#28a745
    style C fill:#cfe2f3,stroke:#17a2b8
    style D fill:#fff3cd,stroke:#ffc107
    style E fill:#f8d7da,stroke:#dc3545
```

### 3.3 Verification Criteria

| Tier | Criteria | Automation | Human Review |
|------|----------|------------|--------------|
| **verified** | - Government ID valid + not expired<br>- Proof of address (if business)<br>- No fraud flag | AI document validation | Random 10% + all flagged |
| **certified** | - verified tier completed<br>- Platform training completion (2-3 hrs)<br>- Product quality compliance (photos, descriptions)<br>- No prohibited category goods | Training tracking system | All certified applicants |
| **suspended** | - Prohibited goods discovered<br>- IP violation confirmed<br>- Fraud reported <br>- ToS violation | Auto-flag on detection | Human review required |

---

## 4. Vendor Profile Management

### 4.1 Profile Data Model

```json
{
  "vendor_id": "ven_abc123",
  "user_id": "usr_abc123",
  "status": "verified", // unverified / verified / certified / suspended / banned
  "verification_status": "verified", // business_verification status
  "certification_status": null, // null / completed / expired
  "certification_completed_at": null,
  "business_name": "Mama Afrique Fashion",
  "legal_name": "Mama Afrique Enterprises Ltd",
  "trade_name": "Mama Afrique Fashion",
  "description": "Handcrafted fashion and accessories from Cameroon",
  "logo_url": "...",
  "banner_url": "...",
  "category": "Fashion",
  "subcategory": "Women's Clothing",
  "verified_at": "2025-01-10T10:30:00Z",
  "certified_at": "2025-03-15T14:00:00Z",
  "certification_expires_at": "2026-03-15T14:00:00Z",
  "verification_method": "document_screening",
  "verification_documents": [
    { "doc_type": "government_id", "status": "verified", "uploaded_at": "2025-01-10T09:00:00Z" },
    { "doc_type": "business_registration", "status": "verified", "uploaded_at": "2025-01-10T09:15:00Z" },
    { "doc_type": "tax_id", "status": "verified", "uploaded_at": "2025-01-10T09:30:00Z" }
  ],
  "profile_completeness": 85, // percentage (target: >80)
  "follower_count": 124,
  "product_count": 34,
  "average_rating": 4.7,
  "response_time": "2 hours", // avg inquiry response
  "status": "active",
  "created_at": "2025-01-10T08:00:00Z",
  "updated_at": "2025-01-15T12:00:00Z",
  "is_featured": false,
  "feature_until": null,
  "compliance_status": "compliant", // compliant / under_review / non_compliant
  "prohibited_goods": false,
  "ip_violation": false,
  "fraud_flag": false
}
```

### 4.2 Profile Completeness Scoring

| Field | Points | Required for >80% |
|-------|--------|-------------------|
| **Business name** | 10 | ✓ |
| **Legal name** | 10 | ✓ |
| **Trade/description** | 5 | ✓ |
| **Logo** | 5 | ✓ |
| **Banner** | 5 | ✓ |
| **Category selection** | 5 | ✓ |
| **Subcategory** | 3 | ✓ |
| **Contact (WhatsApp/email)** | 5 | ✓ |
| **Store hours** | 3 | optional |
| **Profile completeness score** | — | **>80 required for featured eligibility** |

### 4.3 Profile Updates

| Field | Update Frequency | Triggers Event |
|-------|-----------------|----------------|
| **Business name/description** | As needed | `vendor.updated` |
| **Category/subcategory** | As needed | `vendor.updated` |
| **Logo/banner** | As needed | `vendor.updated` |
| **Contact info** | As needed | `vendor.updated` |
| **Status changes** | Real-time | `vendor.status_changed` |
| **Certification renewal** | Before expiry | `vendor.certified` |

**Events emitted**: `vendor.updated`, `vendor.status_changed`, `vendor.certified`, `vendor.verification_completed`

---

## 5. Prohibited Goods & Compliance

### 5.1 Prohibited Categories (per CON-0010)

| Category | Reason | Example |
|----------|--------|---------|
| **Services** | Platform is discovery-only, no services | Consulting, hair salons, repairs |
| **Digital Goods** | Licensing, DRM issues | eBooks, software, music, videos |
| **Controlled Substances** | Law enforcement | Drugs, narcotics, paraphernalia |
| **Weapons & Firearms** | Safety | Guns, knives >10cm, tactical gear |
| **Adult Content** | Platform policy | Explicit material |
| **Human Remains / Body Parts** | Legal/ethical | Human organs, remains |
| **Counterfeit Goods** | IP violation | Fake brands, replicas |
| **Hazardous Materials** | Safety | Chemicals, toxins, raw asbestos |

### 5.2 Compliance Triggers

| Trigger | Action | SLA |
|---------|--------|-----|
| **Prohibited goods detected** | Auto-reject product, suspend vendor if repeat | < 24 hours |
| **IP complaint received** | Remove product, flag vendor | < 48 hours |
| **Legal request (police, court)** | Honor request, notify vendor | < 5 business days |
| **Certification expiry** | Downgrade to verified, notify | 30 days before expiry |
| **Suspension resolution** | Reinstate if grounds removed | < 24 hours |

---

## 6. Vendor-Created AI Content

### 6.1 AI Content Workflow for Vendors

| Step | Action | Governance |
|------|--------|------------|
| **Generation Request** | Vendor requests AI content via AI studio | Rate-limited per vendor |
| **Content Generation** | Provider generates image/video/text | C2PA metadata embedded |
| **Rights Verification** | Vendor confirms they own rights | Mandatory before publish |
| **C2PA Labeling** | C2PA signature added to media | Automatic when AI-generated |
| **Vendor Review** | Vendor reviews before publish | Required for all AI content |
| **Publish** | Content appears with "AI-generated" badge | Visible to buyers |

### 6.2 Vendor AI Content Restrictions

| Restriction | Detail |
|-------------|--------|
| **Mandatory C2PA** | All AI-generated media must have C2PA label |
| **Badge Display** | "AI-generated" badge on product card & detail page |
| **Downranking** | -5% in feed ranking (same as platform-generated) |
| **Prohibited Themes** | No AI-generated prohibited goods (weapons, adult, etc.) |
| **Vendor Liability** | Vendor responsible for rights compliance |
| **Daily Limit** | Max 5 AI generations per vendor per day |

### 6.3 Vendor AI Studio Access

| Access Tier | Daily Quota | Cost | Governance |
|-------------|-------------|------|------------|
| **Free Tier** | 3 generations/day | Free | Basic C2PA, no featured eligibility |
| **Pro Tier** | 10 generations/day | Included (vendor fee) | Full C2PA, featured eligibility |
| **Enterprise** | Custom quota | Negotiated | Custom governance, analytics |

---

## 7. Analytics & Metrics

### 7.1 Vendor Health Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Verification Rate** | Vendors verified / total onboarding | > 80% |
| **Certified Ratio** | Certified / verified vendors | > 30% |
| **Suspension Rate** | Suspended / total vendors | < 5% |
| **Profile Completeness** | Avg completeness score | > 80 |
| **Re-instatement Rate** | Suspended vendors re-instated | < 20% |
| **Prohibited Goods Intercepted** | % prohibited goods caught pre-publish | > 95% |

### 7.2 Vendor Performance Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Product Publish Rate** | Products published / vendor / month | > 2 (min 1) |
| **Product Approval SLA** | Time from draft to active | < 48 hours |
| **Inquiry Response Time** | Avg time to respond to inquiries | < 24 hours (90%) |
| **Follower Growth** | New followers / month | > 5 (min 1) |
| **AI Content Usage** | AI generations / vendor / month | < 50 (free tier), < 100 (pro) |

### 7.3 Onboarding Funnel Metrics

| Stage | Conversion Rate | Drop-off Reason |
|-------|----------------|-----------------|
| **Start Onboarding** | 100% | — |
| **Submit Docs** | 70% | Complex doc requirements |
| **AI Screening Pass** | 85% | Low-quality scans |
| **Human Review Pass** | 75% | Missing/invalid docs |
| **Verification Complete** | 65% | Approval queue backlog |
| **Active Vendor** | 55% | Onboard then abandon |

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Vendor onboarding endpoints, profile APIs |
| [events.md](../03-interfaces/events.md) | `vendor.onboarding_started`, `vendor.verified`, `vendor.certified`, `vendor.status_changed` |
| [integrations.md](../03-interfaces/integrations.md) | KYC document validation, compliance checks |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0005, FR-0006, FR-0007 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-0013, BR-0014, BR-0015 |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for onboarding |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0003 (verification tiers), ODP-0005 (prohibited goods) |
| [../01-product/constraints.md](../01-product/constraints.md) | CON-0009, CON-0010 |
| [../03-interfaces/ux-ui.md](../03-interfaces/ux-ui.md) | Vendor dashboard UI, profile edit flows |

---

*Vendor Onboarding & Verification specification evolves with verification improvements, regulatory changes, and approved product decisions. Update when verification tiers, onboarding flows, or compliance policies change.*