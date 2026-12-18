# Local Goods Platform — Engineering Workspace

This repository contains the initial engineering scaffold for the Local Goods Discovery & Vendor Commerce Platform.
It is **not** a running pilot product. The SRS v0.1 is still a working baseline pending formal approval; the
implementation here is limited to a development shell, API health endpoints, and local PostgreSQL infrastructure.

The approved workspace direction is recorded in
[`docs/00-governance/decision-log.md`](./docs/00-governance/decision-log.md) as DEC-0021–DEC-0023.
Product requirements and scope remain governed by the SRS, approved decision log, and
[`AGENTS.md`](./AGENTS.md), not by this scaffold or UI mockups.

## Approved engineering baseline

- **Backend:** TypeScript, Node.js LTS, Express, API-first JSON MVC.
- **Frontend:** React + Vite, with the PWA foundation.
- **Repository:** npm workspaces (`backend/` and `frontend/`).
- **Database:** PostgreSQL for local development through Docker Compose only. Production hosting and deployment
  topology are not selected.
- **First business domain:** Catalogue. Its boundaries are documented, but no catalogue behavior or schema has been
  implemented yet. Other domains remain documented plans, not empty code modules.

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
| `npm test` | Run backend health/API tests |
| `npm run lint` | Lint both workspaces |
| `npm run typecheck` | Type-check both workspaces |
| `npm run check:boundaries` | Check relative imports across backend module folders |
| `npm run db:up` / `npm run db:down` | Start/stop local PostgreSQL |

`npm run db:down` does not delete database data. No production deployment, production secrets, database migrations,
sample records, or business endpoints are included in this scaffold.

## Scope and implementation status

- The frontend is a neutral developer shell, not an approved product design. Its PWA setup caches static application
  assets only; it does not cache API responses or provide offline catalogue browsing.
- The backend currently exposes only liveness and PostgreSQL-readiness endpoints. Readiness is not a catalogue
  capability.
- The Catalogue module is planned first; see its
  [backend boundary note](./backend/src/modules/catalogue/README.md) and
  [frontend boundary note](./frontend/src/features/catalogue/README.md).
- No identity, vendor onboarding, catalogue CRUD, moderation, analytics, media upload, or payment flows are
  implemented.
- No production hosting, external provider, pilot acceptance, or full-SRS traceability is implied.

## Repository map

```text
backend/
  src/
    api/v1/                 API composition
    modules/
      catalogue/            Planned business module (documentation only)
      health/               Liveness and readiness MVC
    platform/database/      PostgreSQL pool
  test/                     API health tests
frontend/
  public/                   PWA icon and static assets
  src/app/                  Neutral development shell
  src/features/catalogue/   Planned frontend feature boundary
scripts/
  check-module-boundaries.mjs
docs/                       Product, domain, delivery, and governance documents
compose.dev.yaml            Local PostgreSQL only
```

## Security and contribution rules

Follow [AGENTS.md](./AGENTS.md) for traceability, explicit decision status, scope boundaries, and source authority.
Keep real `.env` files out of version control. Do not add product behavior inferred only from mockups. Update the
canonical docs and changelogs when approved decisions or implementation boundaries change.
