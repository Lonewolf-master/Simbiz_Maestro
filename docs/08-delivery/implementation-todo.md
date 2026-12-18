# End-to-End Implementation TODO

## Document control

| Field | Value |
|---|---|
| Status | Working delivery backlog; Product Owner approval of sequencing and open decisions is pending |
| Source baseline | `Local_Goods_Platform_SRS_v0.1.docx`, project documentation under `docs/`, `AGENTS.md`, and `master.prompt.md` |
| Last reviewed | 2026-12-18 |
| Scope | Full intended Simbiz Vitrigo system, from discovery and foundation through pilot, later releases, launch, and ongoing operations |
| Authority | This is an implementation plan, not a new product decision or replacement for the SRS, decision log, requirements, or roadmap |

> **How to use this file:** Work top-to-bottom through gates and dependencies, but continue work that does not depend on an unresolved decision. Check an item only after its acceptance evidence exists. Link implementation issues/PRs to the `TODO-XXXX` task and the cited source requirement(s). Keep this plan and the traceability matrix current as approved scope changes.

## 1. Status and conventions

- `[ ]` Not started / remaining.
- `[x]` Completed and verified against its acceptance statement.
- **Decision gate** means work must not hard-code an assumption until the named authority approves it.
- **Deferred** means it remains in the full product vision but is not part of the current pilot/release. It is not rejected.
- **Prototype present** describes code in the current repository that is demonstrative only; it does not satisfy production security, persistence, availability, or acceptance gates.
- `TODO-XXXX` identifiers belong only to this backlog. They do not replace or renumber `FR`, `NFR`, `BR`, `CON`, `US`, `AC`, `UC`, `API`, `EVT`, `DB`, `SEC`, `OPS`, `DEC`, or `ODP` identifiers.
- **PR batch size:** plan each PR around ten cohesive, completed TODO IDs, per the user's latest instruction. Never close a blocked/partial task to fill a batch; pause and ask the Product Owner to resolve or re-scope it.
- **Task-level verification:** define tests for every TODO before work. For application TODOs, acceptance is performed by the designated team tester through the frontend preview, Swagger UI, or another task-appropriate review surface; documentation-only TODOs use the document viewer. The agent may run terminal, curl, database, and API-client checks internally as supporting QA, but they do not replace team acceptance.
- **No frontend-visible behavior:** a documentation-only, infrastructure-only, or backend-only TODO cannot be represented as a frontend success unless a real UI flow exercises it. Do not invent a UI result. Use the document viewer or another explicitly named team-review method appropriate to the task.
- **Changelog gate:** record implementation evidence in `CHANGELOG.md` after the required automated checks pass. Record designated team tester acceptance separately when available; acceptance may remain pending while implementation continues, and a TODO must not be marked fully complete until its acceptance and all other evidence are recorded.
- **Batch rule:** implementation proceeds in cohesive batches of ten TODO IDs. A batch may contain blocked items, but blocked or partial items remain explicitly open and cannot be marked complete to reach ten.

## 2. Authority, product boundaries, and unresolved planning conflicts

Apply these guardrails to every task below:

1. Written approved decisions in [the decision log](../00-governance/decision-log.md), the founder's established decisions in `master.prompt.md`, and authoritative requirements take precedence over illustrative UI or assumptions. Record material resolutions in the decision log.
2. The product is for discovery, showcasing, and vendor-to-customer connection for **physical goods only**. Do not build service listings, appointments, service quotes, or service-provider directories.
3. Do not build buyer checkout, customer product payments, platform-managed product orders, delivery, fulfilment, courier assignment, or returns logistics. Vendor-to-platform billing is a separate, later capability and must never imply checkout for vendor goods.
4. Ordinary WhatsApp click-to-chat opens a vendor destination only. It does not reveal private conversations and does not prove an inquiry, intent, or sale. A confirmed sale requires vendor confirmation or a separately approved evidence source.
5. Maintain one user identity; vendor access is an added capability. Keep business verification separate from training certification.
6. Treat prices, limits, languages, capacity, service-level targets, retention periods, hosting, providers, and recommendations as configurable or open until their authority approves them.

### Planning issues to resolve before locking release scope

- **Release placement of sub-stores:** `DEC-0004` confirms a main store plus sub-stores as the product model, while [roadmap-and-releases.md](../01-product/roadmap-and-releases.md) lists sub-stores outside REL-0001 and later in REL-0002. Confirm whether the pilot must expose sub-store management. Do not remove the approved hierarchy from the domain model or create incompatible data structures while awaiting the release decision.
- **Decision register mismatch:** SRS §20 has OD-001–OD-020; `docs/07-decisions/open-decisions.md` has ODP-0001–ODP-0010 with overlapping but not identical subjects/numbers. Reconcile by title and source reference; never equate IDs by number alone.
- **Requirement and quality ID mismatch:** The SRS uses named families (for example, `FR-IAM-*`, `FR-CAT-*`, `NFR-PERF-*`); the derivative docs also use `FR-0001…`, `NFR-0001…`, and gap-analysis proposals. Resolve each mapping in the traceability matrix before implementation tickets claim equivalence. Keep existing IDs stable.
- **Documentation age/completeness:** Several derivative documents carry 2025-01-15 dates although the current SRS is dated 2026-12-11. The documentation index links `05-security-quality` and `06-operations` files that are absent from the current tree. Verify whether documents moved or need to be created; do not report full documentation coverage before checking.
- **Pilot scope and dates:** The roadmap is proposed and its months are indicative; pilot duration and quantitative success gates remain open. Confirm release contents and exit criteria with the Product Owner before committing to dates.

## 3. Current implementation checkpoint

The current checkout (`secondary/test-branch`, baseline `2fab9e5`; inventory date 2026-12-18) contains an **initial engineering scaffold**, not the earlier prototype described in historical handoff entries:

- `backend/` contains a TypeScript/Express JSON API composition layer, liveness and PostgreSQL-readiness MVC, and a PostgreSQL pool.
- `frontend/` contains a neutral React/Vite shell and PWA static-asset setup; API responses and catalogue data are not cached.
- `compose.dev.yaml` provides local PostgreSQL only. No production deployment topology is selected.
- The only API operations are `GET /api/v1/live` and `GET /api/v1/health`. No catalogue routes, schema/migrations, seed records, authentication, or business-domain implementation exists.
- Catalogue is the first planned business module and is documented without empty code modules. The `health` module is technical infrastructure.

Progress text in later TODO descriptions, implementation summaries, and PR references may describe a different repository snapshot. Re-verify the current branch before relying on them as implementation evidence. Phase 1 items are reopened below where their required files or acceptance evidence are absent; historical changelog entries are retained as history, not current-state proof.

## 4. Delivery sequence and work breakdown

### Phase 0 — Reconcile the specification and approve the delivery baseline

**Exit gate:** one versioned, approved MVP scope and a trustworthy source-to-requirement map; unresolved decisions are named and assigned, not silently assumed.

- [ ] **TODO-0001 — Re-inventory authoritative sources.** Verify the current SRS, all Markdown documents, diagrams/attachments, implementation evidence, and their dates. Record source authority and version in the change review. **Evidence:** current source inventory and document list. **Refs:** `AGENTS.md` §1; `master.prompt.md` Part 1; SRS document control.
- [ ] **TODO-0002 — Reconcile requirement identifiers.** Map SRS requirements and source sections to canonical `requirements.md`, NFRs, business rules, constraints, acceptance criteria, use cases, API/events, database, security, and operations records. Preserve source references and IDs; identify duplicates, gaps, and conflicting statuses. **Evidence:** reviewed traceability matrix; no unaccounted source item is presented as covered. **Refs:** [traceability.md](../00-governance/traceability.md), [gap-analysis.md](../00-governance/gap-analysis.md), SRS §§7–17.
- [ ] **TODO-0003 — Reconcile unresolved-decision registers.** Crosswalk SRS OD-001–OD-020 and documentation ODP-0001–ODP-0010 by subject/source, resolve numbering collisions without renumbering, and identify authority/decision date for each. **Evidence:** one reconciled register linked from the decision log. **Refs:** SRS §20; [open-decisions.md](../07-decisions/open-decisions.md); [decision-log.md](../00-governance/decision-log.md).
- [ ] **TODO-0004 — Refresh stale documentation metadata and gap analysis.** Compare derivative documents against SRS v0.1 dated 2026-12-11; revalidate old dates, coverage totals, status-change recommendations, missing FR proposals, and any obsolete assumptions before applying them. **Evidence:** dated gap-analysis revision with source and method. **Refs:** [gap-analysis.md](../00-governance/gap-analysis.md), [documentation-standards.md](../00-governance/documentation-standards.md).
- [ ] **TODO-0005 — Approve pilot scope and release mapping.** Resolve the sub-store release-placement discrepancy and reconcile SRS §18, product-scope MVP table, and roadmap REL-0001 exit criteria. Confirm which accepted capabilities are pilot MUSTs versus post-pilot. **Decision gate:** Product Owner. **Evidence:** approved scope table and decision log entry; no capability silently removed from the full vision. **Refs:** `DEC-0004`, `DEC-0006`; [product-scope.md](../01-product/product-scope.md) §5; [roadmap-and-releases.md](../01-product/roadmap-and-releases.md); SRS §§3, 17–18.
- [x] **TODO-0006 — Confirm pilot success measures (provisional baseline accepted 2026-12-11).** Use the cohort, duration, activation, catalogue, retention, engagement, contact-intent, feedback, and exit measures in [pilot-success-measures-proposal.md](../07-decisions/pilot-success-measures-proposal.md) as hypotheses for pilot planning only. They are not guarantees, forecasts, or launch commitments; recalibrate from observed data with stakeholders. Do not assume 70–80 interested vendors guarantee use or paid conversion. **Evidence:** Product Owner accepted this proposal as a provisional baseline on 2026-12-11. **Refs:** SRS §§2.4–2.5, 18–19; [success-metrics.md](../01-product/success-metrics.md); SRS OD-017.
- [ ] **TODO-0007 — Publish and implement the bilingual launch-language policy.** English and French launch support is approved by DEC-0020. Still define translation ownership/review, user-generated text handling, and missing-translation fallback under ODP-0001; then implement locale selection and translated UI resources. **Decision gate:** Product Owner for remaining language operations. **Refs:** SRS §§6.1, 20; ODP-0001; DEC-0020; `NFR-I18N-001`.
- [x] **TODO-0008 — Confirm currency and money representation.** Approve initial display currency and pricing-entry rules; retain ISO currency codes and a safe, documented numeric representation in data/API. The XAF baseline is an expectation, not permission to hard-code it. **Decision gate:** Product Owner / finance. **Refs:** SRS OD-020 / documentation ODP-0002 (crosswalk by subject); SRS §§6.1, 10.2, 20; `BR-0014`.
- [x] **TODO-0009 — Approve privacy, legal, and retention requirements for pilot.** Determine data purpose, lawful basis/consent, retention, correction/export/deletion, cookie/analytics notice, terms, moderation appeal, and transaction-boundary wording with qualified local legal review. **Decision gate:** Legal / Product Owner. **Refs:** OD-015 / ODP-0008; SRS §§3.2, 6.3–6.4, 15; `NFR-PRIV-*`, `CON-*`, `SEC-*`.
- [x] **TODO-0010 — Decide pilot capacity and operational objectives.** Define traffic/media workload, acceptable latency, availability, backup RPO/RTO, incident coverage, and support capacity only after hosting and budget review. Existing numerical targets marked Proposed/Open are not commitments. **Decision gate:** Product Owner / technical lead / operations. **Refs:** SRS OD-012–014 / documentation ODP-0004, ODP-0007 (hosting, capacity, and objectives; crosswalk by subject); SRS §§14, 16; [non-functional-requirements.md](../01-product/non-functional-requirements.md).
- [ ] **TODO-0011 — Reconcile every documentation-index destination.** Re-inventory all current index targets and their source authority; prior snapshots reported missing targets, while the current handoff reports them present. Verify each link and status in this checkout, then resolve stale metadata, unsupported completion claims, and canonical ownership. The index also references `CONTRIBUTING.md`, `master.prompt.md`, and `doc_structure.md`, which are missing from this branch; request authoritative copies or retain an explicit unresolved status, and do not infer their contents. Do not create empty ADRs or invent decisions; record confirmed decision history with stable IDs. **Evidence:** all present targets link correctly, missing sources are disclosed, each subject has a canonical owner, and the index describes only verified destinations. **Refs:** [docs/README.md](../README.md); SRS §§15–17; TODO-0001; TODO-0108–TODO-0119.

### Phase 1 — Engineering foundation and delivery controls

**Exit gate:** reproducible local/staging builds, code-quality automation, approved runtime configuration, observable modular application, and safe deploy/rollback path.

- [ ] **TODO-0012 — Establish workspace conventions.** Document frontend/backend scripts, supported Node version, lockfile policy, test/build commands, workspace boundaries, and local setup. Keep browser-facing requests relative; never ship a browser call to localhost. **Progress:** initial manifests, root README, and lockfile exist; clean-install and team acceptance evidence remain.
- [ ] **TODO-0013 — Add configuration and secret handling.** Define validated environment configuration per environment; commit only `.env.example`; keep passwords, signing keys, integration tokens, and provider credentials outside source control. **Progress:** local examples and required-value/port checks exist; comprehensive configuration validation and acceptance remain. **Refs:** SRS §§6.2, 10.4, 15.1; `NFR-SEC-001`; configuration documentation to create.
- [ ] **TODO-0014 — Containerize approved local development dependencies.** Provide a development-only PostgreSQL Compose service with loopback port binding, persistent local volume, health check, and environment separation. Do not select production containers or hosting topology here. **Progress:** local PostgreSQL Compose configuration exists; Compose validation and team review remain. **Decision gate:** production hosting remains under TODO-0010/OD-012. **Refs:** `DEC-0008`, `DEC-0022`; SRS §§16.1–16.3; `CON-0055–0056`.
- [ ] **TODO-0015 — Create continuous integration.** On each change run clean install, lint/format, frontend build, backend tests, migration checks, link/identifier checks where feasible, and security/dependency audit. Make failed checks block merge. **Refs:** SRS §§14, 17; `NFR-MAINT-002`; derivative requirement IDs to reconcile under TODO-0002.
- [ ] **TODO-0016 — Define branching/review/release controls.** Require reviewed changes, linked TODO/requirement IDs, migration review, security review for sensitive paths, protected default branch, and versioned release notes.
- [ ] **TODO-0017 — Define modular-monolith boundaries.** Establish module ownership and dependency rules for Identity & Access, Vendor & Store, Catalogue, Discovery, Social & Reviews, Content & Media, Contact & Messaging, Subscription & Promotion, AI, Education & Verification, Analytics, and Administration & Support. **Progress:** target ownership/dependency table and an initial import-boundary script exist; no business module or explicit inter-domain interface has been implemented or accepted. **Do not split to microservices without measured justification.** **Refs:** `DEC-0008`, `DEC-0023`; SRS §16.2–16.4; [architecture.md](../02-domain-design/architecture.md).
- [ ] **TODO-0018 — Standardize API behavior.** Version API contracts, request IDs, pagination, consistent validation/error shapes, authentication/authorization hooks, timeouts, idempotency on sensitive retryable operations, and OpenAPI documentation. **Progress:** only health endpoints exist; the broader API contract is not implemented. **Refs:** SRS §12.1; API contracts in [api.md](../03-interfaces/api.md); exact source-to-canonical API requirement IDs to reconcile under TODO-0002.
- [ ] **TODO-0019 — Add service health and structured observability.** Implement readiness/liveness, structured logs with request/correlation IDs, metrics/traces, actionable error reporting, and redaction of credentials and personal/message content. **Progress:** liveness/readiness endpoints and bounded error-type logs exist. Request IDs, request logs, metrics/traces, durable export, dashboards, and production alerting are absent. **Refs:** SRS §§13, 15–17; `NFR-OBS-*`, `OPS-*`.
- [ ] **TODO-0020 — Establish dependency and supply-chain hygiene.** Pin/review dependencies, automated vulnerability alerts, license review, minimal runtime dependencies, and a process for patches and secret rotation. **Progress:** a workspace lockfile exists; automated vulnerability alerts, license review, and patch/secret-rotation process remain. **Refs:** SRS §15.1; security/operations standards to create.

### Phase 2 — Data platform, migrations, and integrity

**Exit gate:** approved relational schema and repeatable migrations support core workflows; constraints and privacy lifecycle are testable.

- [ ] **TODO-0021 — Provision PostgreSQL for development/test/staging.** Use the approved PostgreSQL + JSONB design; confirm hosting only through TODO-0010/OD-012. Keep application configuration provider-neutral where practical. **Refs:** `DEC-0009`, `DEC-0013`; SRS §§10.1–10.4; [database-schema.md](../02-domain-design/database-schema.md).
- [ ] **TODO-0022 — Implement versioned migrations and rollback/forward policy.** Migration execution must be repeatable, reviewed, observable, and compatible with deployment sequencing; document recovery from failed migration. **Progress:** no application migrations or migration runner exist in this checkout; the Compose service provides an empty local PostgreSQL database. Production-compatible sequencing and restore evidence remain open. **Refs:** SRS §§10, 16–17; `DB-*`; migrations guide to create.
- [ ] **TODO-0023 — Implement core normalized schema.** Users/profiles, roles/permissions, vendor profiles, hierarchical stores, categories/attribute definitions, products/variants, media metadata, social records, reviews, inquiry/outcome history, moderation/report, analytics, subscription/entitlement, notification, education/verification, support, and audit entities according to approved release scope. **Refs:** SRS §§10–11; [data-model.md](../02-domain-design/data-model.md); [database-schema.md](../02-domain-design/database-schema.md).
- [ ] **TODO-0024 — Enforce core data invariants.** UUIDs, foreign keys, unique verified login, one root store per vendor, normalized unique slugs, parent/child vendor consistency, one active interaction per user/target, valid currency/price, and approved soft-delete/archive rules. **Progress:** no application schema or database constraints exist in this checkout. **Refs:** `DEC-0004`, `DEC-0014`; SRS §11.3; [data-integrity.md](../02-domain-design/data-integrity.md).
- [ ] **TODO-0025 — Implement category-driven product attributes.** Store validated dynamic values in JSONB; definitions specify type, required, allowed values, unit, order, filterability; reject invalid values before publication; test category changes and legacy product compatibility. **Progress:** seeded scalar attributes now carry explicit filterability metadata; the shared validator enforces required/known fields, declared types, enums, numeric/string/array bounds, and rejects unsupported schemas. Authenticated write validation and legacy-compatibility work remain. **Refs:** `DEC-0013`; `BR-0008`; SRS §§7.3, 10.3; `FR-CAT-004–006`.
- [ ] **TODO-0026 — Implement audit and deletion lifecycle.** Define append-only audit fields/logs, archival/soft deletion, user deletion requests, retention jobs, legal holds, and anonymization behavior after TODO-0009 approval. **Refs:** `DEC-0014`; SRS §§10.2, 15.2; `NFR-PRIV-002`; derivative requirement IDs to reconcile under TODO-0002.
- [ ] **TODO-0027 — Seed non-production data safely.** Add repeatable sample categories/users/stores/products that are unmistakably synthetic, excluded from production, and never carry actual verified badges or sales claims. **Refs:** SRS §§3.2, 15.3; `BR-0016–0017`.

### Phase 3 — Identity, authorization, and account safety

**Exit gate:** one identity model, secure authenticated flows, authorization enforced server-side, and anonymous browsing remains public.

- [ ] **TODO-0028 — Decide supported login identifier and verification flow.** Confirm email/phone/other identifier, verification, recovery, and Cameroon-market delivery constraints before selecting an auth provider or sending messages. **Decision gate:** Product Owner / technical lead; update ODP/decision log if needed. **Refs:** SRS §7.1; `FR-IAM-002`, `FR-IAM-004`; OD-002 and provider dependencies as applicable.
- [ ] **TODO-0029 — Implement unified sign-up/sign-in/sign-out.** Registration does not force a customer/vendor choice; session revocation, recovery, expiry, secure cookies/tokens, and abuse controls are testable. **Refs:** `DEC-0001`; `FR-IAM-002–004`; `US-003`; `AC-0010`.
- [ ] **TODO-0030 — Implement user profile and privacy settings.** Profile fields and visibility are configurable; public response excludes private fields; account deactivation/deletion request is authenticated and audited. **Refs:** `FR-IAM-005`, `FR-IAM-009`; SRS §§4, 7.1, 15.2.
- [ ] **TODO-0031 — Implement permissions, not role-name shortcuts.** Define permission catalog and resource scopes for user, vendor, moderator, support, administrator, super-admin, and future delegated staff; enforce ownership checks in service/API layer. **Refs:** `DEC-0015`; SRS §§4.4, 15.1; [permissions-model.md](../02-domain-design/permissions-model.md); `NFR-SEC-004`.
- [ ] **TODO-0032 — Secure privileged accounts.** Least privilege, admin MFA where supported, session controls, permission review, account recovery restrictions, and audit of permission grants/revokes. **Refs:** SRS §15.1; `NFR-SEC-003`, `SEC-*`.
- [ ] **TODO-0033 — Preserve anonymous access boundaries.** Public pages/search are accessible without sign-in; follow/like/comment/save/review/report and other persistent actions authenticate and return appropriate prompts/errors. **Refs:** `BR-0001–0003`; `FR-IAM-001`, `FR-IAM-006`; `AC-0001`, `AC-0011`, `AC-0014`.
- [ ] **TODO-0034 — Add security tests for isolation.** Test cross-user/store access denial, IDOR attempts, session revocation, privilege escalation, CSRF/session behavior, brute force/rate limits, and admin separation. **Refs:** `NFR-SEC-*`, `SEC-*`; SRS §§15, 17.

### Phase 4 — Vendor onboarding and storefronts

**Exit gate:** an authenticated user becomes a vendor with the same identity, owns one main store, and can manage only authorized store resources.

- [ ] **TODO-0035 — Implement vendor application/onboarding states.** Capture required profile/business data and consent, validation, pending/active/rejected/suspended/appeal paths, staff authorization, and audit. Exact verification evidence is gated by OD-005. **Refs:** `FR-STORE-001`; `FR-IAM-007`; [vendor-onboarding-verification.md](../04-capabilities/vendor-onboarding-verification.md); [workflows.md](../02-domain-design/workflows.md); [state-machines.md](../02-domain-design/state-machines.md).
- [ ] **TODO-0036 — Create the one-main-store rule.** Create/update store identity, description, category, location, contacts, branding, hours/visibility, status, canonical slug, and public page. Enforce one root per vendor. **Refs:** `DEC-0004`; `BR-0004–0005`; `FR-STORE-002`, `FR-STORE-004–009`; `AC-0015`, `AC-0017–0019`.
- [ ] **TODO-0037 — Resolve and deliver sub-store scope.** Once TODO-0005 decides release placement, support multiple departments under the same vendor/main store, with bounded hierarchy, same-vendor constraint, permitted URLs, privacy/visibility, deactivation, and parent aggregation. **Refs:** `DEC-0004`; SRS §§3.1, 7.2, 11.1; `FR-STORE-003`; OD-019; `AC-0016`, `AC-0018`.
- [ ] **TODO-0038 — Build the private vendor dashboard.** Provide owned store profile, products, media, contact config, moderation status, and later analytics/plan areas; never expose another vendor's private data. **Refs:** `FR-STORE-008`; `US-013`, `US-019`; `AC-0019`; SRS §§4.3, 7.2, 7.13.
- [ ] **TODO-0039 — Add shareable public store pages.** Canonical URLs, correct published catalogue, responsive metadata/previews, contact route, clear transaction boundary, and not-found/suspended states. **Refs:** `FR-STORE-005`, `FR-DISC-005`; `BR-0010`; `AC-0018`, `AC-0009`.
- [ ] **TODO-0040 — Keep future staff delegation gated.** Preserve permission model extensibility; implement staff accounts only after scale/business need is approved (OD-009). **Refs:** `FR-STORE-010`; OD-009; `DEC-0015`.

### Phase 5 — Physical product catalogue and publication

**Exit gate:** vendors can create valid physical goods; only approved/public products are discoverable; updates and ownership are auditable.

- [ ] **TODO-0041 — Implement admin-managed physical-goods taxonomy.** Categories/subcategories, active/deactivated state, order, localization-ready labels, prohibited category controls, and category-attribute definitions. **Progress:** T6 backend added public taxonomy reads (`GET /categories[/{slug}[/attributes]]`), admin CRUD under `admin.catalogue_manage`, `category_attribute_definitions` validation engine, a seeded demo taxonomy (migration `0011`), and ancestor-inherited attribute schemas. Remaining: full admin portal UI/UX, prohibited-category policy controls beyond `allows_services`, richer localization. **Refs:** `BR-0006–0008`; `FR-CAT-004–006`; SRS §§3.4, 7.3; [product-catalogue-and-storefronts.md](../04-capabilities/product-catalogue-and-storefronts.md).
- [ ] **TODO-0042 — Implement product create/edit/archive flows.** Require name, description, non-negative price, currency, category, owning store, status, and category-valid attributes. Enforce vendor ownership on every operation. **Progress:** T6 backend implements vendor product CRUD under `/vendor/stores/{storeId}/products` and `/vendor/products/{id}` with ownership (404 cross-vendor), attribute validation, slug uniqueness, soft-delete rules, and audit entries. Remaining: frontend forms, richer archive UX, bulk ops. **Refs:** `FR-CAT-001–002`; `US-010–012`; `AC-0020–0022`.
- [ ] **TODO-0043 — Enforce physical-goods-only policy.** Reject services and service-oriented listings/categories, support reporting/removal, and show policy feedback to vendors. **Progress:** T6 rejects non-physical/service-flagged categories at product create/update (`CATEGORY_NOT_ALLOWED`) and exposes `POST /products/{id}/report` intake; public taxonomy lists only product-eligible categories. Remaining: service-listing text detection, moderator removal workflow (Wave K), vendor-facing policy copy. **Refs:** `DEC-0003`; `BR-0006`, `BR-0024`; `FR-CAT-013`; SRS §§1.5, 3.2.
- [ ] **TODO-0044 — Implement product publication state machine.** Draft → pending review → published/rejected; archive/remove/suspend as authorized; public APIs exclude non-public records; state change history includes actor/reason/time. **Progress:** T6 implements vendor transitions `draft|rejected|archived → pending_review → published`, `published → archived`, `pending_review → draft`, completeness + listing-limit guards, and audit-log history (`GET /vendor/products/{id}/history`). `pending_review → published` is pilot self-approval pending the Wave K moderation queue; `rejected`/`suspended`/`removed` admin transitions remain. **Refs:** `FR-CAT-011`, `FR-CAT-015`; SRS §§7.3, 11.3; [state-machines.md](../02-domain-design/state-machines.md).
- [ ] **TODO-0045 — Implement variants and availability.** Category-appropriate option sets (e.g., size/colour/storage), per-variant overrides only as approved, availability states, freshness and optional quantity. Do not build warehouse/order/fulfilment semantics. **Progress:** T6 implements variant CRUD (SKU uniqueness, option_values, price/currency/attributes/availability overrides, max 50) and the availability enum endpoint; attributes validate against the category schema in partial mode. Remaining: quantity display field decision (OD-007), freshness surfacing in public views. **Decision gate:** OD-007 for exact quantity needs. **Refs:** `FR-CAT-007–009`; `AC-0023–0024`; SRS §§3.2, 7.3.
- [ ] **TODO-0046 — Enforce configurable listing entitlements without pricing assumptions.** Create a free pilot entitlement; limits configurable; prevent hardcoded free allowance/prices; monetization activation remains gated until value and willingness-to-pay validated. **Progress:** T6 resolves the effective limit from `platform_config['catalogue.free_listing_limit']` (seeded 25) and active `vendor_entitlements → entitlements.limits.max_products` (no hardcoded allowance; `null` = unlimited) and enforces it on create and publish. Remaining: plan/entitlement provisioning UX and billing activation gates. **Refs:** `DEC-0006`; `FR-BILL-001–003`; `US-021–022`; SRS OD-003 (free allowance) and OD-004 / documentation ODP-0003 (payment provider), crosswalk under TODO-0003; SRS §§5.1–5.2.
- [ ] **TODO-0047 — Add product reports and vendor change history.** Report, review, resolve, notify, and audit; allow correction and retain required history under approved retention. **Progress:** T6 implements `POST /products/{id}/report` (rate-limited, `reports` row, audit entry) and `GET /vendor/products/{id}/history` from `audit_log`. Remaining: moderator review/resolve/notify workflow (Wave K). **Refs:** `FR-CAT-012`, `FR-CAT-015`; `BR-0024–0025`; `US-019`, `US-024`.

### Phase 6 — Discovery, search, storefront browsing, and feeds

**Exit gate:** anonymous users can discover published physical products/stores on phone and desktop with understandable ranking and no unsupported transaction flow.

- [ ] **TODO-0048 — Complete public discovery APIs.** Search products/stores, category/subcategory browse, detail pages, pagination, filtering, empty states, visibility checks, stable errors, and canonical share URLs. **Progress:** public product/store share URLs and back/forward detail routing are implemented; category discovery/filtering exists, category detail exposes active subcategories, and public store search/detail exclude stores with no products in active categories. Store-search loading, no-match, and retryable error states are now explicit and localized; unavailable shared product links remain on the catalogue page with retry and recovery actions. End-to-end verification and remaining discovery scope stay open. **Refs:** `FR-DISC-001–005`, `FR-DISC-008`; `AC-0001–0003`, `AC-0008–0009`; SRS §7.4.
- [ ] **TODO-0049 — Approve pilot search implementation.** Resolve search provider (documentation ODP-0010; SRS §6.2 identifies search as a dependency) before adopting external infrastructure; define field weighting, normalization, accents, synonyms, typo handling, and relevance tests. PostgreSQL full-text/trigram is a proposal, not approval. **Refs:** SRS §§6.2, 7.4, 10.4; `FR-DISC-002–003`; `ODP-0010`.
- [ ] **TODO-0050 — Add meaningful filters and no-result intelligence.** Filter by relevant category attributes, price range, availability, and only permitted location data; measure aggregated no-result queries without retaining excessive query/personal data. **Progress:** price, availability, and schema-declared scalar attribute filters validate type, enum, and bounds server-side; category/day aggregate discovery and no-result counters now store no query/user/session/IP values. Location filtering and end-of-product verification remain. **Refs:** `FR-DISC-003`, `FR-AN-005`; `BR-0021`; SRS §§7.4, 13.
- [ ] **TODO-0051 — Establish fair, explainable ranking.** Relevance, quality, freshness, exposure opportunity, abuse exclusions, and sponsored labels; monitor new-vendor exposure and ranking health. Do not equate popularity with quality. **Refs:** `FR-DISC-006`, `FR-DISC-009–010`; [discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md); `AC-0004–0007`.
- [ ] **TODO-0052 — Build For You and Following feeds in the approved release.** For You signals and chronological followed-store stream; new-user/no-data behavior, pagination, moderation filters, content freshness, and privacy-safe experiments. **Refs:** SRS §2.2; `FR-DISC-*`; `AC-0004–0006`; roadmap REL-0002 (confirm sequencing).
- [ ] **TODO-0053 — Add location discovery only after provider/precision decision.** Use vendor-provided store location at approved precision; do not require buyer location by default; handle missing/ambiguous coordinates and privacy. **Decision gate:** OD-008 / ODP-0006. **Refs:** `FR-DISC-007`; `AC-0007`; SRS §§6.2, 7.4.
- [ ] **TODO-0054 — Ensure product/store pages clearly separate discovery from transaction.** Show seller identity, price/currency, category attributes, variants, availability date/freshness, contact route, reviews/status, and required direct-transaction disclaimer; no cart/checkout buttons. **Refs:** `BR-0010`, `BR-0013–0014`; `FR-DISC-004–005`, `FR-SUP-001`, `FR-SUP-004`.

### Phase 7 — Media, content, and PWA experience

**Exit gate:** authorized media is safely uploaded/served; core web journeys are responsive and installable; offline behavior is explicit.

- [ ] **TODO-0055 — Build secure image upload pipeline.** Signed/time-limited upload, file type/size validation, malware/safe processing, metadata stripping policy, moderation status, deletion, and storage metadata; do not store binaries in PostgreSQL. **Refs:** `FR-MEDIA-004–005`; `NFR-SEC-005`; SRS §§7.6, 10.4; [media-content.md](../03-interfaces/media-content.md).
- [ ] **TODO-0056 — Configure object storage and delivery.** Select provider only with hosting decision; private originals, derived responsive sizes, CDN/cache behavior, access control, lifecycle and deletion. **Refs:** SRS §§6.2, 10.1, 10.4; `NFR-PERF-004`, `NFR-MEDIA-*`.
- [ ] **TODO-0057 — Add rights confirmation and media moderation.** Require uploader rights attestation; report/queue/review/takedown/appeal flows; prohibit unauthorized third-party video downloading and supported-platform scraping. **Refs:** `BR-0017–0018`; `FR-MEDIA-005–008`; SRS §§3.2, 15.5.
- [ ] **TODO-0058 — Add video processing only to approved release.** Validate duration/size/codec, queue asynchronous transcoding, thumbnails/captions, progress/errors/retry, accessible playback, storage lifecycle, and cost controls. Keep core browse APIs non-blocking. **Refs:** `FR-MEDIA-001–004`; `NFR-PERF-004`; SRS §§7.6, 16.5; `AC-0033–0035`.
- [ ] **TODO-0059 — Complete dual-mode responsive UX.** Mobile-first social discovery; structured desktop catalogue; consistent shared identity/data/rules; accessible navigation, loading, empty, error, moderation and offline states. **Refs:** `DEC-0010`; `FR-PWA-001`, `FR-PWA-005`; `NFR-COMP-*`, `NFR-ACC-*`; [ux-ui.md](../03-interfaces/ux-ui.md).
- [ ] **TODO-0060 — Make the PWA installable.** Manifest, secure context, icons, service worker, installation criteria, supported-browser matrix and update strategy. **Refs:** `DEC-0010`; `FR-PWA-002`; `NFR-PWA-001`, `NFR-COMP-001`; [responsive-pwa.md](../03-interfaces/responsive-pwa.md).
- [ ] **TODO-0061 — Implement honest offline behavior.** Cache only selected static shell/public data according to privacy policy; surface stale timestamps and connectivity; queue only safe drafts if approved; never claim network-dependent publishing, review, messaging, or account changes succeeded offline. **Refs:** `FR-PWA-003–004`; SRS §§7.14, 14; [responsive-pwa.md](../03-interfaces/responsive-pwa.md).
- [ ] **TODO-0062 — Meet accessibility and localization requirements.** Keyboard operation, semantic controls, focus handling, contrast, screen-reader labels, alt text, video captions/transcripts, localization-ready text/date/number/currency. **Progress:** core discovery controls use labelled native inputs/buttons; dialogs trap/restore focus; sort choices now use a labelled group with pressed state. Contrast/WCAG review, full keyboard and screen-reader audits, media captions, and localization review remain. Test against approved WCAG target; current docs differ on WCAG version/status, so reconcile before asserting compliance. **Refs:** `FR-PWA-005–006`; `NFR-ACC-*`, `NFR-I18N-*`; SRS §14; `NFR-0031–0035` mapping to confirm.

### Phase 8 — Social interactions, reviews, and trust

**Exit gate:** authenticated engagement is unique, reversible where applicable, abuse-resistant, moderated, and not falsely represented as verified purchase.

- [ ] **TODO-0063 — Implement follow/unfollow, like/unlike, and private saves.** Enforce one active relation per user/target, idempotent toggles, ownership/privacy, rate limits, counts, and delete/deactivation behavior. **Refs:** `BR-0002`, `NFR-0060`; `FR-SOC-001–002`, `FR-SOC-004`; `AC-0025–0028`.
- [ ] **TODO-0064 — Implement comments and notifications when release-approved.** Target eligibility, moderation state, edit/delete/report, notification preference/deduplication and anti-spam. **Refs:** `FR-SOC-003`, `FR-SOC-011`; `FR-NOT-*`; roadmap REL-0002.
- [ ] **TODO-0065 — Approve review eligibility and conflict-of-interest rules.** Decide interaction evidence, vendor-owned reviews, edit limits, one active review, verified purchase criteria, rating visibility threshold and appeals. **Decision gate:** Product Owner / Legal; no verified-purchase badge without evidence. **Refs:** OD-006, OD-018; `BR-0023`; SRS §§5.4, 7.5, 15.3; [social-engagement-and-reviews.md](../04-capabilities/social-engagement-and-reviews.md).
- [ ] **TODO-0066 — Implement separate product and store reviews.** Rating validation, target type, moderation, abuse signals, aggregates, report, edits/removal, response policy and test coverage. **Refs:** `FR-SOC-005–010`; `US-007`, `AC-0029–0031`.
- [ ] **TODO-0067 — Implement trust status boundaries.** Distinguish Verified Business from Certified Vendor; publish evidence/review/expiry/appeal rules only after approval; state clearly that either badge alone does not guarantee product quality or fulfilment. **Refs:** `DEC-0007`; `FR-EDU-006`, `FR-ADM-004`; OD-005; SRS §15.3.

### Phase 9 — Vendor contact, WhatsApp, and outcome reporting

**Exit gate:** a configured contact action works, click metrics are not confused with inquiry or sale, and optional API data is consented/authorized.

- [ ] **TODO-0068 — Implement vendor contact configuration.** Store validated vendor-controlled WhatsApp and other allowed contact links; display them on public store/product pages; protect private contact settings. **Refs:** `FR-WA-001`; `FR-STORE-009`; `BR-0010`; SRS §§3.1, 7.7.
- [ ] **TODO-0069 — Build click-to-chat without claiming conversation access.** Create safe wa.me/deep-link behavior and optional product context; open destination externally; record a click as a click only, with deduplication and consent/privacy controls. **Refs:** `DEC-0005`; `BR-0011`; `FR-WA-002`, `FR-WA-004`, `FR-WA-006`; `AC-0036–0037`.
- [ ] **TODO-0070 — Add manual inquiry and outcome records.** Permit vendor to record a known inquiry and its controlled status/outcome; retain history and source; distinguish new, discussion, confirmed sale, not sold, unknown. Never create a confirmed sale from a click or model inference. **Refs:** `BR-0012`; `FR-WA-003–004`, `FR-WA-007`; `US-014`, `AC-0038`.
- [ ] **TODO-0071 — Define privacy-conscious analytics for contact events.** Minimize actor/session data, separate click from inquiry, aggregate for reporting, apply retention; do not ingest message bodies into general analytics. **Refs:** `FR-WA-009`; SRS §§13.3, 15.2; `NFR-PRIV-*`.
- [ ] **TODO-0072 — Add authorized WhatsApp Business integration only after approval.** Vendor opt-in, provider account approval, purpose/permissions, webhook signature/replay validation, minimization, disconnect/revocation, retention, failure/retry, and vendor review of classifications. **Decision gate:** OD-011 / SRS OD-011. **Refs:** `DEC-0005`; `FR-WA-005`, `FR-WA-008`; SRS §§6.2, 7.7, 12.3.

### Phase 10 — Events, analytics, notifications, and platform intelligence

**Exit gate:** versioned events drive documented metrics; vendors see only their own permitted metrics; administrators see appropriately aggregated data.

- [ ] **TODO-0073 — Define canonical event envelope and registry.** Event ID/version/time, actor or anonymous session, target, source surface, constrained properties, producer/consumer, privacy class, retention, retry/idempotency. **Refs:** SRS §13; [events.md](../03-interfaces/events.md); `EVT-*`.
- [ ] **TODO-0074 — Instrument approved core journeys.** Public view/search/no-result, follow/like/save/review, vendor onboarding/product publication/availability, contact click, vendor-confirmed outcome, moderation, media and operational events; do not log query/message contents beyond approved purpose. **Progress:** anonymous daily catalogue request/no-result counts by canonical category are being captured; all other journeys remain. **Refs:** SRS §13.2; `FR-AN-001`, `FR-AN-009`; `EVT-*`.
- [ ] **TODO-0075 — Build vendor analytics with strict tenant scope.** Product/store views, engagement, followers, shares/contact clicks and manually confirmed outcomes; metric dictionary and access checks; no customer personal browsing histories or other vendors' raw data. **Refs:** `FR-AN-002–003`, `FR-AN-007`; `US-013–014`; SRS §§7.13, 13.3.
- [ ] **TODO-0076 — Build administrator aggregated intelligence.** Adoption, engagement, content quality, searches/no-result, complaints, operational health, and aggregation thresholds; auditable access; advisory AI summaries only after AI governance is implemented. **Refs:** `FR-AN-004–006`; `US-020`; SRS §§2.4, 7.13, 13.
- [ ] **TODO-0077 — Implement in-app notification preferences and delivery.** Event-driven notices, read state, channel/category preferences, security-message exception, dedupe, retry, failure visibility; external email/push provider is selected only after approval. **Refs:** `FR-NOT-001–004`; SRS §7.11; integration documentation.
- [ ] **TODO-0078 — Define metric names and retention jobs.** Views, click, inquiry, sale, active vendor, retention cohort, source/attribution and aggregation; anonymize/pseudonymize according to TODO-0009 policy. **Progress:** daily discovery-request and no-result counts use category-only buckets, archive after a configurable two-year default, and purge after a configurable seven-year default under DEC-0018. Remaining event definitions/jobs stay open. **Refs:** `FR-AN-003`, `FR-AN-008`; SRS §§2.4, 13.3; `DEC-0011`, `DEC-0018`.

### Phase 11 — Administration, moderation, support, and platform policy

**Exit gate:** authorized staff can review reports, apply proportionate actions and appeals with a traceable audit; user-facing policies match actual behavior.

- [ ] **TODO-0079 — Build protected admin portal and role separation.** User/vendor/category/configuration views; least privilege; safe search; no direct unrestricted access to secrets or unrelated private analytics. **Refs:** `FR-ADM-001–002`, `FR-ADM-008`; `NFR-SEC-003–004`.
- [ ] **TODO-0080 — Build moderation queue and case lifecycle.** Reports for stores/products/comments/reviews/media, reason/evidence, assignment, status, resolution, escalation, no-action, edit request, hide/remove/warn/suspend, notification, appeal, immutable action history. **Refs:** `FR-ADM-003`, `FR-ADM-005`, `FR-ADM-009`; `BR-0024–0025`; `US-019`, `US-024`.
- [ ] **TODO-0081 — Add policy/configuration management.** Categories, content policy, feature flags, entitlements, listing limits and settings with validation, approval/permissions, effective time and audit. Do not use flags to bypass approved policy. **Refs:** `FR-ADM-008`; `NFR-MAINT-001`; `DEC-0006`.
- [ ] **TODO-0082 — Add support requests.** Ticket category, priority, state, owner, private communication history, response-time expectations after approval, and access controls. **Refs:** `FR-ADM-006`; `FR-SUP-003`; SRS §§7.12, 7.15.
- [ ] **TODO-0083 — Publish and version legal/product policies.** Terms, privacy, content/rights rules, prohibited goods, reporting/appeals, moderation scope, direct-transaction disclaimer, verified/certified definitions, support limits and change notification. **Decision gate:** qualified legal review. **Refs:** `FR-SUP-001–004`; SRS §§3.2, 15.2–15.4.
- [ ] **TODO-0084 — Define incident and abuse escalation.** Account compromise, fraud report, illegal/prohibited listing, privacy incident, unsafe AI/media content, provider breach, and staff access; severity, owner, response, communication, evidence retention and post-incident review. **Refs:** SRS §§15–17; security/operations docs to create.

### Phase 12 — Pilot readiness, end-to-end verification, and release

**Exit gate:** all approved pilot acceptance gates pass in a production-like environment; open risks and decisions are explicitly accepted by the Product Owner.

- [ ] **TODO-0085 — Convert canonical acceptance criteria into test cases.** Link each test to stable FR/NFR/BR/CON/AC/US and source section; include positive, negative, authorization, boundary, failure, retry, accessibility and privacy cases. **Refs:** [acceptance-criteria.md](../01-product/acceptance-criteria.md); SRS §17.1; [testing documentation to create](../README.md).
- [ ] **TODO-0086 — Add unit/integration/API/E2E/security/performance/PWA tests.** Cover rules, migrations/constraints, object storage, webhooks/billing callbacks when introduced, end-to-end user/vendor/moderation journey, mobile/desktop, supported browsers and the approved workload. **Refs:** SRS §17.1; `NFR-*`; `AC-*`.
- [ ] **TODO-0087 — Validate SRS pilot acceptance gates.** One account can become vendor; approved main/sub-store scope works; physical products and category attributes publish; anonymous discovery/search works; persistent social actions authenticate; click/inquiry/sale are distinct; moderation works; supported phone/desktop PWA works; backup/monitoring/support are operational; feedback is captured. **Refs:** SRS §17.2; `US-*`; product scope/roadmap exit criteria.
- [ ] **TODO-0088 — Complete data migration and seed rehearsal.** Rehearse clean environment, representative catalogue import, duplicate/invalid records, media references, rollback, and reconciliation counts. Never seed real vendor data into public demo fixtures.
- [ ] **TODO-0089 — Run performance, accessibility, privacy, and security reviews.** Measure approved NFR targets under approved load; test WCAG target, API authz, upload handling, dependency risk, secrets, privacy flows, backup restore, and retention. Record exceptions with owner and due date. **Refs:** SRS §§14–17; NFR and SEC families.
- [ ] **TODO-0090 — Prepare production environment and deployment procedure.** Select host/domain/TLS/DNS, configuration, backups, monitoring, alarms, deployment/rollback, database migration, access, support roster, and provider outage contingencies. **Decision gate:** SRS OD-012 / documentation ODP-0004 (hosting), plus TODO-0010. **Refs:** SRS §§6.2, 16.3; deployment docs to create.
- [ ] **TODO-0091 — Rehearse backup restoration and incident response.** Demonstrate recoverability against approved RPO/RTO; verify media/object storage and database consistency; test restore access and document results before live vendor data. **Refs:** SRS §§14, 17; open backup NFRs; operations docs to create.
- [ ] **TODO-0092 — Run a controlled vendor pilot.** Onboard an approved cohort, collect informed feedback, monitor data freshness and support load, review vendor/customer journeys, track metrics separately from anecdotal outcomes, and apply change control. **Decision gate:** TODO-0006. **Refs:** SRS §§2.5, 18–19; `DEC-0006`; `US-022`.
- [ ] **TODO-0093 — Approve go/no-go and publish release notes.** Product Owner confirms scope, open-decision risk acceptance, support readiness, policy accuracy, acceptance evidence, rollback and communication. **Evidence:** signed release checklist and versioned notes.

### Phase 13 — Post-pilot capability releases (full vision, not implied MVP)

Start only when pilot evidence, budget, governance, staffing, user need, and relevant decisions support the work. Mark each feature Deferred until explicitly scheduled; do not delete it from the full-system specification.

- [ ] **TODO-0094 — Release deeper discovery and social features.** For You/Following ranking, comments, expanded reviews, location discovery, trending, moderation improvements, and offline enhancements. **Refs:** SRS §18; roadmap REL-0002; `FR-DISC-*`, `FR-SOC-*`; ODP-0006 for location.
- [ ] **TODO-0095 — Release vendor education and training certificates.** Courses, lessons, assessments, progress, completion criteria, certificate ID/verification, renewals and expiry; keep status separate from Verified Business. **Refs:** `DEC-0007`; `FR-EDU-001–005`; roadmap REL-0003.
- [ ] **TODO-0096 — Release business verification.** Approve evidence types, reviewers, status, expiry/re-verification, appeal, public badge meaning, retention and legal review; do not imply fulfilment/quality guarantees. **Decision gate:** OD-005. **Refs:** `FR-EDU-006–007`, `FR-ADM-004`; roadmap REL-0003.
- [ ] **TODO-0097 — Release monetization only after value validation.** Configurable tiers/limits, subscription lifecycle, billing provider, invoices/refunds/chargebacks/reconciliation, premium analytics, featured placement disclosure and customer support. **Decision gates:** SRS OD-003 (listing allowance), OD-004 (billing frequency/provider), and documentation ODP-0003 (payment gateway); reconcile by subject under TODO-0003. **Refs:** `DEC-0006`; `FR-BILL-001–008`; roadmap REL-0005.
- [ ] **TODO-0098 — Release authorized WhatsApp intelligence only with opt-in.** Provider approval, privacy impact assessment, data minimization, retention, disconnection, audit, classification confidence and human/vendor confirmation. **Refs:** `DEC-0005`; `FR-WA-005`, `FR-WA-008–009`; SRS OD-011.
- [ ] **TODO-0099 — Release governed AI marketing studio.** Approved provider, cost/credit policy, rights and likeness checks, generation job queue, failure/refund, safety/moderation, disclosure, preview/edit/approval and export controls; AI analysis remains advisory. **Decision gate:** OD-010 / ODP-0009. **Refs:** `DEC-0012`; `FR-AI-001–010`; roadmap REL-0004.
- [ ] **TODO-0100 — Release advertising and creator campaigns.** Campaign eligibility, contracts, rights/compensation, sponsored labeling, budgets/dates, content review, metrics, disputes and billing boundary. **Decision gate:** SRS OD-016. **Refs:** [advertising-and-creator-campaigns.md](../04-capabilities/advertising-and-creator-campaigns.md); `FR-BILL-007`; roadmap REL-0005.
- [ ] **TODO-0101 — Scale only from measured evidence.** Revisit search engine, event pipeline, media workers, cache, service extraction, capacity, multi-region, and Kubernetes only when operating load/team/availability justify. Keep service-owned data and APIs/events if extraction is approved. **Refs:** `DEC-0008`; SRS §§10.4, 16.3–16.5; OD-013–014.
- [ ] **TODO-0102 — Expand market/localization deliberately.** Confirm language/currency/tax/privacy requirements, legal market review, moderation coverage, support, geography precision and local payment providers before launch outside initial market. **Decision gates:** OD-001, OD-002, OD-020. **Refs:** SRS §§6.1, 15, 20; `NFR-I18N-*`.

### Phase 14 — Ongoing operations and continuous improvement

- [ ] **TODO-0103 — Operate monitoring, alerting, and service review.** Review availability, latency, errors, queues, storage, media delivery, security events, support and user-impacting incidents; define on-call ownership based on approved capacity. **Refs:** SRS §§14, 16–17; `NFR-OBS-*`, `OPS-*`.
- [ ] **TODO-0104 — Maintain backup, recovery, and retention schedules.** Automated encrypted backups, access control, restore tests, media lifecycle, personal-data deletion/anonymization, audit retention, and documented evidence. **Decision gate:** TODO-0009/TODO-0010. **Refs:** SRS §§10.2, 14–15; ODP-0008; `NFR-0045–0048` mapping.
- [ ] **TODO-0105 — Review security and permissions periodically.** Dependency upgrades, secret rotation, MFA, least privilege, access review, penetration/abuse testing, incident drills, and remediation tracking. **Refs:** SRS §15; NFR/SEC families; [security documentation to create](../README.md).
- [ ] **TODO-0106 — Review product health and vendor value.** Monitor activation, retention, catalogue completeness/freshness, no-result demand, contact actions, confirmed outcomes, complaint rates, moderation fairness and support. Avoid unsupported claims of sales or vendor success. **Refs:** SRS §§2.4, 13, 19; [success-metrics.md](../01-product/success-metrics.md).
- [ ] **TODO-0107 — Reconcile documentation at every material release.** Update SRS-linked canonical docs, traceability, open decisions, index, API/events/schema, operational runbooks, release notes and this plan. Record superseded decisions with replacement links. **Refs:** `AGENTS.md`; `master.prompt.md` Part 7; [documentation-standards.md](../00-governance/documentation-standards.md).

## 5. End-to-end traceability map

The rows below are an implementation navigation aid, not a claim that all source IDs have been reconciled. Exact source-to-canonical ID mappings must be verified by TODO-0002 before backlog tickets depend on an equivalence.

| Workstream | Authoritative source areas | Canonical documentation destinations |
|---|---|---|
| Product scope, actors, rules, release gates | SRS §§2–6, 18–20; `DEC-0001–0015`; `BR-*`, `CON-*` | [platform-overview](../01-product/platform-overview.md), [product-scope](../01-product/product-scope.md), [stakeholders/permissions](../01-product/stakeholders-roles-permissions.md), [business-rules](../01-product/business-rules.md), [constraints](../01-product/constraints.md), [roadmap](../01-product/roadmap-and-releases.md), [open decisions](../07-decisions/open-decisions.md) |
| Identity, vendor, store, catalog | SRS §§4, 7.1–7.3, 10–11; `FR-IAM-*`, `FR-STORE-*`, `FR-CAT-*`; `US-*`, `AC-*` | [requirements](../01-product/requirements.md), [vendor/store capability](../04-capabilities/vendor-onboarding-verification.md), [catalog capability](../04-capabilities/product-catalogue-and-storefronts.md), [data model](../02-domain-design/data-model.md), [schema](../02-domain-design/database-schema.md), [integrity](../02-domain-design/data-integrity.md) |
| Discovery, responsive UI, PWA | SRS §§2–3, 7.4, 7.14, 14, 18; `FR-DISC-*`, `FR-PWA-*`; `NFR-PERF-*`, `NFR-COMP-*`, `NFR-ACC-*` | [discovery ranking](../04-capabilities/discovery-feed-ranking.md), [UX/UI](../03-interfaces/ux-ui.md), [responsive PWA](../03-interfaces/responsive-pwa.md), [acceptance criteria](../01-product/acceptance-criteria.md) |
| Social, reviews, contact, media | SRS §§5, 7.5–7.7, 13, 15; `FR-SOC-*`, `FR-MEDIA-*`, `FR-WA-*`; `BR-*` | [social/reviews](../04-capabilities/social-engagement-and-reviews.md), [media](../03-interfaces/media-content.md), [WhatsApp](../04-capabilities/whatsapp-integration.md), [workflows](../02-domain-design/workflows.md), [state machines](../02-domain-design/state-machines.md) |
| Analytics, notifications, admin, moderation | SRS §§7.11–7.13, 15, 17; `FR-NOT-*`, `FR-ADM-*`, `FR-AN-*`, `EVT-*`, `SEC-*`, `OPS-*` | [events](../03-interfaces/events.md), [analytics](../04-capabilities/analytics-intelligence.md), [API](../03-interfaces/api.md), [permissions](../02-domain-design/permissions-model.md), [audit/security/operations docs to create] |
| Education, verification, AI, billing, promotion | SRS §§7.8–7.10, 15, 18–20; `FR-AI-*`, `FR-EDU-*`, `FR-BILL-*`; DEC/ODP | [AI](../04-capabilities/ai-capabilities.md), [education](../04-capabilities/education-certification.md), [monetization](../04-capabilities/subscriptions-monetization.md), [advertising/creator](../04-capabilities/advertising-and-creator-campaigns.md), [integrations](../03-interfaces/integrations.md) |
| Quality, test, deploy, recover, operate | SRS §§14–17; `NFR-*`, `SEC-*`, `OPS-*`, `DB-*` | [NFRs](../01-product/non-functional-requirements.md), [constraints](../01-product/constraints.md), [testing/security/operations docs to create], [traceability](../00-governance/traceability.md) |

## 6. Definition of done — applies to every task

A TODO is complete only when all applicable checks below pass:

- [ ] It traces to an approved requirement, source section, user story, business rule, constraint, or an explicitly approved decision; no unsupported behavior was added.
- [ ] The correct canonical documentation, API contract, data model/schema, workflow/state machine, permissions and event documentation were updated.
- [ ] Positive, negative, validation, authorization, boundary, retry/failure, privacy, accessibility and regression tests exist at the appropriate level and pass.
- [ ] Data ownership, tenant isolation, deletion/retention, audit, logging redaction and operational effects are addressed.
- [ ] UI/API status communicates what is confirmed, proposed, deferred, unavailable, demo-only, or failed; no mock data is presented as verified fact.
- [ ] The feature works on approved mobile/desktop/browser targets, degrades safely, and does not add checkout/service capabilities outside scope.
- [ ] The build, CI checks, migration checks, security checks, and relevant acceptance criteria pass; remaining risks have named owners.
- [ ] Release notes, configuration, monitoring, runbooks, rollback, and support guidance are updated where relevant.

## 7. README coverage cross-check

### 7.1 Files checked

The repository has exactly two README-like files: root [`README.md`](../../README.md), which documents the application workspaces and developer commands, and [`docs/README.md`](../README.md), which indexes the specification. There are no nested README files under `docs/`. The documentation index's source links to the SRS, `master.prompt.md`, `AGENTS.md`, and `doc_structure.md` are also included below.

### 7.2 Every destination in `docs/README.md` mapped to the TODO

This table checks every indexed document/directory, including destinations that are currently absent. A mapping means the delivery plan contains work to cover or create that subject; it does **not** mean the document or capability is already complete.

| README index destination(s) | Current repository state | TODO coverage |
|---|---|---|
| `00-governance/documentation-standards.md`; `glossary.md`; `traceability.md`; `decision-log.md` | Present | TODO-0001–0005; TODO-0107 |
| `01-product/platform-overview.md`; `product-scope.md`; `stakeholders-roles-permissions.md` | Present | TODO-0005–0010; TODO-0028–0040; TODO-0083 |
| `01-product/requirements.md`; `non-functional-requirements.md`; `user-stories.md`; `acceptance-criteria.md` | Present | TODO-0002; TODO-0015; workstream-specific phases; TODO-0085–0093 |
| `01-product/business-rules.md`; `constraints.md`; `success-metrics.md`; `roadmap-and-releases.md` | Present | TODO-0005–0010; TODO-0024–0084; TODO-0092–0107 |
| `02-domain-design/architecture.md` | Present | TODO-0014, TODO-0017, TODO-0101 |
| `02-domain-design/workflows.md`; `state-machines.md` | Present | TODO-0035, TODO-0044, TODO-0066, TODO-0070, TODO-0080 |
| `02-domain-design/data-model.md`; `database-schema.md`; `data-integrity.md` | Present | TODO-0021–0027; TODO-0036–0037; TODO-0041–0045 |
| `02-domain-design/permissions-model.md` | Present | TODO-0031–0034; TODO-0079–0080 |
| `03-interfaces/ux-ui.md`; `responsive-pwa.md` | Present | TODO-0048–0054; TODO-0059–0062 |
| `03-interfaces/media-content.md` | Present | TODO-0055–0058 |
| `03-interfaces/api.md` | Present | TODO-0018; TODO-0048–0054; TODO-0068–0072 |
| `03-interfaces/events.md` | Present | TODO-0073–0078 |
| `03-interfaces/integrations.md` | Present | TODO-0072, TODO-0077, TODO-0097–0100 |
| `04-capabilities/discovery-feed-ranking.md` | Present | TODO-0048–0053; TODO-0094 |
| `04-capabilities/product-catalogue-and-storefronts.md` | Present | TODO-0041–0047; TODO-0055–0056 |
| `04-capabilities/social-engagement-and-reviews.md` | Present | TODO-0063–0067; TODO-0094 |
| `04-capabilities/vendor-onboarding-verification.md` | Present | TODO-0035–0040; TODO-0067; TODO-0096 |
| `04-capabilities/subscriptions-monetization.md` | Present | TODO-0046; TODO-0097 |
| `04-capabilities/ai-capabilities.md` | Present | TODO-0099 |
| `04-capabilities/education-certification.md` | Present | TODO-0067; TODO-0095–0096 |
| `04-capabilities/analytics-intelligence.md` | Present | TODO-0073–0078; TODO-0106 |
| `04-capabilities/whatsapp-integration.md` | Present | TODO-0068–0072; TODO-0098 |
| `04-capabilities/advertising-and-creator-campaigns.md` | Present | TODO-0100 |
| `05-security-quality/security-privacy.md`; `legal-compliance.md`; `moderation-trust-safety.md`; `validation-and-errors.md`; `testing.md`; `audit-and-observability.md` | **All six targets present; several remain draft/planned** | TODO-0011; TODO-0108–0113; implementation coverage TODO-0013, TODO-0018–0020, TODO-0026, TODO-0032–0034, TODO-0057, TODO-0065–0067, TODO-0071, TODO-0079–0091, TODO-0103–0105 |
| `06-operations/configuration.md`; `migrations.md`; `deployment-ci-cd.md`; `backup-recovery.md`; `runbook.md` | **All five targets present; production recovery/hosting remain open** | TODO-0011; TODO-0114–0118; implementation coverage TODO-0013–0016, TODO-0019, TODO-0022, TODO-0084, TODO-0090–0091, TODO-0103–0105 |
| `07-decisions/open-decisions.md` | Present | TODO-0003–0010 and the decision gates throughout Phases 4–14 |
| `07-decisions/architecture-decision-records/` | **Present; index and three ADR mirrors link to the canonical decision log** | TODO-0011; TODO-0119 |
| `08-delivery/implementation-todo.md` | This document | TODO-0107 (keep backlog synchronized) |
| Source link `../Local_Goods_Platform_SRS_v0.1.docx` | Present at repository root | TODO-0001–0010; all requirement-cited workstreams |
| Source link `../master.prompt.md` | Present at repository root | TODO-0001–0005; TODO-0017; TODO-0107 |
| Source link `../AGENTS.md` | Present at repository root | TODO-0002–0005; TODO-0107 |
| Source link `../doc_structure.md` | Present at repository root | TODO-0001, TODO-0011 |

### 7.3 Explicit documentation-file TODOs for missing README targets

These tasks expand TODO-0011 so every missing item in the index has a named owner task. Create each document from authoritative sources, mark proposals/open items clearly, add internal links, and update traceability. Do not copy recommendations into the confirmed-decision category.

- [ ] **TODO-0108 — Create `docs/05-security-quality/security-privacy.md`.** Consolidate authentication/authorization controls, threat boundaries, personal-data inventory, privacy rights, analytics minimization, data access, retention dependencies, and security review criteria. **Refs:** SRS §§13–15; `NFR-SEC-*`, `NFR-PRIV-*`, `SEC-*`; TODO-0009, TODO-0028–0034, TODO-0071, TODO-0078, TODO-0089.
- [ ] **TODO-0109 — Create `docs/05-security-quality/legal-compliance.md`.** Record legal-review questions and approved policies for launch market(s), terms, privacy notices, user-generated content, vendor/business verification, consumer boundary/disclaimers, intellectual property, retention, complaints, and appeal. Do not provide unsupported legal conclusions. **Refs:** SRS §§3, 6, 15; `CON-*`; TODO-0009, TODO-0065, TODO-0067, TODO-0083.
- [ ] **TODO-0110 — Create `docs/05-security-quality/moderation-trust-safety.md`.** Define report categories, queues, evidence, actions, proportional enforcement, notifications, appeals, repeat-abuse handling, verification meaning, review integrity, and safety metrics; keep verified business distinct from training. **Refs:** SRS §§5.4, 7.5, 7.12, 15.3; `BR-*`, `FR-ADM-*`, `FR-SOC-*`; TODO-0057, TODO-0065–0067, TODO-0080.
- [ ] **TODO-0111 — Create `docs/05-security-quality/validation-and-errors.md`.** Publish canonical API error codes/shapes, input validation rules, safe user-facing messages, retry/idempotency behavior, correlation IDs, and mappings to field/category/state constraints. **Progress:** current gateway contract is documented in `docs/03-interfaces/api.md`; malformed JSON/oversized body/unsupported encoding now map to stable safe codes and localized catalogue error messages. Canonical standalone document and domain-specific validation maps remain. **Refs:** SRS §§7, 12, 15; TODO-0018, TODO-0025, TODO-0034, TODO-0041–0045.
- [ ] **TODO-0112 — Create `docs/05-security-quality/testing.md`.** Define unit/integration/API/E2E/security/performance/accessibility/PWA/UAT strategy, traceability requirements, pilot gates, test data safety, and definition of done. **Refs:** SRS §17; TODO-0085–0093.
- [ ] **TODO-0113 — Create `docs/05-security-quality/audit-and-observability.md`.** Define audit event coverage, actor/action/target/time fields, immutable/append-only expectations, request correlation, metrics/log redaction, dashboards, alert ownership, and retention dependencies. **Refs:** SRS §§13, 15–17; `NFR-OBS-*`, `SEC-*`, `OPS-*`; TODO-0019, TODO-0026, TODO-0073–0078, TODO-0084, TODO-0103–0105.
- [ ] **TODO-0114 — Create `docs/06-operations/configuration.md`.** Specify environment configuration, secret management, feature flags, catalog settings, plan/entitlement parameters, safe change approval, defaults, and configuration audit; keep unresolved commercial values configurable. **Refs:** `DEC-0006`; SRS §§6, 10.4, 16; TODO-0013, TODO-0046, TODO-0081.
- [ ] **TODO-0115 — Create `docs/06-operations/migrations.md`.** Document PostgreSQL migration format, review, ordering, expand/contract compatibility, backups, rollback/forward recovery, seeding, verification, and release coordination. **Refs:** `DEC-0009`; SRS §§10–11, 16–17; TODO-0021–0026, TODO-0088, TODO-0090–0091.
- [ ] **TODO-0116 — Create `docs/06-operations/deployment-ci-cd.md`.** Specify local/test/staging/production environments, Docker builds, secret injection, pipeline gates, database migration sequencing, promotion, health checks, rollback, release approval, and provider-dependent decisions. **Refs:** SRS §§6.2, 16–17; `NFR-PORT-*`, `NFR-MAINT-*`; TODO-0013–0020, TODO-0090.
- [ ] **TODO-0117 — Create `docs/06-operations/backup-recovery.md`.** Define approved backup frequency/retention/encryption/access, restore testing, object-media recovery, RPO/RTO after approval, recovery communications, and evidence records. Do not turn proposed SRS targets into an SLA. **Refs:** SRS §§14, 16–17; OD-014–015; ODP-0008; TODO-0009–0010, TODO-0026, TODO-0091, TODO-0104.
- [ ] **TODO-0118 — Create `docs/06-operations/runbook.md`.** Provide actionable startup/health triage, deploy/rollback, database/migration recovery, storage/media failures, provider outages, abuse/security/privacy incidents, escalation, and support handoff. **Refs:** SRS §§16–17, 19; TODO-0084, TODO-0090–0091, TODO-0103–0105.
- [ ] **TODO-0119 — Resolve the ADR directory/index entry.** Check for approved architecture decisions stored elsewhere. If ADRs exist, create the indexed directory and add stable ADR files with status/history and links to DEC records; if not, either author ADRs for existing approved decisions without inventing new ones or remove/fix the stale directory link. **Evidence:** the index points to real ADR material and does not duplicate/conflict with the decision log. **Refs:** `DEC-0008–0015`; [decision-log.md](../00-governance/decision-log.md); TODO-0003, TODO-0011.

### 7.4 Root README instructions and application-boundary coverage

| Root README content | TODO coverage / check |
|---|---|
| Vite + React `frontend/`, Express `backend/`, `/api/v1` proxy, docs and SRS locations | TODO-0012, TODO-0017–0018; keep structure accurate in TODO-0120 |
| `npm install` and `npm run dev` local start | TODO-0012, TODO-0014; verify on a clean environment |
| `npm run build`, `npm test`, `npm run lint`, `npm run typecheck`, `npm run start:api` | TODO-0012, TODO-0015, TODO-0020, TODO-0085–0086; keep commands tested |
| Initial API health endpoints and local PostgreSQL only; no catalogue data or user state | Current implementation checkpoint §3; TODO-0019, TODO-0021 onward |
| Explicit exclusion of checkout, product payment, platform-managed order/delivery, and services | Guardrails §2; TODO-0043, TODO-0054, TODO-0068–0072, TODO-0097 |
| XAF sample prices are illustrative and do not approve currency or pricing policy | TODO-0008 |

- [ ] **TODO-0120 — Keep the root README accurate.** After a structural, command, API, persistence, authentication, or release change, verify the quick-start/build/test/API commands, ports/proxy description, current implementation boundary, demo-data warning, and SRS link. **Evidence:** commands pass from a clean checkout and the README does not describe unbuilt features as delivered. **Refs:** root [README.md](../../README.md); TODO-0012, TODO-0015, TODO-0107.

### 7.5 Cross-check result and acceptance for this audit

- [ ] Re-enumerate README-like files and validate every root/docs README destination on the current checkout.
- [ ] Re-map every destination and source-document link in `docs/README.md` to a stable TODO and canonical owner.
- [ ] Reconcile the historical list of 12 missing index targets with the files currently present; keep all related review/traceability tasks open until verified.
- [ ] Re-map direct developer instructions in the current root README to testable maintenance tasks.

## 8. Source references

- [SRS v0.1](../../Local_Goods_Platform_SRS_v0.1.docx) — full-system requirements and engineering baseline; stakeholder approval is pending.
- [Documentation index](../README.md) — current documentation locations.
- [AGENTS.md](../../AGENTS.md) — traceability, decision status, and authority rules.
- `master.prompt.md` — referenced source missing from this checkout; its contents are unresolved under TODO-0001/TODO-0011.
- [Roadmap & releases](../01-product/roadmap-and-releases.md) — proposed sequencing; reconcile its release conflicts before fixing pilot scope.
- [Open decisions](../07-decisions/open-decisions.md) and [decision log](../00-governance/decision-log.md) — unresolved and approved decisions respectively.

---

## 9. Frontend-visible ten-task batch

These are historical backlog targets originating from a different prototype snapshot, not evidence that the features exist on the current branch. The current frontend has no product catalogue UI or data, so the acceptance steps below are unavailable until their implementation and requirement trace are re-established. They do **not** close broader production parent TODOs.

| TODO | Parent workstream | Frontend acceptance test (user runs in preview) |
|---|---|---|
| TODO-0121 | TODO-0048; `FR-DISC-002`, `AC-0002` | Search for a known sample product/store, confirm relevant results/loading state, then clear the query and confirm all eligible sample results return. |
| TODO-0122 | TODO-0048; `FR-DISC-001`, `FR-DISC-003`, `AC-0003` | Select each API-provided category and confirm only matching products appear; choose All goods and confirm reset. |
| TODO-0123 | TODO-0050; `FR-DISC-003` | Set a minimum and maximum price and apply; confirm every visible price is in range. Test invalid range and reset. |
| TODO-0124 | TODO-0051; `FR-DISC-006`, `FR-DISC-010` | Choose each sort option and confirm order changes correctly; verify the sort menu can be used with keyboard. |
| TODO-0125 | TODO-0048/TODO-0050; `FR-DISC-008` | Search/filter to zero results, then use the reset action; confirm query, category, and price filters clear and results return. |
| TODO-0126 | TODO-0054/TODO-0062; `FR-DISC-004`, `FR-SUP-004`, `NFR-ACC-001` | Open a product detail, verify product/store/price/contact-boundary details, press Escape to close, and use keyboard focus/Tab through modal controls. Confirm there is no checkout/payment/delivery action. |
| TODO-0127 | TODO-0063; `FR-SOC-004`, `AC-0028` | Save a product, open Saved, confirm it appears, remove it, and confirm the Saved view updates. Confirm UI labels it preview-only/not account-persistent. |
| TODO-0128 | TODO-0063; `FR-SOC-002`, `AC-0026` | Like and unlike a product; confirm button text/pressed state changes and changes back. Confirm it is clearly a local preview interaction, not an authenticated account action. |
| TODO-0129 | TODO-0059/TODO-0060; `FR-PWA-001–002`, `NFR-PWA-001` | At phone/tablet/desktop widths, confirm the layout and navigation remain usable; in a supported browser verify the PWA manifest/install affordance is available. |
| TODO-0130 | TODO-0061; `FR-PWA-003–004` | Load the app online, reload once so the service worker controls it, switch browser offline and reload; confirm shell renders, offline state is clear, and catalogue/network actions do not claim success. Restore network and retry. |

- [ ] **TODO-0121 — Wire debounced search to the catalogue API and expose loading/clear states.** Search remains public and read-only; use relative `/api` URLs and cancellation for stale queries. Do not add analytics query retention. **Refs:** SRS §7.4; `FR-DISC-002`; `US-002`; `AC-0002`.
- [ ] **TODO-0122 — Load browse categories from the API and make category selection/reset consistent.** The UI must reflect API-provided categories rather than maintaining a competing taxonomy; category values remain sample data in this prototype. **Refs:** `FR-DISC-001`, `FR-DISC-003`, `BR-0007–0008`; TODO-0041, TODO-0048.
- [ ] **TODO-0123 — Implement a usable, validated price-range filter.** Send min/max through the API, reject invalid ranges with a clear field-level message, and provide an accessible reset. Currency display remains demo XAF and is not approval of currency policy. **Refs:** `FR-DISC-003`; SRS OD-020; TODO-0008, TODO-0050.
- [ ] **TODO-0124 — Verify and refine discovery sorting controls.** Recommended, low-to-high price, and top-rated sorting must update the visible result order and expose accessible selected state; do not describe the demo ranking as a production ranking algorithm. **Refs:** `FR-DISC-006`, `FR-DISC-010`; TODO-0051.
- [ ] **TODO-0125 — Make empty results recoverable across all filters.** The empty state must describe how to reset search/category/price and restore the catalogue without stale constraints. **Refs:** `FR-DISC-008`; TODO-0048, TODO-0050.
- [ ] **TODO-0126 — Make the product detail dialog keyboard-operable and boundary-safe.** Add focus entry/return, Escape close, dialog semantics, visible contact state, required direct-transaction notice, and no checkout/order/delivery controls. **Refs:** `FR-DISC-004`, `FR-SUP-004`, `NFR-ACC-001`; TODO-0054, TODO-0062.
- [ ] **TODO-0127 — Complete the preview Saved interaction.** Saving/removing updates the Saved view and control state within the current demo session; visibly disclose no account persistence. Do not claim the authenticated/persistent `FR-SOC-004` requirement is fully delivered. **Refs:** `FR-SOC-004`, `AC-0028`; TODO-0063.
- [ ] **TODO-0128 — Complete the preview Like interaction.** Like/unlike updates the control and accessible pressed state within demo memory; disclose that authentication and persistence are not implemented. Do not claim production `FR-SOC-002` completion. **Refs:** `FR-SOC-002`, `AC-0026`; TODO-0063.
- [ ] **TODO-0129 — Add the installable responsive PWA shell.** Provide a valid manifest/icons and a service worker; verify usable layouts across supported viewport sizes. This is not a claim of offline transaction capability. **Refs:** `DEC-0010`; `FR-PWA-001–002`; `NFR-PWA-001`; TODO-0059, TODO-0060.
- [ ] **TODO-0130 — Add honest offline shell behavior.** Cache the app shell/static assets only; never cache API responses or imply an offline catalogue mutation succeeded; show an explicit connection state and retry path. **Refs:** `FR-PWA-003–004`; SRS §14; TODO-0061.

### 9.1 Catalogue data and local development follow-on

The current approved workspace decision is DEC-0022: Docker Compose provides local PostgreSQL only. DEC-0016 confirms Cloudinary as the product media provider but does not approve an upload workflow or its implementation. Frontend/API containers, a particular demo-fixture count, seeded identities, and public catalogue browsing are not approved by the workspace decision. Catalogue implementation remains gated by source traceability and release scope.

| TODO | Parent / decision | Frontend acceptance test |
|---|---|---|
| TODO-0131 | TODO-0013/TODO-0014; DEC-0022 | Compose configuration can be reviewed now; running the service and verifying database readiness is pending local-environment validation. No frontend/API container is approved. |
| TODO-0132 | TODO-0021/TODO-0022; DEC-0009 | Not testable until a traceable Catalogue schema/migration is approved and implemented. |
| TODO-0133 | TODO-0027; DEC-0001, DEC-0003 | No fixture count or seed data is established on this branch; define only after Catalogue scope and data requirements are traced. |
| TODO-0134 | TODO-0048/TODO-0050; `FR-DISC-001–003`, `FR-DISC-008` | No Catalogue endpoints or user interface exist; acceptance is unavailable until implemented and approved. |

- [ ] **TODO-0131 — Keep local database setup separate from application deployment.** The current approved scope is a loopback-bound PostgreSQL Compose service. Do not add frontend/API containers until deployment topology is approved; reconcile this task with TODO-0014 and DEC-0022. **Refs:** TODO-0013, TODO-0014; DEC-0022.
- [ ] **TODO-0132 — Define and implement a traceable Catalogue migration strategy.** First map approved Catalogue requirements and invariants; use PostgreSQL types and preserve the confirmed main/sub-store model without deciding pilot placement. **Refs:** TODO-0021, TODO-0022, TODO-0023; DEC-0004, DEC-0009.
- [ ] **TODO-0133 — Decide whether synthetic development seed data is needed.** Do not assume a count, fixture set, user identity, or public discovery behavior from historical implementation notes; any approved seed must be synthetic and development-only. **Refs:** TODO-0027; DEC-0001, DEC-0003, DEC-0009.
- [ ] **TODO-0134 — Implement only the approved public Catalogue behavior.** Trace endpoints, authorization, fields, filtering, and acceptance criteria before adding persistence-backed routes; no legacy response shape is a requirement by itself. **Refs:** TODO-0048, TODO-0050; `FR-DISC-001–003`, `FR-DISC-008`.

### 9.2 API gateway and pilot/core schema follow-on

This historical batch must be reconciled with the current branch. The initial API gateway and health endpoints exist; Swagger UI, Catalogue routes, and pilot/core schema do not. No frontend-only test may claim their acceptance before the implementation and API contract exist. Backend-only tasks 0141–0143 have no frontend-only acceptance path; keep them open and ask before accepting any non-frontend verification exception. TODO-0144 is document-viewer review.

| TODO | Frontend-only acceptance step (or explicit blocker) |
|---|---|
| TODO-0135 | A browser health link does not prove gateway composition; use code review or an explicitly approved API verification method and keep acceptance pending. |
| TODO-0136 | Swagger UI does not exist in this checkout; keep open until implemented and reviewed. |
| TODO-0137 | No category endpoint exists; keep open until its contract and implementation are traced. |
| TODO-0138 | No product-list endpoint exists; keep open until its contract and implementation are traced. |
| TODO-0139 | No product-detail endpoint exists; keep open until its contract and implementation are traced. |
| TODO-0140 | OpenAPI/Swagger UI is not present; verify that future docs list only implemented operations after creation. |
| TODO-0141 | Backend-only variant/media schema; no current frontend behavior proves the migration/constraints. Keep open pending a user-approved non-frontend verification method. |
| TODO-0142 | Backend-only social persistence schema; no current frontend behavior proves the migration/constraints. Keep open pending a user-approved non-frontend verification method. |
| TODO-0143 | Backend-only migration execution/idempotence for the new core tables; browser behavior cannot verify it. Keep open pending a user-approved non-frontend verification method. |
| TODO-0144 | In the document viewer, review the architecture and database-schema docs for clear distinction between implemented routes/tables and planned behavior. |

- [ ] **TODO-0135 — Route API modules through one gateway composition point.** **Progress:** current `/api/v1` composition mounts only health operations; no Catalogue behavior exists. Preserve the same-origin proxy and add business routes only after requirements are traced. **Refs:** DEC-0008, DEC-0021; TODO-0134.
- [ ] **TODO-0136 — Add same-origin interactive Swagger UI and a health operation contract.** Keep readiness behavior aligned with the implemented gateway; do not introduce authentication or an additional service. **Refs:** DEC-0008; DEC-0009.
- [ ] **TODO-0137 — Publish category endpoint schema and response contract.** Describe only the existing public category read operation. **Refs:** `FR-DISC-001`; TODO-0134.
- [ ] **TODO-0138 — Publish product list/search/filter/pagination contract.** Document existing query parameters, validation and structured error responses; do not advertise sorting/write APIs that are not implemented. **Refs:** `FR-DISC-002–003`; TODO-0134.
- [ ] **TODO-0139 — Publish product detail and not-found contract.** Match the implemented response shape and public demo behavior. **Refs:** `FR-DISC-004`; TODO-0134.
- [ ] **TODO-0140 — Keep OpenAPI limited to implemented gateway routes and verify the browser docs.** Planned domain operations must not appear as operational endpoints. **Refs:** DEC-0008; implementation-only contract.
- [ ] **TODO-0141 — Extend the pilot catalogue schema with product variants and product media metadata.** Keep provider credentials server-side; do not add an upload endpoint or claim Cloudinary upload integration. **Refs:** DEC-0009, DEC-0016; pilot schema.
- [ ] **TODO-0142 — Add core social-discovery persistence for follows, saved products, likes and moderated reviews.** Persistence only; no authentication, social, review, or moderation route is implemented. **Refs:** DEC-0001, DEC-0008; pilot schema.
- [ ] **TODO-0143 — Exercise approved migrations and repeat-run behavior in automated database-compatible tests.** No migrations or database tests exist in this checkout; define the test approach only after the schema is approved. Compose configuration parsing is not live PostgreSQL verification or user acceptance. **Refs:** DEC-0009; versioned migrations.
- [ ] **TODO-0144 — Update architecture and schema docs to separate implemented gateway/schema from planned product capabilities.** Review in document viewer; preserve open decisions including sub-store pilot scope. **Refs:** DEC-0008, DEC-0009, DEC-0016.

*This backlog is a living delivery aid. It does not claim that requirements are fully reconciled or that all targets are approved. Update it when decisions are made, implementation evidence changes, or requirements are revised.*
