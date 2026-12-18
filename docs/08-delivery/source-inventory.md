# Project Source Inventory and Authority Register

## Document control

| Field | Value |
|---|---|
| Status | Working inventory for implementation planning; source approval remains governed by the source itself |
| Inventory date | 2026-12-18 |
| Repository branch | `secondary/test-branch` |
| Baseline commit | `2fab9e5` (before the current uncommitted workspace scaffold) |
| Purpose | Record current source files, authority, scope, version/status, and implementation evidence for handoff and traceability |
| Next review | Before starting any task that depends on a changed/new source, and at each material release |

> This inventory records what is present in the repository snapshot. It does not approve the SRS, validate every requirement mapping, or convert proposals into decisions. For requirements work, check the source file and current Git worktree again.

## 1. Authority hierarchy and source classification

| Source | Type and authority | Version/status/date | How to use it |
|---|---|---|---|
| [`Local_Goods_Platform_SRS_v0.1.docx`](../../Local_Goods_Platform_SRS_v0.1.docx) | Consolidated Software Requirements Specification; primary written product/system baseline | v0.1, “Working baseline for stakeholder review”; prepared 2026-12-11; approval pending | Read the complete file, including tables and appendices. Distinguish MUST/SHOULD/COULD/TBD and MVP/Later Release. It is not a baselined/approved release contract yet. |
| `master.prompt.md` | Referenced project documentation-engineering instructions | **Missing from this checkout; content unavailable** | Do not infer or reconstruct its contents. Resolve whether an authoritative copy should be restored under TODO-0001/TODO-0011. |
| [`AGENTS.md`](../../AGENTS.md) | Mandatory contributor/agent integrity rules | Current root file; no version/date metadata | Enforce complete traceability, approved-versus-proposed statuses, written decision authority, and mockup boundaries on all analysis and implementation. |
| [`docs/00-governance/decision-log.md`](../00-governance/decision-log.md) | Project-recorded confirmed product/architecture decisions | Draft document metadata; contains DEC-0001–DEC-0023 | Treat decisions explicitly recorded as Confirmed as governing design, subject to checking current approval history. Do not infer approval from examples or other docs. |
| [`docs/07-decisions/open-decisions.md`](../07-decisions/open-decisions.md) | Unresolved decision register; recommendations are not approvals | Open items ODP-0001–ODP-0010 | Use as a list of open questions and recommendations only. Obtain the named authority’s answer and record an approved resolution before hard-coding it. |
| [`docs/00-governance/traceability.md`](../00-governance/traceability.md) | Existing source-to-document mapping | Working document; coverage/status figures need revalidation | Use as a starting point, not proof of full coverage. It currently reports incomplete categories and requires the TODO-0002 audit. |
| [`docs/00-governance/gap-analysis.md`](../00-governance/gap-analysis.md) | Historical/derivative SRS comparison | Draft; analysis date 2025-01-15 | Revalidate all counts, mappings, and proposed status corrections against current SRS v0.1 before applying them. Its older date predates the current SRS. |
| Product, domain, interface, and capability specifications under `docs/01-product/`–`docs/04-capabilities/` | Derivative and elaborated project documentation | Mostly marked Draft; most document metadata says SRS v0.1 / Last Updated 2025-01-15 | Use for canonical destinations, supporting detail, and acceptance/workflow design. Where they conflict with current SRS or recorded decisions, flag and reconcile; do not silently select one. |
| [`docs/README.md`](../README.md) | Documentation navigation/index, not product authority | Current index; verify every target against this checkout | Use to discover files and expected documentation coverage. Index entries do not approve requirements or prove implementation. |
| `doc_structure.md` | Referenced proposed/target documentation organization | **Missing from this checkout; content unavailable** | Do not infer or reconstruct its contents. Resolve whether an authoritative copy should be restored under TODO-0001/TODO-0011. |
| Root [`README.md`](../../README.md) | Developer setup and current implementation-boundary guide | Current working-tree version may be uncommitted | Use for local commands, stack, and prototype caveats; it is implementation guidance, not an authoritative product decision. Re-check against package scripts. |
| `frontend/`, `backend/`, package manifests, and tests | Current implementation evidence | Initial workspace scaffold is uncommitted on `secondary/test-branch`; see the current implementation checkpoint below | Code proves only what the current implementation does. It does not authorize or supersede a product requirement. Inspect `git status` and run tests before relying on uncommitted code. |
| Historical GitHub PR references | Historical review/merge history | Recorded in prior delivery notes; correspondence to this branch's source files has not been re-established | Do not treat historical PR summaries as evidence that those files or behaviors exist in the current checkout. |

## 2. Current file inventory

### 2.1 Root source and project files

| File/path | Purpose / classification |
|---|---|
| `AGENTS.md` | Mandatory documentation integrity and traceability rules |
| `Local_Goods_Platform_SRS_v0.1.docx` | Primary consolidated SRS, working draft pending approval |
| `master.prompt.md`, `doc_structure.md`, `CONTRIBUTING.md` | Referenced by the documentation index/handoff but absent from this checkout; authoritative contents remain unresolved |
| `README.md`, `CHANGELOG.md` | Current workspace setup/scope and summary changelog |
| `.gitignore`, `.editorconfig`, `package.json`, `compose.dev.yaml`, root `.env.example` | npm workspace, local PostgreSQL Compose service, ignore rules, and local environment template |
| `backend/.env.example` | Local API environment template; no live secrets |
| `frontend/`, `backend/`, `scripts/` | Current application scaffold and module-boundary check; no business-domain implementation |

### 2.2 Governance (`docs/00-governance/`)

- `decision-log.md` — recorded product and architecture decisions.
- `documentation-standards.md` — writing, formatting, maintenance, and quality checks.
- `gap-analysis.md` — historical SRS/documentation gap comparison; requires refresh.
- `glossary.md` — project term and abbreviation definitions.
- `traceability.md` — source-to-document matrix; not evidence of complete traceability until rechecked.

### 2.3 Product specification (`docs/01-product/`)

- `acceptance-criteria.md`
- `business-rules.md`
- `constraints.md`
- `non-functional-requirements.md`
- `platform-overview.md`
- `product-scope.md`
- `requirements.md`
- `roadmap-and-releases.md`
- `stakeholders-roles-permissions.md`
- `success-metrics.md`
- `user-stories.md`

These provide product scope, requirement families, priorities, users, business constraints, acceptance criteria, measures, and proposed sequencing. Check their document metadata and reconcile their identifiers/statuses with the SRS.

### 2.4 Domain design (`docs/02-domain-design/`)

- `architecture.md`
- `data-integrity.md`
- `data-model.md`
- `database-schema.md`
- `permissions-model.md`
- `state-machines.md`
- `workflows.md`

These contain the logical architecture, data model/schema, integrity and authorization rules, state transitions, and workflows. They are design documentation; verify every design against approved decisions and release scope.

### 2.5 Interfaces (`docs/03-interfaces/`)

- `api.md`
- `events.md`
- `integrations.md`
- `media-content.md`
- `responsive-pwa.md`
- `ux-ui.md`

These describe API, events, third-party boundaries, media handling, PWA, and UX/UI. Written product decisions take precedence over illustrative UI direction.

### 2.6 Capability specifications (`docs/04-capabilities/`)

- `advertising-and-creator-campaigns.md`
- `ai-capabilities.md`
- `analytics-intelligence.md`
- `discovery-feed-ranking.md`
- `education-certification.md`
- `product-catalogue-and-storefronts.md`
- `social-engagement-and-reviews.md`
- `subscriptions-monetization.md`
- `vendor-onboarding-verification.md`
- `whatsapp-integration.md`

Use these as capability detail and trace each item to canonical requirements. Capabilities deferred from the pilot remain part of the full vision unless explicitly rejected or changed.

### 2.7 Decisions and delivery (`docs/07-decisions/`, `docs/08-delivery/`)

- `docs/07-decisions/open-decisions.md` — unresolved questions and recommendations.
- `docs/07-decisions/architecture-decision-records/README.md` — ADR navigation and relationship to the canonical decision log.
- `docs/07-decisions/architecture-decision-records/ADR-0008-modular-monolith-first.md` — mirror of the confirmed modular-monolith direction.
- `docs/07-decisions/architecture-decision-records/ADR-0009-postgresql-jsonb.md` — mirror of the confirmed PostgreSQL/JSONB direction.
- `docs/07-decisions/architecture-decision-records/ADR-0010-pwa-primary-delivery.md` — mirror of the confirmed PWA delivery direction.
- `docs/08-delivery/implementation-todo.md` — 144-task full-system backlog and source crosswalk.
- `docs/08-delivery/README.md` — agent handoff and workflow.
- `docs/08-delivery/CHANGELOG.md` — work history and next-task handoff.
- `docs/08-delivery/acceptance-template.md` — designated team tester acceptance record.

### 2.8 Current implementation evidence (2026-12-18)

- Backend: TypeScript/Express API composition, health MVC, and PostgreSQL pool; the only endpoints are `/api/v1/live` and `/api/v1/health`.
- Frontend: React/Vite neutral shell, relative `/api` proxy, and static-asset PWA configuration. API responses are not cached.
- Local services: `compose.dev.yaml` contains PostgreSQL only and binds its port to loopback.
- Catalogue: documentation-only first business boundary; no Catalogue routes, persistence schema, migrations, or sample data exist.
- Internal validation on 2026-12-18: `npm test` passed 4/4; workspace lint and typecheck passed; frontend/backend build passed; module-boundary check passed; Docker Compose configuration parsed successfully. Production dependency audit reported zero vulnerabilities; the full tree reported four moderate build-tool advisories. `npm ci` failed on Windows with `EPERM` while unlinking a locked Rolldown native module; `npm install` restored the dependency tree and `npm ls --depth=0` passed. Clean-install verification remains open. The Compose service was not started, so a live database connection was not verified. These checks are not pilot acceptance or complete SRS traceability.

### 2.9 Missing/planned documentation targets

The previously missing documentation targets below now exist in the current source tree. They remain draft, open, or implementation-planning material where their own status says so; existence is not completion:

- `docs/05-security-quality/security-privacy.md`
- `docs/05-security-quality/legal-compliance.md`
- `docs/05-security-quality/moderation-trust-safety.md`
- `docs/05-security-quality/validation-and-errors.md`
- `docs/05-security-quality/testing.md`
- `docs/05-security-quality/audit-and-observability.md`
- `docs/06-operations/configuration.md`
- `docs/06-operations/migrations.md`
- `docs/06-operations/deployment-ci-cd.md`
- `docs/06-operations/backup-recovery.md`
- `docs/06-operations/runbook.md`
- `docs/07-decisions/architecture-decision-records/`

See the implementation TODO cross-check and TODO-0011/TODO-0108–TODO-0119 for their review and completion criteria. The documentation files are present, but their related TODOs remain open until the required traceability, decision, and review evidence is complete.

## 3. Other formats and non-Markdown artifacts

- The source SRS exists as `Local_Goods_Platform_SRS_v0.1.docx`; a derived Markdown copy is also present in the current worktree.
- User-provided materials under `UI_mockup/` are visual references only and do not authorize functionality that conflicts with approved written scope.
- The current scaffold contains no application migrations, demo seed, or production dataset. Do not rely on historical fixture claims without verifying files on the current branch.
- The three README files present are root `README.md`, `docs/README.md`, and `docs/08-delivery/README.md` (the agent handoff).

## 4. Historical delivery notes (not current-checkout evidence)

> The following details are retained from an earlier delivery snapshot for audit context. They refer to a different
> branch and are not evidence that the files, implementation, or validation results exist in this checkout. Section
> 2.8 is the current-checkout inventory; the historical source/commit relationship has not been re-established.

- **Reported historical branch:** `arena/2ac0221c-simbiz-vitrigo`; latest pushed commit before that inventory update `ef39da2`; PR #3 and PR #4 were reported merged; PostgreSQL follow-on was reported as draft PR #5.
- **Prior frontend/backend description:** Vite + React responsive PWA and Node.js + Express API, with a relative `/api` proxy.
- **Prior implementation description (system acceptance deferred):** PostgreSQL pool, MVC-organized catalogue model/controllers/routes/JSON views, versioned migrations `0001_initial_catalogue.sql` through `0006_product_availability.sql`, repeatable local seed, PostgreSQL-backed browse/search/categories/price/detail/store routes, category-specific product attributes, public product variants/media/description/freshness/availability data, Dockerfiles, root/backend `.env.example`, and backend-only Cloudinary SDK configuration. The Express `/api` gateway was described as composing the domain routes; Swagger UI was reported at `/api/docs/` and its OpenAPI JSON covered only the implemented operation paths. Migration 0002 was described as adding variants, product-media metadata, follows, saves, likes and reviews tables; 0003 added JSONB attribute definitions and values; 0004 added core data invariants; 0005 enforced same-vendor store hierarchy; and 0006 added availability states and an index. Corresponding authenticated/write APIs were reported as unimplemented. The frontend whole-price range validator was reported as unit-tested. The designated team tester was reported as owning acceptance review; TODOs remained open pending test evidence.
- **Prior demo fixtures:** eight synthetic listings, six categories, and disabled demo identities/vendor/store records. Photos were described as external sample URLs, not uploaded to Cloudinary.
- **Prior reported omissions:** account sign-in/authentication, permission enforcement, vendor onboarding, store/product CRUD, authorized Cloudinary upload, real contact-link configuration, durable social interactions, production analytics, moderation/admin, and production deployment/recovery.
- **Prior reported verification:** `npm test` passed 33/33; `npm run build` passed; OpenAPI JSON parsing, documentation-target checks, live local PostgreSQL seed checks, and `git diff --check` passed. These results have not been independently reproduced on this checkout and do not replace team acceptance or production readiness.

## 5. Known authority and consistency cautions

1. SRS v0.1 is a working baseline pending stakeholder approval. It is a source, not proof that all stakeholders approved every detail.
2. `master.prompt.md` and recorded DEC entries identify established project decisions. Keep these separate from proposals, examples, and open decision recommendations.
3. The SRS uses namespaced requirement identifiers (e.g. `FR-IAM-*`, `FR-CAT-*`, `NFR-PERF-*`); derivative docs also use legacy-style `FR-0001…`, `NFR-0001…`, and gap-analysis proposed IDs. TODO-0002 must reconcile by source/meaning, not merely number.
4. The SRS has OD-001–OD-020 while the decision register uses ODP-0001–ODP-0010. Match by subject and source; IDs with similar numbers may mean different things.
5. The product model confirms main store plus sub-stores, while the proposed roadmap puts sub-store features after REL-0001. The Product Owner chose to keep the pilot timing question unresolved; do not close TODO-0005 or infer pilot inclusion/exclusion.
6. Many derivative documents are dated 2025-01-15 while the current SRS is dated 2026-12-11. Refresh before adopting their coverage counts or status recommendations.
7. Some source materials have different recommendation levels. Proposed latency/SLA/retention/provider/pricing values are not approved implementation constants.

## 6. Maintenance and verification

- Re-run the recursive inventory when documents are added, moved, renamed, or removed.
- Update this file only with source-backed changes and record its review date.
- Keep requirement traceability in `docs/00-governance/traceability.md`; this inventory is not a substitute for the requirement-level matrix.
- In line with the current verification rule, designated team acceptance may use the frontend preview, Swagger UI, or document viewer according to the task. Record the tester, surface, steps, result, and evidence.
- Do not mark TODO-0001 complete or add a task-completion changelog entry until the designated team tester reviews this inventory and confirms it is accurate.
