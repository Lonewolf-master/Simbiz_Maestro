# Audit and Observability

## Status

**Partially implemented baseline.** Request logging and request IDs exist for the current API; domain audit events, metrics, traces, dashboards, alert ownership, and retention are planned.

## Current implementation

Structured request/error logs include event, request ID, method, route template, status, duration, and allow-listed error type/code metadata; they do not serialize exception messages or raw request paths. Caller request IDs are bounded and sanitized. Idle PostgreSQL client errors use the same safe metadata. In-process request aggregates track count, duration total, and server-error count by bounded method/route/status labels; the API process emits and resets an aggregate JSON log batch every 60 seconds and on shutdown. They are not exposed on a public endpoint; durable export, dashboarding, and alerting still require an approved monitoring destination. The logging path must not be extended with credentials, message bodies, query strings, or unnecessary personal data.

## Required audit/event model

Approved domain events should record event/version/time, actor or anonymous session class, target, source surface, constrained properties, privacy class, retention, retry/idempotency, and producer/consumer. Sensitive administrative actions require actor, action, target, reason, time, and append-only history.

## Operations still required

Define metrics, health dashboards, error/latency alerts, security-event monitoring, redaction review, retention, on-call ownership, incident escalation, and restore evidence after capacity, privacy, hosting, and retention decisions are approved.

## Traceability

SRS §§13, 15–17; `NFR-OBS-*`, `SEC-*`, `OPS-*`; TODO-0019, TODO-0073–0078, TODO-0084, TODO-0103–0105, TODO-0113.
