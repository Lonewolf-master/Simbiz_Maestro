# Simbingiz — Frontend

React 19 + TypeScript + Vite 8 progressive web app for **Simbingiz**, the Local Goods
Discovery & Vendor Commerce Platform for Cameroon. Shoppers discover products from
local vendors and contact them directly (WhatsApp-first). The platform deliberately
has **no checkout, cart, orders, payments, delivery, or services** — vendors and
customers arrange fulfilment themselves.

## Stack

- React 19, TypeScript (strict), Vite 8, `vite-plugin-pwa` (offline app shell)
- `react-router-dom` v7 — client-side routing
- No UI framework or icon library — the design system is hand-rolled CSS + inline SVG

## Commands

```bash
npm run dev        # dev server (proxies /api -> http://127.0.0.1:4001)
npm run typecheck  # tsc -b
npm run lint       # ESLint flat config
npm run build      # typecheck + production build (emits dist/ + service worker)
```

## Structure

```
src/
  main.tsx               # entry; imports global + component stylesheets
  index.css              # design tokens (CSS custom properties), base reset/typography
  components/            # SHARED, reusable UI — see components/README.md
    icons.tsx            # inline SVG icon set (no icon dependency)
    components.css       # all shared component styles (co-located convention)
    Button.tsx  FormControls.tsx  Cards.tsx  RatingStars.tsx  Modal.tsx
    Toast.tsx  toast-context.ts  Feedback.tsx  Navigation.tsx
  app/                   # application shell & routing
    App.tsx              # route table
    AppShell.tsx         # sidebar (desktop), top bar + bottom tabs (mobile)
    theme.ts             # light/dark theme hook (localStorage + prefers-color-scheme)
    api.ts               # API_BASE = '/api/v1' + thin fetch wrapper
    pages/               # route-level screens
  features/<name>/       # business features (catalogue placeholder exists)
  assets/                # static assets
```

## Design system

Tokens live in `src/index.css` as CSS custom properties and support
`[data-theme="light"|"dark"]` (persisted in `localStorage` as `lgp-theme`,
defaulting to `prefers-color-scheme`; applied pre-paint by an inline script in
`index.html`).

- Palette: warm paper background, deep green primary (`#1f6f4a`), amber accent for
  ratings/sponsored, ink text. Cards are white with soft shadows, 12–20px radius.
- Type: system font stack with strong weight hierarchy.
- Conventions: `components.css` uses BEM-ish classes driven entirely by tokens;
  components are plain TSX with semantic HTML, ARIA labels, focus-visible rings,
  and 150–250ms transitions.

## Routing

`/` home · `/explore` · `/category/:slug` · `/product/:id` · `/store/:slug` ·
`/search` · `/saved` · `/account` · `/vendor/*` · `/auth/sign-in` · `/auth/sign-up` · `*` 404.

All non-shell routes are designed placeholders ("coming in next milestone") —
no fake product data is rendered. Feature work belongs in `src/features/<name>/`;
shared primitives in `src/components/`; shell/routing in `src/app/`.

## Scope boundary

Buyer checkout, payments, orders, delivery, and service listings are **out of
scope** per the approved product decisions. UI mockups in `UI_mockup/` are visual
references only and do not authorize functionality.
