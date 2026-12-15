# Delivery Handoff — Start Here

This README is the agent handoff for implementation work. Read it at the beginning of each session, then read the current TODO and changelog before changing code or documentation.

## Required reading order for the next agent

1. [`../../AGENTS.md`](../../AGENTS.md) — mandatory traceability, authority, and decision-status rules.
2. [`../../master.prompt.md`](../../master.prompt.md) — project discovery and documentation-engineering instructions.
3. [`../../Local_Goods_Platform_SRS_v0.1.docx`](../../Local_Goods_Platform_SRS_v0.1.docx) — full-system source baseline; it is a working draft pending stakeholder approval.
4. [`../README.md`](../README.md) — current docs index and planned documentation areas.
5. [`source-inventory.md`](source-inventory.md) — source files, authority classification, current implementation evidence, and known coverage gaps.
6. [`implementation-todo.md`](implementation-todo.md) — authoritative implementation backlog (144 stable `TODO-XXXX` items).
7. [`CHANGELOG.md`](CHANGELOG.md) — chronological work log and previous-session handoff.
8. Check `git status --short --branch`, the current branch/PR state, and relevant source files before starting.

Do not rely on this README or changelog instead of the SRS, decision log, canonical requirements, or current implementation. Re-check them when a task depends on a product or architecture decision.

## Current handoff snapshot

| Snapshot field | Current value |
|---|---|
| Date | 2026-12-11 (UTC) |
| Branch | `arena/2ac0221c-simbiz-vitrigo` (active) |
| Latest committed implementation | `9add75f` — Merge PR #9, including the latest governance and implementation updates |
| PR #3 | Merged into `main` |
| PR #4 | Merged into `main`; frontend acceptance checkboxes remain open until the designated team tester reports test results |
| PR #5 | Merged into `main` — PostgreSQL/Docker/seed follow-on |
| PR #6 | Merged into `main`; acceptance TODOs remain open |
| PR #7 | Merged into `main`; MVC and price-filter update |
| PR #8 | Merged into `main`; API, schema, CI, and operations follow-on |
| PR #9 | Merged into `main`; decision-register and pilot-measures follow-on |
| Current PR | None; this active branch is synced to `main` |
| Local worktree | Latest pushed head is `9add75f`. Reconciliation edits to the backlog, decision register, root CHANGELOG, and handoff are uncommitted. Docker is unavailable in this sandbox; PGlite preview/test data is ephemeral. |

### Prototype already present

- `frontend/`: Vite + React responsive PWA; relative `/api/v1` calls are proxied to Express. `/api` remains a compatibility alias. Docker Compose directs the proxy to the `backend` service.
- `backend/`: Node.js + Express, PostgreSQL `pg` pool/repository, versioned SQL migration runner, and idempotent development-only demo seed.
- `docker-compose.yml` defines frontend, backend, and PostgreSQL 16 services. `.env.example` and `backend/.env.example` contain local placeholders; actual `.env` files are gitignored.
- Eight synthetic catalogue products, six categories, and disabled demo identities/vendors/stores are seeded by the local development setup. Public catalogue reads are database-backed and include pagination, sorting, price/availability/category-attribute filters, product details, and store search.
- Cloudinary SDK configuration and backend-only credential slots are present. Signed image uploads are not implemented; existing third-party sample photos are not copied to Cloudinary.
- Likes/saves remain local preview state. Authentication, vendor onboarding, authorization, product/media CRUD, real vendor contact, analytics pipelines, and admin moderation remain unimplemented.
- Product/store data and ratings in the prototype are illustrative and must never be represented as verified businesses, real inventory, or confirmed sales.

**Do not mark an implementation TODO complete merely because a UI or sample API exists.** Close a TODO only when its full acceptance evidence is met, tests pass, required documentation is updated, and the relevant authority-approved behavior is implemented.

## Backlog status and where to resume

- The end-to-end backlog is [`implementation-todo.md`](implementation-todo.md), with stable IDs currently through `TODO-0144`; the gateway/schema batch is defined and remains pending acceptance.
- Implementation status was reconciled against code and decisions: TODO-0008–0010 remain complete based on DEC-0017–0019; TODO-0048–0056, TODO-0058–0063 were reopened because their full scopes, approval gates, or acceptance evidence are not present. Checklist completion does not follow from a merged PR alone.
- `TODO-0121`–`TODO-0130` cover the discovery/PWA frontend slice from merged PR #4; leave their completion checkboxes open until acceptance by the designated team tester is recorded. `TODO-0131`–`TODO-0134` cover the PostgreSQL/Docker/Cloudinary demo catalogue in merged PR #5; implementation merge does not replace the required acceptance. The new API gateway/pilot schema follow-on also remains unaccepted and must not close broader production parent TODOs.
- TODO-0005 remains open by explicit direction (sub-store pilot placement unresolved). TODO-0006 is accepted as a provisional pilot-measures baseline; TODO-0007 is partially resolved (English and French at launch) but translation ownership, user-generated text handling, fallback, and implementation remain open. DEC-0017–0019 resolve TODO-0008–0010. TODO-0001 source inventory is drafted and awaiting document-viewer review; TODO-0002–0004 remain open. Do not silently skip or close those governance tasks.
- Create the requested PR only after all ten active tasks have working frontend behavior and the user has received one browser-preview test per task.
- The plan records known blockers, including the SRS/documentation open-decision numbering mismatch and the pilot timing conflict for sub-stores. Documentation targets once marked Planned are now present, but related review/traceability tasks remain open.
- Work not dependent on an open decision may continue, consistent with `AGENTS.md` and `master.prompt.md`.

## Ten-TODO batch and test protocol

1. Plan work in cohesive batches of **ten TODO IDs**, as requested by the user. List all ten IDs in the changelog and keep acceptance pending when the team has not tested them.
2. Before coding, identify each TODO's evidence and define task-specific tests. Never mark a blocked or partial task complete merely to reach ten; record the blocker and continue with the unblocked items in the batch.
3. Run supporting automated checks internally. For application TODOs, provide exact acceptance steps to the designated team tester using the frontend preview or Swagger UI where appropriate. For documentation-only TODOs, use the document viewer. Implementation may continue while acceptance is pending.
4. Give the designated team tester a separate acceptance test for **each of the ten TODOs**. Keep acceptance status pending until the tester reports a result; do not block the next batch on pending acceptance.
5. A documentation-only, infrastructure-only, or backend-only task may have no frontend-observable behavior. Do not invent a UI success; use the task-appropriate review surface and record the limitation.
6. Add implementation evidence for the batch to `CHANGELOG.md` after the required automated checks pass. Record tester acceptance separately when available; do not mark a TODO fully complete until all required evidence exists.
7. Do not commit or push unrelated/unreviewed work as part of the ten-task batch. Preserve the current branch and verify its PR state before creating another PR.

## Developer commands

From the repository root, start PostgreSQL separately for local development, then use npm:

```sh
cp backend/.env.example backend/.env
# Set DATABASE_URL to localhost:5432 for the local PostgreSQL container.
npm run db:migrate
npm run db:seed
npm run dev
npm test                  # frontend and backend tests
npm run build             # frontend production build
```

Docker Compose is reserved for server deployment and serves Vite on port 5173, Express on port 4000, and PostgreSQL on port 5432. The browser uses relative `/api/v1` URLs. Database migrations run before the development-only idempotent seed. The application containers run as the non-root `node` user and expose health checks. Cloudinary credentials are optional for catalogue browsing; the upload route is not implemented.

## Handoff maintenance rules

At the end of each implementation session:

1. Update `implementation-todo.md` only with evidence-backed status changes; keep IDs stable.
2. Append a dated entry to [`CHANGELOG.md`](CHANGELOG.md): summary, files/areas changed, tests/builds actually run, commit/PR state, unresolved decisions, and the exact next task ID.
3. Update this README's snapshot only when branch, commit/PR, worktree, backlog count, or next task changes.
4. Report any mismatch between a source document, README/index, backlog, and implementation instead of papering it over.
5. Keep scope guards visible: physical goods only; no buyer checkout/payments/orders/delivery; WhatsApp click is not proof of inquiry/sale; training certification is not business verification.
