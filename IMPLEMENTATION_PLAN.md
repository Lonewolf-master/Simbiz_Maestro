# Local Goods Platform — Implementation Plan

**Status:** Proposed synthesis; not an approved product or architecture baseline

**Reviewed:** 2026-12-18

**Primary specification:** `Local_Goods_Platform_SRS_v0.1.md` (working baseline; approval is pending)

The user-approved engineering workspace baseline (TypeScript/Node LTS/Express, React/Vite, API-first JSON MVC, npm
workspaces, local PostgreSQL Compose, and Catalogue-first scope) is recorded in DEC-0021–DEC-0023. This does not
approve a pilot feature list, production hosting, or the SRS baseline.

**Delivery backlog:** [`docs/08-delivery/implementation-todo.md`](./docs/08-delivery/implementation-todo.md)

This plan organizes the documented work and decision gates. It does not approve unresolved requirements, release scope,
targets, or architecture choices. Preserve stable IDs from the source documents and backlog.

## 1. Authority and planning rules

Apply the following hierarchy when planning or implementing:

1. [`AGENTS.md`](./AGENTS.md) governs traceability, explicit status labels, source conflict handling, and the authority
   of approved written decisions over mockups.
2. Confirmed records in [`docs/00-governance/decision-log.md`](./docs/00-governance/decision-log.md) are the approved
   product and architecture decisions.
3. The SRS is the primary requirements baseline, but its document-control and approval sections say it is still
   pending formal baseline approval. Its requirements are not automatically approved delivery commitments.
4. [`docs/07-decisions/open-decisions.md`](./docs/07-decisions/open-decisions.md) records unresolved documentation
   decisions. Options and recommendations in that register are not approvals.
5. Product, domain, interface, security, and capability documents provide supporting detail and destinations for
   requirements. Where their status, date, or content conflicts with the SRS or decision log, record and resolve the
   conflict; do not silently select a version.
6. [`docs/08-delivery/implementation-todo.md`](./docs/08-delivery/implementation-todo.md) is the canonical, stable-ID
   delivery backlog. It guides sequencing, but does not create product decisions or prove work is accepted.
7. Code, tests, changelog entries, and prototypes are evidence only for the current branch and the exact behavior they
   demonstrate. A merged change or passing terminal command alone is not tester acceptance.
8. Mockups and showcase images communicate visual direction only. They do not authorize a capability that written
   requirements exclude.

Use the project status terms consistently: **Confirmed**, **Proposed**, **Open**, **Deferred**, **Rejected**,
**Superseded**, and **Out of scope**. Retain the source reference and status whenever an item moves.

## 2. Product understanding

### 2.1 Confirmed direction

- The product is a discovery and vendor-enablement platform for **physical goods**, not a platform-managed
  transaction service.
- A person has one unified account; vendor capability is acquired through onboarding rather than a separate vendor
  identity (`DEC-0001`).
- Vendors have one main store and may have multiple substores (`DEC-0004`). Whether substores are part of the pilot is
  **Open**.
- Anonymous users can browse public catalogue content. Persistent actions such as following, saving, reviewing, and
  reporting require authentication.
- The initial architecture is a modular monolith (`DEC-0008`); PostgreSQL and validated JSONB product attributes are
  confirmed (`DEC-0009`, `DEC-0013`).
- The product is a responsive, installable PWA (`DEC-0010`). English and French are confirmed for launch UI
  (`DEC-0020`); translation operations and coverage still need verification.
- XAF is the pilot default currency, with integer minor-unit money and a configurable multi-currency framework
  (`DEC-0017`).
- Cloudinary is the confirmed media provider (`DEC-0016`), superseding only earlier media-provider alternatives.
- Privacy-conscious analytics, permission-based authorization, soft deletion/archival where appropriate, and governed
  optional AI are established directions (`DEC-0011`, `DEC-0012`, `DEC-0014`, `DEC-0015`).

### 2.2 Product boundaries

The following are excluded from the platform's product scope or require explicit future approval before
implementation:

- Buyer cart, checkout, payment for goods, orders, delivery, fulfilment, returns, and platform-managed logistics
  (`DEC-0002`).
- Service listings, appointments, quotations, and service-provider workflows (`DEC-0003`).
- Access to private WhatsApp conversations through click-to-chat, unauthorized video downloading/scraping, or
  representing a chat click as a conversation, inquiry, or sale (`DEC-0005`).
- AI-inferred confirmed sales or verified-purchase labels without approved evidence.
- Treating business verification and training certification as interchangeable or as guarantees of product quality or
  fulfilment (`DEC-0007`).

Vendor-to-platform billing, if approved later, is distinct from buyer-to-vendor payment for goods. The pilot has no
compulsory vendor fee; do not hard-code pricing or monetize without the applicable decisions (`DEC-0006`).

### 2.3 Source-to-document map (family level)

This is a navigation map, **not** a completed item-by-item traceability matrix. Exact requirement IDs, source
locations, status reconciliation, and destination sections remain part of `TODO-0002` and `TODO-0003`.

- **Scope, actors, rules, constraints:** SRS §§1–5 and `DEC-*`.
  Destinations: [`product-scope.md`](./docs/01-product/product-scope.md),
  [`requirements.md`](./docs/01-product/requirements.md),
  [`business-rules.md`](./docs/01-product/business-rules.md), [`constraints.md`](./docs/01-product/constraints.md),
  and the decision log.
- **Functional requirements and acceptance:** SRS §7 and user journeys.
  Destinations: [`requirements.md`](./docs/01-product/requirements.md),
  [`acceptance-criteria.md`](./docs/01-product/acceptance-criteria.md), and
  [`implementation-todo.md`](./docs/08-delivery/implementation-todo.md).
- **Architecture and data:** SRS §§9–11 and `DEC-0008`, `DEC-0009`, `DEC-0013`.
  Destinations: [`architecture.md`](./docs/02-domain-design/architecture.md),
  [`data-model.md`](./docs/02-domain-design/data-model.md),
  [`database-schema.md`](./docs/02-domain-design/database-schema.md), and
  [`data-integrity.md`](./docs/02-domain-design/data-integrity.md).
- **Workflows and authorization:** SRS §§7, 11, 15 and `DEC-0001`, `DEC-0004`, `DEC-0015`.
  Destinations: [`workflows.md`](./docs/02-domain-design/workflows.md),
  [`state-machines.md`](./docs/02-domain-design/state-machines.md), and
  [`permissions-model.md`](./docs/02-domain-design/permissions-model.md).
- **UI, PWA, APIs, media, and events:** SRS §§6–7, 12–14 and `DEC-0010`, `DEC-0016`.
  Destinations: [`ux-ui.md`](./docs/03-interfaces/ux-ui.md),
  [`responsive-pwa.md`](./docs/03-interfaces/responsive-pwa.md),
  [`media-content.md`](./docs/03-interfaces/media-content.md), [`events.md`](./docs/03-interfaces/events.md),
  and relevant capability documents.
- **Quality, security, privacy, and legal:** SRS §§14–17.
  Destinations: [`non-functional-requirements.md`](./docs/01-product/non-functional-requirements.md),
  [`testing.md`](./docs/05-security-quality/testing.md),
  [`legal-compliance.md`](./docs/05-security-quality/legal-compliance.md), and relevant security/privacy documents.
- **Operations, release, and decisions:** SRS §§16–19 and `OD-*`/`ODP-*`.
  Destinations: [`docs/06-operations/`](./docs/06-operations/),
  [`open-decisions.md`](./docs/07-decisions/open-decisions.md),
  [`roadmap-and-releases.md`](./docs/01-product/roadmap-and-releases.md), and delivery documents.

## 3. Execution sequence

Follow the existing phase and TODO IDs in the canonical backlog. The summaries below are an orientation, not a
replacement backlog. Do not renumber or close TODOs based only on this plan.

### Phase 0 — Source, scope, and decision baseline

**TODOs:** `TODO-0001`–`TODO-0011`

Inventory authoritative sources; reconcile requirement and decision IDs; establish current branch evidence; resolve
pilot scope, language operations, currency, legal, capacity, and documentation gaps. Do not use the incomplete
traceability matrix as proof of coverage.

### Phase 1 — Engineering foundation

**TODOs:** `TODO-0012`–`TODO-0020`

Establish repository, module, API, configuration, CI, logging, and health-check foundations in the actual delivery
workspace. Confirm that the target code workspace exists before planning implementation details.

### Phase 2 — Data platform and integrity

**TODOs:** `TODO-0021`–`TODO-0027`

Implement PostgreSQL migrations, approved entities and invariants, validated category-driven JSONB attributes,
audit/deletion lifecycle, and clearly synthetic non-production data. Hosting and retention dependencies remain gated.

### Phase 3 — Identity and account safety

**TODOs:** `TODO-0028`–`TODO-0034`

Decide login identifiers and recovery first; implement unified identity, privacy settings, server-side permission
checks, privileged-account controls, public/anonymous boundaries, and isolation/security tests.

### Phase 4 — Vendor onboarding and stores

**TODOs:** `TODO-0035`–`TODO-0040`

Implement vendor states and one main store; provide private vendor tools and public store pages. Substore
implementation follows the pilot-scope decision in `TODO-0005`; staff delegation remains gated.

### Phase 5 — Physical-goods catalogue

**TODOs:** `TODO-0041`–`TODO-0047`

Build controlled taxonomy, product authoring and publication, physical-goods enforcement, approved
variants/availability, configurable entitlements, and reports/history. Do not introduce inventory, orders, or
fulfilment semantics.

### Phase 6 — Discovery and feeds

**TODOs:** `TODO-0048`–`TODO-0054`

Complete public browsing/search/filtering, define fair and explainable ranking, and implement only approved
feed/location scope. Search and geolocation choices remain gated. Keep transaction boundaries explicit in public pages.

### Phase 7 — Media and PWA

**TODOs:** `TODO-0055`–`TODO-0062`

Secure uploads and rights/moderation; use the confirmed provider; add video only when release-approved; complete
responsive/installable PWA and honest offline behavior; verify accessibility and localization against reconciled
targets.

### Phase 8 — Social and trust

**TODOs:** `TODO-0063`–`TODO-0067`

Implement authenticated social actions and moderation; obtain review-eligibility and conflict-of-interest decisions;
keep business verification distinct from training certification.

### Phase 9 — Contact and outcome reporting

**TODOs:** `TODO-0068`–`TODO-0072`

Configure vendor contact and click-to-chat; distinguish click, inquiry, and vendor-confirmed outcome; consider Business
API only after explicit authorization, consent, and privacy gates.

### Phase 10 — Events and analytics

**TODOs:** `TODO-0073`–`TODO-0078`

Define versioned, privacy-classified events; instrument approved journeys; enforce tenant-scoped vendor metrics and
appropriate aggregation; apply approved retention; select external notification providers only after approval.

### Phase 11 — Administration and policy

**TODOs:** `TODO-0079`–`TODO-0084`

Implement least-privilege admin tools, moderation/case lifecycle, audited configuration, support, approved legal
policies, and incident/abuse escalation.

### Phase 12 — Pilot readiness and release

**TODOs:** `TODO-0085`–`TODO-0093`

Convert traced requirements into test cases; verify quality, accessibility, privacy, security, performance, migration,
backup/restore, support, and production readiness; run a controlled pilot and obtain explicit go/no-go approval.

### Phases 13–14 — Later capabilities and continuous operations

**TODOs:** `TODO-0094`–`TODO-0107`

Treat full-vision/post-pilot work and operational maturity as separately gated work. Preserve deferred items and ongoing
evidence rather than implying pilot delivery.

### Documentation and verification follow-ons

**TODOs:** `TODO-0108`–`TODO-0120`

Reconcile stale and missing documentation, maintain source inventory and traceability, improve quality/operations
records, and keep the documentation index accurate.

### Current-branch implementation follow-ons

**TODOs:** `TODO-0121`–`TODO-0144`

Use the backlog's explicit UI, PostgreSQL catalogue, API, and schema tasks only after confirming the applicable code
exists on the target branch. Unchecked TODOs are not evidence of completion.

### 3.1 Dependency and completion rules

- Complete the source, decision, and baseline work before treating a proposed release scope as fixed.
- A decision-gated TODO stays blocked/open until the decision is recorded and affected documents are reconciled.
- Preserve the backlog's batching, changelog, and designated-tester process in
  [`docs/08-delivery/README.md`](./docs/08-delivery/README.md).
- Define expected evidence before implementation. Keep implementation evidence separate from designated tester
  acceptance.
- Use synthetic fixtures only; never expose real vendor data in demos.
- Do not label an acceptance-dependent item done based only on a build, merged work, or earlier prototype snapshot.
- Maintain requirement/source references through implementation, tests, release evidence, and documentation updates.

## 4. Decision and discrepancy register for planning

The following are not resolved by this plan. Keep them **Open** or **Proposed** until an authorized written decision
updates the relevant register and traceability.

### SRS baseline and requirement trace

SRS v0.1 approval is pending. SRS namespaced IDs and derivative `FR-0001`/`NFR-0001` series are not reconciled.
Existing [`traceability.md`](./docs/00-governance/traceability.md) has contradictory coverage figures.

**Planning consequence:** Complete `TODO-0001`–`TODO-0003`; do not claim complete traceability.

### Open-decision registers

SRS `OD-001`–`OD-020` and documentation `ODP-0001`–`ODP-0010` are not number-equivalent.

**Planning consequence:** Crosswalk by title and source, not by number. Preserve source references in each mapping.

### Pilot scope and substores

`DEC-0004` confirms the substore model; the draft roadmap sequences substores after `REL-0001`; the SRS describes
optional substores. Pilot inclusion remains open (`TODO-0005`).

**Planning consequence:** Do not remove substores from the full model or silently promise them in the pilot.

### Language

`DEC-0020` confirms English/French launch UI; language operations, fallback, and user-generated content handling remain
under review (`ODP-0001`, `TODO-0007`).

**Planning consequence:** Verify complete bilingual behavior before claiming launch readiness.

### Payments and monetization

Pilot vendors have no compulsory fee (`DEC-0006`); provider and any later monetization terms remain open. The draft
roadmap is not approval.

**Planning consequence:** Keep pricing/limits configurable; do not select a provider or activate paid plans without
approval.

### Hosting and external services

Hosting (`OD-012`/`ODP-0004`), search (`ODP-0010`), maps/location (`OD-008`/`ODP-0006`), verification evidence
(`ODP-0005`), and AI provider (`ODP-0009`) remain decision-gated.

**Planning consequence:** Avoid committing to vendors, topology, or data precision before the relevant decision.

### Pilot targets and service levels

Roadmap duration, vendor/product counts, and success thresholds are proposals.
[`pilot-success-measures-proposal.md`](./docs/07-decisions/pilot-success-measures-proposal.md) labels its measures
provisional. `DEC-0019` is a planning approach, not an SLA.

**Planning consequence:** Obtain approval and workload evidence before treating numbers as targets or commitments.

### Accessibility

The roadmap and SRS differ on WCAG version/target.

**Planning consequence:** Reconcile the required target before asserting conformance or closing accessibility work.

### Authorization and trust statuses

[`permissions-model.md`](./docs/02-domain-design/permissions-model.md) appears to make certification inherit
verification, conflicting with `DEC-0007`. It also needs review against permission-based checks in `DEC-0015`.

**Planning consequence:** Reconcile the model before implementing role or badge checks.

### NFR and recovery targets

SRS NFRs and planning figures such as `RPO 1h`/`RTO 4h` are not a single approved SLA. Production backup and recovery
ownership remain open.

**Planning consequence:** Approve measurable targets, then demonstrate restore evidence before live vendor data.

### Documentation authority and completeness

`docs/README.md` has three missing root links: `CONTRIBUTING.md`, `master.prompt.md`, and `doc_structure.md`. Many
derivative documents carry older metadata; the 2025 gap analysis needs revalidation.

**Planning consequence:** Resolve missing sources and stale statements; do not infer their contents.

### Current implementation status

The current checkout is `secondary/test-branch`. The earlier inventory found no application source or package manifests;
the 2026-12-18 scaffold now adds `frontend/`, `backend/`, npm workspace manifests, local PostgreSQL Compose, and API
health endpoints. It contains no Catalogue implementation, schema/migrations, sample data, authentication, or
production deployment. Older delivery notes describe a different snapshot and are not current implementation evidence.

**Planning consequence:** Treat the current scaffold as unaccepted foundation only. Reconcile the backlog against this
branch and do not import historical test counts or feature claims.

## 5. Verification and release evidence

For each approved scope item:

1. Link the source document and section, stable source ID, canonical destination, status, TODO, and acceptance evidence.
2. Write testable positive, negative, authorization, boundary, failure/retry, accessibility, and privacy cases as
   applicable.
3. Use the existing test strategy in
   [`docs/05-security-quality/testing.md`](./docs/05-security-quality/testing.md); extend it with unit,
   integration/API, end-to-end, security, performance, accessibility, PWA/offline, migration/restore, and privacy
   checks where relevant.
4. Keep operational evidence for deployment, monitoring, support, backup/restore, retention, and incident response.
   Local migration rollback is not a production backup or restore test.
5. Record exceptions and unresolved risks with status and owner; obtain Product Owner acceptance of pilot scope and
   remaining risk before go/no-go.
6. Obtain the designated tester's review on the appropriate surface, as required by the delivery handoff. Do not
   treat automated output as final UX acceptance.

## 6. Repository review and cross-model reconciliation

The documentation index's three missing root links prevent complete review of every referenced source. Codex's
read-only review also reported these files unavailable. The root SRS Markdown was used as requested; the linked DOCX
remains the original source document, and the Markdown is a derived copy.

The Copilot review and Codex's completed documentation review converge on the product boundaries, confirmed
decision-log direction, open decision gates, ID/traceability gaps, and substore pilot conflict described above. Devin
previously supplied an independent SRS briefing; the available session summary supports the same core scope
interpretation, but the full Devin report is not present in the repository or current review record, and Codex could not
compare against it. Therefore this plan records **core alignment, not a verified line-by-line unanimous sign-off**.
Do not present it as three-model approval or Product Owner approval.

The plan is a high-level synthesis. Requirement-level completeness remains unverified until the `TODO-0002`/`TODO-0003`
source and decision crosswalk is completed and the missing linked documents are resolved.
