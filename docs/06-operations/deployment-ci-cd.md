# Deployment and CI/CD

## Status

**Draft delivery guidance.** Vercel is confirmed for the separate public web and admin deployments (DEC-0063), using Vercel-provided domains. The Production API is live and both app projects have been created; initial builds exposed missing Linux x64 optional native packages in the workspace lockfile. The fix passes clean Linux builds and both protected Preview deployments; Production release awaits the fix reaching `main`.

## Current workflow

- Local development uses `npm run dev`, with PostgreSQL optionally provided by the approved database container.
- CI installs from lockfiles, runs tests/build checks, validates Compose configuration, and runs the dependency audit.
- Docker Compose describes deployment topology; it is not required for normal local frontend/API development.
- Deployments must apply forward migrations before serving traffic, then verify liveness/readiness and rollback boundaries.
- The web and admin Vercel projects use their respective app directories as Root Directories, include shared workspace sources outside those directories, and build to `dist`.
- The root npm lockfile must retain the platform-specific optional binaries required by Vite/Rolldown for Vercel's Linux x64 builds; verify clean installs and builds when updating those dependencies.
- Both apps route `/api/v1/*` to the Production API. Preview deployments use Production data and must stay protected by Vercel Deployment Protection until a separate staging environment is approved and provisioned.

## Required release controls

Use reviewed changes linked to TODO/requirements, protected branches, secret injection outside images, migration compatibility review, health checks, release notes, rollback ownership, and approval before production promotion.

## Traceability

SRS §§6.2, 14, 16–17; `NFR-MAINT-*`, `NFR-PORT-*`; TODO-0013–0020, TODO-0090, TODO-0116.
