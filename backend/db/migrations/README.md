# Database migrations

Plain SQL migration files applied by `backend/src/platform/database/migrations/migrate.ts`
(compiled to `dist/platform/database/migrations/migrate.js`).

## Naming

- `NNNN_description.up.sql` — forward migration (required).
- `NNNN_description.down.sql` — optional reverse migration used by `npm run db:migrate:down`.

`NNNN` is a zero-padded sequence number; files run in lexical order. Do not edit a
migration after it has been applied — add a new forward migration instead.

## Commands (run from `backend/`)

- `npm run db:migrate` — apply pending `up` migrations in order, each in its own transaction.
- `npm run db:migrate:status` — list applied and pending migrations.
- `npm run db:migrate:down` — revert the most recently applied migration that has a `.down.sql` file.

Applied filenames are recorded in the `schema_migrations` table, which the runner
creates automatically. See `docs/06-operations/migrations.md` for policy.
