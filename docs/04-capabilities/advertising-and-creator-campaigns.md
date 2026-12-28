# Advertising & Creator Campaigns Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the advertising and creator campaigns capability for the Local Goods Discovery & Vendor Commerce Platform. It covers vendor promotions, creator/influencer campaigns, featured placements, and ad inventory — consistent with the platform's discovery-only model (no direct ad buying; all through subscription tiers or platform-managed programs).

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| Featured product placements (subscription-tier based) | Real-time bidding / programmatic ads |
| Creator/influencer collaboration campaigns | Third-party ad network integration |
| Platform-managed promotional campaigns | Direct ad buying interface |
| Campaign analytics & reporting | Cross-platform ad attribution |
| Sponsored storefront highlights | Video ad inventory (pre-roll, mid-roll) |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0056** | Featured product placement |
| **FR-0057** | Creator campaign management |
| **FR-0058** | Campaign analytics & reporting |
| **BR-0025** | Featured placement eligibility |
| **BR-0026** | Campaign transparency labels |
| **CON-0019** | Campaign duration limits |
| **DEC-0014** | Advertising model decision (approved) |

---

## 2. Featured Product Placements

### 2.1 Placement Types

| Placement | Tier Eligibility | Duration | Max Products | Position |
|-----------|-----------------|----------|--------------|----------|
| **Top 3 Feed** | Pro: 1 / Business: 3 / Enterprise: 5 | 7 days (renewable) | Per vendor limit | For You feed positions 1-3 |
| **Category Hero** | Business: 1 / Enterprise: 2 | 14 days | Per vendor limit | Category browse header |
| **Search Top Result** | Business: 1 / Enterprise: 2 | 7 days | Per vendor limit | Search results position 1 |
| **Storefront Spotlight** | Pro: 1 / Business: 2 / Enterprise: 3 | 30 days | Per vendor limit | Storefront top banner |
| **Near Me Boost** | All paid tiers | 7 days | Per vendor limit | "Near Me" results boosted |

### 2.2 Featured Placement Rules

| Rule | Specification |
|------|---------------|
| **Eligibility** | Active subscription (Pro+), product status = active, vendor status = verified+ |
| **AI Content** | Eligible but -5% ranking penalty applies |
| **Verification Boost** | Verified +10%, Certified +15% on top of featured placement |
| **Renewal** | Auto-renew if subscription active; manual if cancelled |
| **Conflict Resolution** | Highest tier + highest score wins; round-robin if tied |
| **Transparency** | "Sponsored" badge on all featured placements |

### 2.3 Featured Placement Workflow

```mermaid
flowchart TD
    A[Vendor Requests Featured] --> B{Eligible?}
    B -->|No| C[Show Requirements]
    B -->|Yes| D[Select Placement Type]
    D --> E[Select Products (within tier limit)]
    E --> F[Set Duration]
    F --> G[Confirm & Activate]
    G --> H[product.featured event]
    H --> I[Feed Ranker Applies Pinning]
    I --> J[Analytics Tracking Starts]
    
    style B fill:#d4edda,stroke:#28a745
    style H fill:#e3f2fd,stroke:#1976d2
```

---

## 3. Creator & Influencer Campaigns

### 3.1 Campaign Types

| Type | Description | Target | Compensation |
|------|-------------|--------|--------------|
| **Product Seeding** | Send products to creators for organic content | Micro-influencers (1K-10K) | Free products + affiliate |
| **Sponsored Post** | Paid creator posts featuring products | Mid-tier (10K-100K) | Fixed fee per post |
| **Campaign Collaboration** | Multi-creator themed campaign | Mixed tiers | Fixed fee + performance bonus |
| **Live Shopping** | Creator live demo via WhatsApp/video | All tiers | Revenue share (future) |

### 3.2 Campaign Workflow

```mermaid
flowchart TD
    A[Platform Initiates Campaign] --> B[Define Brief & Budget]
    B --> C[Select Creators from Pool]
    C --> D[Send Invitations via Dashboard]
    D --> E{Creator Accepts?}
    E -->|Yes| F[Ship Products / Provide Access]
    E -->|No| G[Select Alternate Creators]
    F --> H[Creator Produces Content]
    H --> I[Submit for Approval]
    I --> J{Platform Approves?}
    J -->|Yes| K[Publish with "Partner Content" Badge]
    J -->|No| L[Request Revisions]
    L --> H
    K --> M[Track Performance]
    M --> N[Pay Compensation]
    
    style J fill:#d4edda,stroke:#28a745
    style I fill:#e2e3e5,stroke:#6c757d
```

### 3.3 Creator Content Requirements

| Requirement | Specification |
|-------------|---------------|
| **Disclosure** | Mandatory "#PartnerContent" or "#Ad" tag |
| **Platform Tag** | Must tag @SimbizVitrigo in post |
| **Product Link** | Must include wa.me link to product |
| **Content Rights** | Platform gets 12-month license for reuse |
| **Quality** | Min 1080p video, 3+ product images |
| **Timeline** | Content due within 7 days of product receipt |

### 3.4 Creator Pool Management

| Aspect | Detail |
|--------|--------|
| **Onboarding** | Application → review → approve → tier assignment |
| **Tiers** | Nano (<1K) / Micro (1K-10K) / Mid (10K-100K) / Macro (100K+) |
| **Rate Card** | Standardized per tier + negotiation |
| **Performance Score** | Avg engagement, conversion proxy, reliability |
| **Compliance** | 3 strikes policy for disclosure violations |

---

## 4. Campaign Analytics & Reporting

### 4.1 Campaign Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Campaign Reach** | Unique users exposed to campaign content | Track per campaign |
| **Engagement Rate** | Likes + comments + shares / Impressions | > 5% (micro), > 3% (mid) |
| **Click-Through Rate** | wa.me clicks / Impressions | > 2% |
| **Inquiry Conversion** | Inquiries / Clicks | > 15% |
| **Sale Attribution** | Sales reported / Inquiries (7-day window) | > 5% |
| **ROAS** | Revenue proxy / Campaign spend | > 3x |

### 4.2 Reporting Cadence

| Report | Frequency | Audience |
|--------|-----------|----------|
| **Live Dashboard** | Real-time | Campaign managers |
| **Daily Snapshot** | Daily 08:00 WAT | Campaign managers |
| **Weekly Summary** | Monday 09:00 WAT | Marketing team |
| **Campaign Wrap** | End of campaign + 7 days | Leadership, vendors |

### 4.3 Attribution Model

| Touchpoint | Weight | Window |
|------------|--------|--------|
| **Creator Post View** | 0.1 | 24 hours |
| **Creator Post Click** | 0.3 | 7 days |
| **WhatsApp Inquiry** | 0.5 | 7 days |
| **Sale Reported** | 1.0 | 30 days |

**Attribution Rule**: Last-touch within window gets full credit; multi-touch uses weighted model above.

---

## 5. Platform-Managed Promotional Campaigns

### 5.1 Campaign Types

| Campaign | Timing | Mechanism | Featured Vendors |
|----------|--------|-----------|------------------|
| **New Arrivals** | Weekly (Monday) | Curated feed section | Vendors with new products (<7 days) |
| **Category Spotlight** | Monthly | Category page takeover | Top-rated vendors in category |
| **Seasonal Sales** | Holiday periods | Banner + feed injection | All verified vendors (opt-in) |
| **Local Heroes** | Quarterly | Story + product showcase | Certified vendors with origin cert |
| **SME Week** | Annual (July) | Special badges + boost | Verified vendors <2 years |

### 5.2 Vendor Participation

| Requirement | Detail |
|-------------|--------|
| **Opt-in** | Vendors opt-in per campaign |
| **Eligibility** | Verified status, active subscription, no violations |
| **Product Criteria** | Active products, media complete, in stock |
| **Cost** | Free for featured-eligible tiers; Pro vendors get 1 free/month |
| **Selection** | Platform curates; max 20 vendors per campaign |

---

## 6. Transparency & Compliance

### 6.1 Disclosure Requirements

| Content Type | Disclosure | Placement |
|--------------|------------|-----------|
| **Featured Product** | "Sponsored" badge | Product card, feed, search |
| **Creator Post** | "#PartnerContent" or "#Ad" | Caption + video overlay |
| **Platform Campaign** | "SiMBBiZ Campaign" badge | Campaign section header |
| **Storefront Spotlight** | "Featured Store" badge | Storefront banner |

### 6.2 Compliance Rules

| Rule | Enforcement |
|------|-------------|
| **No misleading claims** | Auto-scan + human review |
| **Price accuracy** | Match product price at publish |
| **Stock availability** | Featured products must be in stock |
| **Creator disclosure** | 3-strike policy for missing tags |
| **Campaign labeling** | All campaign content visibly labeled |

---

## 7. Analytics & Metrics

### 7.1 Advertising Health Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Featured Fill Rate** | Featured slots filled / available | > 80% |
| **Creator Campaign Frequency** | Campaigns / quarter | 4 (1/month) |
| **Creator Retention** | Creators returning for next campaign | > 60% |
| **Vendor Featured Usage** | % eligible vendors using featured | > 50% |

### 7.2 Campaign Performance Benchmarks

| Campaign Type | Reach Target | Engagement Target | CTR Target |
|---------------|--------------|-------------------|------------|
| **Product Seeding** | 50K | 4% | 1.5% |
| **Sponsored Post** | 100K | 3% | 2% |
| **Campaign Collaboration** | 200K | 3.5% | 2.5% |
| **New Arrivals (platform)** | 500K | 2% | 1% |
| **Seasonal Sales** | 1M | 2.5% | 1.5% |

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Featured placement endpoints, campaign APIs |
| [events.md](../03-interfaces/events.md) | `product.featured`, `campaign.*`, `creator.*` events |
| [integrations.md](../03-interfaces/integrations.md) | Analytics warehouse, social media APIs |
| [discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md) | Featured placement ranking logic |
| [product-catalogue-and-storefronts.md](../04-capabilities/product-catalogue-and-storefronts.md) | Product eligibility for featured |
| [subscriptions-monetization.md](../04-capabilities/subscriptions-monetization.md) | Tier-based featured limits |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0056–FR-0058 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-0025, BR-0026 |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for campaign APIs |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | DEC-0014 (advertising model), ODP-0009 (creator tiers) |

---

*Advertising & Creator Campaigns specification evolves with campaign learnings, creator feedback, and approved product decisions. Update when campaign types, creator tiers, or placement mechanics change.*