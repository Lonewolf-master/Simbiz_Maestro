# Configuration

## Status

**Draft operational guidance.** The API now validates its environment at startup and fails fast on invalid required values. Production values, hosting, retention, and commercial parameters remain open.

## Current configuration

- `backend/src/platform/config/config.ts` loads and validates environment variables once at process start (`server.ts`). Invalid or missing required values abort startup with a structured `config_invalid` log event and a non-zero exit.
- Required: `DATABASE_URL` — must be a valid `postgres://`/`postgresql://` connection URL.
- `PORT` — optional, integer 1–65535, defaults to `4001`.
- `NODE_ENV` — optional, one of `development`, `test`, `production`; defaults to `development`.
- `JWT_SECRET`, `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL` (positive integer seconds).
- Media (task T10, DEC-0016 — consumed by `backend/src/modules/media/`):
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — all three required for the real Cloudinary provider (signed uploads; the API secret never leaves the server). When absent, the labelled non-production **mock provider** is used automatically.
  - `MEDIA_PROVIDER` — `auto` (default), `cloudinary`, or `mock`; forces provider selection. `mock` is rejected when `NODE_ENV=production`, and the module also refuses to resolve mock in production without credentials.
  - `MEDIA_MAX_UPLOAD_BYTES` — per-file upload cap, default `10485760` (10 MiB), max 500 MiB.
  - `MEDIA_UPLOAD_TTL_SECONDS` — upload-ticket lifetime, default `900`.
  - `MEDIA_MAX_VIDEO_SECONDS` — longest accepted video for posts and statuses, default `30`, max `600` (DEC-0037). Enforced on the length Cloudinary measures, with 0.5 s tolerance.
  - `MEDIA_AUTO_APPROVE` — when `true`, confirmed uploads are stored `approved` instead of `pending`, bypassing the moderation gate. **Dev/test only; keep unset/false in production.** Set to `true` in the local development `.env` while there is no moderation screen (DEC-0037).
- `VENDOR_AUTO_ACTIVATE` — **removed** (DEC-0034). Vendor accounts are always `active` on onboarding; the store, not the vendor, waits for super-admin approval. The variable is ignored if still set. Sub-store exposure is a separate `platform_config` flag (`feature.substores`, seeded `false`).
- `backend/.env` is loaded automatically by the `dev`/`start`-adjacent npm scripts via `--env-file-if-exists`; `backend/.env.example` documents every supported variable. The API listens on `127.0.0.1` only.
- The Vite dev server proxies relative `/api` requests to `127.0.0.1:4001`.
- The PostgreSQL pool currently has code-defined connection/pool limits (`src/platform/database/pool.ts`); they are not independently configurable.
- Root `.env` supplies local Compose database settings. Compose binds PostgreSQL to loopback; production database hosting, app containers, provider credentials, and deployment topology remain unselected.
- No secret values belong in version control; `.env.example` files are templates only.

## Request context and logging

- Every request receives an `X-Request-Id`: a safe inbound value is preserved, anything missing or unsafe is replaced with a generated UUID, and the value is echoed on the response and included in error envelopes (`error.requestId`) and structured logs.
- One JSON log line (`event: "http_request"`) is emitted per request with method, route template (never raw paths containing identifiers), status, duration, and request ID. No bodies or PII are logged.

## Change controls

Configuration changes require review for secret exposure, safe defaults, compatibility, migration sequencing, feature-flag scope, and rollback. Unresolved currency, limits, plans, retention, hosting, and provider choices remain configurable and are not silently hard-coded.

## Traceability

SRS §§6, 10.4, 16; `DEC-0006`; TODO-0013, TODO-0046, TODO-0081, TODO-0114.
