# SiMBBiZ Vitrigo — End-to-End Task Plan

**Status:** Proposed execution plan; not an approved product or architecture baseline

**Date:** 2026-12-18

**Purpose:** Break the full Local Goods Platform build into modular, end-to-end tasks. Each task spans backend,
frontend, data, documentation, and verification so no workstream ships as a single-component slice. This plan
complements — and does not replace — [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md), the canonical backlog
[`docs/08-delivery/implementation-todo.md`](./docs/08-delivery/implementation-todo.md) (`TODO-XXXX`), the SRS, and
the [decision log](./docs/00-governance/decision-log.md).

---

## 1. Alignment review: IMPLEMENTATION_PLAN.md vs the SRS

Before scheduling work, `IMPLEMENTATION_PLAN.md` was re-checked against `Local_Goods_Platform_SRS_v0.1.md`.

### 1.1 What aligns

- **Authority hierarchy** (AGENTS.md → decision log → SRS → open decisions → backlog) matches the SRS document
  control and Appendix B traceability guidance.
- **Product boundaries** in plan §2.2 match SRS §3.2 exclusions and confirmed decisions DEC-0002/0003/0005 exactly.
- **Capability coverage:** every SRS §7 functional area (IAM, STORE, CAT, DISC, SOC, MEDIA, WA, AI, EDU, BILL,
  NOT, ADM, AN, PWA, SUP) maps to a plan phase and at least one `TODO-XXXX`.
- **Decision gates** match SRS §20 `OD-*` items crosswalked to `ODP-*` (by subject, not number) as required.
- **Verification approach** (plan §5) matches SRS §17.1 test levels and §17.3 definition of done.

### 1.2 Gaps and discrepancies found (must be handled, not assumed away)

| # | Finding | Handling in this plan |
|---|---------|----------------------|
| A1 | The plan is a navigation/synthesis document. It sequences `TODO-XXXX` items but does not itself define end-to-end tasks that bundle API + UI + schema + docs + tests per feature. | This file adds `TP-XXXX` tasks; each bundles all layers. `TP-` IDs are a scheduling layer only — they never replace or renumber `TODO-XXXX` or SRS IDs. |
| A2 | SRS Appendix B requires every backlog item to cite SRS requirement IDs **and** a verification method. The canonical backlog cites derivative `FR-XXXX`/`AC-XXXX` IDs; the SRS namespaced IDs (`FR-IAM-*`, `FR-CAT-*`, `NFR-PERF-*`, …) are not yet crosswalked (TODO-0002). | Every `TP-XXXX` task lists **both** ID families where known and marks the SRS↔canonical crosswalk as a Phase-0 prerequisite (TP-0002). Tasks touching unmapped requirements stay gated. |
| A3 | `docs/01-product/requirements.md` marks FR-0036–FR-0050 "Open" even though they restate confirmed SRS §7 capabilities, and FR-0030–FR-0035 "Proposed" though SRS §7.10 marks parts MVP. This is derivative-doc drift, not an SRS conflict. | Recorded under TP-0004 (documentation reconciliation). No requirement status is changed by this plan. |
| A4 | Recovery targets differ: SRS OD-014 proposes RPO 24h / RTO 8h; DEC-0019 pilot objectives list RPO 1h / RTO 4h as *planning figures, not commitments*. | Flagged as an open discrepancy for Product Owner confirmation (TP-0009). No task assumes an SLA. |
| A5 | `master.prompt.md`, `CONTRIBUTING.md`, `doc_structure.md` are referenced by the index and requirements docs but are missing from this branch. Requirements citing `MP §x.y` cannot be verified locally. | TP-0001 requests authoritative copies or records them as unresolved; work depending on MP-only sources stays flagged. |
| A6 | SRS NFR-PORT-001 asks for containerized components, while DEC-0022 approves only local PostgreSQL Compose and leaves production topology open. | Interpretation: write 12-factor, container-ready services (env config, no local assumptions) but do **not** add production Dockerfiles/orchestration until the hosting decision (ODP-0004/TODO-0010). Recorded as TP-0016 constraint. |
| A7 | SRS §18 release roadmap (Foundation → MVP pilot → R1 engagement → R2 vendor services → R3 AI/growth → Scale) uses different phase names than backlog Phases 0–14. | This plan maps each wave to **both** schemes (§3 table) so release commitments and backlog sequencing stay traceable. |
| A8 | TODO-0121–TODO-0144 and most `docs/08-delivery/CHANGELOG.md` entries describe a different repository snapshot (catalogue prototype) that does not exist on this branch. | Those items are treated as **reference only**. This plan re-derives end-to-end tasks from the SRS + canonical docs; stale progress notes are not evidence. |
| A9 | Sub-store pilot placement is unresolved (TODO-0005): DEC-0004 confirms the model; roadmap defers substores past REL-0001. | TP-0402 builds the full model but keeps pilot *exposure* behind the TODO-0005 decision; no pilot UI promises substores before then. |

### 1.3 Verdict

`IMPLEMENTATION_PLAN.md` **aligns** with the SRS at the governance and coverage level. It is not itself an executable
task breakdown, and the discrepancies above are documentation/traceability debt — none authorize or forbid product
behavior by themselves. This `TASK_PLAN.md` is the executable layer; it inherits every guardrail in plan §1–§2.

---

## 2. How to use this plan

1. Work wave-by-wave, top-to-bottom. Within a wave, tasks may parallelize only when their dependencies allow.
2. **Every task is end-to-end:** it names its backend, frontend, data, documentation, and test deliverables. A task
   is not done when only one layer exists.
3. Each task cites: SRS IDs (`FR-*`, `NFR-*`, `BR-*` via SRS §5, `UC-*`), canonical doc IDs (`FR-XXXX`, `DEC-*`,
   `BR-XXXX`, `TODO-XXXX`), and decision gates. Where the SRS↔canonical crosswalk is incomplete (A2), the task says
   so explicitly.
4. **Decision gates block hard-coding, not preparation.** Schema, interfaces, and UI scaffolding may proceed;
   committing to an unapproved provider, price, language behavior, or pilot feature may not.
5. Batch work in cohorts of ~10 tasks per the delivery README; keep `docs/08-delivery/CHANGELOG.md` append-only and
   record designated-tester acceptance separately from automated checks.
6. Status labels follow AGENTS.md: Confirmed / Proposed / Open / Deferred / Rejected / Superseded / Out of scope.

**Definition of done (every task):**

- [ ] Requirements traced to SRS section + canonical IDs; status respected (no mockup-inferred scope).
- [ ] Backend: routes/controllers/domain/persistence within module boundaries; validation + error envelope per `docs/03-interfaces/api.md`.
- [ ] Frontend: responsive, accessible, EN/FR-ready UI; honest loading/empty/error/offline states; no checkout/service affordances.
- [ ] Data: migrations reversible/forward-safe; constraints enforce invariants; audit fields where required.
- [ ] Docs: affected canonical docs, API contract (OpenAPI where applicable), decision log, traceability, and changelog updated.
- [ ] Tests: unit + API/integration + relevant E2E/a11y checks; security/authorization negative cases.
- [ ] Verification evidence recorded; tester acceptance tracked separately; nothing marked complete on build success alone.

---

## 3. Wave map vs SRS release roadmap

| Wave | Theme | SRS §18 release | Backlog phases |
|------|-------|-----------------|----------------|
| A | Specification reconciliation & engineering foundation | Foundation / REL-0 | TODO-0001–0020 |
| B | Data platform, migrations, integrity | Foundation / REL-0 | TODO-0021–0027 |
| C | Identity, authN/Z, account safety | Foundation → MVP | TODO-0028–0034 |
| D | Vendor onboarding & storefronts | MVP | TODO-0035–0040 |
| E | Physical-goods catalogue | MVP | TODO-0041–0047 |
| F | Discovery, search, public pages | MVP | TODO-0048–0054 |
| G | Media pipeline & PWA | MVP | TODO-0055–0062 |
| H | Social engagement & reviews | R1 (partial MVP per SRS §7.5 priorities) | TODO-0063–0067 |
| I | Contact, WhatsApp, outcomes | MVP | TODO-0068–0072 |
| J | Events, analytics, notifications | MVP → R1 | TODO-0073–0078 |
| K | Admin, moderation, support, policy | MVP | TODO-0079–0084 |
| L | Accessibility, localization, PWA polish | MVP → R1 | TODO-0059–0062, TODO-0007 |
| M | Pilot readiness & release | MVP pilot | TODO-0085–0093 |
| N | Post-pilot releases | R1–R3 | TODO-0094–0102 |
| O | Operations & continuous improvement | Scale/ongoing | TODO-0103–0107, TODO-0108–0120 |

> Note: SRS §7.5 marks follows/likes as MVP priority while §18 places "follows, likes, comments…" in Release 1. This
> sequencing tension is real; Wave H tasks are written so MVP-critical social actions can ship early if TODO-0005's
> sibling scope decisions confirm, without presuming Release-1-only items.

---

## 4. Wave A — Specification reconciliation & engineering foundation

*Goal: trustworthy baseline before product code. Mostly docs/config/CI; end-to-end means docs + repo + verification.*

### TP-0001 — Source inventory & authority register
- **Do:** Re-inventory SRS `.docx`+`.md`, all `docs/`, mockups, code; classify each source (authoritative / derived /
  illustrative); record dates/versions; request or formally record missing `master.prompt.md`, `CONTRIBUTING.md`,
  `doc_structure.md` as unresolved.
- **Layers:** Docs (`docs/08-delivery/source-inventory.md`), repo metadata.
- **Traces:** AGENTS.md §1; TODO-0001, TODO-0011; SRS doc control.
- **Gate:** None. **Evidence:** updated source-inventory with per-file authority.

### TP-0002 — Requirement & decision crosswalk (SRS ↔ canonical)
- **Do:** Build the item-level traceability matrix: every SRS `FR-*-*`/`NFR-*`/`BR`/§20 `OD-*` → canonical
  `FR-XXXX`/`NFR-XXXX`/`BR-XXXX`/`ODP-*`/`DEC-*` → destination doc section → status → `TODO-XXXX`. Preserve source
  references; list duplicates, gaps, conflicts (incl. A3–A5 above).
- **Layers:** Docs (`docs/00-governance/traceability.md`), verification script optional.
- **Traces:** SRS Appendix B; TODO-0002, TODO-0003; AGENTS.md §1.
- **Gate:** None, but output gates all downstream "traced" claims.

### TP-0003 — Pilot scope & release mapping decision pack
- **Do:** Prepare the decision package for Product Owner: sub-store pilot placement (TODO-0005), pilot MUST vs
  post-pilot table reconciling SRS §18 + product-scope §5 + roadmap; language-operations remainder (TODO-0007).
- **Layers:** Docs (`product-scope.md`, `roadmap-and-releases.md`, decision log, open-decisions).
- **Traces:** DEC-0004, DEC-0006, DEC-0020; SRS §18, OD-017, OD-019.
- **Gate:** **Product Owner decisions required** before Waves D/E/F pilot-facing scope is fixed.

### TP-0004 — Documentation freshness & gap-analysis revalidation
- **Do:** Re-date/re-validate `gap-analysis.md`, derivative doc metadata, stale "Present/Planned" claims, and the
  requirements.md status drift (A3). Fix index links; keep missing sources disclosed.
- **Layers:** Docs only.
- **Traces:** TODO-0004, TODO-0011; documentation-standards.md.

### TP-0005 — Pilot measures & capacity objectives baseline
- **Do:** Convert `pilot-success-measures-proposal.md` + DEC-0019 objectives into a measurement plan (events needed,
  dashboards, cohort definitions) — explicitly hypotheses, not targets.
- **Layers:** Docs (`success-metrics.md`, events.md outline).
- **Traces:** TODO-0006 (done), TODO-0010; SRS §2.4–2.5, OD-013/014/017; DEC-0019.
- **Gate:** Numeric targets remain Proposed until TODO-0010 approval.

### TP-0006 — Repository conventions & developer experience
- **Do:** Finish workspace conventions: `.nvmrc`/engines doc, clean-install verification (fix the known Windows
  `npm ci` Rolldown lock issue), contribution guide stub if `CONTRIBUTING.md` is supplied, PR/branch policy doc.
- **Layers:** Repo (`package.json`, `.editorconfig`, docs), scripts.
- **Traces:** TODO-0012, TODO-0016, TODO-0120.
- **Evidence:** `npm ci && npm run build && npm test` green on clean clone.

### TP-0007 — Validated configuration management
- **Do:** Replace ad-hoc `process.env` reads with a validated config module (zod or hand-rolled schema): required vars,
  per-environment profiles, `.env.example` parity, safe defaults, startup failure messages. Cover PORT, DATABASE_URL,
  and future Cloudinary/Redis flags.
- **Layers:** Backend (`src/platform/config`), docs/06-operations/configuration.md, tests.
- **Traces:** TODO-0013; SRS §6.2, §10.4, §15.1; NFR-SEC-001; DEC-0006 (commercial params configurable).
- **Evidence:** config unit tests incl. invalid/missing env; no secret in repo.

### TP-0008 — CI pipeline
- **Do:** CI workflow: clean install, lint, typecheck, backend tests, frontend build, module-boundary check,
  migration lint (once migrations exist), `npm audit`, link check. Fail-closed on errors.
- **Layers:** Repo (`.github/workflows` or equivalent), scripts.
- **Traces:** TODO-0015; SRS §17, §16.3; NFR-MAINT-002, NFR-PORT-001 (partial).
- **Gate:** Hosting/CI vendor choice may follow ODP-0004; GitHub Actions assumed only if repo host is GitHub — verify.

### TP-0009 — Observability baseline
- **Do:** Request IDs (inbound header or generated), structured request logging with route templates, the existing
  in-process metrics batch, health endpoints hardened, error envelope with correlation ID, log-redaction tests.
  Design (not deploy) metrics/tracing export.
- **Layers:** Backend middleware + modules, docs/05-security-quality/audit-and-observability.md, tests.
- **Traces:** TODO-0019; SRS §13, §15–17; NFR-OBS-001.
- **Evidence:** request-id propagation test; no PII/secrets in logs.

### TP-0010 — API contract foundation
- **Do:** Formalize versioning, error shape (`{error:{code,message,details?}}` + request id), pagination conventions,
  idempotency-key pattern for future mutations, and stand up OpenAPI generation/serving (e.g., zod→OpenAPI or
  annotations) covering `/live`, `/health` first.
- **Layers:** Backend (`api/v1`), docs/03-interfaces/api.md + validation-and-errors.md, frontend error mapping.
- **Traces:** TODO-0018, TODO-0140; SRS §12.1; api.md §1–3.
- **Evidence:** OpenAPI doc lists only implemented operations; contract tests.

### TP-0011 — Security & supply-chain baseline
- **Do:** Dependency pinning policy, audit in CI, license check, secret-scanning (gitleaks or equivalent), secure
  headers review (helmet already present — verify CSP needs), rate-limit design doc for auth endpoints.
- **Layers:** Repo config, docs/05-security-quality/security-privacy.md (create), CI.
- **Traces:** TODO-0020, TODO-0108; SRS §15.1; NFR-SEC-001/006.

### TP-0012 — Module boundary & architecture enforcement
- **Do:** Extend `check-module-boundaries.mjs` coverage (tests, config), document module ownership table as code-owned
  (`docs/02-domain-design/architecture.md` already has it — link from README), add boundary rules for `platform/`
  vs `modules/`.
- **Layers:** scripts/, backend tests, docs.
- **Traces:** TODO-0017; DEC-0008, DEC-0023; SRS §16.2–16.4.

**Wave A exit gate:** clean clone → install → lint → typecheck → test → build → dev servers all pass; config module
live; CI green; traceability matrix exists (even if partial, honestly labeled); open decisions have owners.

---

## 5. Wave B — Data platform, migrations & integrity

*Goal: schema that enforces the domain model before any feature code.*

### TP-0201 — Migration framework
- **Do:** Choose and add a migration runner (e.g., `node-pg-migrate`, `drizzle`, or plain SQL + custom runner —
  decide in task, record ADR-lite in migrations doc). Versioned files, `up`/`down` or forward-only policy per
  docs/06-operations/migrations.md, applied via `npm run db:migrate` against Compose PG.
- **Layers:** Backend (`platform/database/migrations`), scripts, docs/06-operations/migrations.md, tests (apply on
  empty + seeded DB).
- **Traces:** TODO-0022; DEC-0009; SRS §10, §16–17; NFR-REL-001.

### TP-0202 — Core schema: identity & access
- **Do:** `users`, `user_profiles`, `auth_identities`/credentials design (provider-agnostic until TODO-0028),
  `roles`, `permissions`, `role_permissions`/`user_permissions` (permission-based per DEC-0015), sessions/refresh
  tokens, `audit_log`.
- **Layers:** Migration + schema docs update (`database-schema.md`), integrity tests.
- **Traces:** TODO-0023/0024 (partial); DEC-0001, DEC-0015; SRS §10.5, §11; FR-IAM-*, FR-ADM-*.
- **Gate:** Login identifier decision (TP-0301) may alter `auth_identities` shape — keep provider-neutral columns.

### TP-0203 — Core schema: vendor & store hierarchy
- **Do:** `vendors` (profile/onboarding state), `stores` (main + `parent_store_id` self-FK, unique root per vendor,
  slug uniqueness, status enum), store contact/config fields, sub-store ordering.
- **Layers:** Migration, data-integrity.md, constraint tests (one root per vendor, same-vendor parent, slug rules).
- **Traces:** TODO-0023/0024; DEC-0004; SRS §11.1–11.3; FR-STORE-002/003.
- **Gate:** Sub-store pilot exposure is TODO-0005 — schema supports it regardless.

### TP-0204 — Core schema: catalogue & taxonomy
- **Do:** `categories` (hierarchy, active flag, ordering, i18n-ready label keys), `category_attribute_definitions`
  (name/type/required/allowed values/unit/order/filterable), `products` (store FK, category FK, JSONB `attributes`,
  price integer minor units + ISO currency, status state machine, availability), `variants`, `product_media` links.
- **Layers:** Migration, database-schema.md, data-model.md sync, JSONB validation tests.
- **Traces:** TODO-0023/0025; DEC-0009, DEC-0013, DEC-0017; SRS §10.3, §11; FR-CAT-001–009.
- **Gate:** Physical-goods-only enforced via category policy flags, not hardcoded lists (DEC-0006 spirit).

### TP-0205 — Core schema: social, reviews, contact, moderation
- **Do:** `follows`, `likes`, `saves`, `comments`, `product_reviews`, `store_reviews` (unique active per user/target),
  `contact_clicks`/`inquiries`/`inquiry_outcomes` (click ≠ inquiry ≠ sale), `reports`/`moderation_cases`,
  `notifications`, `support_tickets`.
- **Layers:** Migration, schema docs, integrity tests (uniqueness, target-type polymorphic integrity via checks).
- **Traces:** TODO-0023/0024; DEC-0011, DEC-0014; SRS §10.5, §13; FR-SOC-*, FR-WA-*, FR-ADM-*, FR-SUP-*.

### TP-0206 — Core schema: analytics, entitlements, audit
- **Do:** `events` (versioned envelope per SRS §13.1, partitioned by month if warranted), daily aggregate tables
  (no-result discovery counters etc.), `plans`/`entitlements`/`vendor_entitlements` (configurable, free pilot
  entitlement), `audit_log` triggers on sensitive tables, retention-policy config table.
- **Layers:** Migration, events.md sync, aggregate/privacy tests.
- **Traces:** TODO-0023/0026; DEC-0011, DEC-0014, DEC-0017, DEC-0018; SRS §13, §15.2; FR-AN-*, FR-BILL-001–003.
- **Gate:** Retention periods per DEC-0018 are Confirmed at policy level; per-entity values configurable.

### TP-0207 — Integrity & lifecycle enforcement
- **Do:** DB constraints + triggers: UUIDv7 PKs, FKs, unique slugs, one-root-store, state-transition guards,
  soft-delete/archive columns (`archived_at`, `deleted_at`), audit triggers, money-as-integer checks.
- **Layers:** Migrations, data-integrity.md, constraint test suite (PGlite or testcontainers/Compose PG).
- **Traces:** TODO-0024, TODO-0026; DEC-0014; SRS §11.3; DB-* family.

### TP-0208 — Synthetic seed framework
- **Do:** Repeatable, unmistakably-synthetic seed (categories, demo vendor/store/products) gated to non-production
  envs; no real badges/sales claims; seed via migration or `db:seed` script with env guard.
- **Layers:** Backend scripts, docs, tests (seed idempotent, refuses production DATABASE_URL pattern).
- **Traces:** TODO-0027; SRS §3.2, §15.3; BR-0016/0017.
- **Gate:** Fixture content needs Product Owner sign-off on what's "unmistakably synthetic" (TP-0003 adjacent).

**Wave B exit gate:** `db:migrate` clean on empty DB; all invariants have failing-then-passing constraint tests;
schema docs match migrations (verified by review, not just claims).

---

## 6. Wave C — Identity, authentication & account safety

*Goal: one unified identity, secure sessions, permission-based authorization.*

### TP-0301 — Login identifier & verification decision
- **Do:** Decision package for Product Owner/Tech Lead: email vs phone vs both for Cameroon market, verification
  channel, recovery flow. Output: decision-log entry.
- **Layers:** Docs only (decision).
- **Traces:** TODO-0028; SRS §7.1, OD-002 (crosswalk pending TP-0002).
- **Gate:** **Blocks TP-0302 implementation choices** (not schema, already provider-neutral).

### TP-0302 — Auth core: register / login / logout / refresh
- **Do:** End-to-end: API (`POST /auth/register|login|logout|refresh`) + credential storage (Argon2id per
  NFR-SEC-002 or provider per TP-0301) + session/refresh-token rotation + frontend auth screens (sign-in/up,
  recovery request) + EN/FR strings + tests.
- **Layers:** Backend `modules/identity`, frontend `features/auth`, DB (done in TP-0202), API docs, tests.
- **Traces:** TODO-0029; DEC-0001; SRS FR-IAM-002–004; FR-0051–0053; AC-0010.
- **Gate:** Depends TP-0301. No vendor/customer choice at signup (BR-0001).

### TP-0303 — Session, recovery & revocation
- **Do:** Password reset/forgot flow, session revocation, expiry, secure cookie vs bearer decision (record in API
  docs), brute-force/rate-limit hooks (design now, enforce with TP-0306).
- **Layers:** Backend, frontend recovery UI, tests.
- **Traces:** TODO-0029/0034 (partial); SRS FR-IAM-004/009; NFR-SEC-006.

### TP-0304 — Profile & privacy settings
- **Do:** `GET/PATCH /users/me`, public profile projection (privacy-controlled fields), visibility preview,
  deactivation + deletion-request workflow (audited; actual purge per retention policy).
- **Layers:** Backend `modules/identity`, frontend settings UI, docs, tests.
- **Traces:** TODO-0030; SRS FR-IAM-005/009; SRS §15.2; NFR-PRIV-002.

### TP-0305 — Permission engine & enforcement middleware
- **Do:** Permission catalog (`identity:read`, `vendor:manage`, `moderation:act`, `admin:config`, …), policy check
  service, server-side enforcement helper, ownership-scoped queries, admin permission grant/revoke audit.
- **Layers:** Backend platform service + module use, permissions-model.md reconciliation (fix DEC-0007 conflict
  flagged in plan §4), tests (IDOR, escalation).
- **Traces:** TODO-0031/0032; DEC-0015; SRS §4.4; FR-0028/0029, FR-IAM-008.
- **Note:** permissions-model.md must be reconciled **before** badge/role checks are implemented (plan §4 warning).

### TP-0306 — Auth abuse controls & security test suite
- **Do:** Rate limiting on auth/social/report endpoints, CSRF/session posture, secure headers verification,
  security test pack (cross-user access, revoked session reuse, privilege escalation).
- **Layers:** Backend middleware, tests, security-privacy.md.
- **Traces:** TODO-0034; SRS §15.1; NFR-SEC-003/004/006; SEC-* family.

### TP-0307 — Anonymous boundary enforcement
- **Do:** Public route allowlist; persistent actions return 401 with localized prompt contract; verify no public
  endpoint leaks private fields; frontend sign-in prompts.
- **Layers:** Backend guards, frontend, tests.
- **Traces:** TODO-0033; BR-0003/0004; SRS FR-IAM-001/006; AC-0001/0011/0014.

**Wave C exit gate:** full auth journey E2E on phone+desktop widths; permission checks proven by negative tests;
no persistent action works anonymously.

---

## 7. Wave D — Vendor onboarding & storefronts

### TP-0401 — Vendor onboarding workflow
- **Do:** End-to-end: onboarding state machine (apply → pending → active/rejected/suspended/appeal), API
  (`POST /vendor/onboarding`, status), frontend multi-step wizard with validation + consent capture, audit events,
  admin visibility of pending applications.
- **Layers:** Backend `modules/vendor`, frontend `features/vendor-onboarding`, DB (TP-0203), docs
  (workflows.md, state-machines.md), tests.
- **Traces:** TODO-0035; SRS FR-STORE-001, FR-IAM-007; UC-03; DEC-0001.
- **Gate:** Verification evidence requirements = ODP-0005 (Open) — pilot can use self-declared + admin review per
  recommendation, but the *policy* needs PO confirmation; keep evidence model configurable.

### TP-0402 — Main store + sub-store management
- **Do:** Store CRUD enforcing one-root-per-vendor, slug generation/uniqueness, hierarchy, status transitions
  (draft/active/suspended/closed), ordering, parent aggregation hooks; vendor dashboard store section; public store
  page shell.
- **Layers:** Backend `modules/vendor` (+ store), frontend vendor dashboard + public `/stores/:slug`, tests.
- **Traces:** TODO-0036/0037; DEC-0004; SRS FR-STORE-002–008; BR-0005–0008; AC-0015–0019.
- **Gate:** Sub-store *pilot exposure* waits on TODO-0005; API/UI may exist behind config flag.

### TP-0403 — Vendor dashboard (private tools)
- **Do:** Authenticated vendor area: profile, stores, products (links to Wave E), contact settings (Wave I stub),
  moderation status, plan/entitlement display (read-only until Wave N), analytics placeholder.
- **Layers:** Frontend `features/vendor-dashboard`, backend read APIs, i18n, tests.
- **Traces:** TODO-0038; SRS FR-STORE-008/009; US-013/019.

### TP-0404 — Public storefront pages
- **Do:** Public `/stores/:slug` (+ sub-store routes if enabled): profile, branding, published products, contact
  route placeholder, share/canonical URLs, suspended/not-found states, transaction-boundary notice.
- **Layers:** Frontend public pages, backend public store API, SEO/meta, tests.
- **Traces:** TODO-0039; SRS FR-STORE-005/009, FR-DISC-005; BR-0010; AC-0018.

### TP-0405 — Staff delegation groundwork (gated)
- **Do:** Permission model extension points + docs only; no staff UI until OD-009/SRS OD-009 resolved.
- **Layers:** Docs (permissions-model.md), schema note.
- **Traces:** TODO-0040; DEC-0015; SRS FR-STORE-010.

**Wave D exit gate:** a user can onboard → own one main store → manage it → public page renders; cross-vendor access
denied in tests.

---

## 8. Wave E — Physical-goods catalogue

### TP-0501 — Admin taxonomy management
- **Do:** Admin CRUD for categories/subcategories (hierarchy, ordering, active state, i18n label keys, attribute
  definitions), prohibited-category/service-type flags; vendor-facing category pickers.
- **Layers:** Backend `modules/catalogue` + `modules/admin` hooks, frontend admin screens + pickers, migrations if
  needed, tests.
- **Traces:** TODO-0041/0043 (partial); SRS FR-CAT-004/006/013; BR-0006–0008, BR-0024; DEC-0013.

### TP-0502 — Category attribute engine
- **Do:** Attribute-definition CRUD + JSON Schema/validator for `product.attributes` JSONB (type, required, allowed
  values, unit, order, filterable); reject invalid before publish; versioned definition changes + legacy-product
  compatibility strategy.
- **Layers:** Backend domain service + repository, shared validation package usable by API and seed, tests.
- **Traces:** TODO-0025, TODO-0041; DEC-0013; SRS FR-CAT-004/005; DB-0012/0013.

### TP-0503 — Product authoring: create/edit/archive
- **Do:** Vendor product CRUD: required fields (name, description, price, currency, category, store, status,
  attributes), ownership enforcement, draft state, media slots (metadata only until Wave G), price/currency rules
  (integer minor units, XAF default configurable per DEC-0017).
- **Layers:** Backend catalogue module, frontend vendor product forms (dynamic attribute fields rendered from
  category schema), API docs, tests.
- **Traces:** TODO-0042; SRS FR-CAT-001/002, FR-CAT-014; US-010–012; AC-0020–0022.

### TP-0504 — Publication state machine & listing limits
- **Do:** States draft → pending_review → published/rejected (+ archived/removed/suspended); transition guards,
  actor/reason/timestamp history; entitlement check against configurable free pilot limit (no hardcoded price);
  public visibility filter.
- **Layers:** Backend domain + API, frontend status UI + vendor history view, tests.
- **Traces:** TODO-0044/0046; SRS FR-CAT-010/011/015, FR-BILL-002/003; DEC-0006, DEC-0017; state-machines.md.
- **Gate:** Whether pilot products need pre-publish moderation queue vs auto-publish is a policy decision —
  confirm in TP-0003 pack; implement configurable.

### TP-0505 — Variants & availability
- **Do:** Variant model (option sets per category, per-variant price/attr/media overrides where approved),
  availability states (available/out_of_stock/unavailable/discontinued/made-to-order), optional quantity field
  (no warehouse semantics), freshness display data.
- **Layers:** Backend, frontend variant editor + public display, tests.
- **Traces:** TODO-0045; SRS FR-CAT-007–009; AC-0023/0024; OD-007 (quantity) — keep quantity optional/configurable.

### TP-0506 — Product reports & change history (vendor side)
- **Do:** Report submission on products (feeds Wave K queue), vendor-facing change history, correction flow,
  audit of status changes.
- **Layers:** Backend, frontend report dialog + history view, tests.
- **Traces:** TODO-0047 (partial); SRS FR-CAT-012/015; BR-0024/0025; US-019/024.

### TP-0507 — Physical-goods enforcement & policy feedback
- **Do:** Service-like listing detection/rejection path, category policy flags, vendor-facing policy messaging,
  report→removal hooks into moderation (Wave K consumes).
- **Layers:** Backend rules + admin config, frontend messages, tests.
- **Traces:** TODO-0043; DEC-0003; SRS FR-CAT-013, §3.2; BR-0013.

**Wave E exit gate:** vendor publishes a category-valid physical product end-to-end; invalid attributes rejected
with actionable errors; listing limits enforced; only published products publicly visible.

---

## 9. Wave F — Discovery, search & public experience

### TP-0601 — Public catalogue browse & category navigation
- **Do:** Public APIs: category tree, product list by category, product detail (public projection only), store
  products; frontend browse pages, category nav, product cards, empty states; pagination contract.
- **Layers:** Backend `modules/discovery` (read models), frontend public catalogue, API docs, tests.
- **Traces:** TODO-0048 (partial); SRS FR-DISC-001/004/005, FR-CAT-014; AC-0001–0003.

### TP-0602 — Search implementation decision + build
- **Do:** Decide search per ODP-0010 (recommendation: PostgreSQL FTS + pg_trgm for pilot — needs Tech Lead
  approval); implement `GET /search` for products/stores with field weighting, normalization, no-result handling;
  frontend search UI with debounce, loading, suggestions.
- **Layers:** Backend search module, DB indexes/tsvector, frontend, tests (relevance fixtures).
- **Traces:** TODO-0049; SRS FR-DISC-002/008; ODP-0010; AC-0002.
- **Gate:** **ODP-0010 decision required** before external search infra; PG-FTS path is the proposal, not approval.

### TP-0603 — Filters & attribute-driven faceting
- **Do:** Filters from `filterable` attribute definitions only: price range, availability, scalar attrs; server-side
  validation; URL-state sync; no-result intelligence hooks (Wave J consumes counters).
- **Layers:** Backend query layer, frontend filter UI, tests.
- **Traces:** TODO-0050 (partial); SRS FR-DISC-003; BR-0021; AC-0003.

### TP-0604 — Ranking & collections (documented, fair)
- **Do:** Documented ranking rules (relevance/quality/freshness/new-vendor opportunity), featured/trending/recent
  collections with sponsored labels reserved for Wave N, exclusion of unpublished content, admin-tunable weights.
- **Layers:** Backend ranking service + config, frontend collection rails, docs (discovery-feed-ranking.md), tests.
- **Traces:** TODO-0051; SRS FR-DISC-006/009/010; AC-0004–0007; DEC-0006.

### TP-0605 — Product detail & store page completion
- **Do:** Full public product page (media gallery placeholder, attributes table, variants, availability freshness,
  store identity, contact route, reviews slot, share URL, transaction disclaimer); store page product grids;
  share/copy-link actions.
- **Layers:** Frontend public pages, backend projections, i18n, a11y, tests.
- **Traces:** TODO-0054 (partial); SRS FR-DISC-004/005, FR-SUP-004; BR-0010/0013/0014; AC-0008/0009.

### TP-0606 — Feeds (For You / Following) — release-gated
- **Do:** Following feed (chronological, simple) and For You v1 (documented signals, configurable weights, no
  dark-pattern amplification); new-user/no-data states; pagination.
- **Layers:** Backend feed endpoints, frontend feed surfaces (mobile-first per CON-0051), tests.
- **Traces:** TODO-0052; SRS FR-DISC-* feed items, FR-0067; AC-0004–0006.
- **Gate:** Confirm pilot placement (SRS §18 puts feeds in R1; §7.5 marks social MVP) via TP-0003 output.

### TP-0607 — Location discovery — gated
- **Do:** Only if ODP-0006/OD-008 approved: vendor-provided location fields, precision policy, optional nearby
  filter; otherwise document deferred state.
- **Layers:** Schema fields (already in TP-0203), API, frontend.
- **Traces:** TODO-0053; SRS FR-DISC-007; OD-008/ODP-0006.
- **Gate:** **Decision-gated** — default plan: text location + optional lat/lng, no map provider.

**Wave F exit gate:** anonymous user browses → searches → filters → opens product/store → shares link; all on
mobile + desktop; no transaction affordances anywhere.

---

## 10. Wave G — Media pipeline & PWA

### TP-0701 — Media metadata & rights model
- **Do:** `media_assets` table (provider, public_id, secure_url, owner, status, rights attestation), category of
  allowed media, moderation state field; product↔media ordering.
- **Layers:** Migration/docs update, backend domain, tests.
- **Traces:** TODO-0055 (partial); DEC-0016; SRS FR-MEDIA-005, §10.4; media-content.md.

### TP-0702 — Secure image upload via Cloudinary
- **Do:** Signed/time-limited upload flow (server-generated signature), type/size validation, EXIF/metadata policy,
  store public IDs + secure URLs in PG (never binaries), delete lifecycle, vendor UI upload/reorder/remove,
  public delivery via CDN URLs.
- **Layers:** Backend `modules/media` (Cloudinary adapter behind interface), frontend upload UI, config (TP-0007),
  tests (mock provider + contract).
- **Traces:** TODO-0055/0056; DEC-0016; SRS FR-MEDIA-004/005, NFR-SEC-005, NFR-PERF-004.
- **Gate:** Cloudinary credentials = env-only (DEC-0016); do not copy third-party sample images without rights.

### TP-0703 — Media moderation states
- **Do:** Upload → pending → approved/rejected; report hook; takedown/appeal path (consumes Wave K case model);
  public surfaces show only approved media.
- **Layers:** Backend state machine, admin queue feed, frontend badges, tests.
- **Traces:** TODO-0057 (partial); SRS FR-MEDIA-008, §15.5-adjacent; BR-0017/0018.

### TP-0704 — Video processing — release-gated
- **Do:** Only if pilot scope approves (FR-MEDIA-002 is "Later"): async job queue, validation (duration/size/codec),
  transcode via provider or worker, thumbnails/captions, progress UI, cost controls.
- **Layers:** Backend worker + queue, frontend progress, docs.
- **Traces:** TODO-0058; SRS FR-MEDIA-001–004, §16.5; NFR-COST-001.
- **Gate:** **Deferred per SRS §18.1 unless PO approves for pilot.** Architecture must not block on it.

### TP-0705 — Responsive dual-mode UX completion
- **Do:** Mobile social-first layouts vs desktop structured catalogue (shared components, shared data), navigation,
  loading/empty/error/moderation states across breakpoints.
- **Layers:** Frontend design system pass, tests (viewport matrix).
- **Traces:** TODO-0059; DEC-0010; SRS FR-PWA-001/005; NFR-COMP-*, NFR-ACC-*; CON-0051/0052.

### TP-0706 — PWA installability hardening
- **Do:** Manifest completeness, icons (maskable), service-worker strategy review (precache shell only), install
  prompt UX, update flow (`autoUpdate` review), browser support matrix doc.
- **Layers:** Frontend (vite-plugin-pwa config), docs/03-interfaces/responsive-pwa.md, tests.
- **Traces:** TODO-0060; DEC-0010; SRS FR-PWA-002; NFR-PWA-001.

### TP-0707 — Honest offline behavior
- **Do:** Cache only app shell/static assets; explicit connectivity state; no queued mutations implied; retry paths;
  never cache API responses containing private data.
- **Layers:** Frontend SW/runtime, tests (offline reload).
- **Traces:** TODO-0061; SRS FR-PWA-003/004; §14; responsive-pwa.md.

**Wave G exit gate:** vendor uploads an image → product shows it publicly; PWA installs on supported browsers;
offline reload shows shell + honest state.

---

## 11. Wave H — Social engagement, reviews & trust

### TP-0801 — Follow / like / save
- **Do:** Authenticated endpoints + UI: follow/unfollow store, like/unlike product/post, private saved lists;
  unique-active-relation enforcement, idempotent toggles, counts, rate-limit hooks, own-data privacy.
- **Layers:** Backend `modules/social`, frontend components, tests.
- **Traces:** TODO-0063; SRS FR-SOC-001/002/004, FR-IAM-006; BR-0002/0004; AC-0025–0028.

### TP-0802 — Comments & review eligibility groundwork
- **Do:** Comments on eligible targets with moderation state; review eligibility rules engine (configurable:
  interaction evidence, conflict-of-interest, one active review per user/target, edit limits).
- **Layers:** Backend, frontend, docs.
- **Traces:** TODO-0064 (partial), TODO-0065; SRS FR-SOC-003/005/006, OD-006/OD-018.
- **Gate:** **OD-006/OD-018 decisions required** for verified-purchase/badge claims; build rules engine configurable.

### TP-0803 — Product & store reviews
- **Do:** Separate review types (never mixed per FR-SOC-007), rating validation, aggregate display thresholds,
  edit/report/remove flows, vendor response policy hooks.
- **Layers:** Backend, frontend review UI, tests.
- **Traces:** TODO-0066; SRS FR-SOC-005–010; BR-0017–0019; US-007; AC-0029–0031.

### TP-0804 — Trust status boundaries
- **Do:** Verified Business vs Certified Vendor as separate fields/badges with evidence/expiry/appeal metadata
  slots; public display components that cannot conflate them; docs fix for permissions-model conflict.
- **Layers:** Backend fields, frontend badges, docs (moderation-trust-safety.md), tests.
- **Traces:** TODO-0067; DEC-0007; SRS FR-EDU-006, FR-ADM-004; BR-0014–0016, BR-0020–0022; §15.3.
- **Gate:** Badge *issuance* workflows are Wave N; this task ships the data model + honest display only.

### TP-0805 — Anti-abuse for social
- **Do:** Rate limits, duplicate/self-review blocks (BR-0017), reciprocity flagging hooks, report integration.
- **Layers:** Backend rules, tests, moderation-trust-safety.md.
- **Traces:** TODO-0063/0066 (partial); SRS FR-SOC-010; BR-0017–0019; NFR-SEC-006.

**Wave H exit gate:** authenticated user follows/likes/saves/comments/reviews; anonymous blocked with prompt;
reviews separated by target type; no verified-purchase claims without approved evidence.

---

## 12. Wave I — Contact, WhatsApp & outcome reporting

### TP-0901 — Vendor contact configuration
- **Do:** Vendor-managed contact links (WhatsApp + allowed channels), validation (E.164/URL rules), public display
  on store/product pages, privacy of contact settings.
- **Layers:** Backend vendor settings API, frontend settings + public contact buttons, tests.
- **Traces:** TODO-0068; SRS FR-WA-001, FR-STORE-009; BR-0010.

### TP-0902 — Click-to-chat + click analytics
- **Do:** wa.me link generation with optional product context, external open behavior, click event recording
  (deduplicated, privacy-minimal), dashboard metric labeled "click" only.
- **Layers:** Backend event + link API, frontend contact buttons, analytics hook, tests.
- **Traces:** TODO-0069; DEC-0005; SRS FR-WA-002/006, FR-AN-001; BR-0010/0011; AC-0036/0037.
- **Hard rule:** a click is never an inquiry or sale (BR-0010, FR-WA-004, CD-009).

### TP-0903 — Inquiry & outcome records
- **Do:** Vendor manual inquiry creation + controlled outcome statuses (new/discussion/confirmed_sale/not_sold/
  unknown), history retention, separation from clicks in all dashboards.
- **Layers:** Backend `modules/contact`, frontend vendor inquiry UI, tests.
- **Traces:** TODO-0070; SRS FR-WA-003/004/007; BR-0011/0012; US-014; AC-0038.

### TP-0904 — Contact-event privacy & retention
- **Do:** Event property minimization, retention per DEC-0018, aggregation rules, documentation of what is never
  stored (message bodies).
- **Layers:** Backend event schema, docs, tests.
- **Traces:** TODO-0071; SRS FR-WA-009, §13.3, §15.2; DEC-0011/0018; NFR-PRIV-*.

### TP-0905 — Authorized WhatsApp Business API — deferred track
- **Do:** Design-only in pilot: provider abstraction, webhook signature/replay validation design, consent/opt-in
  flow spec, data-minimization map. Implementation gated by OD-011/SRS OD-011 + vendor opt-in program.
- **Layers:** Docs (integrations.md, whatsapp-integration.md), architecture note.
- **Traces:** TODO-0072; DEC-0005; SRS FR-WA-005/008, UC-08, OD-011.
- **Gate:** **Deferred** — do not build ingestion in pilot.

**Wave I exit gate:** contact click works end-to-end and is visibly distinct from inquiry/confirmed-sale metrics;
vendor can record outcomes; zero private-chat access implied anywhere.

---

## 13. Wave J — Events, analytics, notifications

### TP-1001 — Event envelope & registry
- **Do:** Versioned event schema (SRS §13.1), event registry doc, producer helper, ingestion endpoint
  (`POST /events/ingest` internal), privacy classification per event, idempotency.
- **Layers:** Backend `modules/analytics`, docs/03-interfaces/events.md, tests.
- **Traces:** TODO-0073; DEC-0011; SRS §13.1; EVT-*.

### TP-1002 — Core journey instrumentation
- **Do:** Instrument: product/store views, search + no-result, follow/like/save/review, vendor
  onboarding/publish/availability, contact click, outcome, moderation actions — no query/message content.
- **Layers:** Backend emitters across modules, frontend view events, tests (schema validation).
- **Traces:** TODO-0074; SRS §13.2; FR-AN-001/009; EVT-* examples.

### TP-1003 — Vendor analytics dashboard
- **Do:** Tenant-scoped metrics: views, engagement, followers, shares/clicks, confirmed outcomes; metric dictionary;
  access checks prove cross-vendor isolation.
- **Layers:** Backend aggregate queries, frontend vendor analytics UI, tests (tenant isolation).
- **Traces:** TODO-0075; SRS FR-AN-002/003/007; US-013/014; §13.3.

### TP-1004 — Admin aggregated intelligence
- **Do:** Aggregated platform reports (adoption, engagement, no-result demand, complaints, ops health) with
  thresholds to prevent re-identification; auditable admin access.
- **Layers:** Backend admin analytics, frontend admin reports, tests.
- **Traces:** TODO-0076; SRS FR-AN-004/005, §2.4; US-020; DEC-0011.

### TP-1005 — In-app notifications
- **Do:** Notification model + preferences (channel/category), event-driven creation, read state, dedupe keys,
  essential-security exception; email/push providers deferred.
- **Layers:** Backend `modules/notifications`, frontend bell/preferences UI, tests.
- **Traces:** TODO-0077; SRS FR-NOT-001/002/004; FR-SOC-011.

### TP-1006 — Retention & anonymization jobs
- **Do:** Scheduled jobs per DEC-0018 configurable per-entity retention: archive → anonymize → purge; audit-log
  retention separate; job observability + tests.
- **Layers:** Backend jobs, config, docs, tests.
- **Traces:** TODO-0078; DEC-0018; SRS FR-AN-008, §15.2; NFR-PRIV-002.

**Wave J exit gate:** every approved journey emits schema-valid events; vendor sees only own metrics; admin sees
aggregates; retention jobs run and are tested.

---

## 14. Wave K — Administration, moderation, support & policy

### TP-1101 — Admin portal shell & role separation
- **Do:** Protected `/admin` area: auth + permission checks, navigation by permission, safe search, audit of admin
  views; no secrets/private cross-tenant data.
- **Layers:** Frontend admin app area, backend admin APIs, tests.
- **Traces:** TODO-0079; SRS FR-ADM-001/002/008; NFR-SEC-003/004; DEC-0015.

### TP-1102 — Moderation case lifecycle
- **Do:** Report intake (products/stores/comments/reviews/media/users), queue, assignment, states, actions
  (no-action/edit-request/hide/remove/warn/suspend), evidence, notifications, appeals, immutable history.
- **Layers:** Backend `modules/moderation`, frontend admin queue + user report UI, tests.
- **Traces:** TODO-0080, TODO-0047/0066 ties; SRS FR-ADM-003/005/009, FR-CAT-012, FR-SOC-008; BR-0024/0025;
  US-019/024.

### TP-1103 — Platform configuration management
- **Do:** Admin-editable config: categories already covered; plans/entitlements, listing limits, feature flags,
  content policies — validated, permissioned, effective-dated, audited; no flag bypasses approved policy.
- **Layers:** Backend config service + admin UI, docs/06-operations/configuration.md, tests.
- **Traces:** TODO-0081; SRS FR-ADM-008, FR-BILL-001; DEC-0006; NFR-MAINT-001; US-021.

### TP-1104 — Support tickets
- **Do:** Ticket model (category/priority/state/owner), private communication history, user submission + status
  tracking, SLA placeholders configurable.
- **Layers:** Backend, frontend support UI (user + agent), tests.
- **Traces:** TODO-0082; SRS FR-ADM-006, FR-SUP-003.

### TP-1105 — Legal/policy pages & transaction disclaimer
- **Do:** Versioned policy documents (terms, privacy, content rules, prohibited goods, reporting/appeals,
  direct-transaction disclaimer), public + account-area access, change notifications.
- **Layers:** Frontend public pages + backend policy store, docs/05-security-quality/legal-compliance.md.
- **Traces:** TODO-0083; SRS FR-SUP-001/004, §15.4; **gate: qualified legal review** — publish drafts marked
  "pending legal review" if approval absent.

### TP-1106 — Incident & abuse escalation runbook
- **Do:** Documented severity/owner/response flows (account compromise, fraud, illegal listing, privacy incident,
  unsafe AI/media, provider breach, staff access) + admin tooling hooks.
- **Layers:** Docs (runbook.md, security docs), minimal admin flags.
- **Traces:** TODO-0084; SRS §15–17; SEC-*/OPS-* families.

**Wave K exit gate:** report → moderation case → action → audit trail works end-to-end; admin portal is
permission-scoped; policies reachable publicly.

---

## 15. Wave L — Accessibility, localization & experience quality

### TP-1201 — WCAG target reconciliation + audit
- **Do:** Reconcile WCAG version/target conflict (SRS NFR-ACC-001 says 2.2 AA "where feasible"; roadmap differs —
  resolve in TP-0003 pack), then run audit on core journeys, fix critical blockers.
- **Layers:** Frontend a11y pass, docs, audit report.
- **Traces:** TODO-0062, TODO-0059 ties; SRS FR-PWA-005/006; NFR-ACC-*, NFR-I18N-*.

### TP-1202 — English/French completion
- **Do:** Finish locale coverage (all surfaces incl. errors, emails templates later), language selector persistence,
  missing-string fallback policy (per ODP-0001 remainder — needs PO decision), number/date/currency formatting.
- **Layers:** Frontend i18n resources, docs/01-product/language-policy.md, tests (missing-key detection).
- **Traces:** TODO-0007; DEC-0020; SRS §6.1; NFR-I18N-001; ODP-0001.
- **Gate:** Translation ownership/review + UGC handling still Open — ship UI strings only; user content displays
  as authored (no auto-translation, per DEC-0020).

### TP-1203 — Core-web-vitals & performance pass
- **Do:** Measure p95 API + LCP on representative 4G; fix top offenders (image sizing, code splitting, caching
  headers); document results vs NFR-PERF proposed targets.
- **Layers:** Frontend/Backend perf, docs, tests.
- **Traces:** SRS NFR-PERF-001–004; TODO-0089 partial.

**Wave L exit gate:** a11y audit has no critical blockers on core journeys; EN/FR toggle covers all UI strings;
perf numbers recorded (targets remain Proposed).

---

## 16. Wave M — Pilot readiness & release

### TP-1301 — Acceptance test suite build-out
- **Do:** Convert AC-XXXX + SRS §17.2 gates into executable tests: unit, integration, API, E2E (browse→search→
  product→contact; register→vendor→store→publish; follow/like/review; moderation), security, PWA.
- **Layers:** `backend/test`, `frontend` tests (vitest/playwright as chosen), docs/05-security-quality/testing.md.
- **Traces:** TODO-0085/0086; SRS §17.1–17.2.

### TP-1302 — Migration & seed rehearsal
- **Do:** Clean-env migrate + seed + smoke; representative catalogue import rehearsal; duplicate/invalid record
  handling; rollback/forward-recovery drill (local).
- **Layers:** Scripts, docs/06-operations/migrations.md, evidence.
- **Traces:** TODO-0088; SRS §16–17.

### TP-1303 — Security, privacy, performance review
- **Do:** Authz matrix tests, upload security, dependency audit, secrets check, privacy flows (deletion request,
  analytics minimization), load spot-check vs DEC-0019 objectives, WCAG re-check.
- **Layers:** Tests + review docs, exceptions register.
- **Traces:** TODO-0089; SRS §14–17; NFR-*/SEC-*.

### TP-1304 — Staging & deployment procedure
- **Do:** **Gated by ODP-0004/TODO-0010 hosting decision.** Until then: document the intended procedure (envs,
  config injection, migration sequencing, rollback, health checks) as Proposed; prepare container-ready builds
  without committing topology (per A6).
- **Layers:** Docs/06-operations/deployment-ci-cd.md, CI staging job stub.
- **Traces:** TODO-0090; SRS OD-012, §16.3; NFR-PORT-001.

### TP-1305 — Backup/restore rehearsal
- **Do:** Define + rehearse DB backup/restore locally (pg_dump), document RPO/RTO *objectives* pending approval;
  media-recovery story (Cloudinary assets re-linkable from DB metadata).
- **Layers:** Scripts/docs, docs/06-operations/backup-recovery.md, evidence.
- **Traces:** TODO-0091; SRS OD-014/015, §17; DEC-0018; NFR-REL-002 (proposed values).
- **Note:** Reconcile RPO/RTO discrepancy A4 before signing any commitment.

### TP-1306 — Controlled pilot & go/no-go
- **Do:** Pilot cohort onboarding (70–80 vendors is a proposal, not commitment), feedback capture into versioned
  backlog, metrics review vs TP-0005 measures, go/no-go checklist signed by Product Owner.
- **Layers:** Docs, runbook, release notes, feedback template.
- **Traces:** TODO-0092/0093; SRS §17.2, §18, §19; OD-017.
- **Gate:** Requires Waves A–L exit gates + open-decision risk acceptance.

**Wave M exit gate:** SRS §17.2 pilot acceptance gates demonstrably pass in production-like env; PO signs go/no-go.

---

## 17. Wave N — Post-pilot releases (full vision, separately gated)

Each item is **Deferred** until pilot evidence + decision gates approve scheduling. Do not start because the docs
mention them.

| TP | Capability | Key gates | Traces |
|----|-----------|-----------|--------|
| TP-1401 | Deeper discovery/social (rich feeds, comments polish, location) | ODP-0006, ranking eval | TODO-0094; FR-DISC-*, FR-SOC-003 |
| TP-1402 | Education: courses, progress, assessments | content ownership | TODO-0095; FR-EDU-001–005 |
| TP-1403 | Business verification workflow | **ODP-0005** evidence policy | TODO-0096; FR-EDU-006/007, FR-ADM-004; DEC-0007 |
| TP-1404 | Monetization: plans, billing, invoices | **ODP-0003** provider, OD-003/004; value validation | TODO-0097; FR-BILL-001–008; DEC-0006 |
| TP-1405 | Authorized WhatsApp Business API | **OD-011**; vendor opt-in, PIA | TODO-0098; FR-WA-005/008; UC-08 |
| TP-1406 | AI marketing studio | **ODP-0009** provider; DEC-0012 governance; cost controls | TODO-0099; FR-AI-001–010; §15.5 |
| TP-1407 | Advertising & creator campaigns | SRS OD-016; contracts/compensation | TODO-0100; FR-BILL-007 |
| TP-1408 | Scale architecture review | measured load only | TODO-0101; DEC-0008; SRS §16.3–16.5 |
| TP-1409 | Market/localization expansion | OD-001/002/020; legal per market | TODO-0102; NFR-I18N-* |

---

## 18. Wave O — Operations & continuous improvement

| TP | Task | Traces |
|----|------|--------|
| TP-1501 | Monitoring/alerting/on-call operations | TODO-0103; NFR-OBS-001; OPS-* |
| TP-1502 | Backup/retention schedule operations | TODO-0104; DEC-0018; SRS §14–15 |
| TP-1503 | Periodic security & permission reviews | TODO-0105; SRS §15 |
| TP-1504 | Product-health & vendor-value reviews | TODO-0106; SRS §2.4, §19; success-metrics.md |
| TP-1505 | Documentation reconciliation per release | TODO-0107; AGENTS.md; TODO-0108–0119 (doc creation tasks fold into Waves A–K as each doc is needed — do not wait for Wave O to write security/ops docs) |
| TP-1506 | Backlog & traceability hygiene | keep implementation-todo.md, traceability.md, CHANGELOG.md, this plan synchronized every batch |

---

## 19. Cross-cutting rules (apply to every TP task)

- **No checkout, payments-for-goods, orders, delivery, returns, or service listings** — ever, without a formal
  scope-change decision (DEC-0002/0003; SRS §3.2; AGENTS.md §3).
- **Mockups are visual direction only** (`UI_mockup/` images do not authorize features).
- **Commercial values are configuration**, never constants (DEC-0006/0017).
- **Click ≠ inquiry ≠ sale**; AI never confirms sales (DEC-0005, FR-WA-004/007, CD-009).
- **Verified Business ≠ Certified Vendor** (DEC-0007) — and fix the permissions-model conflict before badge checks.
- **Module boundaries enforced** by `npm run check:boundaries`; modules talk through explicit interfaces only.
- **Every task updates docs + changelog**; tester acceptance is recorded separately and never assumed.
- **Synthetic data only** in seeds/demos; no real vendor data.
- **i18n-ready** all user-facing strings from first implementation (EN/FR per DEC-0020).

## 20. Immediate next actions (if approved to proceed)

1. TP-0001 → TP-0002 (source inventory + crosswalk) — unblocks honest "traced" claims everywhere.
2. TP-0003 decision pack — get Product Owner rulings on sub-stores-in-pilot, language ops, pilot publication
   policy, RPO/RTO wording (A4).
3. TP-0006/0007/0008 — finish engineering foundation (clean install, config module, CI).
4. Then Wave B migrations → Wave C identity → Wave D vendor → Wave E catalogue, in that order.

*This plan is a Proposed scheduling artifact. It creates no approvals; all Confirmed/Open/Deferred statuses remain
governed by the decision log, open-decisions register, and Product Owner.*
