# Testing Strategy

## Status

**Draft delivery strategy.** Automated checks support the current prototype; pilot completion still requires approved acceptance, security, accessibility, performance, privacy, and operational evidence.

## Current automated checks

- Frontend Node tests cover the price-range helper.
- Backend tests cover gateway routes, request IDs, validation, OpenAPI/Swagger, migrations, seed repeatability, database constraints, categories, products, stores, variants, media, sorting, filtering, and pagination.
- Frontend production build, OpenAPI JSON parsing, and diff checks are run during development.

## Required levels

Add unit, integration/API, E2E, security, performance, accessibility, PWA/offline, migration/restore, and privacy tests linked to stable FR/NFR/BR/CON/AC/US IDs. Use synthetic fixtures; never seed real vendor data into public demo records.

## Acceptance boundary

Terminal checks are internal evidence. The designated team tester must review frontend, Swagger UI, or the appropriate document viewer before acceptance-dependent TODOs close.

## Traceability

SRS §17; `AC-*`, `NFR-*`; TODO-0015, TODO-0085–0093, TODO-0112.
