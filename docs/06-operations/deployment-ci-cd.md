# Deployment and CI/CD

## Status

**Draft delivery guidance.** Local npm development and CI checks are implemented; production host, domain, TLS, secrets provider, and release ownership remain decision-gated.

## Current workflow

- Local development uses `npm run dev`, with PostgreSQL optionally provided by the approved database container.
- CI installs from lockfiles, runs tests/build checks, validates Compose configuration, and runs the dependency audit.
- Docker Compose describes deployment topology; it is not required for normal local frontend/API development.
- Deployments must apply forward migrations before serving traffic, then verify liveness/readiness and rollback boundaries.

## Required release controls

Use reviewed changes linked to TODO/requirements, protected branches, secret injection outside images, migration compatibility review, health checks, release notes, rollback ownership, and approval before production promotion.

## Traceability

SRS §§6.2, 14, 16–17; `NFR-MAINT-*`, `NFR-PORT-*`; TODO-0013–0020, TODO-0090, TODO-0116.
