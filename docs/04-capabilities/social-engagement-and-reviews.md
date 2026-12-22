# Social Engagement & Reviews Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

> **Implementation status (task T8, backend slice):** The `social` module
> (`backend/src/modules/social/`) implements store follows
> (`PUT|DELETE /stores/{id}/follow`, `GET /users/me/following`), product
> likes/saves (`POST|DELETE /likes`, `PUT|DELETE /saves`,
> `GET /users/me/saved` — the `post` target type is schema-reserved but
> unsupported), product comments (`GET|POST /products/{id}/comments`,
> `PATCH|DELETE /comments/{id}` — `visible` by default for the pilot;
> moderation status changes require `moderation.review`), and product/store
> reviews as fully separate tables (`GET|POST /products|stores/{id}/reviews`,
> `PUT|DELETE .../reviews/{review_id}` — FR-SOC-007). Rating aggregates
> follow FR-SOC-009: `review_count` is always shown but `review_average`
> stays hidden until `social.min_reviews_for_rating` (platform_config,
> default 3) visible reviews exist; the same rule feeds
> `GET /products|stores/{id}/engagement`. BR-0017 is enforced: a vendor
> cannot review their own store/products (`REVIEW_NOT_ALLOWED`).
> **Verified-purchase labels are NOT implemented** — no approved
> verification method exists (SRS: WhatsApp contact is not proof of
> purchase), so review payloads carry no `is_verified_purchase` flag and
> no verified badge is ever emitted. Implemented: authenticated report intake
> for comments, product reviews, and store reviews via `POST /reports`, with
> rate limiting, self-report prevention, audit records, and report dialogs.
> Deferred: review helpful endpoints, vendor review replies (§7), review sorting beyond newest,
> photo reviews, and the user-facing notification-preference management UI.
> Notification delivery already honors `user_profiles.notification_preferences`
> (migration `0014`): `{"in_app": false}` disables in-app notifications and
> `disabled_types` mutes specific types; vendor-owner follower/review/comment
> notifications are emitted deduped per recipient+target+UTC day.

---

## 1. Overview

This document defines the social engagement and reviews capability for the Local Goods Discovery & Vendor Commerce Platform. It covers user interactions with products and stores, review systems, moderation, social signals, and trust indicators.

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| Product reviews (star rating, text, photos) | Reply-to-review messaging (WhatsApp only) |
| Store reviews & ratings | Seller rating systems outside platform |
| Like/save/bookmark actions | Social sharing to external networks |
| Review reporting & moderation | User-to-user messaging (except via WhatsApp) |
| Review verification (verified purchase) | Q&A / help forums |
| Review sorting & ranking | Photo contests / UGC contests |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0076** | Users can like and save products |
| **FR-0077** | Users can follow and unfollow stores |
| **FR-0078** | Users can post reviews with rating |
| **FR-0079** | Verified purchase labels on reviews |
| **FR-0080** | Reviews can be reported and moderated |
| **FR-0081** | Review sorting (most helpful, newest, highest rated) |
| **FR-0082** | Vendor can reply to reviews via WhatsApp |
| **FR-0083** | AI-generated content labeling in reviews |

---

## 2. User Interactions with Products & Stores

### 2.1 Like & Save

| Action | API Endpoint | Event Emitted | Persistence |
|--------|--------------|---------------|-------------|
| **Like Product** | `POST /products/{id}/like` | `product.liked` | User-product like record |
| **Unlike Product** | `DELETE /products/{id}/like` | `product.unliked` | Like record deleted |
| **Save Product** | `POST /products/{id}/save` | `product.saved` | User-product save record + collection |
| **Unsave Product** | `DELETE /products/{id}/save` | `product.unsaved` | Save record removed |

### 2.2 Follow & Unfollow Stores

| Action | API Endpoint | Event Emitted | Persistence |
|--------|--------------|---------------|-------------|
| **Follow Store** | `POST /stores/{id}/follow` | `store.followed` | User-store follow record |
| **Unfollow Store** | `DELETE /stores/{id}/follow` | `store.unfollowed` | Follow record deleted |
| **List Followers** | `GET /stores/{id}/followers` | — | Paginated list |
| **Following Count** | `GET /stores/{id}/followers/count` | — | Integer |

### 2.3 Interaction Signals (Ranking Weights)

| Signal | Type | Weight in Feed/Discovery |
|--------|------|-------------------------|
| **Like** | Explicit | +10 to engagement score, +5 to relevance |
| **Save** | Explicit | +25 to engagement score, +10 to relevance |
| **Follow Store** | Persistent | Indefinite boost to Following feed |
| **WhatsApp Inquiry** | Explicit (high intent) | Very High boost to For You + Following |

---

## 3. Review System

### 3.1 Review Data Model

```json
{
  "review_id": "rev_abc123def456",
  "product_id": "prd_xyz789",
  "store_id": "sto_abc123",
  "vendor_id": "ven_xyz789",
  "user_id": "usr_abc123",
  "rating": 5, // 1-5 scale
  "title": "Beautiful quality, fast delivery",
  "text": "The dashiki is exactly as pictured...",
  "is_verified_purchase": true,
  "status": "approved",
  "created_at": "2025-01-12T10:30:00Z",
  "updated_at": "2025-01-12T10:30:00Z",
  "helpful_votes": 12,
  "not_helpful_votes": 2,
  "reports": 0,
  "moderation_status": "approved",
  "ai_labeled": false,
  "media": [
    { "media_id": "med_001", "type": "image", "url": "...", "is_thumbnail": true }
  ],
  "attributes": {
    "purchase_date": "2025-01-10",
    "verification_method": "payment_txn",
    "verified_by": "system"
  }
}
```

### 3.2 Review Rating Scale

| Rating | Label | Emoji | Meaning |
|--------|-------|-------|---------|
| **1** | Poor | ⭐ | Significant issues, not recommended |
| **2** | Fair | ⭐⭐ | Mixed experience |
| **3** | Good | ⭐⭐⭐ | As expected, works as expected |
| **4** | Very Good | ⭐⭐⭐⭐ | Above expectations |
| **5** | Excellent | ⭐⭐⭐⭐⭐ | Exceptional experience |

### 3.3 Review Sorting Options

| Sort Mode | Order | Use Case |
|-----------|-------|----------|
| **Most Helpful** | By helpful_votes algorithm | Default for product pages |
| **Newest First** | `created_at` descending | Fresh feedback |
| **Highest Rated** | `rating` descending, then `created_at` | Best-rated products |
| **Lowest Rated** | `rating` ascending | Critical feedback |

### 3.4 Review Ranking Algorithm

```
Review Score = (rating × 0.5) + (helpfulness × 0.3) + (recency × 0.2)
```

Where helpfulness = helpful_votes / (helpful_votes + not_helpful_votes + 1)
And recency = exponential decay from created_at (half-life: 365 days)

---

## 4. Review Moderation

### 4.1 Moderation States

| Status | Description | Action |
|--------|-------------|--------|
| **approved** | Passes all checks | Visible publicly |
| **pending** | Awaiting review | Visible only to author + admin |
| **rejected** | Fails checks (spam, prohibited) | Hidden from public |
| **spam** | Auto-detected or user-reported | Hidden, user may be flagged |
| **edited** | Author edited after publish | Edited version visible |

### 4.2 Moderation Triggers

| Trigger | SLA | Moderator |
|---------|-----|-----------|
| **New Review (auto-scan)** | < 5 min | AI moderation, then human if flagged |
| **User Report** | < 24 hours | Human review team |
| **Keyword Filter** | Immediate | Auto-reject |
| **Verification Check** | Immediate | Auto-attach `is_verified_purchase` |
| **AI-Generated** | Before publish | Vendor must approve |

### 4.3 Prohibited Review Content

| Category | Examples |
|----------|----------|
| **Spam** | Promotional links, repetitive text, off-topic |
| **Hate Speech** | Ethnicity, religion, gender, orientation slurs |
| **Harassment** | Personal attacks, doxxing |
| **Illegal Activity** | Drug use, weapons, fraud encouragement |
| **Personal Information** | Phone/email of non-reviewer, real addresses |
| **Sexual Content** | Explicit descriptions, pornography |
| **Competitor Reviews** | Reviews for different products/stores |
| **Incentivized** | "5 stars if you reply" or paid reviews |

### 4.4 Moderation Workflow

```mermaid
flowchart TD
    A[New Review Submitted] --> B{Auto-scan?}
    B -->|Yes| C[AI Moderation: scan text/media]
    C --> D{Contains Prohibited Content?}
    D -->|Yes| E[Auto-reject → rejected]
    D -->|No| F[Attach is_verified_purchase]
    F --> G[Status: pending (if unverified vendor)]
    G --> H[Notify Vendor via Push/Email]
    
    B -->|No| G
    
    E --> I[Email Author: Review Rejected]
    I --> J[Review Hidden, Can Appeal]
    
    G --> K[Vendor Approves?]
    K -->|Yes| L[Status: approved]
    K -->|No| M[Status: rejected]
    
    H --> L
    H --> M
    
    J --> N{Appeal?}
    N -->|Yes| O[Human Re-review]
    N -->|No| P[Keep rejected]
    
    O --> Q{Revert?}
    Q -->|Yes| L
    Q -->|No| P
```

---

## 5. Verified Purchase & Trust

### 5.1 Verification Methods

| Method | Implementation | Automation |
|--------|---------------|------------|
| **Payment Transaction** | Match `order_id` / `inquiry_id` → `product_id` | Automatic (when sale reported) |
| **WhatsApp Inquiry → Sale** | Track `inquiry.sale_reported` → product was in inquiry | Automatic |
| **Vendor Self-Declaration** | Manual checkbox (not automated) | None — lower trust weight |
| **Store Credit/Promo** | Purchase from promo code → mark verified | Automatic if code tracked |

### 5.2 Verified Purchase Weight

| Verification Status | Weight in Ranking | Badge Display |
|---------------------|-------------------|---------------|
| **Verified Purchase** | +0.3 to review score | "Verified Purchase" badge |
| **Unverified** | Base score only | No badge |
| **Platform-Verified** (seller) | +0.2 to product score | Vendor badge on storefront |

### 5.3 Trust Score Calculation

```
Product Trust Score = 
  (review_average × 0.5) + 
  (review_count × 0.2 / (review_count + 10)) + 
  (verified_review_ratio × 0.2) + 
  (vendor_rating × 0.1)
```

Where `verified_review_ratio = verified_reviews / total_reviews`

---

## 6. Review Reporting

### 6.1 Report Types

| Report Reason | Description | Action |
|---------------|-------------|--------|
| **Spam** | Promotional, repetitive, off-topic | Auto-flag + human review |
| **Hate Speech** | Protected group slurs, harassment | Auto-reject + user flag |
| **Fake Review** | Not actual purchase, incentivized | Investigate + reject |
| **Off-topic** | Review discusses different product | Move to pending, request edit |
| **Personal Info** | Doxxing, sharing private data | Auto-reject + user warning |
| **Sexual Content** | Explicit descriptions | Auto-reject |

### 6.2 Reporting Flow

```mermaid
sequenceDiagram
    participant User
    participant Dashboard
    participant API
    participant Moderation
    
    User->>Dashboard: Clicks "Report"
    Dashboard->>API: POST /reports (target_type, target_id, reason)
    API->>API: Validate reason, create report record
    API->>API: Append report-intake audit record
    API-->>Moderation: Open intake is available to the Wave K queue
    Dashboard-->>User: "Thank you for reporting"
```

**Current boundary:** report intake is implemented; assignment, enforcement,
appeals, and resolution are Wave K work. The reciprocity heuristic emits a
flag-only `SOCIAL_ABUSE_SIGNAL` for moderation follow-up and never changes a
review's visibility itself.

### 6.3 Report Resolution

| Outcome | Action |
|---------|--------|
| **Remove** | Delete review permanently |
| **Edit** | Request author to edit content |
| **Flag** | Mark as pending moderation |
| **Appeal** | Author can request re-review (max 1 per review) |

---

## 7. Vendor Review Replies

### 7.1 Reply Specification

| Aspect | Detail |
|--------|--------|
| **Reply Type** | Text only (no rating change) |
| **Channel** | Platform UI + WhatsApp notification to vendor |
| **Length Limit** | 500 characters |
| **Approval** | Optional: vendor can preview before posting |
| **AI Assistance** | Suggested replies (with "AI-assisted" tag) |
| **Response SLA** | 48 hours recommended (tracked) |

### 7.2 Reply Model

```json
{
  "reply_id": "reply_abc123",
  "review_id": "rev_xyz789",
  "vendor_id": "ven_abc123",
  "vendor_name": "Mama Afrique Fashion",
  "text": "Thank you for your kind words! We're glad you loved the dashiki. 💙",
  "created_at": "2025-01-13T14:22:00Z",
  "is_ai_assisted": false,
  "status": "posted"
}
```

---

## 8. Social Engagement Signals

### 8.1 Signal Propagation to Feeds

| Interaction | For You Feed Boost | Following Feed Boost | Search Impact |
|-------------|-------------------|---------------------|---------------|
| **Like Product** | +5 engagement | +0 | Minor relevance |
| **Save Product** | +15 engagement | +0 | Moderate relevance |
| **Follow Store** | +0 | +∞ (chronological) | Store discovery |
| **WhatsApp Inquiry** | +30 engagement | +20 engagement | High relevance |

### 8.2 Social Signal Decay

| Signal | Decay Half-life |
|--------|-----------------|
| **Like** | 30 days |
| **Save** | 60 days |
| **Follow** | None (persistent) |
| **Inquiry** | 90 days |

### 8.3 Empty States

| Feature | Empty State Message | CTA |
|---------|---------------------|-----|
| **No Likes on Product** | "Be the first to like this product" | Like button |
| **No Saves** | "Save this for later" | Save button |
| **No Followers** | "Follow this store for updates" | Follow button |
| **No Reviews** | "Be the first to review" | Review button |

---

## 9. Analytics & Metrics

### 9.1 Review Health Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Review Conversion Rate** | Reviews / Inquiries | > 5% |
| **Average Rating** | Mean rating per product | > 4.0 |
| **Review Velocity** | New reviews / week | > 0.5 (min 1/month) |
| **Verified Ratio** | Verified / total reviews | > 70% |
| **Report Rate** | Reports / total reviews | < 2% |
| **Appeal Rate** | Appeals / rejected reviews | < 10% |

### 9.2 Social Engagement Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Like Rate** | Likes / Product Views | > 5% |
| **Save Rate** | Saves / Product Views | > 8% |
| **Follow Rate** | New follows / Store Impressions | > 1% |
| **Inquiry Rate** | Inquiries / Product Views | > 2% |
| **Review Rate** | Reviews / Product Views | > 5% |

### 9.3 Moderation Efficiency

| Metric | Definition | Target |
|--------|------------|--------|
| **Auto-scan Accuracy** | Correct moderation decisions | > 95% |
| **Human Review SLA** | Time to decision | < 24 hours (90%) |
| **False Positive Rate** | Legitimate reviews rejected | < 3% |
| **False Negative Rate** | Spam reviews approved | < 1% |

---

## 10. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Review, like, save, follow endpoints |
| [events.md](../03-interfaces/events.md) | `product.liked`, `product.saved`, `review.*`, `store.followed` events |
| [integrations.md](../03-interfaces/integrations.md) | WhatsApp integration for vendor replies |
| [ux-ui.md](../03-interfaces/ux-ui.md) | Review card UI, rating display, empty states |
| [discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md) | Review signals in feed ranking |
| [product-catalogue-and-storefronts.md](../04-capabilities/product-catalogue-and-storefronts.md) | Product-review relationship |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0076–FR-0083 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-XXXX review rules |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for reviews |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | No ODP references |

---

*Social Engagement & Reviews specification evolves with user feedback, moderation improvements, and approved product decisions. Update when review features, ranking weights, or moderation policies change.*
