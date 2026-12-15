# Success Metrics

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2026-12-12

---

## 1. Overview

This document defines the success metrics (SM-XXXX) for the Local Goods Discovery & Vendor Commerce Platform. Metrics are organized by business objective and map to the business objectives (BR-XXXX) defined in platform-overview.md. Each metric includes a clear definition, measurement method, target, and reporting cadence.

### 1.1 Metric ID Convention

- **Prefix**: `SM` (Success Metric)
- **Format**: `SM-NNNN` (sequential, gaps left for insertions)
- **Stability**: IDs never renumbered; preserved across document moves

### 1.2 Metric Format

| Field | Description |
|-------|-------------|
| **Metric** | Clear name and definition of what is measured |
| **Business Objective** | Linked BR-XXXX from platform-overview.md |
| **Measurement** | How the metric is calculated/collected |
| **Target** | Quantitative goal (baseline, pilot, launch, growth) |
| **Cadence** | Reporting frequency |
| **Owner** | Role responsible for tracking |
| **Status** | Defined / Proposed / Open / Deferred / Rejected |

---

## 2. Success Metrics by Business Objective

### 2.1 BR-0001: Vendor Adoption & Onboarding

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0001 | Vendors onboarded (cumulative) | BR-0001 | Count of vendors who completed onboarding flow | Pilot: 70–80; Launch: 500; Year 1: 2,000 | Weekly | Product | Defined |
| SM-0002 | Vendor onboarding completion rate | BR-0001 | % of started onboarding flows completed | ≥ 60% (pilot); ≥ 75% (launch) | Weekly | Product | Defined |
| SM-0003 | Time to first product published | BR-0001 | Median hours from onboarding completion to first published product | ≤ 24 hours | Weekly | Product | Defined |
| SM-0004 | Active vendors (30-day) | BR-0001 | Vendors with ≥ 1 product published and ≥ 1 login in last 30 days | Pilot: ≥ 50; Launch: ≥ 300 | Monthly | Product | Defined |
| SM-0005 | Vendor retention (90-day) | BR-0001 | % of onboarded vendors still active at 90 days | ≥ 40% (pilot); ≥ 55% (launch) | Quarterly | Product | Defined |

### 2.2 BR-0002: Product Catalogue Depth & Quality

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0006 | Total products published | BR-0002 | Count of published products across all vendors | Pilot: 70–80K; Launch: 500K; Year 1: 2M | Weekly | Product | Defined |
| SM-0007 | Average products per active vendor | BR-0002 | Total published products / active vendors | ≥ 10 (pilot); ≥ 15 (launch) | Monthly | Product | Defined |
| SM-0008 | Product completeness score | BR-0002 | % of products with images, videos, attributes, variants, availability | ≥ 70% | Monthly | Product | Proposed |
| SM-0009 | Products with demonstration videos | BR-0002 | % of published products with ≥ 1 demo video | ≥ 20% (pilot); ≥ 35% (launch) | Monthly | Product | Proposed |
| SM-0010 | Category coverage | BR-0002 | # of configured categories with ≥ 10 products | ≥ 12/15 major categories | Monthly | Product | Defined |

### 2.3 BR-0003: Customer Discovery & Engagement

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0011 | Monthly active users (MAU) | BR-0003 | Unique authenticated + anonymous sessions with ≥ 1 product view | Pilot: 5,000; Launch: 50,000; Year 1: 200,000 | Monthly | Product | Defined |
| SM-0012 | Sessions per user (30-day) | BR-0003 | Average sessions per unique user in 30 days | ≥ 3 (pilot); ≥ 5 (launch) | Monthly | Product | Defined |
| SM-0013 | Products viewed per session | BR-0003 | Average product detail page views per session | ≥ 4 | Weekly | Product | Defined |
| SM-0014 | Search engagement rate | BR-0003 | % of sessions with ≥ 1 search query | ≥ 25% | Weekly | Product | Defined |
| SM-0015 | Feed engagement (mobile) | BR-0003 | % of mobile sessions viewing For You/Following feed | ≥ 60% | Weekly | Product | Defined |
| SM-0016 | Store discovery conversion | BR-0003 | % of sessions viewing ≥ 1 store detail page | ≥ 30% | Weekly | Product | Defined |

### 2.4 BR-0004: Vendor-Customer Connection (Inquiries)

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0017 | Click-to-chat inquiries (total) | BR-0004 | Count of WhatsApp click events (product + store) | Pilot: 500/week; Launch: 5,000/week | Weekly | Product | Defined |
| SM-0018 | Inquiries per active vendor (30-day) | BR-0004 | Total inquiries / active vendors | ≥ 5 (pilot); ≥ 10 (launch) | Monthly | Product | Defined |
| SM-0019 | Inquiry-to-sale reported rate | BR-0004 | % of inquiries where vendor reports confirmed sale | ≥ 10% (pilot); ≥ 20% (launch) | Monthly | Product | Proposed |
| SM-0020 | Median time to first inquiry | BR-0004 | Hours from product publish to first click-to-chat | ≤ 72 hours | Monthly | Product | Proposed |
| SM-0021 | Repeat inquiry rate | BR-0004 | % of users with ≥ 2 inquiries in 30 days | ≥ 15% | Monthly | Product | Proposed |

### 2.5 BR-0005: Social Engagement & Community

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0022 | Follows per active user (30-day) | BR-0005 | Total follows / active users | ≥ 3 | Monthly | Product | Proposed |
| SM-0023 | Likes per product (30-day) | BR-0005 | Total likes / published products | ≥ 2 | Monthly | Product | Proposed |
| SM-0024 | Comments per product (30-day) | BR-0005 | Total comments / published products | ≥ 0.5 | Monthly | Product | Proposed |
| SM-0025 | Reviews submitted (cumulative) | BR-0005 | Total product + store reviews | Pilot: 500; Launch: 5,000 | Monthly | Product | Defined |
| SM-0026 | Review moderation actions | BR-0005 | Count of reviews flagged/removed | < 2% of submissions | Weekly | Moderation | Defined |
| SM-0027 | Saved products per active user | BR-0005 | Total saves / active users | ≥ 5 | Monthly | Product | Proposed |

### 2.6 BR-0006: Vendor Capability Building (Education & Verification)

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0028 | Course enrolments (cumulative) | BR-0006 | Total vendor course enrolments | Pilot: 200; Launch: 2,000 | Monthly | Education | Defined |
| SM-0029 | Course completion rate | BR-0006 | % of enrolments completed with assessment | ≥ 40% | Monthly | Education | Proposed |
| SM-0030 | Training certificates awarded | BR-0006 | Count of "Certified Vendor" certificates issued | Pilot: 50; Launch: 500 | Monthly | Education | Defined |
| SM-0031 | Business verifications completed | BR-0006 | Count of "Verified Business" statuses granted | Pilot: 30; Launch: 300 | Monthly | Trust | Defined |
| SM-0032 | Verified vendor inquiry lift | BR-0006 | % increase in inquiries for verified vs non-verified | ≥ 15% | Quarterly | Product | Proposed |

### 2.7 BR-0007: AI Marketing Studio Adoption

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0033 | AI content generations (total) | BR-0007 | Total AI-generated scripts, posters, voiceovers, videos | Pilot: 1,000; Launch: 20,000 | Monthly | AI/Product | Proposed |
| SM-0034 | AI content publish rate | BR-0007 | % of generated content published by vendor | ≥ 30% | Monthly | AI/Product | Proposed |
| SM-0035 | AI content compliance rate | BR-0007 | % of published AI content passing governance checks | ≥ 95% | Weekly | AI/Trust | Defined |
| SM-0036 | Vendor AI adoption rate | BR-0007 | % of active vendors using AI studio at least once | ≥ 20% (pilot); ≥ 40% (launch) | Monthly | AI/Product | Proposed |

### 2.8 BR-0008: Platform Health & Performance

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0037 | API p95 latency (search, browse) | BR-0008 | 95th percentile response time for core endpoints | ≤ 200ms (search); ≤ 500ms (detail) | Continuous | Engineering | Defined |
| SM-0038 | PWA install rate | BR-0008 | % of eligible sessions installing PWA | ≥ 10% (mobile); ≥ 5% (desktop) | Monthly | Engineering | Proposed |
| SM-0039 | Offline browsing usage | BR-0008 | % of sessions using cached content offline | ≥ 5% | Monthly | Engineering | Proposed |
| SM-0040 | Uptime (monthly) | BR-0008 | % of time core discovery path available | ≥ 99.5% (target 99.9%) | Monthly | Engineering | Defined |
| SM-0041 | Error rate (5xx) | BR-0008 | % of requests returning 5xx errors | < 0.1% | Continuous | Engineering | Defined |
| SM-0042 | Media delivery latency (CDN) | BR-0008 | p95 edge latency for product images/videos | ≤ 50ms (target regions) | Continuous | Engineering | Defined |

### 2.9 BR-0009: Monetization Readiness

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0043 | Vendors exceeding free listing limit | BR-0009 | % of active vendors at > 80% of free allowance | ≥ 15% | Monthly | Product | Proposed |
| SM-0044 | Premium tier conversion rate | BR-0009 | % of eligible vendors subscribing to premium | ≥ 5% (post-pilot) | Monthly | Product | Proposed |
| SM-0045 | Featured placement purchases | BR-0009 | Count of featured product/store purchases per month | ≥ 20 (post-pilot) | Monthly | Product | Proposed |
| SM-0046 | AI credit packages purchased | BR-0009 | Count of AI generation credit packages sold per month | ≥ 50 (post-pilot) | Monthly | Product | Proposed |
| SM-0047 | Revenue per active vendor (ARPU) | BR-0009 | Monthly platform revenue / active vendors | > $0 (post-pilot validation) | Monthly | Finance | Proposed |

### 2.10 BR-0010: Trust & Safety

| ID | Metric | Business Objective | Measurement | Target | Cadence | Owner | Status |
|----|--------|-------------------|-------------|--------|---------|-------|--------|
| SM-0048 | Content reports (total) | BR-0010 | Count of user/moderator reports | < 1% of MAU | Weekly | Moderation | Defined |
| SM-0049 | Report resolution time (median) | BR-0010 | Hours from report to action | ≤ 24 hours | Weekly | Moderation | Defined |
| SM-0050 | Suspended/banned vendors | BR-0010 | Count of vendors suspended for policy violations | < 1% of active vendors | Monthly | Moderation | Defined |
| SM-0051 | AI content violations reported | BR-0010 | Count of AI rights/labeling violations reported | < 5/month | Monthly | AI/Trust | Defined |
| SM-0052 | Data privacy incidents | BR-0010 | Count of confirmed privacy breaches | 0 | Continuous | Security | Defined |

---

## 3. Measurement Infrastructure Requirements

| ID | Requirement | Description | Related SM | Status |
|----|-------------|-------------|------------|--------|
| MI-0001 | Event tracking pipeline | Structured event ingestion (Snowplow/Segment/custom) for all user actions | All | Defined |
| MI-0002 | Analytics warehouse | Columnar store (ClickHouse/BigQuery) for aggregated metrics | All | Defined |
| MI-0003 | Real-time dashboards | Grafana/Looker dashboards for product, engineering, moderation | All | Defined |
| MI-0004 | Automated alerting | PagerDuty/Alertmanager on SLO breaches (latency, error rate, uptime) | SM-0037–SM-0042 | Defined |
| MI-0005 | Vendor analytics pipeline | Per-vendor aggregated metrics computed daily | SM-0017–SM-0021, SM-0043–SM-0047 | Defined |
| MI-0006 | Privacy-compliant aggregation | Minimum cohort thresholds, PII stripping, retention enforcement | SM-0011–SM-0016, SM-0022–SM-0027 | Defined |

---

## 4. Cross-References

| Document | Purpose |
|----------|---------|
| [platform-overview.md](platform-overview.md) | Business objectives (BR-XXXX) each metric supports |
| [requirements.md](requirements.md) | Functional requirements enabling metric collection |
| [non-functional-requirements.md](non-functional-requirements.md) | NFR-XXXX defining performance/quality targets |
| [decision-log.md](../00-governance/decision-log.md) | Decisions affecting metric definitions |
| [traceability.md](../00-governance/traceability.md) | Full requirement traceability |

---

## 5. Open Questions

| ID | Question | Impact | Resolution Target |
|----|----------|--------|-------------------|
| OQ-0001 | What is the minimum viable cohort size for aggregated vendor benchmarks? | Affects SM-0027, SM-0032, MI-0006 | Pre-pilot |
| OQ-0002 | Should inquiry-to-sale rate (SM-0019) be a primary KPI or proxy? | Affects product prioritization | Pilot kickoff |
| OQ-0003 | How to attribute sales to specific inquiries when multiple clicks occur? | Affects SM-0019 measurement accuracy | Pilot kickoff |
| OQ-0004 | What privacy review is needed before MAU tracking (SM-0011)? | Legal compliance for analytics | Pre-launch |
| OQ-0005 | Are AI content compliance checks (SM-0035) automated or manual? | Affects engineering scope for AI studio | Pre-AI studio |

---

*This document reflects business objectives from platform-overview.md and requirements from SRS v0.1. Metric IDs are stable and preserved across documentation updates. Targets are indicative and subject to validation during pilot.*