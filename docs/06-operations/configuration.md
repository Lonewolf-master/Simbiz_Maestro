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
- `NGROK_API_URL` — optional, the local ngrok agent APIs, comma-separated. Default: ports 4040–4044 on `127.0.0.1`, because every `ngrok` started separately runs its own agent on the next free port from 4040. Change it only if an agent's web interface uses another address.
- `TRUST_PROXY` — optional, `loopback` or `false` (default). With `loopback` the API takes the client address from `X-Forwarded-For` when the request comes from this machine (the Vite proxy or an ngrok agent), so rate limits apply per visitor. Leave unset when the API is reached directly.
- `VENDOR_AUTO_ACTIVATE` — **removed** (DEC-0034). Vendor accounts are always `active` on onboarding; the store, not the vendor, waits for super-admin approval. The variable is ignored if still set. Sub-store exposure is a separate `platform_config` flag (`feature.substores`, seeded `false`).
- Account security and the admin portal (DEC-0040, DEC-0041, NFR-0084, NFR-0085):
  - `AUTH_CODE_PEPPER` — server key for the HMAC of one-time codes, recovery codes and sign-in identifiers. **Required in production**; outside production a labelled development-only key is used.
  - `MFA_ENCRYPTION_KEY` — 32 bytes (64 hex characters or base64) sealing authenticator-app secrets. **Required in production**. Changing it makes every enrolled authenticator unreadable, so staff must enrol again.
  - `ADMIN_ACCESS_TOKEN_TTL` (default `600`), `ADMIN_SESSION_MAX_SECONDS` (default `28800`, 8 h) and `ADMIN_IDLE_TIMEOUT_SECONDS` (default `1800`, 30 min) — admin portal session limits, positive integer seconds. These values are **Proposed** defaults.
  - `ADMIN_MFA_REQUIRED` — `true` or `false` (default). `false` (DEC-0046): staff sign in with email and password and can turn the authenticator app on from the portal's Security page; once on, every sign-in needs a code. `true`: every portal account must set up the app at sign-in. Whether production uses `true` is **Open**.
- Account email and SMS through Brevo (DEC-0057, FR-0210 to FR-0213):
  - `BREVO_API_KEY` — Brevo API key for email and SMS. Server-side only; never sent to the apps.
  - `EMAIL_DELIVERY` — `brevo`, `log` or `disabled`. The default is `brevo` when `BREVO_API_KEY` is set (except under `NODE_ENV=test`), otherwise `log` outside production and `disabled` in production. `log` writes the emails to the API log and is refused in production. `brevo` without a key aborts startup.
  - `EMAIL_FROM_ADDRESS` (must be a verified Brevo sender; when unset, the account's first active sender is used) and `EMAIL_FROM_NAME` (default `SiMBBiZ`).
  - `SMS_DELIVERY` — `brevo`, `log` or `disabled` (default). Off by default because every SMS is paid and the Brevo account has no SMS credits yet (**Open**). `log` is refused in production. `SMS_SENDER` — sender name, up to 11 letters and digits or 15 digits (default `SiMBBiZ`).
  - `EMAIL_VERIFICATION` — `required` or `off`. Default: `required` when `EMAIL_DELIVERY=brevo`. Applies only to email-and-password accounts created while it is on.
  - `WEB_APP_URL`, `ADMIN_APP_URL` — where links in emails point. When unset, links use the request's origin if the API trusts it (CORS list, localhost outside production, a live ngrok tunnel), else `http://localhost:5173` / `http://localhost:5174`. **Set both in production.**
  - `EMAIL_ASSET_BASE_URL` — public base address of the API for the logo images in emails. When unset, the app address used for the links is used (both apps forward `/api` to the API). Mail apps load the logo from the internet, so it shows only from a public address.
  - `DEFAULT_TIME_ZONE` — IANA zone (default `Africa/Douala`) used to choose the bright or dark email when the app did not send `X-Time-Zone`.
- WhatsApp Cloud API for one-time codes and the webhook (DEC-0042, DEC-0052, FR-0199, FR-0205):
  - `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` — all or none. With none set, the WhatsApp channel is off; a partial set aborts startup.
  - `WHATSAPP_CODE_DELIVERY` — `reply` (default) or `template`. `reply`: the person sends SiMBBiZ a ready-made WhatsApp message first, and the code comes back as a plain text reply, so no template is needed (DEC-0052). `template`: codes go out as an approved authentication template, and `WHATSAPP_OTP_TEMPLATE` is then required.
  - `WHATSAPP_BUSINESS_NUMBER` — optional, the business number people message, in international format. When unset, it is read from Meta (`display_phone_number`) with the access token. If neither works, WhatsApp is not offered.
  - `WHATSAPP_TEMPLATE_LANGUAGE` (default `en`) and `WHATSAPP_GRAPH_VERSION` (default `v23.0`).
  - `WHATSAPP_OTP_TEMPLATE` (template mode only) must name an approved **authentication** template with a copy-code button. In Meta's webhook settings, subscribe to the **messages** field: it carries both the delivery statuses and the messages people send. The webhook callback URL is `https://<public API host>/api/v1/webhooks/whatsapp`, with the verify token above; Meta signs each delivery with the app secret.
- Google sign-in (DEC-0043, FR-0200, FR-0201):
  - `FIREBASE_SERVICE_ACCOUNT_PATH` — path to the Firebase service-account JSON used to verify Google ID tokens. In development, `backend/firebase-admin/firebaseConfig.json` is used when present.
  - `FIREBASE_SERVICE_ACCOUNT_JSON` — alternatively, the JSON text can be supplied as a secret environment variable (for hosts that do not provide a secret file mount). It is validated at startup and must never be logged.
  - Without either value, Google sign-in answers "unavailable". The service-account key is a secret and must never be committed or logged.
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
5. The admin portal works the same way (DEC-0047): `ngrok http 5174`. Its API calls go through its own `/api` proxy, so no URL is configured anywhere. Both tunnels can run at once, as two `ngrok` commands or as two endpoints of one: each server reads every local agent (4040–4044) and accepts only the tunnels that forward to its own port, so the web app answers only on the 5173 tunnel and the portal only on the 5174 tunnel; the other tunnel's address gets 403. The tunnel exposes the staff sign-in page while it runs; stop it when you are done.
6. Only if the API gets its own tunnel (`ngrok http 4001`): set `VITE_API_ORIGIN` to that URL in `frontend/.env.local` and restart Vite. That URL is not discovered automatically by the web app; update it when it changes.

Shared product and store links show a preview card (image, name, description) in WhatsApp and other apps when they point at the tunnel (DEC-0059). Link-preview apps are not shown ngrok's warning page. Links to `localhost` cannot be previewed. Visitors see ngrok's warning page once when they open the link. API calls send `ngrok-skip-browser-warning`, so they are not interrupted by it. Cloudinary uploads go from the browser straight to Cloudinary and do not pass through the tunnel.
- The PostgreSQL pool currently has code-defined connection/pool limits (`src/platform/database/pool.ts`); they are not independently configurable.
- Root `.env` supplies local Compose database settings. Compose binds PostgreSQL to loopback; production database hosting, app containers, provider credentials, and deployment topology remain unselected.
- No secret values belong in version control; `.env.example` files are templates only.

## Link previews for shared links (DEC-0059)

- The web app's dev server and `vite preview` serve `/product/{slug}` and `/store/{slug}` with Open Graph tags (`tooling/vite/link-preview.ts`). The data comes from the API's `GET /api/v1/link-preview` through `SIMBIZ_API_PROXY_TARGET` (default `http://127.0.0.1:4001`); when the API does not answer within 2.5 seconds, the page gets the SiMBBiZ card.
- `SIMBIZ_PUBLIC_WEB_URL` (optional, in Vite's environment) is the public address used in the tags' absolute links. When unset, the address the request came to is used.
- **Vercel support (DEC-0063; deployment pending):** `frontend/vercel.json` routes these paths to `frontend/api/preview.ts`, which fetches the API preview and injects the tags into `index.html`. Set `SIMBIZ_API_ORIGIN=https://simbizapi.vercel.app` for Production and Preview on the public-web Vercel project. The production app domain and live social-preview behavior still need deployment verification.

## Vercel web and admin deployment (DEC-0063; project setup pending)

- Create separate Vercel projects for `frontend` and `admin`, with each app directory as its Root Directory. Enable **Include source files outside of the Root Directory in the Build Step**, because both workspaces import shared code from `packages/` and `tooling/`. Use the Vite framework preset, `npm run build`, and `dist` as the output directory; let Vercel detect the npm workspace lockfile at the repository root.
- `frontend/vercel.json` and `admin/vercel.json` rewrite `/api/v1/*` to the Production API at `https://simbizapi.vercel.app/api/v1/*`; both also fall back to `index.html` for client-side routes. The public app's `/api/preview` is not covered by the API rewrite and continues to use the frontend's own serverless function. Leave `VITE_API_ORIGIN` unset so browser requests use their app's same origin.
- **Preview data boundary (confirmed in DEC-0063):** Preview and Production deployments both use the Production API. Keep Vercel Preview Deployment Protection enabled. Preview activity can read or change Production data; a separate staging API/database is deferred.
- The frontend project needs `SIMBIZ_API_ORIGIN=https://simbizapi.vercel.app` in both Production and Preview for social-link previews. If Google sign-in is enabled, configure the public Firebase web values as `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, and `VITE_FIREBASE_MESSAGING_SENDER_ID`; add the frontend's Vercel domain to Firebase Authorized Domains. Do not configure these as backend secrets.
- After Vercel assigns the app domains, set the API's `WEB_APP_URL` and `ADMIN_APP_URL` to the exact respective origins. Same-origin rewrites do not require browser CORS; configure `CORS_ALLOWED_ORIGINS` only if a separate browser client calls the API directly.
- The API is deployed and its `/api/v1/live` and `/api/v1/health` endpoints returned 200 on 2026-12-31. The frontend and admin Vercel projects, domain-specific API URLs, and their live route behavior remain unverified until configured in an authenticated Vercel account.

## Vercel API deployment and scheduled work

- PostgreSQL is not hosted directly by Vercel. A provider such as Neon can be provisioned through the Vercel Marketplace. Use the pooled PostgreSQL URL for API requests; use a direct URL for one-off migrations.
- On Vercel, the API skips in-process interval workers and exposes `GET /api/cron/retention` and `GET /api/cron/store-suspensions`, protected by `Authorization: Bearer <CRON_SECRET>`; if set, `CRON_SECRET` must be at least 32 characters. No schedule is defined yet. The store-suspension worker currently runs every minute; choose Vercel Pro scheduling or an external scheduler before production. Vercel Hobby only supports daily Cron Jobs.
- Deployment is **not fully verified until** frontend/admin projects, domain-specific URLs, Firebase/Cloudinary/Brevo/WhatsApp integrations, schedules, and app/API routes have been tested on the actual deployment domains. Never upload `.env` or commit secret values.

## Request context and logging

- Every request receives an `X-Request-Id`: a safe inbound value is preserved, anything missing or unsafe is replaced with a generated UUID, and the value is echoed on the response and included in error envelopes (`error.requestId`) and structured logs.
- One JSON log line (`event: "http_request"`) is emitted per request with method, route template (never raw paths containing identifiers), status, duration, and request ID. No bodies or PII are logged.

## Change controls

Configuration changes require review for secret exposure, safe defaults, compatibility, migration sequencing, feature-flag scope, and rollback. Unresolved currency, limits, plans, retention, hosting, and provider choices remain configurable and are not silently hard-coded.

## Traceability

SRS §§6, 10.4, 16; `DEC-0006`; `DEC-0038`, NFR-0079; `DEC-0040`–`DEC-0043`, `DEC-0046`, `DEC-0047`, FR-0198–FR-0201, NFR-0084–NFR-0086; `DEC-0057`, FR-0210–FR-0213; TODO-0013, TODO-0046, TODO-0081, TODO-0114.
