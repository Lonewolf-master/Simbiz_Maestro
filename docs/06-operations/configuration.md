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
- `CORS_ALLOWED_ORIGINS` — optional, comma-separated exact origins (scheme, host, optional port; no path or wildcard) allowed to call the API from another site, for example an ngrok tunnel URL (DEC-0038). Listed origins get `Access-Control-Allow-Origin` and preflights are answered `204`; credentials are never allowed. Empty by default.
- `CORS_ALLOW_NGROK` — optional, `true` or `false` (default). **Development only; refused when `NODE_ENV=production`.** Also allows the ngrok tunnels live on this machine: the API reads them from the local ngrok agent, so the tunnel URL never has to be entered. Other ngrok sites are refused; when ngrok is not running nothing extra is allowed (DEC-0038).
- `NGROK_API_URL` — optional, the local ngrok agent API, default `http://127.0.0.1:4040`. Change it only if the agent's web interface uses another address.
- `TRUST_PROXY` — optional, `loopback` or `false` (default). With `loopback` the API takes the client address from `X-Forwarded-For` when the request comes from this machine (the Vite proxy or an ngrok agent), so rate limits apply per visitor. Leave unset when the API is reached directly.
- `VENDOR_AUTO_ACTIVATE` — **removed** (DEC-0034). Vendor accounts are always `active` on onboarding; the store, not the vendor, waits for super-admin approval. The variable is ignored if still set. Sub-store exposure is a separate `platform_config` flag (`feature.substores`, seeded `false`).
- Account security and the admin portal (DEC-0040, DEC-0041, NFR-0084, NFR-0085):
  - `AUTH_CODE_PEPPER` — server key for the HMAC of one-time codes, recovery codes and sign-in identifiers. **Required in production**; outside production a labelled development-only key is used.
  - `MFA_ENCRYPTION_KEY` — 32 bytes (64 hex characters or base64) sealing authenticator-app secrets. **Required in production**. Changing it makes every enrolled authenticator unreadable, so staff must enrol again.
  - `ADMIN_ACCESS_TOKEN_TTL` (default `600`), `ADMIN_SESSION_MAX_SECONDS` (default `28800`, 8 h) and `ADMIN_IDLE_TIMEOUT_SECONDS` (default `1800`, 30 min) — admin portal session limits, positive integer seconds. These values are **Proposed** defaults.
  - `ADMIN_MFA_REQUIRED` — `true` or `false` (default). `false` (DEC-0046): staff sign in with email and password and can turn the authenticator app on from the portal's Security page; once on, every sign-in needs a code. `true`: every portal account must set up the app at sign-in. Whether production uses `true` is **Open**.
  - `EMAIL_DELIVERY` — `log` or `disabled`. `log` writes activation and reset codes to the API log and is refused when `NODE_ENV=production`; the default is `log` outside production and `disabled` in production. **No email provider is connected yet**, so in production email codes are not sent.
- WhatsApp Cloud API for one-time codes and the delivery-status webhook (DEC-0042, FR-0199):
  - `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `WHATSAPP_OTP_TEMPLATE` — all or none. With none set, the WhatsApp channel is off and the forgot-password page offers email only; a partial set aborts startup.
  - `WHATSAPP_TEMPLATE_LANGUAGE` (default `en`) and `WHATSAPP_GRAPH_VERSION` (default `v23.0`).
  - `WHATSAPP_OTP_TEMPLATE` must name an approved **authentication** template with a copy-code button. The webhook callback URL is `https://<public API host>/api/v1/webhooks/whatsapp`, with the verify token above; Meta signs each delivery with the app secret.
- Google sign-in (DEC-0043, FR-0200, FR-0201):
  - `FIREBASE_SERVICE_ACCOUNT_PATH` — path to the Firebase service-account JSON used to verify Google ID tokens. In development, `backend/firebase-admin/firebaseConfig.json` is used when present. Without it, Google sign-in answers "unavailable". The file is a secret: it is git-ignored and must never be committed or logged.
  - Frontend `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` and `VITE_FIREBASE_MESSAGING_SENDER_ID` in `frontend/.env.local` (read when Vite starts). Without them the Google button is hidden.
  - In the Firebase console, **Authentication → Settings → Authorized domains** must list every host that serves the web app: `localhost`, the current ngrok domain while testing, and the production domain.
- `SIMBIZ_API_PROXY_TARGET` (environment of the Vite dev server, web app and admin portal on port 5174) points the `/api` proxy at another local API (default `http://127.0.0.1:4001`), for example a second API on the test database. When that API is not running (not started, or stopped after a crash: `node --watch` restarts it only when a file changes), the proxy answers `503` with error code `API_UNREACHABLE`, the apps say the server can’t be reached, and the dev terminal prints `[api-proxy] … Is it running?`. Before this, the proxy answered a bare `502`.
- `backend/.env` is loaded automatically by the `dev`/`start`-adjacent npm scripts via `--env-file-if-exists`; `backend/.env.example` documents every supported variable. The API listens on `127.0.0.1` only.
- The Vite dev server proxies relative `/api` requests to `127.0.0.1:4001`; `vite preview` uses the same proxy.
- Frontend `VITE_API_ORIGIN` (in `frontend/.env.local`, read when Vite starts) — optional origin of an API on another site, for example its own ngrok tunnel. Unset: the app calls `/api/v1` on its own origin.

## Sharing through ngrok (testing only, DEC-0038)

1. Start the API and the web app: `npm run dev` for the development server (port 5173), or `npm run share:web` to build and serve the production preview on port 4173. The preview is recommended for a free tunnel: a first page needs about 27 requests instead of about 87, and the free tunnel drops some connections in a burst.
2. Run `ngrok http 5173` (or `ngrok http 4173`). Vite reads the live tunnel from the local ngrok agent and accepts its host name and CORS requests from it, with no configuration; other ngrok sites and unknown hosts are refused with 403. Set `NGROK_API_URL` in Vite's environment only if the agent's web interface is not on `http://127.0.0.1:4040`.
3. Set `CORS_ALLOW_NGROK=true` and `TRUST_PROXY=loopback` in `backend/.env` once. The API allows whichever tunnel ngrok is serving, so the URL that changes on every ngrok restart needs no configuration. (`CORS_ALLOWED_ORIGINS` still takes fixed origins, for example a reserved ngrok domain.) With one tunnel the app reaches the API through Vite on the same origin, so CORS is only exercised by cross-origin callers.
4. Check the port: ngrok must point at the port Vite actually printed. If another app already holds 5173, Vite moves to 5174 and the tunnel then shows the other app (or Vite's "Blocked request" page).
5. The admin portal works the same way (DEC-0047): `ngrok http 5174`. Its host check accepts only the live tunnels of the local agent, and its API calls go through its own `/api` proxy, so no URL is configured anywhere. The tunnel exposes the staff sign-in page while it runs; stop it when you are done.
6. Only if the API gets its own tunnel (`ngrok http 4001`): set `VITE_API_ORIGIN` to that URL in `frontend/.env.local` and restart Vite. That URL is not discovered automatically by the web app; update it when it changes.

Visitors see ngrok's warning page once when they open the link. API calls send `ngrok-skip-browser-warning`, so they are not interrupted by it. Cloudinary uploads go from the browser straight to Cloudinary and do not pass through the tunnel.
- The PostgreSQL pool currently has code-defined connection/pool limits (`src/platform/database/pool.ts`); they are not independently configurable.
- Root `.env` supplies local Compose database settings. Compose binds PostgreSQL to loopback; production database hosting, app containers, provider credentials, and deployment topology remain unselected.
- No secret values belong in version control; `.env.example` files are templates only.

## Request context and logging

- Every request receives an `X-Request-Id`: a safe inbound value is preserved, anything missing or unsafe is replaced with a generated UUID, and the value is echoed on the response and included in error envelopes (`error.requestId`) and structured logs.
- One JSON log line (`event: "http_request"`) is emitted per request with method, route template (never raw paths containing identifiers), status, duration, and request ID. No bodies or PII are logged.

## Change controls

Configuration changes require review for secret exposure, safe defaults, compatibility, migration sequencing, feature-flag scope, and rollback. Unresolved currency, limits, plans, retention, hosting, and provider choices remain configurable and are not silently hard-coded.

## Traceability

SRS §§6, 10.4, 16; `DEC-0006`; `DEC-0038`, NFR-0079; `DEC-0040`–`DEC-0043`, `DEC-0046`, `DEC-0047`, FR-0198–FR-0201, NFR-0084–NFR-0086; TODO-0013, TODO-0046, TODO-0081, TODO-0114.
