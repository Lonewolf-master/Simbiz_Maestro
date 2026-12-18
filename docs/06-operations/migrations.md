# Database Migrations

## Status

**Implemented runner; no business schema migrations yet.** This document describes the migration tooling now present in this checkout. It does not approve unresolved hosting, backup, retention, or release-scope decisions, and it does not claim any product schema exists.

## Current local database

Local development runs the frontend and API through npm. PostgreSQL runs via `compose.dev.yaml` (`npm run db:up`) on `127.0.0.1:5433` by default (`POSTGRES_PORT` override); the connection string lives in `backend/.env` (`DATABASE_URL`). The development database uses the credentials in `backend/.env.example` and must never contain production data.

## Migration files

Migrations are plain SQL files in `backend/db/migrations/`:

- `NNNN_description.up.sql` — forward migration (required).
- `NNNN_description.down.sql` — optional reverse migration.

Files run in lexical (`NNNN`) order. The runner is `backend/src/platform/database/migrations/migrate.ts`, compiled to `dist/` like the rest of the API.

## Commands

Run from `backend/` (they load `backend/.env` automatically):

- `npm run db:migrate` — apply all pending `up` migrations.
- `npm run db:migrate:status` — print applied/pending filenames as structured JSON.
- `npm run db:migrate:down` — revert the most recently applied migration that ships a `.down.sql` file.

## Execution rules

- Run `npm run db:migrate` with the target `DATABASE_URL` before starting application traffic.
- Applied filenames are recorded in `schema_migrations`, which the runner creates automatically (`filename` primary key, `applied_at` timestamp).
- Each migration runs inside its own database transaction together with its `schema_migrations` record. A failure rolls back that migration and leaves it unapplied; earlier committed migrations stay applied.
- Re-running `db:migrate` skips filenames already recorded in `schema_migrations` (verified idempotent by automated tests).
- Review foreign keys, indexes, constraints, seed compatibility, and deployment sequencing before adding a migration.
- Do not edit an applied migration. Add a new forward migration for corrections or compatibility changes.
- Backward-incompatible changes require an expand/migrate/contract plan and an approved release decision.

## Recovery boundary

The runner provides transactional rollback for a failed migration and best-effort `down` reversals for migrations that ship `.down.sql` files. It is not a production restore mechanism. Backup frequency, restore testing, RPO/RTO, and production rollback ownership remain open under TODO-0009, TODO-0010, and TODO-0117.

## Verification

`backend/test/migrations.test.mjs` proves apply → status → idempotent re-run using temporary probe migrations, and repeats apply/status against `backend/db/migrations` on the real development database (skipped when PostgreSQL is unreachable). These checks do not constitute production backup or restore acceptance.
