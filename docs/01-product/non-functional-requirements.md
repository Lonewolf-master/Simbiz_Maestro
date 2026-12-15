# Non-Functional Requirements

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document contains all non-functional requirements (NFR-XXXX) for the Local Goods Discovery & Vendor Commerce Platform, traced from the SRS v0.1 and master prompt decisions. Each requirement includes a unique stable ID, testable statement, source reference, status, and acceptance criteria link.

### 1.1 Requirement ID Convention

- **Prefix**: `NFR` (Non-Functional Requirement)
- **Format**: `NFR-NNNN` (sequential, gaps left for insertions)
- **Stability**: IDs never renumbered; preserved across document moves

### 1.2 Status Values

| Status | Meaning |
|--------|---------|
| **Confirmed** | Explicitly approved in SRS or by Product Owner |
| **Proposed** | Suggested but not yet approved |
| **Open** | Requires clarification or decision |
| **Deferred** | Accepted for future work, not in current scope |
| **Rejected** | Explicitly declined |
| **Superseded** | Replaced by later decision |
| **Out of scope** | Intentionally excluded |

---

## 2. Functional vs Non-Functional Boundary

The boundary between FR and NFR is:

| Type | Examples |
|------|----------|
| **FR** | What the system does: "Shall browse products", "Shall send WhatsApp link" |
| **NFR** | How the system performs: "Shall respond in < 200ms", "Shall encrypt at rest" |

> **Rule**: If a sentence starts with "The system shall..." and describes behavior, it's an FR. If it describes quality attributes (performance, security, reliability, etc.), it's an NFR.

---

## 3. Non-Functional Requirements

### 3.1 Performance

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0001 | The system shall respond to product search requests in ≤ 200ms under typical load | SRS §14 | Proposed | — |
| NFR-0002 | The system shall respond to product detail page requests in ≤ 500ms | SRS §14 | Proposed | — |
| NFR-0003 | The system shall support 50 concurrent vendor onboarding sessions | SRS §14 | Proposed | — |
| NFR-0004 | Discovery feed generation shall complete within 1 second | SRS §14, MP §2.6 | Proposed | — |
| NFR-0005 | API endpoints shall support pagination with ≤ 100ms overhead per page | SRS §12.1 | Proposed | — |

### 3.2 Scalability

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0006 | The system shall scale horizontally by adding application instances | SRS §14 | Confirmed | DEC-0008 |
| NFR-0007 | PostgreSQL database shall support connection pooling with ≥ 100 concurrent connections | SRS §10.1 | Confirmed | DB-0011 |
| NFR-0008 | Object storage shall support ≥ 10,000 objects per vendor | SRS §10.1 | Confirmed | DB-0014 |
| NFR-0009 | CDN shall deliver media with ≤ 50ms edge latency (target regions) | SRS §10.1 | Confirmed | — |
| NFR-0010 | Platform shall support pilot cohort of 70–80 vendors with 1,000 products each | SRS §6.1 | Confirmed | — |

### 3.3 Availability & Reliability

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0011 | The system shall achieve 99.5% monthly uptime (target 99.9%) | SRS §14 | Proposed | — |
| NFR-0012 | Backup restores shall be tested quarterly; RPO ≤ 1 hour, RTO ≤ 4 hours | SRS §15.5 | Open | — |
| NFR-0013 | Critical paths (product browse, store view, WhatsApp link) shall have 99.9% availability | SRS §14 | Proposed | — |
| NFR-0014 | Single points of failure in core discovery path shall be eliminated via redundancy | SRS §14 | Confirmed | DEC-0008 |

### 3.4 Security & Privacy

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0015 | All data in transit shall be encrypted via TLS 1.3+ | SRS §15.1, MP §2.9 | Confirmed | — |
| NFR-0016 | All data at rest shall be encrypted (AES-256 or equivalent) | SRS §15.1, §15.2 | Confirmed | — |
| NFR-0017 | Integration credentials (WhatsApp API, AI providers) shall be encrypted at rest and access-restricted | SRS §15.1, DB-0033 | Confirmed | — |
| NFR-0018 | Authentication shall use password hashing (Argon2 or bcrypt) or reputable IdP | SRS §15.1, SEC-0010 | Confirmed | — |
| NFR-0019 | Input validation shall be enforced on all API endpoints | SRS §15.1, SEC-0011 | Confirmed | — |
| NFR-0020 | Rate limiting shall be enforced per user/IP; abuse detection active | SRS §15.1, SEC-0012 | Confirmed | — |
| NFR-0021 | Webhook signature validation shall be required for all external integrations | SRS §15.1, SEC-0013 | Confirmed | — |
| NFR-0022 | Append-only audit records for sensitive admin and business actions | SRS §15.1, SEC-0015 | Confirmed | — |
| NFR-0023 | Privacy design: define why each data element collected, who can see it, retention, user rights | SRS §15.2, SEC-0016 | Confirmed | — |
| NFR-0024 | Platform analytics shall prefer event counts and aggregated trends over message bodies | SRS §15.2, SEC-0017 | Confirmed | — |
| NFR-0025 | Data retention schedules and legal wording require qualified legal review | SRS §15.2, SEC-0018 | Open | — |
| NFR-0026 | Separate anonymous session IDs from verified user identity where possible | SRS §13.3, SEC-0001 | Confirmed | — |
| NFR-0027 | No message contents or sensitive personal details in analytics properties | SRS §13.3, SEC-0002 | Confirmed | — |
| NFR-0028 | Aggregate low-volume reports to reduce re-identification risk | SRS §13.3, SEC-0003 | Confirmed | — |
| NFR-0029 | Vendors see only own data + aggregated benchmarks | SRS §13.3, SEC-0004 | Confirmed | — |
| NFR-0030 | Raw events retained for defined retention period; only aggregates retained afterward | SRS §13.3, SEC-0006 | Confirmed | — |

### 3.5 Accessibility

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0031 | PWA shall meet WCAG 2.1 Level AA for mobile and desktop | SRS §3.1, §7.14, MP §2.6 | Proposed | — |
| NFR-0032 | All interactive elements shall be keyboard-navigable | SRS §7.14 | Proposed | — |
| NFR-0033 | Color contrast shall meet 4.5:1 minimum for normal text | SRS §7.14 | Proposed | — |
| NFR-0034 | Alternative text required for all product images | SRS §3.1, §7.6 | Confirmed | — |
| NFR-0035 | Text transcripts required for demonstration videos | SRS §3.1, §7.6 | Confirmed | — |

### 3.6 Browser & Platform Compatibility

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0036 | PWA shall install and run on Chrome, Edge, Firefox (latest 2 versions mobile + desktop) | SRS §3.1, MP §2.6 | Confirmed | AC-0008 |
| NFR-0037 | Mobile experience: TikTok-inspired For You/Following feeds on supported phones | SRS §3.1, CON-0051 | Confirmed | AC-0008 |
| NFR-0038 | Desktop experience: structured catalogue browsing | SRS §3.1, CON-0052 | Confirmed | AC-0008 |
| NFR-0039 | Offline caching for core browsing (last viewed products, stores) | SRS §3.1, MP §2.6 | Proposed | — |
| NFF-0040 | Responsive breakpoints: 320px, 375px, 768px, 1024px, 1440px+ | SRS §3.1 | Proposed | — |

### 3.7 Media & Content

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0041 | Product images shall be optimized and delivered via CDN | SRS §3.1, §10.1 | Confirmed | — |
| NFR-0042 | Demonstration videos shall be transcoded to multiple resolutions | SRS §3.1, §7.6 | Confirmed | — |
| NFR-0043 | Max product image file size: 20MB; max video: 100MB | SRS §3.1 | Confirmed | — |
| NFR-0044 | Media metadata (EXIF, titles, descriptions) stored in DB; binaries in object storage | SRS §10.1, DB-0005 | Confirmed | — |

### 3.8 Backup & Recovery

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0045 | Daily automated PostgreSQL backups retained 30 days | SRS §15.5 | Open | — |
| NFR-0046 | Weekly full backup + daily incremental strategy | SRS §15.5 | Open | — |
| NFR-0047 | Backup restore tests shall be performed quarterly | SRS §15.5 | Open | — |
| NFR-0048 | Disaster recovery documented; RPO ≤ 1 hour, RTO ≤ 4 hours target | SRS §15.5 | Open | — |

### 3.9 Maintainability & Operability

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0049 | Feature flags shall control all configurable parameters (prices, limits, credits) | DEC-0006, CON-0027 | Confirmed | — |
| NFR-0050 | All admin actions configurable via feature flags | DEC-0006 | Confirmed | — |
| NFR-0051 | CI/CD pipeline shall deploy to staging and production | SRS §6.2, §16.3 | Confirmed | — |
| NFR-0052 | Health checks and monitoring for all critical services | SRS §6.2 | Confirmed | — |
| NFR-0053 | Logging shall include request IDs, user context, action outcomes for audit | SRS §6.2 | Confirmed | — |
| NFR-0054 | Metrics exposed for: request latency, error rates, active users, vendor actions | SRS §6.2 | Confirmed | — |

### 3.10 Data Integrity

| ID | Requirement | Source | Status | Acceptance Criteria |
|----|-------------|--------|--------|---------------------|
| NFR-0055 | UUID identifiers for major entities (users, vendors, stores, products) | SRS §10.2, DB-0002 | Confirmed | — |
| NFR-0056 | Normalized relational tables for referential integrity | SRS §10.2, DB-0003 | Confirmed | — |
| NFR-0057 | Category attribute JSONB validated against definitions before product publication | SRS §10.3, DB-0012, DB-0013, DB-0031 | Confirmed | — |
| NFR-0058 | UTC timestamps for storage; convert to locale for display | SRS §10.2, DB-0007 | Confirmed | — |
| NFR-0059 | Soft deletion / archival where business/moderation needs require | SRS §10.2, DB-0008 | Confirmed | DB-0008 |
| NFR-0060 | One active like/follow/save relation per user per target | SRS §11.3, DB-0028 | Confirmed | — |

---

## 4. Traceability Summary

| Category | Count | Confirmed | Proposed | Open |
|----------|-------|-----------|----------|------|
| Performance | 5 | 0 | 5 | 0 |
| Scalability | 4 | 4 | 0 | 0 |
| Availability | 3 | 2 | 0 | 1 |
| Security & Privacy | 15 | 12 | 2 | 1 |
| Accessibility | 5 | 2 | 3 | 0 |
| Browser Compatibility | 4 | 3 | 1 | 0 |
| Media & Content | 4 | 4 | 0 | 0 |
| Backup & Recovery | 4 | 0 | 0 | 4 |
| Maintainability | 6 | 6 | 0 | 0 |
| Data Integrity | 6 | 6 | 0 | 0 |
| **Total** | **56** | **33** | **11** | **5** |

---

## 5. Cross-References

| Document | Purpose |
|----------|---------|
| [requirements.md](requirements.md) | Functional requirements (FR-XXXX) |
| [constraints.md](constraints.md) | Technical, legal, operational constraints |
| [../02-domain-design/database-schema.md](../02-domain-design/database-schema.md) | Physical database schema |
| [../02-domain-design/data-integrity.md](../02-domain-design/data-integrity.md) | Integrity rules |
| [../05-security-quality/security-privacy.md](../05-security-quality/security-privacy.md) | Security and privacy controls |
| [../05-security-quality/audit-and-observability.md](../05-security-quality/audit-and-observability.md) | Audit logging and observability |
| [../06-operations/deployment-ci-cd.md](../06-operations/deployment-ci-cd.md) | CI/CD pipeline |
| [../06-operations/backup-recovery.md](../06-operations/backup-recovery.md) | Backup and recovery procedures |
| [decision-log.md](../00-governance/decision-log.md) | Approved architectural decisions |

---

*This document reflects requirements from SRS v0.1 and master.prompt.md. Requirement IDs are stable and preserved across documentation updates.*