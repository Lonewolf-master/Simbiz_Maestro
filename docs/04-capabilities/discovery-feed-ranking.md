# Discovery & Feed Ranking Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the discovery and feed ranking capability for the Local Goods Discovery & Vendor Commerce Platform. It covers the dual-mode feed architecture (mobile algorithmic feeds + desktop structured catalogue), ranking algorithms, personalization, and content moderation.

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| For You feed algorithmic ranking | Paid placement / sponsored content (post-pilot) |
| Following feed chronological ordering | Cross-platform feed syndication |
| Search ranking & relevance | External marketplace aggregation |
| Category browse & filtering | Social graph beyond follow relationships |
| Vendor/store discovery | Affiliate/referral tracking |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0065** | Search with filters (category, price, location, verification) |
| **FR-0066** | Category browse with hierarchical navigation |
| **FR-0067** | For You feed: personalized product recommendations |
| **FR-0068** | Following feed: chronological posts from followed stores |
| **FR-0069** | "Near me" geolocation-based discovery |
| **FR-0070** | Feed personalization signals (interactions, follows, location) |
| **FR-0071** | Feed freshness & diversity controls |
| **FR-0072** | Following feed real-time updates |
| **FR-0073** | AI content labeling in feeds |
| **FR-0074** | Search autocomplete & suggestions |
| **FR-0075** | Trending/popular searches |

> **Implementation status (task T7, public read slice):** Anonymous product browse, product detail, store-catalogue listing, text search, and `new`/`trending` collection endpoints are implemented in `backend/src/modules/discovery/` — contract in that module's README and `docs/03-interfaces/api.md` §4.4. Honest deltas vs. this document's design: (a) search runs on **PostgreSQL FTS (`tsvector`/`ts_rank`, 'simple' config) + pg_trgm** name matching — the ODP-0010 proposal, **not yet an approved decision**; BM25-style field weighting, synonyms, facets, autocomplete, spell-check, and typo-tolerance beyond trigram are deferred; (b) ranking is **recency + text relevance only** — the weighted factors in §4/§5 (popularity, verification, freshness injection, diversity) await engagement signals and config (TODO-0051); `trending` collection and `popular_placeholder` sort are documented placeholders that currently alias `newest`; (c) `rating` aggregates are structural nulls until reviews (T8); (d) daily no-result/request counters feed `daily_discovery_metrics` (date + category only — no query text, per DEC-0011). For You / Following feeds, sponsored placements, and location discovery remain unimplemented/gated as before.

---

## 2. Feed Architecture

### 2.1 Dual-Mode Feed Types

| Feed Type | Platform | Ordering | Primary Signals |
|-----------|----------|----------|-----------------|
| **For You** | Mobile | Algorithmic (ranked) | Engagement, relevance, location, freshness, diversity |
| **Following** | Mobile | Reverse chronological | Follow graph, recency |
| **Search Results** | Both | Relevance-ranked | Query match, filters, popularity, verification |
| **Category Browse** | Both | Configurable (relevance, price, newest) | Category match, filters |
| **Storefront** | Both | Vendor-curated + recency | Store's product order, status |

### 2.2 Feed Generation Pipeline

```mermaid
flowchart TD
    A[Feed Request] --> B{Feed Type}
    B -->|For You| C[Candidate Generation]
    B -->|Following| D[Follow Graph Lookup]
    B -->|Search| E[Query Parsing]
    B -->|Category| F[Category Filter]
    
    C --> G[Candidate Pool: 500-2000 products]
    D --> H[Chronological Products from Followed Stores]
    E --> I[Search Index Query]
    F --> J[Category Index Query]
    
    G --> K[Feature Extraction]
    H --> L[Feature Extraction]
    I --> M[Relevance Scoring]
    J --> N[Relevance Scoring]
    
    K --> O[Ranking Model]
    L --> O
    M --> O
    N --> O
    
    O --> P[Post-Ranking: Diversity, Freshness, Business Rules]
    P --> Q[Pagination & Response]
    Q --> R[Cache & Return]
    
    R --> S[Event: feed.generated]
```

### 2.3 Candidate Generation Strategies

| Strategy | For You | Search | Category | Description |
|----------|---------|--------|----------|-------------|
| **Collaborative Filtering** | ✓ | | | User-user / item-item similarity |
| **Content-Based** | ✓ | ✓ | ✓ | Product attributes, categories, tags |
| **Location-Based** | ✓ | ✓ | ✓ | Vendor proximity to user |
| **Popularity/Trending** | ✓ | ✓ | ✓ | Recent engagement velocity |
| **Follow Graph** | | ✓ | | Products from followed stores |
| **Verification Boost** | ✓ | ✓ | ✓ | Verified vendors ranked higher |
| **Freshness** | ✓ | | ✓ | Newer products boosted |
| **Diversity** | ✓ | | | Category/vendor spread |

---

## 3. For You Feed Ranking

### 3.1 Ranking Formula

```
Final Score = Σ(w_i × signal_i) + business_boosts - penalties
```

| Signal | Weight | Source | Description |
|--------|--------|--------|-------------|
| **Engagement Rate** | 0.30 | Historical | CTR, like rate, save rate, inquiry rate per impression |
| **Personal Relevance** | 0.25 | ML Model | User embedding · product embedding cosine similarity |
| **Location Proximity** | 0.15 | Geolocation | Inverse distance decay (max boost at <5km) |
| **Freshness** | 0.10 | Timestamp | Exponential decay (half-life: 7 days) |
| **Vendor Verification** | 0.08 | Status | Verified: +1.0, Certified: +1.5, Unverified: 0 |
| **Content Quality** | 0.07 | Media/Description | Media count, description length, AI-labeled penalty |
| **Price Competitiveness** | 0.05 | Market Data | Relative to category median |

### 3.2 Personal Relevance Model

| Component | Specification |
|-----------|---------------|
| **User Embedding** | 128-dim vector from interaction history (implicit MF) |
| **Product Embedding** | 128-dim vector from attributes, media, text (Sentence-BERT) |
| **Update Frequency** | Daily batch + real-time incremental (Kafka Streams) |
| **Cold Start** | Category affinity from onboarding + location + popular items |
| **Privacy** | Embeddings computed server-side; no raw history exported |

### 3.3 Diversity & Freshness Controls

| Control | Mechanism | Parameters |
|---------|-----------|------------|
| **Category Diversity** | Max 2 consecutive same category | Re-rank with MMR (λ=0.7) |
| **Vendor Diversity** | Max 3 products per vendor per 20 items | Penalty after threshold |
| **Freshness Injection** | Reserve 15% slots for <48h products | Boosted above threshold |
| **Exploration** | 5% random from long-tail | Thompson sampling |

### 3.4 Business Rule Overrides (Post-Ranking)

| Rule | Condition | Action |
|------|-----------|--------|
| **Verified Vendor Boost** | `vendor.verification_status = verified` | +10% score |
| **Certified Vendor Boost** | `vendor.certification_status = certified` | +15% score |
| **Featured Product** | `product.is_featured = true` | Pin to top 3 (max 1 per vendor) |
| **AI Content Label** | `product.has_ai_content = true` | -5% score; show badge |
| **Out of Stock** | `product.stock_status = out_of_stock` | Remove from feed |
| **Pending Review** | `product.status = pending_review` | Exclude from feed |
| **Suspended Vendor** | `vendor.status = suspended` | Exclude all products |

---

## 4. Following Feed

### 4.1 Specification

| Aspect | Detail |
|--------|--------|
| **Source** | Products from stores user follows |
| **Ordering** | Reverse chronological (newest first) |
| **Event Types** | New product, product restock, store update, promotion |
| **Real-time** | WebSocket push for new items (FR-0072) |
| **Pagination** | Cursor-based (timestamp + product_id) |
| **Empty State** | "Follow stores to see their updates here" |

### 4.2 Follow Graph

| Operation | API | Event |
|-----------|-----|-------|
| Follow Store | `POST /stores/{id}/follow` | `store.followed` |
| Unfollow Store | `DELETE /stores/{id}/follow` | `store.unfollowed` |
| List Following | `GET /me/following/stores` | — |
| Followers Count | `GET /stores/{id}/followers/count` | — |

---

## 5. Search & Discovery

### 5.1 Search Ranking Factors

| Factor | Weight | Description |
|--------|--------|-------------|
| **Text Relevance** | 0.40 | BM25 on title, description, tags, vendor/store name |
| **Category Match** | 0.15 | Exact category > subcategory > parent category |
| **Location Proximity** | 0.15 | Distance decay (configurable radius) |
| **Popularity** | 0.10 | Inquiry count, view count, conversion proxy |
| **Verification Status** | 0.10 | Verified > Certified > Unverified |
| **Freshness** | 0.05 | Recency boost for new listings |
| **Stock Status** | 0.05 | In stock > Low stock > Pre-order > Out of stock |

### 5.2 Search Features

| Feature | Implementation |
|---------|----------------|
| **Autocomplete** | Prefix matching on product titles, categories, vendor names (top 10) |
| **Typo Tolerance** | 1-2 edit distance (Meilisearch/Typesense built-in) |
| **Synonyms** | Configurable (e.g., "phone" ↔ "mobile", "laptop" ↔ "notebook") |
| **Facets** | Category, subcategory, price range, location, verification, stock, condition |
| **Sort Options** | Relevance (default), Price ↑/↓, Newest, Most Popular, Highest Rated |
| **Spell Check** | "Did you mean?" for zero-result queries |

### 5.3 "Near Me" Discovery

| Aspect | Specification |
|--------|---------------|
| **Trigger** | User enables location permission + taps "Near Me" |
| **Radius** | Default 10km; user adjustable (2, 5, 10, 25, 50 km) |
| **Ranking** | Distance primary, then relevance/popularity |
| **Fallback** | IP-based geolocation (consent required, ODP-0001) |
| **Privacy** | Precise location never stored; only coarse grid for analytics |

---

## 6. Category Browse

### 6.1 Category Hierarchy

```
Level 1 (Root)          Level 2 (Subcategory)       Level 3 (Leaf)
├── Electronics         ├── Phones & Tablets        ├── Smartphones
│   │                   ├── Computers               ├── Feature Phones
│   │                   ├── Audio                   ├── Tablets
│   │                   └── Accessories             ├── Laptops
├── Fashion             ├── Men's Clothing          ├── Desktops
│   │                   ├── Women's Clothing        ├── Headphones
│   │                   ├── Footwear                ├── Speakers
│   │                   └── Accessories             ├── Chargers
├── Home & Garden       ├── Furniture               ├── Cases
│   │                   ├── Decor                   ├── Cables
│   │                   ├── Kitchen                 └── ...
│   │                   └── Garden
├── Vehicles            ├── Cars                    ├── Sofas
│   │                   ├── Motorcycles             ├── Beds
│   │                   └── Parts & Accessories     ├── Tables
├── Health & Beauty     ├── Personal Care           └── ...
│   ├── Medical
│   └── Wellness
└── Sports & Outdoors   ├── Exercise Equipment
    ├── Outdoor Gear
    └── Team Sports
```

### 6.2 Category Page Layout

| Element | Desktop | Mobile |
|---------|---------|--------|
| **Header** | Category name, product count, breadcrumb | Category name, back button |
| **Filters Sidebar** | Persistent left sidebar | Collapsible bottom sheet |
| **Sort/View** | Toolbar above grid | Dropdown in header |
| **Product Grid** | 4-col (configurable 3-5) | 2-col vertical feed cards |
| **Pagination** | Numbered + "Load More" | Infinite scroll |

---

## 7. Storefront Discovery

### 7.1 Storefront Types

| Type | Description | Discovery |
|------|-------------|-----------|
| **Main Store** | Vendor's primary storefront | Search, category, follow, vendor profile |
| **Sub-store** | Category-specific or location-specific | Main store navigation, direct link |
| **Featured Storefront** | Curated collections (platform-managed) | Home page, promotional sections |

### 7.2 Storefront Ranking (Search/Category)

| Signal | Weight |
|--------|--------|
| **Store Verification** | Verified/Certified boost |
| **Store Rating** | Average product rating |
| **Store Responsiveness** | Avg inquiry response time |
| **Store Completeness** | Profile, hours, logo, banner |
| **Follower Count** | Social proof |
| **Product Count** | Breadth of catalogue |

---

## 8. Feed Personalization Signals

### 8.1 Explicit Signals

| Signal | Source | Weight | Decay |
|--------|--------|--------|-------|
| **Follow Store** | User action | High | None (persistent) |
| **Like Product** | User action | Medium | 30 days |
| **Save Product** | User action | High | 60 days |
| **Share Product** | User action | Medium | 14 days |
| **WhatsApp Inquiry** | User action | Very High | 90 days |
| **Category Browse** | Navigation | Low | 7 days |
| **Search Query** | Search | Medium | 14 days |

### 8.2 Implicit Signals

| Signal | Source | Weight | Decay |
|--------|--------|--------|-------|
| **View Product Detail** | Page view | Low | 7 days |
| **Dwell Time** | Time on product | Medium | 14 days |
| **Scroll Depth** | Feed position | Low | 3 days |
| **Return Visits** | Session frequency | Medium | 30 days |
| **Location Visits** | Physical area (if permitted) | High | 60 days |

### 8.3 Negative Signals

| Signal | Action |
|--------|--------|
| **Hide Product** | Remove from feed, downweight similar |
| **Report Product** | Remove, flag for moderation |
| **Block Vendor** | Exclude all vendor products |
| **Quick Bounce** | <3s dwell → downweight |
| **Unfollow** | Remove from following feed |

---

## 9. Content Moderation in Feeds

### 9.1 Pre-Feed Filters

| Filter | Trigger | Action |
|--------|---------|--------|
| **Product Status** | `status ≠ active` | Exclude |
| **Stock Status** | `out_of_stock` | Exclude (configurable) |
| **Vendor Status** | `suspended`, `banned` | Exclude all |
| **Verification** | `unverified` (configurable) | Downrank or exclude |
| **AI Content** | `has_ai_content = true` | Label, slight downrank |
| **Moderation Flags** | `moderation_status = flagged` | Exclude pending review |

### 9.2 Real-time Moderation

| Event | Action |
|-------|--------|
| `product.moderated` (reject) | Remove from all feeds immediately |
| `vendor.suspended` | Remove all vendor products from feeds |
| `review.moderated` (hide) | Remove review from product display |
| `media.moderated` (reject) | Remove media, flag product for review |

---

## 10. Performance & Scaling

### 10.1 Latency Budgets

| Operation | Target (p95) | Target (p99) |
|-----------|--------------|--------------|
| **Feed Request (cached)** | 50ms | 100ms |
| **Feed Request (cold)** | 300ms | 500ms |
| **Search Query** | 100ms | 200ms |
| **Autocomplete** | 50ms | 100ms |
| **Candidate Generation** | 100ms | 200ms |
| **Ranking Inference** | 50ms | 100ms |

### 10.2 Caching Strategy

| Layer | TTL | Invalidation |
|-------|-----|--------------|
| **Feed Results (For You)** | 2 min | User interaction, new product, vendor update |
| **Feed Results (Following)** | 1 min | New follow, new product from followed |
| **Search Results** | 5 min | Product update, index refresh |
| **Category Pages** | 10 min | Product update, category change |
| **Storefront** | 5 min | Product update, store update |
| **Ranking Features** | 1 hour | Daily model refresh |

### 10.3 Scaling Targets

| Metric | Target |
|--------|--------|
| **Concurrent Feed Users** | 100,000 |
| **Feed Requests/second** | 10,000 |
| **Search QPS** | 5,000 |
| **Candidate Pool Size** | 2,000 per request |
| **Ranking Latency** | < 50ms (model inference) |

---

## 11. Analytics & Metrics

### 11.1 Feed Health Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **Feed Coverage** | % requests returning ≥10 items | > 99% |
| **Feed Freshness** | Median age of items in feed | < 24 hours |
| **Category Diversity** | Unique categories per 20 items | ≥ 8 |
| **Vendor Diversity** | Unique vendors per 20 items | ≥ 12 |
| **Zero-Result Rate** | % searches with 0 results | < 5% |

### 11.2 Engagement Metrics

| Metric | Definition | Target |
|--------|------------|--------|
| **CTR (Feed)** | Clicks / Impressions | > 8% |
| **Inquiry Rate** | Inquiries / Product Views | > 2% |
| **Follow Rate** | Follows / Store Impressions | > 1% |
| **Save Rate** | Saves / Product Views | > 3% |
| **Session Depth** | Products viewed per session | > 15 |
| **Return Rate** | 7-day user retention | > 40% |

### 11.3 Ranking Quality Metrics

| Metric | Method | Target |
|--------|--------|--------|
| **NDCG@10** | Offline evaluation | > 0.65 |
| **MRR** | Mean Reciprocal Rank | > 0.45 |
| **Diversity@20** | Unique categories/vendors | > 0.7 |
| **Freshness@20** | % items < 7 days old | > 30% |

---

## 12. A/B Testing Framework

### 12.1 Experiment Structure

| Component | Specification |
|-----------|---------------|
| **Assignment** | User-level (consistent across sessions) |
| **Bucketing** | Deterministic hash (user_id + experiment_id) |
| **Traffic Split** | Configurable (default 50/50) |
| **Minimum Duration** | 14 days (or statistical significance) |
| **Guardrail Metrics** | Revenue proxy, error rate, latency |

### 12.2 Planned Experiments

| Experiment | Hypothesis | Variants |
|------------|------------|----------|
| **Weight Tuning** | Higher verification weight improves trust | Control vs +50% verification weight |
| **Freshness Boost** | Newer products increase engagement | Control vs 2x freshness weight |
| **Diversity** | More diversity increases session depth | MMR λ=0.7 vs λ=0.5 |
| **Cold Start** | Category onboarding improves new user retention | Random vs category-based |
| **AI Label Impact** | Explicit AI labeling reduces CTR | Labeled vs unlabeled (control) |

---

## 13. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Feed & search API endpoints |
| [events.md](../03-interfaces/events.md) | `feed.product_scored`, `feed.generated`, `search.performed` |
| [integrations.md](../03-interfaces/integrations.md) | Search engine, maps integration |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0065–FR-0075 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-XXXX feed rules |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation for search/feed params |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0006 (maps), ODP-0010 (search) |

---

*Discovery & Feed Ranking specification evolves with algorithm improvements, A/B test results, and approved product decisions. Update when ranking weights, signals, or feed types change.*