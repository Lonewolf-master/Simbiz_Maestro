# Delivery Handoff — Start Here

This README is the agent handoff for implementation work. Read it at the beginning of each session, then read the current TODO and changelog before changing code or documentation.

## Required reading order for the next agent

1. [`../../AGENTS.md`](../../AGENTS.md) — mandatory traceability, authority, and decision-status rules.
2. `master.prompt.md` — referenced project instructions; **missing from this checkout**. Do not infer its contents.
3. [`../../Local_Goods_Platform_SRS_v0.1.docx`](../../Local_Goods_Platform_SRS_v0.1.docx) — full-system source baseline; it is a working draft pending stakeholder approval.
4. [`../README.md`](../README.md) — current docs index and planned documentation areas.
5. [`source-inventory.md`](source-inventory.md) — source files, authority classification, current implementation evidence, and known coverage gaps.
6. [`implementation-todo.md`](implementation-todo.md) — authoritative implementation backlog (144 stable `TODO-XXXX` items).
7. [`CHANGELOG.md`](CHANGELOG.md) — chronological work log and previous-session handoff.
8. Check `git status --short --branch`, the current branch/PR state, and relevant source files before starting.

Do not rely on this README or changelog instead of the SRS, decision log, canonical requirements, or current implementation. Re-check them when a task depends on a product or architecture decision.

The documentation index also references `doc_structure.md` and `CONTRIBUTING.md`; both are missing from this checkout. Their contents remain unresolved under TODO-0001/TODO-0011.

## Current handoff snapshot

| Snapshot field | Current value |
|---|---|
| Date | 2026-12-18 (local workspace inventory) |
| Branch | `secondary/test-branch` |
| Baseline commit | `2fab9e5` |
| PR state | Not checked during this workspace task |
| Local worktree | Contains pre-existing untracked documentation/SRS/mockup work and deleted mockup images, plus the current uncommitted workspace scaffold. Preserve unrelated work. |

Historical PR and prototype references in older changelog entries belong to other repository snapshots; they are not evidence that associated files or behavior exist on this branch.

### Current scaffold

- `frontend/`: React/Vite shell, same-origin `/api` development proxy, and static-asset PWA setup.
- `backend/`: TypeScript/Express JSON API with `GET /api/v1/live` and `GET /api/v1/health`, a PostgreSQL readiness adapter, and an API composition layer.
- `compose.dev.yaml`: local PostgreSQL only, bound to loopback. Production hosting and container topology are not selected.
- Catalogue is documented as the first planned business module but has no implementation, routes, schema, migrations, or sample records. No other business-domain code exists.
- No catalogue API, login, vendor administration, product CRUD, media upload, analytics, or moderation functionality exists.
- The PWA setup precaches static assets only; it does not cache API responses or provide offline catalogue browsing. PWA installability/browser acceptance is not yet verified.

**Do not mark an implementation TODO complete merely because a UI or sample API exists.** Close a TODO only when its full acceptance evidence is met, tests pass, required documentation is updated, and the relevant authority-approved behavior is implemented.

## Backlog status and where to resume

- The end-to-end backlog is [`implementation-todo.md`](implementation-todo.md), with stable IDs through `TODO-0144`. Phase 1 items are open or reopened where the current checkout lacks implementation or acceptance evidence.
- The previous handoff's feature status cannot be assumed on this branch. `TODO-0121` onward are not implemented here unless confirmed by current source files and tests.
- TODO-0005 remains open (sub-store pilot placement); TODO-0006 remains a provisional planning baseline; TODO-0007 is partially resolved by DEC-0020; TODO-0008–0010 refer to decisions recorded in DEC-0017–0019, but their acceptance state must be verified against backlog evidence.
- Preserve the ten-TODO batch and designated tester process; infrastructure-only and documentation-only work must use an appropriate review surface rather than an invented frontend success.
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

From the repository root, use PowerShell:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
npm ci
npm run db:up
npm run dev
npm test
npm run build
```

Compose starts PostgreSQL only and binds it to `127.0.0.1`. Vite normally serves on port 5173 and Express on
`127.0.0.1:4001`. There is no migration runner, seed, application container, Cloudinary configuration, or production
topology in this checkout.

## Handoff maintenance rules

At the end of each implementation session:

1. Update `implementation-todo.md` only with evidence-backed status changes; keep IDs stable.
2. Append a dated entry to [`CHANGELOG.md`](CHANGELOG.md): summary, files/areas changed, tests/builds actually run, commit/PR state, unresolved decisions, and the exact next task ID.
3. Update this README's snapshot only when branch, commit/PR, worktree, backlog count, or next task changes.
4. Report any mismatch between a source document, README/index, backlog, and implementation instead of papering it over.
5. Keep scope guards visible: physical goods only; no buyer checkout/payments/orders/delivery; WhatsApp click is not proof of inquiry/sale; training certification is not business verification.
