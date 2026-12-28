# Local Goods Platform — Engineering Workspace

This repository contains the engineering workspace for **SiMBBiZ**, the Local Goods Discovery & Vendor Commerce
Platform: an Express + PostgreSQL API and a React/Vite PWA. It is **not** an accepted pilot product. The SRS v0.1 is
still a working baseline pending formal approval, and implemented features have not passed tester acceptance.

The approved workspace direction is recorded in
[`docs/00-governance/decision-log.md`](./docs/00-governance/decision-log.md) as DEC-0021–DEC-0023; the UI
enhancement decisions are DEC-0024–DEC-0030 (DEC-0025 and DEC-0028 are still proposed).
Product requirements and scope remain governed by the SRS, approved decision log, and
[`AGENTS.md`](./AGENTS.md), not by this scaffold or UI mockups.

## Approved engineering baseline

- **Backend:** TypeScript, Node.js LTS, Express, API-first JSON MVC.
- **Frontend:** React + Vite, with the PWA foundation.
- **Repository:** npm workspaces (`backend/` and `frontend/`).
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

Open the Vite development URL shown in the terminal (normally `http://localhost:5173`). The Express API listens on
`http://127.0.0.1:4001`; the frontend proxies relative `/api` requests to it. Health endpoints:

- `GET /api/v1/live` — process liveness; does not depend on PostgreSQL.
- `GET /api/v1/health` — readiness; returns unavailable when PostgreSQL cannot be reached.

The Compose database port is bound to `127.0.0.1`. The example credentials are for local development only. Replace
them for personal use; never reuse them outside the local machine. `npm run db:down` stops the service but retains its
named data volume.

## Workspace commands

| Command | Purpose |
|---|---|
| `npm run dev` | Run the API and frontend development servers |
| `npm run dev:api` / `npm run dev:web` | Run one development server |
| `npm run build` | Compile the backend and build the frontend |
| `npm test` | Run the backend API test suite (needs local PostgreSQL). It recreates and migrates a separate `<name>_test` database each run (or uses `TEST_DATABASE_URL`), so the development data is never touched |
| `npm run db:seed-demo -w @simbiz/backend` | Add the demo catalogue: 100 published products with images in six demo stores (DummyJSON mock data; safe to rerun) |
| `npm run lint` | Lint both workspaces |
| `npm run typecheck` | Type-check both workspaces |
| `npm run check:boundaries` | Check relative imports across backend module folders |
| `npm run db:up` / `npm run db:down` | Start/stop local PostgreSQL |

`npm run db:down` does not delete database data. No production deployment or production secrets are included.

## Scope and implementation status

Implemented, but not yet accepted by testers:

- **Identity:** registration, sign-in, password reset, sessions, profile photo, notification preferences.
- **Vendors and stores:** onboarding, a main store plus sub-stores, branding, and Vendor Studio (overview,
  products, posts and status, stores).
- **Catalogue and discovery:** categories with dynamic attributes, products with variants and media, storefronts,
  search, Home and Explore collections, and a `popular` / trending ranking (DEC-0025, proposed).
- **Social:** follows, likes, saves, comments and reviews, all targeting stores and their products and posts
  (DEC-0029). Store posts carry vendor-selected placements (community, reels, status; DEC-0030). Also included:
  statuses, notifications and WhatsApp contact.
- **Media:** Cloudinary signed uploads (mock provider when credentials are absent). Uploads stay `pending` until
  moderated; see ODP-0012.

Not implemented, or out of scope: buyer checkout, carts, payments, orders, delivery and fulfilment (out of scope,
DEC-0002); in-app chat (DEC-0024); social sign-in (ODP-0011); the media moderation screen (ODP-0012); personalised
discovery; production hosting.

The PWA caches static application assets only; it does not cache API responses for offline browsing.

## Repository map

```text
backend/
  src/
    api/v1/                 API composition
    modules/                analytics, catalogue, contact, discovery, health, identity,
                            media, posts, social, vendor (MVC per module)
    platform/               config, database (+ migrations), http, authz, jobs, notifications
  test/                     node --test API suites
frontend/
  public/                   PWA icons and static assets
  src/app/                  Shell, routing, providers (query, auth, vendor, preferences)
  src/components/           Shared UI primitives and icons
  src/features/             admin, auth, catalogue, discovery, social, vendor
  src/styles/app.css        Application styles (tokens and themes: src/index.css)
scripts/
  check-module-boundaries.mjs
docs/                       Product, domain, delivery, and governance documents
compose.dev.yaml            Local PostgreSQL only
```

## Security and contribution rules

Follow [AGENTS.md](./AGENTS.md) for traceability, explicit decision status, scope boundaries, and source authority.
Keep real `.env` files out of version control. Do not add product behavior inferred only from mockups. Update the
canonical docs and changelogs when approved decisions or implementation boundaries change.
