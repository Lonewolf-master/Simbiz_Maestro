# Education & Certification Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the education and certification capability for the Local Goods Discovery & Vendor Commerce Platform. It covers vendor training certification, product certification, user education resources, and the certification lifecycle — distinct from business verification (BR-0013).

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| Vendor training & certification (platform training) | External accreditation or degrees |
| Product certification (quality, origin) | Industry certification bodies |
| User education resources (how-to guides) | Third-party course platforms |
| Certification badges on storefronts | Certification as legal requirement |
| Certification renewal & expiry | Professional licensing (per local law) |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0035** | Vendor training modules |
| **FR-0036** | Certification tracking & badges |
| **FR-0037** | Product quality certification |
| **BR-0013** | Business verification ≠ Training certification |
| **BR-0019** | Certified vendor benefits |
| **BR-0020** | Certification renewal requirements |
| **CON-0014** | Training module completion criteria |
| **DEC-0009** | Certification model decision (approved) |

---

## 2. Certification Types

### 2.1 Vendor Training Certification

| Certification | Description | Requirements | Benefits | Duration |
|---------------|-------------|--------------|----------|----------|
| **Basic Seller** | Foundational platform training | - Onboarding completion<br>- Product photography basics<br>- Description writing<br>- Platform features tour | Verified badge eligibility, basic analytics | 12 months |
| **Advanced Seller** | Enhanced selling skills | - Basic cert completed<br>- Sales optimization<br>- Customer engagement<br>- Inventory management | +5% feed boost, featured eligibility, priority support | 12 months |
| **Certified Expert** | Master vendor status | - Advanced cert completed<br>- 6+ months active<br>- 50+ products sold<br>- Positive rating ≥4.5 | +15% feed boost, featured placement, API access, dedicated support | 12 months (renewable) |

### 2.2 Product Certification

| Certification | Description | Requirements | Benefits | Duration |
|---------------|-------------|--------------|----------|----------|
| **Quality Certified** | Product meets quality standards | - ≥3 product images<br>- Description >100 chars<br>- Accurate attributes<br>- No prohibited goods | Quality badge on product card | Until product edit |
| **Origin Certified** | Local goods provenance verified | - Cameroon-made claim supported<br>- Material sourcing documented<br>- Production process described | "Made in Cameroon" badge, location boost | 6 months (renewable) |
| **Eco-Friendly** | Sustainable/origin practices | - Material certifications<br>- Production process audit<br>- Environmental claims verified | Eco badge, buyer preference boost | 12 months |

### 2.3 User Certification (Optional)

| Certification | Description | Target |
|---------------|-------------|--------|
| **Platform Power User** | Advanced feature usage guide | Power users, influencers |
| **Product Reviewer** | Review best practices | Active reviewers |
| **Waqar Guide** | WhatsApp inquiry etiquette | New users |

**Note**: User certifications are in early planning; not yet implemented.

---

## 3. Training Modules

### 3.1 Mandatory Onboarding Training

| Module | Duration | Format | Assessment | Certification |
|--------|----------|--------|------------|---------------|
| **Platform Orientation** | 15 min | Interactive tour | Quiz (80% pass) | Basic Seller |
| **Product Photography** | 20 min | Video + examples | Photo submission review | Basic Seller |
| **Product Description** | 15 min | Guidelines + examples | Write sample description | Basic Seller |
| **Storefront Setup** | 10 min | Walkthrough | Configure storefront | Basic Seller |
| **WhatsApp Integration** | 10 min | Demo + steps | Set up WhatsApp click-to-chat | Basic Seller |

**All onboarding modules must be completed before vendor status → verified.**

### 3.2 Advanced Training Modules

| Module | Duration | Format | Assessment | Certification |
|--------|----------|--------|------------|---------------|
| **Sales Optimization** | 25 min | Video + case studies | Conversion rate optimization quiz | Advanced Seller |
| **Customer Engagement** | 20 min | Role-playing scenarios | Mock inquiry handling | Advanced Seller |
| **Inventory Management** | 20 min | System walkthrough | Stock management simulation | Advanced Seller |
| **Analytics & Insights** | 15 min | Dashboard tour | Read and interpret analytics report | Advanced Seller |
| **AI Studio Basics** | 15 min | Guided generation | Generate first AI image | Advanced Seller |

### 3.3 Expert Training Modules

| Module | Duration | Format | Assessment | Certification |
|--------|----------|--------|------------|---------------|
| **Business Growth** | 30 min | Strategy session | Growth plan submission | Certified Expert |
| **Advanced AI Generation** | 25 min | Hands-on workshop | Create AI video + C2PA label | Certified Expert |
| **Category Mastery** | 20 min | Deep dive | Category knowledge assessment | Certified Expert |
| **Customer Service Excellence** | 15 min | Best practices | Mock complaint resolution | Certified Expert |

---

## 4. Certification Lifecycle

### 4.1 Certification Status Flow

```mermaid
flowchart TD
    A[Not Started] -->|Register| B[Onboarding: Modules 1-5]
    B -->|Pass all quizzes| C[Basic Seller Certified]
    C -->|6 months active| D[Advanced: Modules 6-10]
    D -->|Pass all quizzes| E[Advanced Seller Certified]
    E -->|12 months at Advanced| F[Expert: Modules 11-15]
    F -->|Pass all quizzes| G[Certified Expert]
    G -->|12 months renewal| H[Re-certification Required]
    H -->|Pass updated modules| G[Certified Expert (renewed)]
    H -->|Fail| E[Advanced Seller (reinstate path)]
    
    C -->|Violation| I[Probation]
    I -->|Resolve| C[Basic Seller]
    I -->|Repeat| J[Suspended]
    
    style A fill:#f8d7da,stroke:#dc3545
    style C fill:#d4edda,stroke:#28a745
    style E fill:#cfe2f3,stroke:#17a2b8
    style G fill:#bbdefb,stroke:#42a5f5
    style J fill:#f8d7da,stroke:#dc3545
```

### 4.2 Certification Renewal

| Certification | Renewal Window | Requirements | Auto-Renewal |
|---------------|----------------|--------------|--------------|
| **Basic Seller** | 30 days before expiry | Re-pass all 5 onboarding quizzes | ✓ (if still active vendor) |
| **Advanced Seller** | 30 days before expiry | Re-pass modules 6-10 + 6-month activity proof | ✓ (if sales metrics maintained) |
| **Certified Expert** | 30 days before expiry | Re-pass modules 11-15 + 12-month activity proof + sales ≥50 products/year | ✗ (manual review required) |

**Renewal Reminder**: Email + Push notification at 60 days, 30 days, 7 days before expiry.

### 4.3 Certification Expiry Consequences

| Scenario | Action | Timeline |
|----------|--------|----------|
| **Expiry without renewal** | Downgrade to previous tier | Immediately at expiry |
| **Expired > 90 days** | Require full re-onboarding | After 90 days inactive |
| **Suspended during validity** | Pause certification clock | Duration of suspension |

---

## 5. Certified Vendor Benefits

### 5.1 Feed & Discovery Benefits

| Benefit | Basic Seller | Advanced Seller | Certified Expert |
|---------|-------------|-----------------|------------------|
| **Feed Score Boost** | +0% (base) | +5% | +15% |
| **Featured Placement** | Not eligible | 1 product max | Up to 3 products |
| **API Access** | Not available | ✓ (limited) | ✓ (full) |
| **Priority Support** | Email only | Email + chat | Dedicated account manager |
| **Analytics Access** | Basic dashboard | Advanced dashboard | Full insights + export |
| **AI Studio Quota** | Free tier limits | Pro tier limits | Enterprise tier limits |

### 5.2 Storefront Benefits

| Benefit | Basic Seller | Advanced Seller | Certified Expert |
|---------|-------------|-----------------|------------------|
| **Certified Badge** | ✓ (Quality Certified only) | ✓ (Quality + Origin) | All three badges |
| **Origin "Made in Cameroon"** | ✗ | ✓ (if applicable) | ✓ (if applicable) |
| **Eco-Friendly Badge** | ✗ | ✗ | ✓ (if applicable) |
| **Verified Purchase Weight** | Base | +0.1 to product trust score | +0.2 to product trust score |
| **Storefront Customization** | Limited | Enhanced | Full |

---

## 6. Certification Tracking & Badges

### 6.1 Certification Data Model (Vendor)

```json
{
  "vendor_id": "ven_abc123",
  "user_id": "usr_abc123",
  "training_status": "completed", // not_started / in_progress / completed / certified / expired
  "certification_level": "basic", // basic / advanced / expert / null
  "certified_at": "2025-01-20T10:30:00Z",
  "certification_expires_at": "2026-01-20T10:30:00Z",
  "certifications": [
    {
      "type": "basic_seller",
      "completed_at": "2025-01-20T10:30:00Z",
      "expires_at": "2026-01-20T10:30:00Z",
      "badges": ["verified_seller"],
      "modules": ["platform_orientation", "product_photography", "product_description", "storefront_setup", "whatsapp_integration"]
    },
    {
      "type": "advanced_seller",
      "completed_at": "2025-06-20T14:00:00Z",
      "expires_at": "2026-06-20T14:00:00Z",
      "badges": ["advanced_seller", "api_access"],
      "modules": ["sales_optimization", "customer_engagement", "inventory_management", "analytics_insights", "ai_studio_basics"]
    }
  ],
  "last_training_at": "2025-06-20T14:00:00Z",
  "products_sold_lifetime": 127,
  "average_rating": 4.8,
  "months_active": 18
}
```

### 6.2 Badge Display Rules

| Badge | When Displayed | On |
|-------|----------------|-----|
| **Verified Seller** | `certification_level >= basic` | Storefront header |
| **Advanced Seller** | `certification_level = advanced` | Storefront badge |
| **Certified Expert** | `certification_level = expert` | Storefront badge + profile |
| **Quality Certified** | Product has ≥3 images + desc >100 chars | Product card |
| **Origin Certified** | `origin_certified = true` + Cameroons goods | Product card + badge |
| **Eco-Friendly** | `eco_certified = true` | Product card + badge |

---

## 7. Analytics & Metrics

### 7.1 Certification Adoption Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Training Completion Rate** | Vendors who completed onboarding / total onboarded | > 80% |
| **Certified Ratio** | Certified vendors / total verified vendors | > 30% |
| **Expert Ratio** | Certified Expert / total certified | > 10% |
| **Renewal Rate** | Certifications renewed before expiry | > 70% |
| **Module Pass Rate** | Quiz passes / total attempts | > 90% |

### 7.2 Training Effectiveness Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **First-Sale Time** | Time from onboarding completion → first sale | < 30 days (median) |
| **Product Publish SLA** | Time from draft → active product | < 48 hours (90%) |
| **Inquiry Response Improvement** | Response time before/after training | > 20% improvement |
| **AI Adoption Rate** | Certified vendors using AI studio | > 40% (certified experts) |

### 7.3 Funnel Metrics

| Stage | Conversion Rate | Drop-off Reason |
|-------|----------------|-----------------|
| **Start Onboarding** | 100% | — |
| **Begin Modules** | 90% | Lost interest, complexity |
| **Complete Onboarding** | 80% | Quiz failure, time commitment |
| **Pass First Quiz** | 85% | Inadequate preparation |
| **Earn Basic Certification** | 75% of starters | — |
| **Advance to Advanced** | 50% of basic holders | Skill gap, loss of interest |
| **Achieve Certified Expert** | 30% of advanced holders | — |

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Certification endpoints, training API |
| [events.md](../03-interfaces/events.md) | `vendor.certified`, `training.module_completed`, `certification.renewed` |
| [integrations.md](../03-interfaces/integrations.md) | None (internal capability) |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0035, FR-0036, FR-0037 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-0013, BR-0019, BR-0020 |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for certification APIs |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | DEC-0009 (certification model), ODP-0004 (training paths) |
| [../04-capabilities/vendor-onboarding-verification.md](../04-capabilities/vendor-onboarding-verification.md) | Vendor onboarding flow, status lifecycle |
| [../04-capabilities/social-engagement-and-reviews.md](../04-capabilities/social-engagement-and-reviews.md) | No direct cross-ref |
| [../03-interfaces/ux-ui.md](../03-interfaces/ux-ui.md) | Vendor dashboard training UI, badge display |

---

*Education & Certification specification evolves with training improvements, vendor feedback, and approved product decisions. Update when certification tiers, training modules, or renewal policies change.*