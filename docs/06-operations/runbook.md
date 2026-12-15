# Operations Runbook

## Status

**Initial local-development runbook.** Production incident ownership, on-call coverage, provider escalation, and approved recovery targets remain open.

## Local startup and health

1. Start the approved PostgreSQL database container if needed.
2. Run `npm run db:migrate` and `npm run db:seed` when synthetic data is required.
3. Run `npm run dev` for the local frontend/API workflow.
4. Check `/api/live` for process liveness, `/api/health` for database readiness, and `/api/docs/` for Swagger UI.
5. On SIGTERM/SIGINT, the API stops accepting new connections and closes idle connections, drains active HTTP requests, then stops the discovery-retention scheduler and waits for in-flight maintenance before closing the PostgreSQL pool. A 10-second shutdown deadline forces connection closure and a non-zero exit if graceful shutdown stalls; this is an implementation safeguard, not an approved service-level objective.

## Common failures

- Port conflict: update the local port configuration and frontend proxy consistently.
- Database unavailable: inspect the dedicated container, `DATABASE_URL`, and readiness before restarting the API.
- Migration failure: preserve the failed migration output, do not edit an applied migration, and resolve forward/recovery sequencing before traffic.
- Catalogue errors: use the request ID from the response/log and avoid exposing database details to users.

## Incident controls still required

Define severity, owner, communication, privacy/security escalation, abuse handling, provider outage response, backup restore, post-incident review, and support handoff after the relevant decisions are approved.

## Traceability

SRS §§16–17, 19; TODO-0084, TODO-0090–0091, TODO-0103–0105, TODO-0118.
