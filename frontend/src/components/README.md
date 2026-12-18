# Shared UI Components

Reusable, domain-agnostic UI primitives for the whole app. These components know
nothing about products, vendors, or API shapes — feature code composes them.

- `icons.tsx` — inline SVG stroke icon set (`<Icon name="…" />`), no icon dependency.
- `components.css` — the single co-located stylesheet for everything here.
  Convention: BEM-ish `block__element--modifier` classes driven by the design
  tokens in `src/index.css`.
- `Button.tsx` — `Button` (primary/secondary/ghost/danger, sm/md/lg, loading,
  block) and `IconButton`.
- `FormControls.tsx` — `FormField`, `Input`, `Textarea`, `Select`, `SearchInput`
  (label + hint + error wiring, `aria-invalid`, generated ids).
- `Cards.tsx` — `Card`, `Badge`, `Chip`, `Avatar`, `MediaPlaceholder`,
  `ProductCard`, `StoreCard` (presentational only — callers pass data).
- `RatingStars.tsx` — display + interactive (radiogroup) star rating.
- `Modal.tsx` — `Modal` dialog and `Drawer`/bottom sheet; focus trap, ESC close,
  focus restore, portalled to `document.body`.
- `Toast.tsx` + `toast-context.ts` — `ToastProvider` and `useToast()`.
- `Feedback.tsx` — `Spinner`, `LoadingBlock`, `Skeleton`, `ProductGridSkeleton`,
  `EmptyState`, `OfflineBanner`, `ConnectivityIndicator`, `ComingSoonState`.
- `Navigation.tsx` — `Logo`/`LogoLink`, `SectionHeader`, `Tabs`, `Pagination`,
  `Dropdown` (cloneElement trigger pattern).

Rules: no business logic, no API calls, no fake data inside components. Copy
strings passed in as props/children so they can be extracted for i18n later.
