# Local Goods Platform — Engineering Workspace

This repository contains the engineering workspace for **SiMBBiZ**, the Local Goods Discovery & Vendor Commerce
Platform: an Express + PostgreSQL API, a React/Vite PWA, and a separate admin portal for staff. It is **not** an accepted pilot product. The SRS v0.1 is
still a working baseline pending formal approval, and implemented features have not passed tester acceptance.

The approved workspace direction is recorded in
[`docs/00-governance/decision-log.md`](./docs/00-governance/decision-log.md) as DEC-0021–DEC-0023; the UI
enhancement decisions are DEC-0024–DEC-0039, and the admin portal, sign-in and styling decisions are
DEC-0040–DEC-0050. Several of these keep individual parts as Proposed or Open, so check each entry's status
(DEC-0025 is still proposed; DEC-0028 and DEC-0032 are superseded).
Product requirements and scope remain governed by the SRS, approved decision log, and
[`AGENTS.md`](./AGENTS.md), not by this scaffold or UI mockups.

## Approved engineering baseline

- **Backend:** TypeScript, Node.js LTS, Express, API-first JSON MVC.
- **Frontend:** React + Vite, with the PWA foundation.
- **Repository:** npm workspaces: `backend/`, `frontend/`, `admin/` (staff portal, DEC-0040) and
  `packages/ui-theme/` (shared tokens, themes, icons and wordmark).
- **Database:** PostgreSQL for local development through Docker Compose only. Production hosting and deployment
  topology are not selected.
- **Architecture:** modular monolith. Backend modules may not import each other (`npm run check:boundaries`).

These are workspace decisions, not approval of a pilot feature set. Buyer checkout, product payments, orders,
delivery, and fulfillment remain outside the approved product scope.

## Requirements and decision sources

- [Working SRS v0.1](./Local_Goods_Platform_SRS_v0.1.md) — primary requirements baseline; formal approval pending.
- [Decision log](./docs/00-governance/decision-log.md) — confirmed decisions, including the implementation direction.
- [Architecture](./docs/02-domain-design/architecture.md) — target boundaries and current scaffold evidence.
- [Implementation plan](./IMPLEMENTATION_PLAN.md) — synthesis and decision gates; not a replacement for the backlog.
- [Delivery backlog](./docs/08-delivery/implementation-todo.md) — stable TODO IDs and acceptance evidence.
- [Documentation index](./docs/README.md) — canonical project documentation.

Requirement-level traceability has not been fully audited. Do not treat the documentation set or scaffold as proof of
complete SRS coverage.

## Prerequisites

- Node.js LTS compatible with the repository `engines` declaration.
- npm version listed in the root `package.json`.
- Docker Desktop with Docker Compose, only if using the local PostgreSQL service.

## Local setup (PowerShell)

From the repository root:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
npm ci
npm run db:up
npm run db:migrate --workspace @simbiz/backend
npm run dev
```

`npm run dev` starts three servers:

| Server | URL |
|---|---|
| Web app (PWA) | `http://localhost:5173` |
| Admin portal | `http://localhost:5174` |
| Express API | `http://127.0.0.1:4001` |

Both Vite servers proxy relative `/api` requests to the API. If the API is not running, the proxy answers
`503 API_UNREACHABLE` with a readable message and prints a hint in the terminal, rather than a bare 502.

- `GET /api/v1/live` — process liveness; does not depend on PostgreSQL.
- `GET /api/v1/health` — readiness; returns unavailable when PostgreSQL cannot be reached.
- `/api-docs` (Swagger UI) and `/openapi.json` on the API — enabled outside production (`API_DOCS_ENABLED`).

To sign in to the admin portal, create the first Super Admin. Set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` in
`backend/.env`, then run `npm run db:seed-super-admin -w @simbiz/backend`. Staff sign in with email and password; the
authenticator app is optional unless `ADMIN_MFA_REQUIRED=true` (DEC-0046).

Optional integrations stay off or use local stand-ins until configured:

- **Google sign-in (DEC-0043):** set `VITE_FIREBASE_*` in `frontend/.env.local`. On the API side, set
  `FIREBASE_SERVICE_ACCOUNT_PATH`; in development, `backend/firebase-admin/firebaseConfig.json` is used when present.
  Never commit either file.
- **Media (DEC-0037):** `CLOUDINARY_*`; a mock provider is used when these are absent.
- **Account codes (DEC-0042):** `WHATSAPP_*`, with an email fallback.
- **ngrok (DEC-0038, DEC-0047):** for local testing only. The API (`CORS_ALLOW_NGROK`) and both Vite servers accept
  the tunnels your local ngrok agent reports, so no tunnel URL is hardcoded.

See [`docs/06-operations/configuration.md`](./docs/06-operations/configuration.md) for every setting.

The Compose database port is bound to `127.0.0.1`. The example credentials are for local development only. Replace
them for personal use; never reuse them outside the local machine. `npm run db:down` stops the service but retains its
named data volume.

## Workspace commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run the API, web app and admin portal development servers |
| `npm run dev:api` / `npm run dev:web` / `npm run dev:admin` | Run one development server |
| `npm run share:web` | Build the web app and serve it on port 4173 (for an ngrok tunnel) |
| `npm run build` | Build every workspace |
| `npm test` | Run the backend API test suite (needs local PostgreSQL). It recreates and migrates a separate `<name>_test` database each run (or uses `TEST_DATABASE_URL`), so the development data is never touched |
| `npm run db:seed-super-admin -w @simbiz/backend` | Create or reset the first Super Admin from `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` |
| `npm run db:seed-demo -w @simbiz/backend` | Add the demo catalogue: 100 published products with images in six demo stores (DummyJSON mock data; safe to rerun) |
| `npm run lint` | Lint every workspace |
| `npm run typecheck` | Type-check every workspace |
| `npm run check:boundaries` | Check relative imports across backend module folders |
| `npm run db:up` / `npm run db:down` | Start/stop local PostgreSQL |

`npm run db:down` does not delete database data. No production deployment or production secrets are included.

## Scope and implementation status

Implemented, but not yet accepted by testers:

- **Identity:** registration, sign-in, password reset, sessions, profile photo, notification preferences. Google
  sign-in and sign-up through Firebase, with account linking and a second-device check on first sign-up (DEC-0043).
  One-time account codes over WhatsApp or email (DEC-0041, DEC-0042).
- **Admin portal:** staff sign-in with an optional authenticator app (TOTP), recovery, staff and ambassador accounts,
  store approval, catalogue, audit log and monitoring. It has a Material look with bright, dark and match-device
  modes (DEC-0040, DEC-0046, DEC-0049).
- **Vendors and stores:** onboarding, a main store plus sub-stores, branding, and Vendor Studio (overview,
  products, posts and status, stores).
- **Catalogue and discovery:** categories with dynamic attributes, products with variants and media, storefronts,
  search, Home and Explore collections, and a `popular` / trending ranking (DEC-0025, proposed).
- **Social:** follows, likes, saves, comments and reviews, all targeting stores and their products and posts
  (DEC-0029). Store posts carry vendor-selected placements (community, reels, status; DEC-0030). Also included:
  statuses, notifications and WhatsApp contact.
- **Media:** Cloudinary signed uploads with a 30-second video limit (mock provider when credentials are absent).
  Uploads stay `pending` until moderated; see ODP-0012.
- **Web app look:** Google Sans font (DEC-0050), Material Symbols icons, and a set of themes, including Fox Bright,
  shared with the portal through `packages/ui-theme`.

Not implemented, or out of scope: buyer checkout, carts, payments, orders, delivery and fulfilment (out of scope,
DEC-0002); in-app chat (DEC-0024); sign-in with providers other than Google; the media moderation screen
(ODP-0012); personalised discovery; production hosting.

The PWA caches static application assets only; it does not cache API responses for offline browsing.

## Repository map

```text
backend/
  src/
    api/v1/                 API composition
    modules/                administration, analytics, catalogue, contact, discovery, health,
                            identity, media, messaging, posts, social, vendor (MVC per module)
    platform/               config, database (+ migrations, seeds), firebase, http, authz,
                            jobs, messaging, security
  test/                     node --test API suites
frontend/
  public/                   PWA icons and static assets
  src/app/                  Shell, routing, providers (query, auth, vendor, preferences), Google sign-in
  src/components/           Shared UI primitives
  src/features/             auth, catalogue, discovery, social, vendor
  src/styles/               Application styles (app.css, glass.css)
admin/
  src/                      Staff portal: auth, shell, pages, components, lib, styles.css
packages/ui-theme/          Shared design tokens and themes (themes.css), icons, wordmark
tooling/vite/               Shared Vite helpers: API proxy, ngrok host access
scripts/
  check-module-boundaries.mjs
docs/                       Product, domain, delivery, and governance documents
compose.dev.yaml            Local PostgreSQL only
```

## Security and contribution rules

Follow [AGENTS.md](./AGENTS.md) for traceability, explicit decision status, scope boundaries, and source authority.
Keep real `.env` files, `frontend/.env.local`, and Firebase service-account or web-config files out of version
control. Do not add product behavior inferred only from mockups. Update the
canonical docs and changelogs when approved decisions or implementation boundaries change.
