# Documentation Index

This directory indexes the current technical documentation and planned documentation areas for the Local Goods Discovery & Vendor Commerce Platform (working name: SiMBBiZ Vitrigo). Entries marked **Planned** are backlog targets and do not yet have a corresponding file.

## Documentation Structure

### 00-governance — Documentation Governance & Standards
- [documentation-standards.md](00-governance/documentation-standards.md) — Writing standards, formatting conventions, and maintenance procedures
- [glossary.md](00-governance/glossary.md) — Authoritative term definitions and abbreviations
- [traceability.md](00-governance/traceability.md) — Requirement traceability matrix linking SRS to documentation
- [decision-log.md](00-governance/decision-log.md) — Approved product and architectural decisions with history

### 01-product — Product Specification
- [platform-overview.md](01-product/platform-overview.md) — High-level product vision, positioning, and objectives
- [product-scope.md](01-product/product-scope.md) — In-scope and out-of-scope capabilities with boundaries
- [stakeholders-roles-permissions.md](01-product/stakeholders-roles-permissions.md) — Actors, identity model, and permission matrix
- [requirements.md](01-product/requirements.md) — Complete functional requirements with unique IDs (FR-XXXX)
- [non-functional-requirements.md](01-product/non-functional-requirements.md) — Performance, scalability, security, and quality requirements (NFR-XXXX)
- [user-stories.md](01-product/user-stories.md) — User stories linked to requirements (US-XXXX)
- [acceptance-criteria.md](01-product/acceptance-criteria.md) — Testable acceptance criteria (AC-XXXX)
- [business-rules.md](01-product/business-rules.md) — Business rules and constraints (BR-XXXX)
- [constraints.md](01-product/constraints.md) — Technical, legal, and operational constraints (CON-XXXX)
- [success-metrics.md](01-product/success-metrics.md) — Success measures and KPIs
- [language-policy.md](01-product/language-policy.md) — Approved English/French launch languages and remaining translation decisions
- [roadmap-and-releases.md](01-product/roadmap-and-releases.md) — Phased delivery plan and MVP scope

### 02-domain-design — Domain Architecture & Data
- [architecture.md](02-domain-design/architecture.md) — Logical architecture, module boundaries, deployment evolution
- [workflows.md](02-domain-design/workflows.md) — Core workflows and use cases (UC-XX)
- [state-machines.md](02-domain-design/state-machines.md) — State machines for key entities
- [data-model.md](02-domain-design/data-model.md) — Logical data model and entity relationships
- [database-schema.md](02-domain-design/database-schema.md) — Physical database schema with tables, columns, constraints
- [data-integrity.md](02-domain-design/data-integrity.md) — Integrity rules, validation, and deletion policies
- [permissions-model.md](02-domain-design/permissions-model.md) — RBAC and permission definitions

### 03-interfaces — Interfaces & Integrations
- [ux-ui.md](03-interfaces/ux-ui.md) — UX patterns, mobile/desktop differences, discovery feeds
- [responsive-pwa.md](03-interfaces/responsive-pwa.md) — PWA requirements, offline, installability
- [media-content.md](03-interfaces/media-content.md) — Media upload, processing, delivery, and content policies
- [api.md](03-interfaces/api.md) — API contracts, versioning, domains, and integration patterns
- [events.md](03-interfaces/events.md) — Event taxonomy, producers/consumers, schemas
- [integrations.md](03-interfaces/integrations.md) — External integrations (WhatsApp, AI, payments, search)

### 04-capabilities — Feature Capabilities
- [discovery-feed-ranking.md](04-capabilities/discovery-feed-ranking.md) — For You/Following feeds, ranking algorithms
- [product-catalogue-and-storefronts.md](04-capabilities/product-catalogue-and-storefronts.md) — Product catalogue, categories, attributes, storefronts
- [social-engagement-and-reviews.md](04-capabilities/social-engagement-and-reviews.md) — Likes, comments, follows, saves, reviews
- [vendor-onboarding-verification.md](04-capabilities/vendor-onboarding-verification.md) — Vendor onboarding, verification, main/sub-stores
- [subscriptions-monetization.md](04-capabilities/subscriptions-monetization.md) — Plans, listing capacity, promotions, billing
- [ai-capabilities.md](04-capabilities/ai-capabilities.md) — AI marketing studio, content generation, governance
- [education-certification.md](04-capabilities/education-certification.md) — Vendor education, courses, certificates
- [analytics-intelligence.md](04-capabilities/analytics-intelligence.md) — Vendor analytics, platform intelligence, reporting
- [whatsapp-integration.md](04-capabilities/whatsapp-integration.md) — Click-to-chat, authorized Business API integration
- [advertising-and-creator-campaigns.md](04-capabilities/advertising-and-creator-campaigns.md) — Sponsored placements, creator campaigns

### 05-security-quality — Security, Privacy & Quality
- [security-privacy.md](05-security-quality/security-privacy.md) — Draft security controls, privacy design, and data-retention dependencies
- [legal-compliance.md](05-security-quality/legal-compliance.md) — Open legal-review questions and launch boundaries
- [moderation-trust-safety.md](05-security-quality/moderation-trust-safety.md) — Draft moderation, trust, safety, reports, and appeals guidance
- [validation-and-errors.md](05-security-quality/validation-and-errors.md) — Implemented validation and error contract plus planned-domain boundaries
- [testing.md](05-security-quality/testing.md) — Draft test strategy, levels, and pilot acceptance boundaries
- [audit-and-observability.md](05-security-quality/audit-and-observability.md) — Partial observability baseline and planned audit controls

### 06-operations — Operations & Deployment
- [configuration.md](06-operations/configuration.md) — Draft configuration management, secret, and commercial-parameter guidance
- [migrations.md](06-operations/migrations.md) — Database migration strategy and procedures; production recovery decisions remain open
- [deployment-ci-cd.md](06-operations/deployment-ci-cd.md) — Draft CI/CD, environments, deployment, and release guidance
- [backup-recovery.md](06-operations/backup-recovery.md) — Open backup, restore, and disaster-recovery plan
- [runbook.md](06-operations/runbook.md) — Initial local startup, health, and failure runbook

### 07-decisions — Decision Records
- [open-decisions.md](07-decisions/open-decisions.md) — Currently unresolved decisions requiring approval
- [architecture-decision-records/](07-decisions/architecture-decision-records/) — Architecture ADR navigation linked to the canonical decision log

### 08-delivery — End-to-End Implementation Planning
- `../CONTRIBUTING.md` — **Missing from this checkout**; contribution and review guidance has not been verified from this source.
- [README.md](08-delivery/README.md) — Agent handoff: required reading order, current status, commands, scope guardrails, and where to resume
- [acceptance-template.md](08-delivery/acceptance-template.md) — Team acceptance record template for implementation TODOs
- [source-inventory.md](08-delivery/source-inventory.md) — Source authority, current file inventory, implementation evidence, and known documentation gaps
- [CHANGELOG.md](08-delivery/CHANGELOG.md) — Append-only delivery history with validation, commit/PR state, blockers, and next task
- [implementation-todo.md](08-delivery/implementation-todo.md) — Sequenced full-system TODO from specification reconciliation and foundation through pilot, later releases, and operations; includes dependencies, decision gates, acceptance evidence, and traceability pointers

## Source Documents
- [SRS v0.1](../Local_Goods_Platform_SRS_v0.1.docx) — Working Software Requirements Specification; formal approval is pending
- `master.prompt.md` — **Missing from this checkout**; referenced documentation-engineering instructions are unavailable.
- [AGENTS.md](../AGENTS.md) — Documentation integrity rules
- `doc_structure.md` — **Missing from this checkout**; the referenced target-structure proposal is unavailable.

## Navigation Notes
- Requirement IDs use prefixes: FR (functional), NFR (non-functional), BR (business rule), CON (constraint), US (user story), AC (acceptance criteria), UC (use case), API (API), EVT (event), DB (database), SEC (security), OPS (operational), ADR (architecture decision)
- Cross-references use relative Markdown links
- Each document should be readable independently but linked for traceability
- Open decisions are marked with status: **Open**, **Proposed**, **Confirmed**, **Deferred**, **Rejected**, **Superseded**, **Out of scope**
- Missing source files are recorded explicitly; do not infer their contents or claim full documentation coverage.
