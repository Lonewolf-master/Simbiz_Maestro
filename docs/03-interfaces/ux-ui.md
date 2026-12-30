# UX/UI Specification

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2026-12-29

---

## 1. Overview

This document defines the user experience and interface specifications for the Local Goods Discovery & Vendor Commerce Platform. It covers the dual-mode experience (mobile TikTok-inspired feeds + desktop structured catalogue), responsive design, accessibility, and interaction patterns.

### 1.1 Design Principles

| Principle | Description |
|-----------|-------------|
| **Discovery-First** | Browsing and finding products is the primary activity; contact is secondary |
| **Mobile-Native Feel** | Mobile experience mirrors native app patterns (infinite scroll, pull-to-refresh, gestures) |
| **Desktop Efficiency** | Desktop leverages screen real estate for structured browsing, comparison, and vendor management |
| **Trust & Transparency** | Clear labels for verification status, AI content, discovery-only model |
| **Accessibility by Default** | WCAG 2.1 AA compliance; keyboard navigation; screen reader support |
| **Performance Perceived** | Skeleton screens, progressive image loading, optimistic UI updates |

### 1.2 Dual-Mode Experience

| Aspect | Mobile (≤768px) | Desktop (>768px) |
|--------|-----------------|------------------|
| **Primary Feed** | For You / Following (TikTok-inspired vertical video/image cards) | Structured catalogue grid with filters, categories, search |
| **Navigation** | Bottom tab bar (Home, Following, Search, Inbox, Profile) | Top navigation bar + left sidebar (categories, filters) |
| **Product Detail** | Full-screen modal with swipe gestures | Side panel or dedicated page with gallery |
| **Vendor Dashboard** | Simplified mobile view (key metrics, quick actions) | Full dashboard with analytics, product management, settings |
| **WhatsApp Contact** | Floating action button (FAB) on product/store | Prominent button in product card and store header |

---

## 2. Mobile Experience — TikTok-Inspired Feeds

### 2.1 Feed Architecture

```
┌─────────────────────────────────────┐
│  Status Bar                         │
├─────────────────────────────────────┤
│  Top Bar: Logo | Search | Notif     │
├─────────────────────────────────────┤
│                                     │
│  ┌─────────────────────────────┐    │  ← For You Feed Card
│  │  [Video/Image]              │    │
│  │  @vendor_name  📍 Location  │    │
│  │  Product Title              │    │
│  │  ƒ5,000  ⭐ 4.2 (12)        │    │
│  │  ───────────────────────    │    │
│  │  💬  📌  🔗  📱WhatsApp       │    │
│  └─────────────────────────────┘    │
│                                     │
│  ┌─────────────────────────────┐    │  ← Following Feed Card
│  │  [Video/Image]              │    │
│  │  @vendor_name  📍 Location  │    │
│  │  Product Title              │    │
│  │  ƒ5,000  ⭐ 4.2 (12)        │    │
│  │  ───────────────────────    │    │
│  │  💬  📌  🔗  📱WhatsApp       │    │
│  └─────────────────────────────┘    │
│                                     │
├─────────────────────────────────────┤
│  Bottom Tab Bar                     │
│  [Home] [Following] [Search] [Inbox] [Profile]  │
└─────────────────────────────────────┘
```

### 2.2 For You Feed (FR-0067, FR-0070, FR-0071)

| Element | Specification |
|---------|---------------|
| **Content** | Algorithmic mix: products from followed stores + personalized recommendations + promoted (if enabled) |
| **Card Format** | Vertical 9:16 video or image carousel; auto-play video (muted); tap to unmute |
| **Metadata Overlay** | Vendor name (link to store), location badge, product title, price, rating, verification badges |
| **Actions** | Like (heart), Save (bookmark), Share (native share sheet), WhatsApp (FAB) |
| **Infinite Scroll** | Load next 10 cards on scroll threshold; skeleton loaders during fetch |
| **Pull-to-Refresh** | Standard iOS/Android pattern; refreshes feed ranking |
| **Empty State** | "No products yet — follow stores or browse categories" with CTA to Search |

### 2.3 Following Feed (FR-0068, FR-0072)

| Element | Specification |
|---------|---------------|
| **Content** | Chronological posts from followed stores only (new products, promotions, updates) |
| **Card Format** | Same as For You; "Following" badge on vendor name |
| **Sort** | Reverse chronological (newest first) |
| **Empty State** | "You're not following any stores yet" with browse suggestions |

### 2.4 Search & Discovery (FR-0065, FR-0069, FR-0074)

| Element | Specification |
|---------|---------------|
| **Search Entry** | Top bar search icon → full-screen search with recent searches, trending, categories |
| **Search Results** | Grid view (2 columns) with filter chips: Category, Price Range, Location, Verified Only |
| **Category Browse** | Horizontal scrollable category chips; tap → category results grid |
| **Location Filter** | "Near me" (geolocation permission) or manual city/area selection |
| **Recent Searches** | Stored locally (max 10); clearable |
| **Trending Searches** | Platform-wide popular queries (updated daily) |

---

## 3. Desktop Experience — Structured Catalogue

### 3.1 Layout Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│  Top Nav: Logo | Search (wide) | Categories ▼ | Inbox | Profile    │
├──────────────┬────────────────────────────────────────────────────┤
│              │                                                    │
│  Left Sidebar│  Main Content Area                                 │
│  (280px)     │  (flexible)                                        │
│              │                                                    │
│  ┌────────┐  │  ┌────────────────────────────────────────────┐   │
│  │Filters │  │  │  Results Toolbar:                           │   │
│  │        │  │  │  [Sort ▼] [View: Grid/List] [Filters ▼]    │   │
│  │☑ Category│  │  ├────────────────────────────────────────────┤   │
│  │  Electronics│  │  │                                        │   │
│  │  Clothing │  │  │  Product Grid (4 columns default)        │   │
│  │  Groceries│  │  │  ┌─────┐ ┌─────┐ ┌─────┐ ┌─────┐        │   │
│  │         │  │  │  │ ▼ ▼ │ │ ▼ ▼ │ │ ▼ ▼ │ │ ▼ ▼ │        │   │
│  │☑ Price  │  │  │  └─────┘ └─────┘ └─────┘ └─────┘        │   │
│  │  [min] [max]│  │  │                                        │   │
│  │         │  │  │  Pagination: < 1 2 3 ... 12 >            │   │
│  │☑ Location│  │  │                                        │   │
│  │  [City ▼]   │  │  └────────────────────────────────────────────┘   │
│  │         │  │                                                    │
│  ☑ Verified  │  │                                                    │
│  ☑ In Stock   │  │                                                    │
│  │         │  │                                                    │
│  │[Clear All] │  │                                                    │
│  └────────┘  │                                                    │
│              │                                                    │
├──────────────┴────────────────────────────────────────────────────┤
```

### 3.2 Product Grid Cards (Desktop)

| Element | Specification |
|---------|---------------|
| **Aspect Ratio** | 4:3 (images) or 16:9 (video thumbnail) |
| **Content** | Primary image/video, vendor name + verification badge, product title (2 lines max), price, rating, location |
| **Hover State** | Quick actions appear: Like, Save, Share, WhatsApp |
| **Click Action** | Opens product detail side panel (not full page navigation) |
| **Density Toggle** | User can switch: Compact (5 cols), Standard (4 cols), Comfortable (3 cols) |

### 3.3 Product Detail Side Panel (Desktop)

| Element | Specification |
|---------|---------------|
| **Width** | 520px sliding panel from right |
| **Content** | Image/video gallery (thumbnails), full description, variants selector, attributes table, vendor info, reviews summary |
| **Actions** | WhatsApp contact (prominent), Like, Save, Share, Report |
| **Vendor Info** | Store name, location, hours, verification badges, link to storefront |
| **Reviews** | Expandable section with pagination; "Verified Purchase" labels |
| **Close** | Click overlay, ESC key, or swipe on touch devices |

### 3.4 Vendor Dashboard (Desktop)

| Section | Components |
|---------|------------|
| **Overview** | Key metrics cards (Views, Clicks, Inquiries, Sales Reported), recent activity feed |
| **Products** | Table with inline edit: Title, Category, Price, Stock, Status, Actions (Edit, Duplicate, Archive) |
| **Stores** | Main store + sub-stores tabs; each with profile editor, hours, logo |
| **Analytics** | Time-series charts (views, clicks, inquiries, conversion funnel), top products, audience demographics |
| **Inquiries** | Table: Customer, Product/Store, Status, Last Message, Actions (Reply via WhatsApp, Mark Resolved) |
| **AI Studio** | Generate: Script, Poster, Voiceover, Presenter Video; History with status badges |
| **Settings** | Profile, Verification status, Certification, Notification preferences, Subscription (when enabled) |

---

## 4. Shared Components

### 4.1 Design Tokens

| Token | Light Mode | Dark Mode | Usage |
|-------|------------|-----------|-------|
| **color-primary** | #1A73E8 | #8AB4F8 | Primary actions, links, focus rings |
| **color-primary-hover** | #1557B0 | #AECBFA | Button hover |
| **color-success** | #137333 | #81C995 | Published status, success states |
| **color-warning** | #B06000 | #FFD666 | Pending review, draft status |
| **color-error** | #D93025 | #F28B82 | Errors, rejected status, destructive actions |
| **color-surface** | #FFFFFF | #1E1E1E | Card backgrounds, panels |
| **color-surface-elevated** | #F8F9FA | #2D2D2D | Modals, side panels, dropdowns |
| **color-text-primary** | #202124 | #E8EAED | Primary text |
| **color-text-secondary** | #5F6368 | #9AA0A6 | Secondary text, metadata |
| **color-border** | #DADCE0 | #3C4043 | Dividers, input borders |
| **font-family-base** | "Inter", system-ui, sans-serif | Same | All text |
| **font-size-xs** | 12px | Same | Captions, badges |
| **font-size-sm** | 14px | Same | Body small, metadata |
| **font-size-base** | 16px | Same | Body text |
| **font-size-lg** | 18px | Same | Headings small |
| **font-size-xl** | 24px | Same | Headings medium |
| **font-size-2xl** | 32px | Same | Headings large |
| **spacing-1** | 4px | Same | Base unit |
| **spacing-2** | 8px | Same | |
| **spacing-3** | 12px | Same | |
| **spacing-4** | 16px | Same | Card padding |
| **spacing-5** | 24px | Same | Section spacing |
| **spacing-6** | 32px | Same | Large section spacing |
| **radius-sm** | 4px | Same | Inputs, badges |
| **radius-md** | 8px | Same | Cards, buttons |
| **radius-lg** | 12px | Same | Modals, panels |
| **radius-full** | 9999px | Same | Pills, avatars |
| **shadow-sm** | 0 1px 2px rgba(0,0,0,0.05) | 0 1px 2px rgba(0,0,0,0.3) | Cards |
| **shadow-md** | 0 4px 6px rgba(0,0,0,0.07) | 0 4px 6px rgba(0,0,0,0.4) | Panels |
| **shadow-lg** | 0 10px 15px rgba(0,0,0,0.1) | 0 10px 15px rgba(0,0,0,0.5) | Modals |

### 4.2 Component Library

| Component | Variants | States | Notes |
|-----------|----------|--------|-------|
| **Button** | Primary, Secondary, Outline, Ghost, Destructive | Default, Hover, Active, Disabled, Loading | Min height 44px (touch target) |
| **Input** | Text, Email, Password, Search, Textarea | Default, Focus, Error, Disabled, Filled | Label + helper text + error message |
| **Select** | Single, Multi, Searchable | Default, Focus, Open, Error | Keyboard navigation required |
| **Card** | Product, Store, Vendor, Review, Media | Default, Hover, Selected | Elevation via shadow |
| **Badge** | Status (verified, certified, featured, draft, archived), Count | Default | Color-coded per design tokens |
| **Avatar** | User, Store, Category | Default, With badge | Fallback: initials or icon |
| **Modal** | Small, Medium, Large, Full-screen | Open, Closing | Focus trap, ESC to close |
| **Side Panel** | Narrow (320px), Standard (520px), Wide (720px) | Open, Closing | Swipe dismiss on mobile |
| **Toast** | Success, Error, Warning, Info | Visible, Dismissing | Auto-dismiss (5s), action button optional |
| **Tooltip** | Top, Bottom, Left, Right | Hover, Focus | Delay 200ms show, 100ms hide |
| **Dropdown** | Menu, Select, Combobox | Closed, Open | Click outside to close |
| **Tabs** | Horizontal, Vertical | Active, Hover, Disabled | Keyboard arrow navigation |
| **Accordion** | Single, Multiple | Collapsed, Expanded | Animated height transition |
| **Table** | Dense, Standard, Striped | Sortable, Filterable, Selectable | Responsive: horizontal scroll on mobile |
| **Pagination** | Numbers, Load More, Infinite | Default, Active, Disabled | ARIA labels for screen readers |
| **Skeleton** | Text, Image, Card, Table | Loading | Shimmer animation |
| **Empty State** | Illustration, Title, Description, Action | Default | Contextual per feature |

### 4.3 Icon System

- **Library**: Google Material Symbols, Rounded style, weight 400 (Apache License 2.0), inlined as SVG in `frontend/src/components/icons.tsx` (DEC-0039, NFR-0081). *Superseded*: "Lucide Icons (or similar MIT-licensed set)", replaced at the product owner's request on 2026-12-28.
- **Sizes**: 16px (inline), 20px (default), 24px (large), 32px (feature)
- **Style**: filled shapes on a 960-unit grid (no stroke width). Outline glyphs by default; selected states (active navigation, pressed toggles, filled ratings) use the filled glyph
- **Key Icons**: Home, Search, Heart, Bookmark, Share, Message, WhatsApp, User, Store, Settings, Chevron, Close, Check, X, Alert, Info, Star, Location, Filter, Grid, List, Video, Image, Play, Pause, Volume

### 4.4 Surfaces: Light Glass and Transparent Borders (DEC-0044)

- **Status**: Confirmed direction (product owner, 2026-12-29). The values below are **Proposed**.
- **Glass**: fixed chrome (top bar, bottom bar, Studio bar) and floating panels (dialogs, drawers, menus, toasts) are frosted: a see-through theme tint with blur and extra saturation. Proposed tint: 70–72% for chrome, 78–80% for panels.
- **Borders**: `color-border` (table in §4.1) and `color-border-strong` are now transparent; the border width stays, so layouts do not shift. Surfaces are told apart by colour: cards by a soft lift (`--color-card-lift`), fields, secondary buttons and chips by a fill (`--color-fill`, `--color-fill-hover`). Separators use `--color-divider`.
- **Outlines kept where they carry meaning** (`--color-outline`): toggle tracks, radio and checkbox marks, dashed upload areas, chart axes, step progress, and error and success states.
- **Fallbacks**: without `backdrop-filter` support, and with `prefers-reduced-transparency`, glass becomes an opaque theme surface; under `forced-colors` the system colours and real borders return.
- **Open**: field boundaries now rely on a fill, not a line. Whether each theme's fill meets the WCAG 1.4.11 non-text contrast of 3:1 has not been measured.
- **Code**: `frontend/src/styles/glass.css` (loaded last), `frontend/src/styles/app.css`, `frontend/src/components/components.css`. Applies to the web app only; the admin portal has its own Material look (DEC-0049).

### 4.5 Display Scale (DEC-0045)

- At 768 px and wider the app renders at 95% (`--ui-zoom: 0.95` in `frontend/src/index.css`), like the browser's 95% zoom. Phones stay at 100% (**Proposed**, from DEC-0032). Supersedes the 90% scale of DEC-0032.

### 4.6 Sign-In with Google (DEC-0043)

- Sign-in and sign-up show a "Continue with Google" button above the email form, separated by "or use your email". It follows Google's sign-in branding: the four-colour "G" mark, a white button in light themes and a dark button in dark themes. It is hidden when the web app has no Firebase configuration.
- Signing in with a Google account that has no SiMBBiZ account shows "No account was found for this Google account in this system. Sign up with Google first." with a link to sign-up. No account is created from the sign-in page.
- A first Google sign-up shows a two-digit number. The person opens the confirm link or QR code on another device where they are signed in to the same Google account and picks the same number among three. "I only have this device" continues without the check (product owner answer 1). The waiting screen checks every 2 seconds and can be cancelled.
- Signing in with Google links a matching existing account by email (product owner answer 2). If the email had never been verified, the old password is removed (**Proposed**, so that whoever set it cannot keep access) and the account page explains why.
- Forgot password (`/auth/forgot-password`) and Activate an account (`/auth/activate`) are linked under the sign-in form. Each takes an 8-digit code in a single field, with a 60-second resend timer.
- Forgot password starts with a channel choice: Email (envelope icon), SMS (message icon) or WhatsApp (WhatsApp logo); a channel that is switched off shows "Not available right now". Email asks for the address and sends the code by email; SMS asks for the number, confirms it on the same slide-in screen and sends the code by text message (DEC-0057, which replaced the earlier "coming soon"). WhatsApp asks for the number, then slides in a confirmation ("Is this your WhatsApp number?" — "Yes, send the code" or "Use a different number") before the code is requested (DEC-0051). Same flow in the admin portal.
- Email sign-up (email and password) shows "Confirm your email": a large number, the masked address, the time left, **Send the link again** (after 60 seconds), **Cancel** and a tip to check spam. The emailed link opens `/auth/verify-email`, which shows three numbers in the same layout as the Google check; picking the right one says "Email confirmed", and the sign-up screen then signs in and opens the platform by itself. Signing in before confirming shows the same screen with a new link. The Google check and the email check share the same number-match components (DEC-0057).
- Account emails (verification link, reset code, welcome, password changed) use one template in the Google Clarity look, simple like the auth screens: no card or borders, the SiMBBiZ wordmark centred at the top, then a centred bold heading, a larger lead line, the text, a centred pill button with the plain link below it, and the code on a soft fill. The page colour fills the email; content spans the full width up to 600 px. Text is in Google Sans where the mail app allows web fonts (DEC-0058). It is bright when sent between 06:00 and 18:00 in the reader's time zone and dark otherwise (DEC-0057).
- Sharing a product or store (the Share button, or copying the address) gives a link that WhatsApp and other apps show as a card: the product image or the store cover (else the store logo, else the SiMBBiZ card), the name and a short line with the price and store, or the number of products and the place (DEC-0059).
- Phone fields on sign-up, forgot password and the admin portal's Register staff use a country-code picker (Cameroon +237 by default) beside the number, so people type only their own number; the number placeholder is a sample from the chosen country (DEC-0053).
- Admin portal Accounts and Stores: press and hold a row (or use **Select**) to show a select-all checkbox and a checkbox on each row; tap rows to choose more, then **Delete** opens a confirm dialog that asks for a reason. Rows that cannot be deleted have disabled checkboxes (DEC-0054).
- The same selection works on Staff, Media review, Categories (ticking a category ticks its subcategories) and Reports (DEC-0061: deleting a report does not change the reported content). Audit log and Security events have no delete. Every portal list shows 10 rows per page with a **Per page** choice of 10, 25 or 50, remembered in the browser. On Categories the edit panel stays in place while the tree scrolls (DEC-0055).
- In selection mode the bar offers **Select page (N)** and, when the list is longer than the page, **Select all {total}**. Select all selects every item that matches the current search and filters on every page, and **Delete** then removes them all in one go; the dialog says "all N …" and groups skipped items by reason. Changing a filter, or **Clear selection**, drops it (DEC-0060).

---

## 5. Accessibility (WCAG 2.1 AA)

### 5.1 Requirements

| Requirement | Implementation |
|-------------|----------------|
| **Keyboard Navigation** | All interactive elements reachable and operable via Tab/Shift+Tab; focus visible (2px outline, color-primary); skip links for main content |
| **Screen Readers** | Semantic HTML (header, nav, main, section, article, aside, footer); ARIA labels for icon-only buttons; live regions for dynamic updates (toasts, feed loads) |
| **Color Contrast** | 4.5:1 for text (3:1 for large text); 3:1 for UI components and graphics; validated in both light/dark modes |
| **Text Resize** | 200% zoom without loss of content/function; relative units (rem) for typography |
| **Motion Reduction** | `prefers-reduced-motion` respected: disable auto-play video, reduce animation durations, disable parallax |
| **Touch Targets** | Minimum 44×44px for all interactive elements on mobile |
| **Focus Management** | Focus trapped in modals/panels; focus restored on close; logical tab order |
| **Language** | `lang` attribute on html; `lang` on content sections when different (ODP-0001) |

### 5.2 Testing Checklist

- [ ] axe-core automated scan (CI gate)
- [ ] Manual keyboard-only navigation test
- [ ] NVDA/JAWS screen reader test (Windows)
- [ ] VoiceOver test (macOS/iOS)
- [ ] TalkBack test (Android)
- [ ] 200% zoom test (Chrome/FF/Safari)
- [ ] High contrast mode test (Windows)
- [ ] Reduced motion test

---

## 6. Responsive Breakpoints

| Breakpoint | Name | Target Devices | Layout Changes |
|------------|------|----------------|----------------|
| **< 480px** | Mobile Small | iPhone SE, small Android | Single column feed; bottom tab bar; FAB WhatsApp |
| **480–768px** | Mobile Large | iPhone 12/13/14/15, most Android | Same as small; slightly larger cards |
| **768–1024px** | Tablet | iPad, Android tablets | Desktop layout with collapsible sidebar; side panel for product detail |
| **1024–1440px** | Desktop Standard | Laptops, monitors | Full desktop layout; 4-col grid |
| **> 1440px** | Desktop Wide | Large monitors, ultrawide | 5-col grid option; max-width 1440px for content |

---

## 7. PWA-Specific UI (see `responsive-pwa.md`)

- Install prompt (custom, non-intrusive)
- Offline indicator (subtle banner)
- Update available toast
- Splash screen / loading branding

---

## 8. Internationalization (i18n) — ODP-0001

| Aspect | Specification |
|--------|---------------|
| **Framework** | i18next (or similar) with JSON resource files |
| **Launch Languages** | English (`en`) and French (`fr`) per DEC-0020 |
| **Default Language** | English (`en`) remains the working-language default unless ODP-0001 approves a different default |
| **RTL Support** | Not required for launch (English and French are LTR) |
| **Date/Time** | `Intl.DateTimeFormat` with the selected locale |
| **Numbers/Currency** | `Intl.NumberFormat` with selected locale and ISO 4217 currency (DEC-0017) |
| **Pluralization** | ICU MessageFormat for complex plurals |
| **Translation Keys** | Namespaced by feature: `feed`, `product`, `dashboard`, `auth`, `common` |
| **User-Generated Text** | Display original vendor/customer text; automatic translation is not approved. Final policy remains open under ODP-0001. |
| **Missing Key Fallback** | English fallback is proposed; confirm with the Product Owner under ODP-0001 before treating as final. |

---

## 9. Cross-References

| Document | Purpose |
|----------|---------|
| [responsive-pwa.md](responsive-pwa.md) | PWA installation, offline, push notifications |
| [media-content.md](media-content.md) | Image/video handling, CDN, optimization |
| [api.md](api.md) | API endpoints for UI data |
| [../04-capabilities/discovery-feed-ranking.md](../04-capabilities/discovery-feed-ranking.md) | Feed ranking algorithm and personalization |
| [../04-capabilities/product-catalogue-and-storefronts.md](../04-capabilities/product-catalogue-and-storefronts.md) | Product detail, variants, storefronts |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0020, FR-0049, FR-0065–FR-0075, FR-0079 |
| [../01-product/non-functional-requirements.md](../01-product/non-functional-requirements.md) | NFR-0001–NFR-0010 (performance, accessibility) |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0001 (languages), ODP-0002 (currency) |

---

*UX/UI specification evolves with approved decisions. Update this document when designs, components, or accessibility requirements change.*