# Subscriptions & Monetization Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the subscriptions and monetization capability for the Local Goods Discovery & Vendor Commerce Platform. It covers subscription tiers, billing cycles, payment flows, and monetization features — consistent with the platform's discovery-only commerce model (no checkout/payments/delivery embedded; WhatsApp click-to-chat only).

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| Subscription tiers for vendors & premium buyers | Integrated checkout / cart / payments |
| WhatsApp click-to-chat for inquiries | Order management, fulfillment, delivery |
| Recurring vendor subscriptions | Buyer subscription purchasing |
| Revenue share tracking | Platform commission on transactions (outside scope) |
| Billing & invoice generation | Refunds, disputes, chargebacks |
| Subscription management (upgrade/downgrade/cancel) | Physical delivery coordination |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0015** | Subscription tiers for vendors |
| **FR-0016** | Recurring billing for vendor subscriptions |
| **FR-0017** | Subscription management (upgrade/downgrade/cancel) |
| **FR-0018** | Invoice generation & delivery |
| **FR-0019** | WhatsApp inquiry flow for subscribed vendors |
| **FR-0020** | Trial periods for new vendors |
| **CON-0011** | Subscription billing currency |
| **CON-0012** | Trial period limits |
| **DEC-0008** | Subscription model decision (approved) |

---

## 2. Subscription Tiers

### 2.1 Vendor Subscription Tiers

| Tier | Monthly Price | Features | SLA | Target Vendor |
|------|--------------|----------|-----|---------------|
| **Free** | $0 | - Basic storefront<br>- Up to 10 products<br>- Community support<br>- No analytics | Standard | New / small vendors |
| **Pro** | $29/month | - Up to 50 products<br>- Basic analytics<br>- Featured placement (1 product)<br>- Email support<br>- Verified badge eligibility | 48h support | Growing vendors |
| **Business** | $79/month | - Unlimited products<br>- Advanced analytics<br>- Featured placement (up to 3)<br>- Priority support<br>- Certified eligibility<br>- API access | 24h support | Established businesses |
| **Enterprise** | Custom | - Unlimited everything<br>- Custom integrations<br>- Dedicated support<br>- SLA agreements<br>- White-label options | Custom | Large enterprises |

### 2.2 Buyer Subscription (Optional/Premium)

| Tier | Monthly Price | Features | Status |
|------|--------------|----------|--------|
| **Basic** | TBD | - Early access to products<br>- Exclusive filters<br>- Ad-free browsing (pilot) | Planned post-pilot |
| **Premium** | TBD | - All Basic + concierge WhatsApp<br>- Personal shopper (beta) | Planned post-pilot |

**Note**: Buyer subscriptions are out of current scope (discovery-only model). This table is for future roadmap.

---

## 3. Billing & Payment Flow

### 3.1 Vendor Subscription Billing Cycle

| Aspect | Detail |
|--------|--------|
| **Billing Interval** | Monthly (annual available at 20% discount) |
| **Trial Period** | 14-day free trial for Pro tier; 7-day for Business |
| **Payment Methods** | Flutterwave, Paystack, Stripe, Orange Money |
| **Automatic Renewal** | Enabled by default; disableable per vendor |
| **Invoice Generation** | Immediately on purchase; recurring on renewal |
| **Receipt Delivery** | Email + dashboard download |
| **Payment Failure SLA** | 3-day grace period → suspend vendor if unpaid |

### 3.2 Payment Failure Workflow

```mermaid
flowchart TD
    A[Payment Due] --> B{Payment Successful?}
    B -->|Yes| C[Active Status]
    B -->|No| D[3-Day Grace Period]
    D --> E{Payment in Grace Period?}
    E -->|Yes| F[Remind: Email + Push]
    F --> B
    E -->|No| G[Suspend Vendor Status]
    G --> H[Notify: "Subscription expired, renew to restore features"]
    H --> I[Downgrade to Free tier automatically]
    I --> J[Vendor Can Re-subscribe Anytime]
    
    style G fill:#fff3cd,stroke:#ffc107
    style C fill:#d4edda,stroke:#28a745
```

### 3.3 Subscription Event Emission

| Event | Trigger | Payload Highlights |
|-------|---------|-------------------|
| `vendor.subscription.started` | Vendor purchases first subscription | tier, start_date, trial_end |
| `vendor.subscription.renewed` | Successful renewal | tier, renewal_count, next_billing |
| `vendor.subscription.canceled` | Vendor cancels | tier, cancel_date, effective_end |
| `vendor.subscription.payment_failed` | Payment declined | tier, failure_reason, grace_end |
| `vendor.subscription.resumed` | Payment after suspension | tier, resume_date |

---

## 4. Subscription Management

### 4.1 Upgrade/Downgrade/Cancel Flow

```mermaid
flowchart TD
    A[Vendor Requests Change] --> B{Change Type}
    B -->|Upgrade| C[Prorate Difference]
    B -->|Downgrade| D[Effective Next Billing Cycle]
    B -->|Cancel| E[Effective End of Cycle]
    
    C --> F[New Tier Active Immediately]
    D --> G[Current Tier Until Cycle End]
    E --> H[Current Tier Until Cycle End]
    
    G --> I[Downgrade Features Deactivate]
    H --> J[Full Access Until End]
    I --> K[Vendor Notified of Feature Changes]
```

### 4.2 Proration Logic

| Scenario | Action |
|----------|--------|
| **Upgrade mid-cycle** | Charge pro-rated amount for remaining days at new tier; next billing at full new tier price |
| **Downgrade mid-cycle** | Continue current tier features until cycle end; new tier activates next cycle |
| **Cancel mid-cycle** | Full access until cycle end; no refund for current period |

**Proration Formula**: `prorated_amount = (remaining_days × new_monthly_price) / 30`

### 4.3 Subscription Settings API

| Endpoint | Method | Description |
|----------|--------|-------------|
| `GET /vendor/subscription` | Retrieve current tier, billing date, features |
| `POST /vendor/subscription/upgrade` | Upgrade to new tier (prorated) |
| `POST /vendor/subscription/downgrade` | Downgrade to new tier (next cycle) |
| `POST /vendor/subscription/cancel` | Cancel effective end of cycle |
| `POST /vendor/subscription/resume` | Resume after cancellation (re-instate) |

**Events**: `vendor.subscription.changed`, `vendor.subscription.tier_updated`, `vendor.subscription.access_updated`

---

## 5. WhatsApp Integration for Subscribed Vendors

### 5.1 Subscribed Vendor WhatsApp Benefits

| Benefit | Free Tier | Pro Tier | Business Tier |
|---------|-----------|----------|---------------|
| **Click-to-Chat Button** | ✓ | ✓ | ✓ |
| **Priority WhatsApp** | ✗ | ✓ (badge) | ✓ (badge + higher priority) |
| **Bulk Messaging** | ✗ | ✗ | ✓ (monthly limit) |
| **Automated Replies** | ✗ | ✗ | ✓ (basic) |
| **Analytics** | Basic | Advanced | Full |

### 5.2 WhatsApp Inquiry Flow with Subscriptions

```mermaid
flowchart TD
    A[Customer Views Product] --> B{WhatsApp Button}
    B -->|Clicks| C[Open WhatsApp (wa.me)]
    C --> D[Message Template Sent]
    D --> E[Vendor Receives Inquiry]
    
    %% Subscription gating
    F[Is Vendor Subscribed?] -->|Yes| G[Priority Routing]
    F -->|No| H[Standard Routing]
    
    G --> I[Inquiry Logged with Vendor ID]
    H --> J[Inquiry Logged Standard]
    
    I --> K[Vendor Replies via WhatsApp]
    K --> L[Customer Receives Response]
    
    style G fill:#d4edda,stroke:#28a745
    style H fill:#e2e3e5,stroke:#6c757d
```

### 5.3 Message Templates for Subscribed Vendors

| Template | Use Case | Limit |
|----------|----------|-------|
| **Welcome** | New subscriber onboarding | 1 per vendor |
| **Restock Alert** | Notify followers of new stock | 3/month (Pro), 10/month (Business) |
| **Promotion** | Special offer to followers | 2/month (Pro), 5/month (Business) |
| **Order Update** | Post-purchase follow-up (via WhatsApp) | Unlimited (critical alerts only) |

---

## 6. Analytics & Metrics

### 6.1 Subscription Health Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Subscription Conversion Rate** | Starters / Onboarded vendors | > 15% (14-day trial) |
| **Monthly Recurring Revenue** | Total subscription MRR | Track only |
| **Churn Rate** | Cancellations / active subscriptions | < 8% monthly |
| **Trial-to-Paid Conversion** | Trial starters / paid subscribers | > 25% |
| **Upgrade Rate** | Free → Pro / Pro → Business | > 10% monthly |
| **Downgrade Rate** | Business → Pro / Pro → Free | < 5% monthly |
| **Payment Failure Rate** | Failed payments / successful payments | < 5% |

### 6.2 Feature Adoption Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Featured Product Usage** | Vendors using featured placement | > 40% (Pro+ tiers) |
| **API Access Usage** | Subscribers using API access | > 20% (Business tier) |
| **Bulk WhatsApp Usage** | Business tier sending bulk messages | > 10% adoption |
| **Analytics Dashboard Usage** | Vendors viewing analytics weekly | > 60% weekly active |

### 6.3 Funnel Metrics

| Stage | Conversion Rate | Drop-off Reason |
|-------|----------------|-----------------|
| **See Subscription Page** | 100% | — |
| **Start Trial** | 30% | Complex pricing perceived |
| **Activate After Trial** | 25% of starters | Payment method required |
| **Retain 30 Days** | 70% of paid | Feature gaps, price sensitivity |
| **Retain 90 Days** | 50% of paid | Competitive alternatives, value perception |

---

## 7. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Subscription endpoints, vendor API |
| [events.md](../03-interfaces/events.md) | `vendor.subscription.*` events |
| [integrations.md](../03-interfaces/integrations.md) | Payment gateway (Flutterwave/Paystack), WhatsApp API |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0015–FR-0020 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-0011, BR-0012 (subscription rules) |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for subscription APIs |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | DEC-0008 (subscription model), ODP-0002 (pricing) |
| [../01-product/constraints.md](../01-product/constraints.md) | CON-0011 (currency), CON-0012 (trial limits) |
| [../03-interfaces/ux-ui.md](../03-interfaces/ux-ui.md) | Vendor dashboard subscription UI |

---

*Subscriptions & Monetization specification evolves with pricing improvements, vendor feedback, and approved product decisions. Update when subscription tiers, billing policies, or monetization features change.*