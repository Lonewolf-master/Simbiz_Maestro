# Operations Runbook

## Status

**Initial local-development runbook.** Production incident ownership, on-call coverage, provider escalation, and approved recovery targets remain open.

## Local startup and health

1. Copy `.env.example` to `.env` and `backend/.env.example` to `backend/.env`.
2. Run `npm install`, then start local PostgreSQL with `npm run db:up`.
3. Run `npm run dev` for the local frontend/API workflow. Apply database migrations first with `npm run db:migrate` (from `backend/`) when migration files exist; check `npm run db:migrate:status`.
4. Check `/api/v1/live` for process liveness and `/api/v1/health` for database readiness. Responses echo an `X-Request-Id` correlation header; unmatched routes return a `NOT_FOUND` envelope containing `error.requestId`.
5. On SIGINT/SIGTERM, the API stops accepting new connections and closes the PostgreSQL pool after HTTP connections drain; a 10-second deadline forces HTTP connection closure. This is a local implementation safeguard, not an approved service-level objective.

## Common failures

- Port conflict: update `PORT` in `backend/.env` and the frontend proxy consistently.
- Invalid configuration: startup aborts with a `config_invalid` log event naming the offending variable; fix `backend/.env` (see `docs/06-operations/configuration.md`).
- Database unavailable: inspect the dedicated container (`npm run db:logs`), `DATABASE_URL`, and readiness before restarting the API.
- Migration failure: preserve the failed migration output, do not edit an applied migration, and resolve forward/recovery sequencing before traffic.
- Readiness failure: inspect local PostgreSQL status and `DATABASE_URL`; liveness may remain healthy while readiness returns 503.
- No catalogue API or sample records are available in this scaffold; only liveness/readiness endpoints exist.

## Incident controls still required

Define severity, owner, communication, privacy/security escalation, abuse handling, provider outage response, backup restore, post-incident review, and support handoff after the relevant decisions are approved.

## Traceability

SRS §§16–17, 19; TODO-0084, TODO-0090–0091, TODO-0103–0105, TODO-0118.
