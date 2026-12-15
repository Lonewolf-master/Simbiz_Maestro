# Roadmap & Releases

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2026-12-12

---

## 1. Overview

This document defines the product roadmap and release plan for the Local Goods Discovery & Vendor Commerce Platform. It maps capabilities to release milestones, establishes dependencies, and defines the scope for each phase. The roadmap is driven by the value-first, pilot-validated approach mandated by architectural decisions.

### 1.1 Release ID Convention

- **Prefix**: `REL` (Release)
- **Format**: `REL-NNNN` (sequential)
- **Stability**: IDs stable once release is planned

### 1.2 Release Status Values

| Status | Meaning |
|--------|---------|
| **Planned** | Approved for delivery in this release |
| **In Progress** | Actively being developed |
| **Delivered** | Released to production |
| **Deferred** | Moved to later release |
| **Cancelled** | Not proceeding |

---

## 2. Release Milestones

### 2.1 REL-0001: Pilot Core (Months 1–4)

**Goal**: Validate core discovery loop with 70–80 vendors, ~1,000 products each. Free pilot. No monetization.

| Capability Area | Scope | Key FRs | Status |
|-----------------|-------|---------|--------|
| **Identity & Access** | Unified registration; anonymous browse; vendor onboarding flow; social actions require auth | FR-0005, FR-0006, FR-0023–FR-0027, FR-0051–FR-0057 | Planned |
| **Store Management** | One main store per vendor; store profile (name, desc, logo, location, hours, contact); shareable store URL; private vendor dashboard | FR-0007, FR-0009, FR-0058, FR-0060, FR-0062, FR-0063 | Planned |
| **Product Catalogue** | Physical goods only (15 categories); product CRUD with images, dynamic category attributes, variants (price/attrs/media/stock), availability; publish/unpublish | FR-0008, FR-0021, FR-0022, FR-0037, FR-0038, FR-0076, FR-0077, FR-0078 | Planned |
| **Discovery & Browsing** | Anonymous browse/search/filter; product detail; store detail; category exploration; shareable product URLs | FR-0001, FR-0002, FR-0004, FR-0005, FR-0009, FR-0020, FR-0039, FR-0074, FR-0075 | Planned |
| **Social Engagement** | Follow stores; like products; save products; product/store reviews (basic); comment (deferred to REL-0002) | FR-0010, FR-0069, FR-0080 | Planned (partial) |
| **Promotional Media** | Product images (multi-upload, CDN); demonstration videos (upload, transcode, thumbnail); media gallery | FR-0011, FR-0035, FR-0041, FR-0068, FR-0073 | Planned |
| **Vendor-Customer Contact** | WhatsApp click-to-chat (Wa.me links); inquiry click tracking; manual sales outcome reporting | FR-0012, FR-0013, FR-0042, FR-0065, FR-0066 | Planned |
| **Analytics** | Vendor dashboard: views, clicks, follows, inquiries per store/product; platform intelligence (admin): aggregated trends | FR-0014, FR-0048, FR-0079, FR-0088 | Planned |
| **PWA & Platform** | Responsive PWA; installable mobile + desktop; Chrome/Edge/Firefox; core offline cache (last viewed); WCAG 2.1 AA target | FR-0020, FR-0049, FR-0074, FR-0075 | Planned |
| **Administration** | Content reporting; support contact; feature flag framework; basic moderation queue | FR-0019, FR-0047, FR-0050 | Planned |

**Out of Scope for Pilot Core**:
- Sub-stores/departments (FR-0059, FR-0061)
- For You/Following feeds (FR-0067, FR-0072)
- Search ranking/personalization (FR-0071)
- Trending/recommended (FR-0072)
- AI Marketing Studio (FR-0017, FR-0043, FR-0084–FR-0086)
- Vendor education/courses (FR-0015, FR-0044, FR-0082, FR-0083)
- Business verification (FR-0016, FR-0081)
- Monetization: listing limits, subscriptions, featured placement, AI credits (FR-0018, FR-0030–FR-0035, FR-0089)
- Authorized WhatsApp Business integration (FR-0087)
- Advanced admin: notifications, audit, platform config (FR-0046, FR-0047 partial)

---

### 2.2 REL-0002: Discovery Enhancement (Months 5–7)

**Goal**: Improve discovery experience; add social depth; launch feeds.

| Capability Area | Scope | Key FRs | Status |
|-----------------|-------|---------|--------|
| **Discovery Feeds** | For You (algorithmic) + Following (chronological) feeds on mobile; trending/recommended | FR-0067, FR-0072 | Planned |
| **Search & Ranking** | Keyword search with relevance scoring; category exploration; faceted filters | FR-0071 | Planned |
| **Social Depth** | Comments on products; review moderation tools; review display on product/store pages | FR-0010, FR-0040, FR-0080 | Planned |
| **Store Discovery** | Location-based store finder; store profile enhancements | FR-0070 | Planned |
| **Sub-stores** | Multiple sub-stores/departments under main store | FR-0059, FR-0061 | Planned |
| **PWA Enhancements** | Improved offline caching; background sync for drafts | FR-0049 | Planned |

---

### 2.3 REL-0003: Trust & Capability (Months 8–10)

**Goal**: Launch vendor education, business verification, and trust signals.

| Capability Area | Scope | Key FRs | Status |
|-----------------|-------|---------|--------|
| **Vendor Education** | Course catalogue; structured modules; assessments; training certificates ("Certified Vendor") | FR-0015, FR-0044, FR-0082, FR-0083 | Planned |
| **Business Verification** | Legal identity verification flow; "Verified Business" status display (distinct from training cert) | FR-0016, FR-0081 | Planned |
| **Trust Signals** | Verified Business badge; Certified Vendor badge; review authenticity indicators | FR-0081, FR-0083 | Planned |
| **Moderation Enhancement** | Automated spam/abuse detection; sock puppet detection; review reciprocity flagging | FR-0019, FR-0047 | Planned |

---

### 2.4 REL-0004: AI Marketing Studio (Months 11–13)

**Goal**: Optional AI-powered marketing content generation with governance.

| Capability Area | Scope | Key FRs | Status |
|-----------------|-------|---------|--------|
| **AI Content Generation** | Marketing scripts, captions; AI posters; voiceovers | FR-0017, FR-0043, FR-0084, FR-0086 | Planned |
| **Governance Framework** | Rights verification workflow; AI content labeling; vendor review-before-publish; violation reporting | FR-0017, DEC-0012, SEC-0019–SEC-0023 | Planned |
| **AI Credit System** | Generation credits/packages (configurable via feature flags) | FR-0034, FR-0089 | Planned |
| **AI Presenter Videos** | Virtual human presenter videos (deferred from MVP, evaluated post-pilot) | FR-0085 | Deferred |

---

### 2.5 REL-0005: Monetization Launch (Months 14–16)

**Goal**: Activate paid features after value validated in pilot; all parameters configurable.

| Capability Area | Scope | Key FRs | Status |
|-----------------|-------|---------|--------|
| **Listing Capacity** | Free allowance + paid tiers for additional product listings | FR-0030, FR-0089 | Planned |
| **Premium Plans** | Storefront customization; advanced vendor tools | FR-0031, FR-0089 | Planned |
| **Featured Placement** | Sponsored products/stores with clear labeling | FR-0032, FR-0089 | Planned |
| **Advanced Analytics** | Premium insights; benchmarking; trend reports | FR-0033, FR-0089 | Planned |
| **Creator Campaigns** | Optional promotional campaign management | FR-0035, FR-0089 | Planned |
| **Billing Integration** | Vendor-to-platform payments (Stripe/local); invoice management | FR-0018, FR-0089 | Planned |

---

### 2.6 REL-0006: Scale & Integrations (Months 17–20)

**Goal**: Authorized integrations; platform hardening; internationalization prep.

| Capability Area | Scope | Key FRs | Status |
|-----------------|-------|---------|--------|
| **WhatsApp Business API** | Authorized integration for vendors with WhatsApp Business accounts | FR-0087 | Planned |
| **Advanced Search** | Semantic search; visual search; multi-language | FR-0071 | Planned |
| **Platform Hardening** | Multi-region deployment; enhanced DR; load testing | NFR-0006, NFR-0011 | Planned |
| **Internationalization** | Multi-currency display; RTL support; local payment methods | — | Deferred |
| **Microservice Extraction** | Evaluate extraction of high-scale domains (media, search, analytics) | DEC-0008 | Deferred |

---

## 3. Capability-to-Release Mapping

| Capability | REL-0001 | REL-0002 | REL-0003 | REL-0004 | REL-0005 | REL-0006 |
|------------|----------|----------|----------|----------|----------|----------|
| Identity & Access | ✅ Core | | | | | |
| Store Management | ✅ Main store | | ✅ Sub-stores | | | |
| Product Catalogue | ✅ Core | | | | | |
| Discovery (Browse/Search) | ✅ Core | ✅ Feeds/Ranking | | | | ✅ Advanced |
| Social Engagement | ✅ Follow/Like/Save/Review | ✅ Comments/Moderation | ✅ Trust signals | | | |
| Promotional Media | ✅ Images/Videos | | | ✅ AI content | | |
| Vendor-Customer Contact | ✅ Wa.me + tracking | | | | | ✅ Business API |
| Analytics | ✅ Vendor + Admin | | | | ✅ Premium | |
| Vendor Education | | | ✅ Courses/Certs | | | |
| Business Verification | | | ✅ Verified Business | | | |
| AI Marketing Studio | | | | ✅ Scripts/Posters/Voice | | ✅ Presenters |
| Monetization | | | | | ✅ All paid features | |
| Administration | ✅ Basic | | ✅ Enhanced | | | |
| PWA/Platform | ✅ Core | ✅ Offline | | | | ✅ Multi-region |

---

## 4. Dependencies & Risks

| Dependency | Impacted Release | Risk | Mitigation |
|------------|------------------|------|------------|
| Video transcoding pipeline | REL-0001 | Complexity, cost | Use managed service (Mux/Cloudflare Stream); defer adaptive streaming |
| Algorithmic feed (For You) | REL-0002 | Data sparsity in pilot | Start with simple collaborative filtering; iterate |
| Business verification process | REL-0003 | Legal/regulatory variance | Partner with local verification providers; configurable rules |
| AI content governance | REL-0004 | Rights verification complexity | Start with vendor self-attestation + labeling; automate incrementally |
| Monetization feature flags | REL-0005 | Config sprawl | Centralized flag service; audit trail for changes |
| WhatsApp Business API access | REL-0006 | Meta approval process | Start application early; fallback to Wa.me links |

---

## 5. MVP Scope Summary (from Product Scope)

| MVP In-Scope | Deferred from MVP |
|--------------|-------------------|
| Unified identity & vendor onboarding | Sub-stores/departments |
| Main store + profile + shareable URL | For You/Following feeds |
| Physical product catalogue (15 categories) | Search personalization/ranking |
| Anonymous browse/search/filter | Trending/recommended |
| Product/store detail pages | Comments on products |
| Images + demo videos (CDN) | AI Marketing Studio |
| WhatsApp click-to-chat (Wa.me) | Business verification |
| Inquiry tracking + manual sales reporting | Vendor education/courses |
| Vendor analytics dashboard | Monetization (all) |
| Admin analytics (aggregated) | Authorized WhatsApp Business API |
| PWA (mobile + desktop install) | Advanced moderation tools |
| Basic moderation + reporting | Premium analytics |
| Feature flag framework | Creator campaigns |

---

## 6. Release Criteria

### 6.1 REL-0001 (Pilot Core) Exit Criteria

- [ ] 70–80 vendors onboarded and active
- [ ] ≥ 60% onboarding completion rate
- [ ] ≥ 50 active vendors at 30 days
- [ ] Core discovery loop: browse → product → store → WhatsApp click working end-to-end
- [ ] PWA installs on Chrome/Edge/Firefox mobile + desktop
- [ ] Vendor dashboard shows views, clicks, inquiries
- [ ] Zero critical security vulnerabilities
- [ ] p95 API latency ≤ 500ms for core endpoints
- [ ] Backup/restore tested once

### 6.2 REL-0002–REL-0006 Exit Criteria Template

Each subsequent release requires:
- [ ] All Planned capabilities delivered and tested
- [ ] No regression in REL-0001 core metrics
- [ ] New capability adoption ≥ 20% of eligible vendors within 30 days
- [ ] Performance benchmarks met (per NFR)
- [ ] Security review completed for new integrations
- [ ] Documentation updated (user-facing + technical)

---

## 7. Cross-References

| Document | Purpose |
|----------|---------|
| [product-scope.md](product-scope.md) | MVP scope table; in/out of scope definitions |
| [requirements.md](requirements.md) | FR-XXXX mapped to releases |
| [decision-log.md](../00-governance/decision-log.md) | DEC-XXXX driving release sequencing |
| [success-metrics.md](success-metrics.md) | SM-XXXX targets per release |
| [non-functional-requirements.md](non-functional-requirements.md) | NFR-XXXX exit criteria |

---

*This document reflects the value-first, pilot-validated approach from DEC-0006 and the modular monolith architecture from DEC-0008. Release dates are indicative; scope is fixed per release. Scope changes follow the process in product-scope.md §4.*