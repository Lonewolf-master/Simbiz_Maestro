# Database Migrations

## Status

**Draft implementation guidance.** This document describes the current runnable catalogue schema and does not approve unresolved hosting, backup, retention, or release-scope decisions.

## Current local database

Local development runs the frontend and API through npm. PostgreSQL may run in the dedicated `simbiz-vitrigo-postgres` Docker container on `localhost:5432`; Docker Compose remains a deployment topology. The development database uses the credentials in `backend/.env.example` and must never contain production data.

## Migration order

The runner reads `backend/db/migrations/*.sql` in lexical order and records applied filenames in `schema_migrations`.

| Migration | Scope | Status |
|---|---|---|
| `0001_initial_catalogue.sql` | Users, vendors, stores, categories, products, and catalogue indexes | Implemented |
| `0002_pilot_core_domains.sql` | Variant/media metadata and social/review persistence foundations | Implemented persistence only; APIs not implemented |
| `0003_category_attributes.sql` | JSONB category schemas and product attributes | Implemented persistence/seed foundation; write validation API not implemented |
| `0004_core_data_invariants.sql` | Non-empty catalogue identifiers and uppercase currency constraints | Implemented database constraints |
| `0005_store_hierarchy_integrity.sql` | Same-vendor parent/sub-store trigger | Implemented database constraint |
| `0006_product_availability.sql` | Public product availability state and index | Implemented database constraint/read foundation |
| `0007_filterable_category_attributes.sql` | Marks approved scalar category attributes as filterable; array fields remain excluded from exact-match filtering | Implemented seed/schema metadata for discovery filters |
| `0008_discovery_daily_metrics.sql` | Anonymous daily discovery/no-result counters bucketed by canonical category; configurable archive/delete lifecycle defaults to 2/7 years | Implemented persistence foundation; downstream dashboards remain open |
| `0009_category_hierarchy.sql` | Adds parent-category self-reference, active-child index, self-parent check, and cycle prevention | Supports category/subcategory browse without inventing taxonomy labels |

## Execution rules

- Run `npm run db:migrate` with the target `DATABASE_URL` before starting application traffic.
- Each migration runs in its own database transaction. A failure rolls back that migration and leaves its filename unapplied.
- Re-running the command skips filenames already recorded in `schema_migrations`.
- Review foreign keys, indexes, constraints, seed compatibility, and deployment sequencing before adding a migration.
- Do not edit an applied migration. Add a new forward migration for corrections or compatibility changes.
- Backward-incompatible changes require an expand/migrate/contract plan and an approved release decision.

## Recovery boundary

The current runner provides transactional migration rollback for a failed migration, not production database restore. Backup frequency, restore testing, RPO/RTO, and production rollback ownership remain open under TODO-0009, TODO-0010, and TODO-0117.

## Verification

The backend database tests apply all migrations twice against PGlite and verify that the second run skips them. Local PostgreSQL execution is additionally verified through the seeded catalogue environment. These checks do not constitute production backup or restore acceptance.
