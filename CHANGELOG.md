# Changelog

This file summarizes workspace changes. Detailed historical project delivery notes remain in
[`docs/08-delivery/CHANGELOG.md`](./docs/08-delivery/CHANGELOG.md). Entries here describe repository changes only;
they do not imply product approval or tester acceptance.

## 2026-12-30 — Only real accounts and items are counted

Follows the product owner's request (DEC-0062; FR-0217).

- **Development database synced.** After the demo products and stores were removed, every row tied to a deleted account or a removed item was taken out of the counts: soft-deleted where the table allows it (vendors, posts, comments, reviews, likes, saves, follows, inquiries, product variants), removed otherwise (contact clicks, notifications, analytics events, image links, status views). Anonymous analytics from test runs and the search metrics of those days were removed too. A backup was taken first (`backend/db/backups/`, not committed), and the run is in the audit log as `platform.real_data_sync`.
- **Result.** The Overview now reads 7 accounts, 3 vendors, 3 stores, 1 published product, 3 posts, 5 follows, 2 likes, 3 comments and 6 contact clicks; there are 225 analytics events.
- **From now on.** Deleting a store or a product also ends the follows, likes, saves, comments, reviews and posts on it (`endActivityOn`), when an owner deletes it and when an admin deletes the account. Admin contact-click counts include only stores that still exist; the reports trend leaves deleted reports out.
- **Kept.** The audit log and sign-in/security history are unchanged.
- **Tests.** New `backend/test/activity-cleanup.test.mjs`: deleting a product, then its store, ends the activity on them.

## 2026-12-30 — Overview and Reports errors fixed; Saved and Following match the database

- **Overview and Reports (500).** The development database did not yet have migration `0028_reports_soft_delete` (DEC-0061), so the queries that read `reports.deleted_at` failed. The migration was applied to the development database at the product owner's request; both pages load again.
- **Saved.** Saves of deleted products no longer appear (they showed as "Unavailable product") and no longer count in the Saved total on the Account page. A product that still exists but is not listed still shows as unavailable.
- **Following.** The total now counts only stores that still exist, matching the list. Before, follows of deleted stores were counted but not shown.
- **Data.** No rows were changed for this fix. After the demo products and stores were removed, the development database still holds rows that point at them (follows, saves, likes, posts and product images of deleted stores and products). The app no longer shows them; removing them is left to the product owner.
- **Tests.** New backend test: Saved and Following leave out a deleted product and store, in the list and the total.

## 2026-12-30 — Reports can be deleted, with Select all

Follows the product owner's request (DEC-0061; FR-0216).

- **Reports list.** Press and hold a report, or **Select**, then **Select page (N)** or **Select all {total}** (every report in the status tab and content type, on all pages), and **Delete** with a reason.
- **Soft delete.** Migration `0028_reports_soft_delete` adds `deleted_at`, `deleted_by` and `delete_reason` to `reports`. Deleted reports leave the list, the status counts, the "N reports on this" count and the queue badges, and the rows stay as moderation history. The reported content is not changed. An open moderation case for the report is closed with the reason.
- **API.** New `POST /api/v1/admin/reports/delete` (`moderation.review`), with `{ ids, reason }` or `{ all: true, filters: { status, target_type }, expected, reason }` and the DEC-0060 guards; audited as `report.deleted`.
- **Tests.** A new backend test covers delete by ids, the kept row and closed case, the audit entry, 404 on later decisions, select-all with the 409 guard and bad filters.

## 2026-12-30 — Select all across pages in portal bulk delete

Follows the product owner's request (DEC-0060; FR-0215).

- **Select page and Select all.** In selection mode on Accounts, Staff, Stores, Media review and Categories, the bar shows **Select page (N)** for the rows on screen and **Select all {total}** for every item that matches the current search and filters, on all pages. **Delete** after Select all clears the whole list in one request.
- **API.** `POST /api/v1/admin/users/delete`, `/admin/stores/delete`, `/admin/media/delete` and `/admin/categories/delete` also take `{ all: true, filters, expected, reason }`. The server finds the items with the list's own query and applies the same per-item checks. It deletes nothing and answers `409 SELECTION_CHANGED` when more items match than the screen showed, and `400 TOO_MANY` above 5,000.
- **Media.** Deleted files are removed from Cloudinary after the answer, 4 at a time, so large deletes return quickly.
- **Tests.** New backend tests for each list: select-all deletes every match, the 409 guard, bad filters, and Staff scope skipping admin and Super Admin accounts.

## 2026-12-29 — Shared links show the product or store image

Follows the product owner's request (DEC-0059; FR-0214).

- **Preview cards.** A product or store link shared on WhatsApp, Facebook, X, Telegram and similar apps now shows a card with an image, the name and a short description:
  - A product shows its main image, then the store cover, then the store logo. The description gives the price, "Out of stock" when it is, the store name and the start of the product description.
  - A store shows its cover, then its logo. The description gives the number of products, the city and country, and the store description.
  - With no image, or for an item that is not public, the card is the new SiMBBiZ brand card (`frontend/public/brand/share-card.png`, 1200 × 630).
- **How it works.** These apps read the page's HTML and do not run the app, so the web server now writes the Open Graph tags into `/product/…` and `/store/…` pages. It does this on the dev server, through the ngrok tunnel, and on `vite preview`. The data comes from a new public endpoint, `GET /api/v1/link-preview?path=…`, which shows only public items and is in Swagger.
- **Images.** Cloudinary photos are cut to 1200 × 630 JPEG (logos 600 × 600) at automatic quality. A sample product card was 42 KB, well under WhatsApp's limit. The media spec says WebP, but WhatsApp does not show WebP previews reliably, so JPEG is used.
- **Share buttons** are unchanged: they already share these links.
- **Open.**
  - The production web host, not chosen yet, must add the same tags.
  - Links to `localhost` cannot be previewed; share through the tunnel or a public address.
  - Demo-catalogue images on other hosts (WebP) may not show in WhatsApp; real Cloudinary uploads do.
- **Checked.**
  - Two new backend tests (endpoint and helpers); 192 of 192 backend tests pass. The web app type-checks, lints and builds.
  - Requested through the built app, the dev server and the ngrok tunnel with WhatsApp's and Facebook's user agents: the product page carries its title, description and Cloudinary image, an unknown store gets the SiMBBiZ card, and other pages are unchanged.

## 2026-12-29 — Account emails: smaller text and code area

Follows the product owner's request (DEC-0058; FR-0212).

- Every text size in the email template is 5% smaller. The heading is now 28.5 px (22.8 px on phones), body text 14.3 px and the footer 11.4 px. The button and the wordmark (160 × 32 px) shrink to match.
- **Code area:** the code area is smaller, so it no longer looks extra large. It is now at most 320 px wide instead of 420 px, has less padding, and the digits are 26 px instead of 36 px.
- **Checked.** Rendered in bright and dark at desktop and phone widths. 190 of 190 backend tests pass.

## 2026-12-29 — Account emails: cleaner, centred layout

Follows the product owner's request (DEC-0058; FR-0212). Supersedes the card layout of DEC-0057.

- **No frame.** The card, its border and the divider line are gone. Like the web app's auth screens, the email is the page colour (white by day, near-black by night) with everything centred on it.
- **Centred.** The SiMBBiZ wordmark is centred at the top, slightly larger (170 px). The heading, text, button, code and small print are centred below it.
- **Wider.** Content spans the full width up to 600 px, so lines are no longer squeezed into a box; on phones it fills the screen with 20 px margins.
- **Google Sans with a type scale:** 30 px bold heading (24 px on phones), 17 px lead line, 15 px text, 13 px small print, 12 px footer. Google Sans comes from Google Fonts where the mail app allows it; elsewhere the system sans-serif is used.
- **One template for every email:** verification link, reset and activation codes, welcome and password changed.
- **Checked.** Rendered in bright and dark at desktop and phone widths. The layout test now also checks that there are no borders, that the heading is centred and that the font is linked. 190 of 190 backend tests pass.

## 2026-12-29 — Account emails and SMS through Brevo; email verification; welcome email

Follows the product owner's request (DEC-0057; FR-0210 to FR-0213). Supersedes DEC-0051 item 2 ("Email is coming soon").

- **Brevo connected.** Account emails go out through Brevo with the `BREVO_API_KEY` in `backend/.env`. Text messages go through Brevo too, but stay off (`SMS_DELIVERY=disabled`) until the account has SMS credits. New settings are listed in `backend/.env.example`.
- **Forgot password: Email, SMS or WhatsApp**, in the web app and the admin portal.
  - Email sends the 8-digit code by email.
  - SMS asks for the number (country-code picker), confirms it, then sends the code by text.
  - A channel that is off shows "Not available right now".
- **Email look.** One template for every account email, in the Google Clarity colours with Google Sans and the SiMBBiZ wordmark. It is bright between 06:00 and 18:00 in the reader's time zone and dark otherwise. Both apps send the device time zone (`X-Time-Zone`). The wordmark images are served by the API at `/api/v1/brand/email/`.
- **Email verification for email sign-ups.**
  - After "Create account" the screen shows a number, and an email with a link arrives.
  - The link opens `/auth/verify-email` with three numbers. Picking the matching one confirms the email, and the sign-up screen then signs in and opens the platform by itself.
  - A wrong pick cancels the check. The link lasts 30 minutes and can be sent again after 60 seconds.
  - Signing in before confirming starts a new check. Accounts that existed before this change are not asked.
  - The Google check and the email check now share the same number-match components.
- **Welcome email**, once per account:
  - after email verification;
  - at a first Google sign-up;
  - after a staff or ambassador account is activated (staff get the portal version).
- **"Your password was changed"** email after a reset or a password change, and an SMS too once SMS is on.
- **API.** Register and login can answer `202 verification_required`. New routes under `/api/v1/auth/email-verifications/{id}` (status, resend, choices, confirm, complete). `forgot-password` takes `channel: "sms"`, and `recovery-options` reports `sms`. All of it is in Swagger.
- **Database.** Migration 0027 adds the `email_verifications` table, `auth_credentials.email_verification_required`, `users.welcome_email_sent_at` and the `sms` code channel. It has been applied to the development database.
- **Safety.** Reserved test addresses (`.test`, `example.com` and similar) are never sent to Brevo. Email links only point to configured or trusted app addresses. The verification number is never in the email.
- **Open.**
  - SMS needs credits and possibly a registered sender name.
  - Mail is sent from the Brevo account's verified Gmail sender. A SiMBBiZ domain sender would land in inboxes more reliably.
  - The logo shows only when the API has a public address (`EMAIL_ASSET_BASE_URL`, or the ngrok tunnel in development).
  - No real email or SMS has been sent yet.
- **Checked.** 10 new backend tests, 190 of 190 backend tests pass. Both apps type-check, lint and build. The module boundary check passes.

## 2026-12-29 — Admin portal: Platform pages centred

Follows the product owner's request (DEC-0056; FR-0209).

- Settings, Ambassadors, Appearance and My account were aligned to the left of the main area. They now sit in the centre, like the pages above them in the menu, and keep their narrower width. This replaces the "same left edge" rule of DEC-0049 for these pages.

## 2026-12-29 — Admin portal: delete on Staff, Media review and Categories; short pages

Follows the product owner's request (DEC-0055; FR-0208).

- **Delete several at once on more lists.** The long press (or **Select**) from Accounts and Stores now also works on:
  - **Staff**: the same rules as accounts, so never yourself or the Super Admin.
  - **Media review**: deleted files leave the platform and are removed from Cloudinary.
  - **Categories**: ticking a category ticks its subcategories. A category that products or stores still use is kept, with the reason.
- **Not deletable on purpose.** Reports, Audit log and Security events are the moderation and security history. Reports are closed by resolving or dismissing them.
- **Short pages.** Every portal list shows 10 rows per page, with a **Per page** choice (10, 25, 50) that the browser remembers. Media review uses pages instead of "Load more", and the category tree pages by top-level category.
- **Category editor stays put.** On Categories, the edit and manage panel no longer scrolls away; the tree scrolls beside it. On narrow screens they stack as before.
- **API.** `POST /api/v1/admin/media/delete` and `POST /api/v1/admin/categories/delete` (`{ ids, reason }`); `GET /api/v1/admin/media` now returns `total`. All are in Swagger.
- **Data fix (development database).** As asked, the 474 inactive categories, all left over from test runs, were erased. The 46 default categories were already present and active, so none had to be added.
- **Real data from now on.** Mock and demo data will be removed step by step, each time on request. The demo catalogue and its demo vendors are still in the development database.
- **Checked.** Two new backend tests (paged media list and media delete; category delete with the used-category and subcategory rules). The portal type-checks, lints and builds.

## 2026-12-29 — Admin portal: delete accounts and stores, several at a time

Follows the product owner's request (DEC-0054; FR-0207).

- **Select by long press.** On Accounts and Stores, press and hold a row (touch or mouse) to start selecting. A "select all" checkbox appears in the header and a checkbox on each row; taps then tick rows instead of opening them. A **Select** button does the same for mouse and keyboard users; Cancel or Escape leaves selection.
- **Delete.** The bar shows "N selected" and **Delete**. The dialog lists the items and asks for a reason, which is kept in the audit log; store owners also receive it. Anything that cannot be deleted is listed back with the reason.
- **Who may delete what.**
  - Accounts: Admin and Super Admin. Never your own account or a Super Admin; other admins only by the Super Admin.
  - Stores: Super Admin, as with the rest of store management.
- **What deleting does.** A soft delete, so history stays for the audit trail.
  - A deleted account can no longer sign in, and its email and phone are free again.
  - Its posts and reactions go, and a vendor's stores and products go with it.
  - A store with sub-stores is deleted only together with its sub-stores.
- **API.** `POST /api/v1/admin/users/delete` and `POST /api/v1/admin/stores/delete` (`{ ids, reason }`). Both are in Swagger.
- **Data fix (development database).** As asked, the never-activated staff account "ADMIN #1" was erased; its number clashed with another account. The other 3 dev accounts with phones saved without a country code now have +237.
- **Checked.** Two new backend tests:
  - Account delete: role rules, skipped list, sign-in blocked, email reusable, vendor store removed, audit.
  - Store delete: Super Admin only, sub-store handling, owner notified, audit.

  The portal type-checks and lints. Long press, tapping, select all and a real delete were checked in a browser, on desktop with a mouse and on a phone-sized screen with touch.

## 2026-12-29 — Phone numbers: pick the country code, type only the number

Follows the product owner's request for a country-code dropdown (DEC-0053; FR-0206).

- **Where.** Web sign-up (Phone (WhatsApp)), forgot password → WhatsApp number in the web app and the admin portal, and the admin portal's Register staff dialog.
- **How it works.** A "+237" picker sits beside the number field, with Cameroon first and every other country after it. People type only their own number; the app sends it as one international number (`+237671234567`). The placeholder shows a sample number from the chosen country. A leading 0 that a country does not use in international form is dropped. A number with the wrong length for the country is stopped with a clear message. Typing or pasting a number that starts with its own `+code` switches the picker to that country.
- **Shared code.** New `@simbiz/ui-theme/phone`: 245 country codes with allowed lengths and sample numbers, generated from libphonenumber-js metadata, plus the helpers both apps use. There is no new runtime dependency. New `PhoneInput` in the web app and `PhoneField` in the portal.
- **Checked.** Both apps type-check, lint and build. Web (mobile) and portal (desktop) screens were checked in a browser. A web sign-up stored `+237…`.

## 2026-12-29 — WhatsApp codes without templates: the person messages SiMBBiZ first

Follows the product owner's request to send codes without message templates (DEC-0052; FR-0205; FR-0199 amended).

- **Why the flow changed.** WhatsApp lets a business send free-form text only within 24 hours of the person's last message to it; anything else needs an approved template. So the first message has to come from the person.
- **New step, web app and portal.** After "Is this your WhatsApp number?", the screen shows "Message us on WhatsApp" with an **Open WhatsApp** button. It opens a chat with the SiMBBiZ business number with a ready-made message. Once the person sends it, the page moves on to "Enter the code" by itself.
- **API.** `POST /auth/forgot-password` (WhatsApp) answers `202` with the WhatsApp link and a watch token, the same for every number. The webhook passes incoming messages to the code requests: the sender's number is matched to the waiting request, and the code goes back as a text reply to the account with that number. New `GET /auth/whatsapp-requests/{id}`. Repeated webhook deliveries are ignored. A number with no account is told so on WhatsApp only; other messages get one short help reply, at most every 10 minutes.
- **Config.** New `WHATSAPP_CODE_DELIVERY` (`reply` by default, or `template`); `WHATSAPP_OTP_TEMPLATE` is now needed only for `template`. New optional `WHATSAPP_BUSINESS_NUMBER`; otherwise the number is read from Meta.
- **Data.** Migration `0026_whatsapp_code_requests` stores a keyed digest of the number, never the number, the code or message text. Rows are deleted after 7 days.
- **Tests.** Six new tests: the full reply flow with a repeated callback, a message from another number gets only the help reply and leaves the request waiting, a number with no account, expired and replaced requests, no business number, and the client's text and number lookup. Updated config tests. Backend: 176 tests pass.

## 2026-12-29 — ngrok: the web app and the admin portal each keep their own tunnel

Follows the product owner's report that the 5174 tunnel for the admin portal conflicted with the 5173 tunnel for the web app (DEC-0047 amended).

- **Cause.** Each `ngrok` started separately runs its own agent API: the 5173 tunnel's on port 4040, the 5174 tunnel's on 4041. The apps and the API read only 4040, so the portal refused its own tunnel (403) and accepted the web app's. The web app was the other way round.
- **Fix.** The Vite plugin (`tooling/vite/ngrok-access.ts`) now reads every local agent on ports 4040–4044 (or the comma-separated `NGROK_API_URL`). Each server accepts only the tunnels that forward to its own port, so the web app answers only on the 5173 tunnel and the portal only on the 5174 tunnel. The API reads the same agents and allows the origins of both.
- **Checked live** with the two tunnels running: each app returns 200 on its own tunnel, locally and over the internet, and 403 on the other's. The API allows both tunnel origins.
- **Tests.** A new API test covers two agents and an unused agent port; the config tests cover the list form of `NGROK_API_URL`. The config, CORS and ngrok tests pass (21).

## 2026-12-29 — Forgot password: choose email or WhatsApp, confirm the WhatsApp number

Follows the product owner's request of the same day (DEC-0051; FR-0204; FR-0198 amended). Web app and admin portal.

- **Channel screen.** "Reset your password" now asks how to get the code: Email (envelope icon) or WhatsApp (the WhatsApp logo). WhatsApp is greyed out with "Not available right now" while the API has it switched off.
- **Email.** Shows "Email reset is coming soon" with "Use WhatsApp instead". The screens no longer send email reset codes. Activation emails are unchanged.
- **WhatsApp.** Enter the number with its country code; a screen slides in asking "Is this your WhatsApp number?" with "Yes, send the code" or "Use a different number". The code is requested only after "Yes". The code step shows the number the code was requested for and offers "Use a different number".
- **API.** A WhatsApp reset now takes a phone number only (an email gets 400). The number is matched by its digits, so "+237 6 12 34 56 78" and "+237612345678" find the same account. If two accounts share the digits, nothing is sent. Replies still never reveal whether an account exists. New migration `0025_phone_digits_lookup` indexes those digits (run `npm run db:migrate -w @simbiz/backend`).
- **Shared icons.** `mail` was added to both Material icon sets, and `@simbiz/ui-theme/brand-icons` provides the WhatsApp logo (Simple Icons, CC0; a third-party trademark used only to name the channel).
- **Tests.** Two new API tests (any spacing, never an email, same reply for unknown numbers, the code verifies with the number written another way; no send when two accounts share digits); two existing tests updated. Backend: 169 tests pass.
- **Not yet live.** `backend/.env` has no `WHATSAPP_*` values, so WhatsApp reset stays off until the Meta credentials and an approved authentication template are added.

## 2026-12-29 — Google sign-in: the 502 explained, clearer errors, end-to-end tests

Follows the product owner's report that Google sign-in closed with "502, resource not found" (FR-0200, FR-0201; DEC-0043 unchanged).

- **Cause.** The 502 came from the Vite dev proxy, not from the Google endpoints. The API was not running at the time: the dev database has no record of any real Google attempt, and the API process had been restarted only later. `node --watch` does not restart a crashed API until a file changes. Checked against the real setup: the Firebase service account works, Google's signing keys can be fetched, the web and server Firebase projects match, the dev database is migrated, and the endpoint answers through the dev proxy and the ngrok tunnel.
- **Clearer errors.** When the API is down, the dev proxy of both apps now answers `503 API_UNREACHABLE` with a readable message, and prints a hint in the terminal, instead of a bare 502 (`tooling/vite/api-proxy.ts`). The web app and the portal show "The SiMBBiZ server can’t be reached right now" for 502/503/504 answers without a body, and the web app says "Couldn’t reach SiMBBiZ" when the connection fails outright.
- **Server log.** A rejected Google token now logs Firebase's error code (never the token), so a wrong project, a clock problem or an outage can be told apart. Firebase's own internal and quota errors now answer 503 "Google sign-in is not available right now" instead of 401.
- **Tests.** New `backend/test/google-firebase.test.mjs`, which runs the real firebase-admin verifier against a local stand-in for the Firebase Auth emulator, so nothing reaches Google. Covered: a valid token; wrong project, disabled, revoked and deleted users; non-Google providers; old sign-ins; Firebase errors and dropped connections; and through the API, sign-in without an account (404), sign-up with the second-device check (202 → approve → 201), sign-up on one device only, sign-in after sign-up (200), linking to an existing password account, and outage (503). Backend suite: 167 of 167 pass.

## 2026-12-29 — Google Sans in the web app, pill Follow buttons, Explore filter layout

Follows the product owner's request of the same day (DEC-0050; NFR-0088; FR-0161 and FR-0202 amended).

- **Font.** The web app now uses Google Sans (OFL 1.1), set once in the shared theme so the web app and the portal match. Sizes and weights are unchanged; Geist is removed.
- **Follow button.** The Follow, Following and "Your store" buttons on Home store tiles are fully rounded pills.
- **Explore filters.** Category, Availability and Price now share one left edge and the same label-to-control spacing (the Availability and Price headings had been 2 px off). Reset filters is a full-width button at the foot of the panel, above "Show results" on phones.

## 2026-12-29 — Google Material look for the admin portal, bright and dark mode

Follows the product owner's request for a Google-style portal (DEC-0049; FR-0203, NFR-0087). The specific font, icon style, colours, motion values and mode names are Proposed.

- **Material look in every theme.** Flat sidebar and top bar (the bar tints on scroll), Gmail-style navigation pills, 40 px pill buttons with hover and press layers and a ripple, round icon buttons, chips for badges, filled 48 px fields, M3 switches, segmented controls with a check mark, plain table headers and borderless cards.
- **Icons and font.** The portal now uses Material Symbols **Outlined**, filled when selected (`@simbiz/ui-theme/icons-outlined`, same icon names), and Google Sans (OFL 1.1) instead of Geist. Neither app ever used lucide-react: the web app keeps Material Symbols Rounded.
- **Sign-in.** Borderless and centred, without the panel and glow, like the web app's sign-in.
- **Dialogs and notices.** Rounder dialogs that animate in and out, and snackbars at the bottom left.
- **Motion.** Material easing for page entry, the drawer, menus, dialogs, snackbars and charts; all of it is off when the device asks for reduced motion.
- **Layout.** Appearance and My account now line up with the other pages; Overview tiles no longer break "(24 h)"; on phones the top bar shows the logo and the avatar only (the name had been squeezing the bar).
- **Bright and dark mode.** Appearance has Bright, Dark and Match device. Match device follows the device setting live. The colour themes remain below.
- **Flag.** The Appearance subtitle mentions "Google's Material colours". Using the brand name in the UI is Proposed.

## 2026-12-29 — Portal password sign-in, portal over ngrok, shared wordmark, Home store tiles

Follows the product owner's second request of the day (DEC-0046 to DEC-0048; FR-0202; NFR-0079 and NFR-0084 amended).

- **Password sign-in for the portal.** Staff without an authenticator app now sign in with email and password. They can turn the app on from the Security page ("Your two-step sign-in"): current password, scan the QR code, enter a code, save 10 recovery codes. Once on, every sign-in needs a code. New endpoints `POST /admin/auth/mfa/setup` and `/admin/auth/mfa/setup/confirm`. `ADMIN_MFA_REQUIRED=true` makes the app mandatory again (default `false`). This departs from SRS NFR-SEC-003 at the product owner's request; flagged in DEC-0046.
- **Portal through ngrok.** `ngrok http 5174` works with no URL in any file: the portal accepts localhost and the tunnels live on this machine, like the web app. The shared plugin moved to `tooling/vite/ngrok-access.ts`. Both apps' dev proxies read `SIMBIZ_API_PROXY_TARGET`.
- **Portal logo.** The portal uses the web app's SiMBBiZ wordmark (now in `@simbiz/ui-theme/wordmark`) with an "ADMIN" tag styled like the Studio tag, in the sidebar, sign-in and loading screens.
- **Home store tiles.** Popular stores on Home are centred tiles: round logo, bold name, @handle and a full-width Follow button (Following, sign-in for guests, "Your store" for owners). Explore keeps the directory card. The web app's store list type now carries the store `id` the API already sent.
- **Tests.** Two new portal sign-in tests (password-only sign-in, set-up with password and code, set-up lockout) and a config test; the earlier portal tests run with `ADMIN_MFA_REQUIRED=true`.

## 2026-12-29 — Admin portal, staff and ambassador accounts, 8-digit codes, WhatsApp, Google sign-in, light glass

Follows the product owner's request "Admin portal [complete build-up] and frontend enhancements" and their answers of the same day (DEC-0040 to DEC-0045; FR-0192 to FR-0201, NFR-0082 to NFR-0086). Items marked Proposed in the decision log still need approval.

- **Admin portal.** A separate app in `admin/` (dev server on port 5174) with a sign-in screen only. Only Super Admins and Admins can sign in. Every portal account uses an authenticator app (6-digit TOTP, enrolled at first sign-in, 10 recovery codes). Sessions: 10-minute access token kept in memory, rotating refresh cookie (`simbiz_admin_rt`, HttpOnly, SameSite=Strict) with reuse detection, 8-hour limit and 30-minute idle timeout (values Proposed).
- **Portal pages.** Overview and Analytics with high-definition charts (accounts, engagement, content, catalogue; table view for every chart); Accounts with activity, sign-ins and sessions, and actions to suspend, reactivate, unlock or sign out everywhere; Audit log with filters; Stores, Categories (moved here from the web app), Reports, Media and Settings; Register staff (Super Admin only); Appearance with the web app's eight themes, shared through `packages/ui-theme`.
- **Staff and ambassador accounts.** Only the Super Admin creates Admin and Ambassador accounts. The new account gets an 8-digit activation code by email (valid 24 hours) and must set its own password before first use; the Super Admin sees a confirmation. Ambassadors use the web app with every feature except opening a store; their own features show "Coming soon".
- **8-digit codes.** Forgot password in the web app and the portal: choose email or WhatsApp, enter the code, set a new password. Codes come from a cryptographic source, are stored only as keyed hashes, last 10 minutes, allow 5 attempts, and have a 60-second resend timer and hourly and daily caps. The answer is the same whether or not an account exists.
- **WhatsApp.** Codes are sent as an approved authentication template through the WhatsApp Cloud API. New webhook `/api/v1/webhooks/whatsapp` answers Meta's handshake and accepts signed delivery statuses. No code, phone number or message text is stored; inbound messages are not stored. **Not live**: needs Meta credentials and an approved template.
- **Email.** Activation and reset emails are written to the API log in development (`EMAIL_DELIVERY=log`). **No email provider is connected yet.**
- **Google sign-in.** "Continue with Google" on sign-in and sign-up, verified by the API through Firebase Admin (Google provider, verified email, sign-in within 5 minutes, revoked tokens refused). A Google account with no SiMBBiZ account is told "No account was found for this Google account in this system" unless it signs up. A matching account is linked by email. A first Google sign-up asks the person to pick the shown number on another signed-in device, or to continue on one device. `backend/firebase-admin/initializeFirebase.js` was replaced by a typed loader; `frontend/firebase/` is no longer used.
- **Light glass.** Frosted top bar, bottom bar, Studio bar, dialogs, drawers, menus and toasts; borders are transparent, with fills and soft lift telling surfaces apart; fallbacks for reduced transparency and forced colours (DEC-0044).
- **95% scale.** Tablets and desktops now render at 95% instead of 90% (DEC-0045, supersedes DEC-0032).
- **Removed.** The web app's category admin page (`frontend/src/features/admin/`); categories are managed in the portal.
- **Database.** Migrations 0022 (staff, MFA, admin sessions, one-time codes), 0023 (`outbound_messages`) and 0024 (`auth_identities`, `google_signup_challenges`).
- **Tests.** New `admin-auth`, `administration`, `messaging` and `google-auth` test files; staff, recovery and ambassador cases in the existing suites; backend suite 157 of 157 pass.
- **Configuration.** New settings in `backend/.env.example` and `frontend/.env.example`, described in `docs/06-operations/configuration.md`. Firebase's authorized domains must list every host that serves the web app.

## 2026-12-28 — Numbered pages, wider desktop, Clarity themes, collapsible sidebar, Material Symbols icons

Follows the product owner's request for pagination, a wider desktop layout, Google-style themes and icons, and a sidebar toggle (DEC-0039; FR-0188 to FR-0191, NFR-0081).

- **Numbered pages.** Updates → New products (12 per page) and Posts (10 per page) now have a numbered pager with "Showing 13–24 of 102 products" instead of one endless list. The page is in the URL, so reload and Back keep it; switching tab or Following/Everyone goes back to page 1; the previous page stays dimmed while the next loads and the next page is prefetched. The same pager is used on Explore (products and stores), the storefront (products and posts), Saved and Studio → Posts & status. Reels, comments, notifications and the home page keep continuous loading. New `usePagedList` hook and `PagedListFooter`, built on the existing `Pagination` component.
- **Wider desktop.** At 1200 px and wider the content column is 10% wider (76rem → 83.6rem), as are the Updates feed, notifications, storefront posts, search field and Studio content. Product grids keep 4 columns on desktop (previously 5 from 1440 px), with larger title, price and store text and a larger save button; desktop product rails use 248 px tiles.
- **Clarity Light and Clarity Dark.** Two new themes in Appearance with the colours of Google's Material 3 products (blue on white; pale blue on charcoal). All text meets WCAG AA contrast. Named generically so no third-party brand appears in the UI.
- **Collapsible sidebar.** On desktop a menu button after the logo collapses the sidebar to the icon rail and back. The choice is remembered on the device and applied before the first paint. Tablets keep the icon rail. Vendor Studio's sidebar is unchanged.
- **Icons.** All 82 icons are now Google Material Symbols (Rounded), inlined as SVG under the Apache License 2.0 (`frontend/third-party/material-symbols-LICENSE.txt`); names in code are unchanged. Active navigation items, pressed like/save buttons and ratings show the filled glyph. The stroke-width rules for the old icons were removed.

## 2026-12-28 — Repost expired statuses; multi-photo reels; lazy-loaded media

Follows the product owner's requests for the Studio, Reels and performance (FR-0186, FR-0187, NFR-0080).

- **Repost.** Expired statuses in Studio → Posts & status have a Repost button. It creates a new status with the same caption, background and media, live for 24 hours; the expired status stays with its views. New endpoint `POST /vendor/stores/{storeId}/posts/{postId}/repost` (owner, approved store, expired statuses only; `STATUS_STILL_LIVE`, `NOT_A_STATUS`, `NOTHING_TO_REPOST`), documented in Swagger, with an integration test.
- **Reels carousel.** A post with several photos or videos is a horizontal carousel inside its reel: swipe sideways, use the side arrows or ← and →, with dots and an "n / total" counter. Only the item in view plays.
- **Lazy loading.** Reels mount media only for the reel in view and its neighbours (and, within a reel, the item in view and its neighbours), release it when they scroll away, and fetch 6 reels per page instead of 10. The Reels page's code loads on demand. Videos in the community feed, the home page reels row and the Studio list download nothing until they come near the screen.

## 2026-12-28 — Full view for post and product photos and videos

Follows the product owner's request to see post and product media in full (FR-0185).

- **Viewer.** A full-screen viewer shows the whole photo or video on a dark backdrop, never cropped. The X at the top left closes it, as do Escape and a tap outside the media. With several items: arrows, the ← and → keys, swiping and an "n / total" counter. The page behind does not scroll, focus moves to the X and returns afterwards, and a file that fails to load shows a message.
- **Community posts.** Tapping a post photo opens it; an expand button on each photo or video does the same (a video's own controls keep working). The inline video pauses while the full view plays. Closing leaves the post on the item last viewed.
- **Product page.** Tapping the hero photo opens all product photos at the current one; the gallery follows the photo viewed.
- **Code.** Dialog keyboard and focus handling moved from `Modal.tsx` into `dialog-behavior.ts` so the viewer shares it; new `expand` icon.

## 2026-12-28 — ngrok tunnels allowed without entering their URL

Follows the product owner's requests that the server and the web app allow the ngrok URL currently being served instead of a fixed URL (DEC-0038, NFR-0079).

- **API.** `CORS_ALLOW_NGROK=true` makes the API read the live tunnels from the local ngrok agent (`http://127.0.0.1:4040/api/tunnels`) and allow exactly those origins. A new URL after an ngrok restart works at once; old URLs and other ngrok sites are refused. The agent is asked only for an unknown ngrok origin or a list older than a minute, at most once every 3 seconds. Development only: refused when `NODE_ENV=production`.
- **Web app.** Vite (`dev` and `preview`) does the same: a plugin reads the live tunnels from the ngrok agent and accepts exactly those host names, plus localhost and IP addresses, and allows CORS from them. It replaces the fixed list that accepted every ngrok domain; other ngrok sites now get 403.
- **Local setup.** `backend/.env` now uses `CORS_ALLOW_NGROK=true` instead of the fixed tunnel URL.
- **Note.** The tunnel must point at the port Vite is using. Another app had taken port 5173, so SiMBBiZ's Vite was on 5174 while ngrok still forwarded to 5173.

## 2026-12-26 — Sharing the web app through ngrok; CORS allowlist

Follows the product owner's request to serve the frontend through ngrok and allow CORS for the tunnel URL (DEC-0038, NFR-0079).

- **API.** `CORS_ALLOWED_ORIGINS` lists exact origins that may call the API from another site. They get CORS headers and preflights are answered; other origins get none, and credentials are never allowed. `TRUST_PROXY=loopback` keeps rate limits per visitor behind Vite or the ngrok agent; before, every tunnel visitor shared one limit.
- **Web app.** Vite (`dev` and `preview`) accepts ngrok host names. API calls to an ngrok host send `ngrok-skip-browser-warning`, so ngrok's warning page does not answer them. Optional `VITE_API_ORIGIN` points the app at an API on another origin.
- **Sharing.** `npm run share:web` builds and serves the production preview on port 4173, the recommended target for a free tunnel. Through the tunnel the development server's first page (about 87 requests) lost connections and stayed blank in a test browser; the build needs about 27.
- **Local setup.** `backend/.env` sets `TRUST_PROXY=loopback` (git-ignored); see the 2026-12-28 entry for the tunnel origin.

## 2026-12-26 — Grid/table toggle in Studio products and Overview

Follows the product owner's request for a choice of layout in the Studio product catalogue and the Overview (FR-0184).

- **Products page.** A Grid / Table toggle sits beside the status filters. Grid shows photo cards with status, price,
  availability and last update; Table keeps the existing rows.
- **Overview.** Recent products (now six) get the same toggle in the card header: a three-across grid or a compact
  table without the Availability and Updated columns.
- **Remembered choice.** Each screen keeps its own layout on the device (`localStorage`, `simbiz-view:*`); table is
  the default (Proposed). On phones the toggle shows icons only and the compact table shows the price under the name.

## 2026-12-26 — Cloudinary upload pipeline connected; 30-second video limit

Follows the product owner's request to connect Cloudinary for testing (DEC-0037, FR-0182, FR-0183, NFR-0078).

- **Root cause.** No upload had ever been confirmed against Cloudinary. The server checked uploads through the Admin
  API with an upload-style signature, which the Admin API rejects (401), so every confirm failed. It now uses the
  signed Upload API `explicit` call, which also reports the measured video length and has no hourly limit.
- **Video length.** Post and status videos are at most 30 seconds (`MEDIA_MAX_VIDEO_SECONDS`). The composer refuses a
  longer video before uploading when the browser can read its length; the API checks Cloudinary's measured length at
  confirm and deletes a rejected file from Cloudinary. Migration `0021` stores lengths to the millisecond (the
  integer column refused Cloudinary's fractional values).
- **Hardening.** Tickets sign the allowed formats, so Cloudinary refuses other files; only ids from the API's own
  folder can be confirmed.
- **Frontend.** Upload progress, Cloudinary's error text on failure, and the limits stated in the drop zone. Fixed the
  composer uploading every file twice in development (the upload started inside a React state updater).
- **Testing setup.** `MEDIA_AUTO_APPROVE=true` in the local `.env` so uploads can be published without a moderation
  screen (ODP-0012 stays **Open**). Production-readiness items are listed in DEC-0037 as **Deferred**.
- **Verification:** backend `npm test` 104/104 (8 new offline Cloudinary tests, 1 new integration test); typecheck,
  lint and module-boundary check pass; frontend typecheck and lint pass. Against the real account: image and 4.9 s
  video confirmed; 32.9 s video refused and deleted; PNG sent as a video refused by Cloudinary. In the app: a post with
  a photo and a video published, a video status shared and played, a product photo uploaded, a 33 s MP4 refused in
  the browser before upload. Test data and test files were removed afterwards.

## 2026-12-26 — "SiMBBiZ" spelling and a wordmark-only logo

Follows the product owner's ninth review (DEC-0036, NFR-0076, NFR-0077).

- **Spelling.** The brand is spelled "SiMBBiZ" in all user-facing text, page titles, the web app manifest, the HTML
  title and description, the Swagger API title, the WhatsApp prefill messages and the project docs. Lowercase
  identifiers (storage keys, package and database names, the JWT issuer, media folder, `X-Simbiz-*` headers, the
  domain and social handle) are unchanged so stored data and integrations keep working (**Proposed**). Older changelog
  entries are left as written.
- **Logo.** The "S" badge is gone; the logo is the word "SiMBBiZ" in the sidebar, phone top bar, sign-in pages and
  Studio (followed by a "Studio" tag). The collapsed tablet rail now shows the word at a smaller size.
- **Design.** The wordmark follows the GrantFox logotype: heavy geometric letters, angled stroke ends and notched
  joins. It is set in Righteous (SIL OFL), the open typeface with that construction, and converted to SVG outlines
  (`Wordmark.tsx`, plus `public/brand/simbbiz-wordmark.svg` for use elsewhere), so no font loads and it follows the
  theme colour. A first version in Poppins SemiBold text was rejected on review and removed. Body text is unchanged.
- **Verification:** frontend typecheck and lint pass; backend typecheck, lint and `npm test` 95/95 pass. The
  wordmark was checked in the browser at 1440px, 1000px (collapsed rail) and 390px, on the sign-in page and in
  Studio, in Fox Bright and Midnight.

## 2026-12-26 — Fox Bright theme, owner-only controls removed, Studio insights dashboard

Follows the product owner's eighth review (DEC-0035, FR-0179–FR-0181, NFR-0074, NFR-0075).

- **Fox Bright theme.** A new bright theme in Appearance, based on GrantFox's bright-mode palette: cream
  background, near-black text, orange accents. Values come from GrantFox's stylesheet; the button orange is deepened
  to `#d83a00` so white labels pass WCAG AA. Named "Fox Bright" rather than the third-party brand (**Proposed**).
- **Owner controls removed.** On your own store, products and reels there is no Follow, Chat on WhatsApp, Save, Report
  or Write a review; the store shows Manage store and Insights, a product shows Edit product. The API refuses a
  self-follow with `403 FOLLOW_NOT_ALLOWED` (the old test that allowed it was changed).
- **Store state.** The Live banner in Store settings is neutral; only the dot is green.
- **Dialogs.** Only the dialog body scrolls, inside the rounded panel, with a transparent track (affects every
  dialog, including Delete store).
- **Studio insights.** The overview has a Performance section: store and 7/30/90-day filters, stat tiles with change
  vs the previous period and sparklines, reach over time, the views → WhatsApp chats → inquiries → confirmed sales
  funnel, engagement mix, follower growth, ratings, catalogue health against the documented targets and top products.
  Every chart has a table view, keyboard access and tooltips; charts are plain SVG in theme colours (palette
  validated for colour-blind safety on every theme surface). New endpoint `GET /vendor/analytics/insights`, in Swagger.
- **Followers.** Real follower totals and growth, plus a "How people found you" card (WhatsApp link and other
  sources) that shows **sample data**, labelled on the card, until source tracking exists (**Deferred**).
- **Verification:** backend `npm test` 95/95, typecheck, lint and module-boundary check pass; frontend typecheck and
  lint pass. Insights checked in the browser with a temporary vendor and 30 days of activity (Fox Bright and
  Midnight, desktop and phone), then removed; owner store page, Store settings and the delete dialog checked.

## 2026-12-26 — Store approval by super admin, vendor draft/publish, store deletion, themed status and reels

Follows the product owner's request to take store status away from vendors, add super-admin store management,
let owners delete their store and make the status and reels screens follow the theme (DEC-0034, FR-0175–FR-0178,
NFR-0072, NFR-0073).

- **Approval.** Vendor accounts are `active` as soon as onboarding completes (`VENDOR_AUTO_ACTIVATE` removed).
  Every new store starts `pending` and stays off the public site until a super admin approves it; the owner and
  super admins are notified.
- **Vendor controls.** Vendors can no longer activate, suspend or close a store (`403 STORE_STATUS_ADMIN_ONLY`).
  On an approved store they switch `visibility` between `published` (shown) and `draft` (hidden). A store is public
  only when it is `active` and `published`; every public read checks both. Publishing products or posts needs an
  approved store (`409 STORE_NOT_ACTIVE`).
- **Super admin API.** `GET /admin/stores` (all stores, pending first, filters and paging), `GET /admin/stores/{id}`
  and `PATCH /admin/stores/{id}` to approve, suspend for a set number of days or until a date (up to 365 days,
  **Proposed**), close down (never delete) or reopen. New permission `admin.stores_manage`, granted to
  `super_admin` only. Expired suspensions are lifted within a minute. All changes are audited and the owner is
  notified. Documented in Swagger, with the new delete body and vendor `visibility` field.
- **Store deletion.** Store settings has a Delete store section. Its dialog lists what will be lost and asks the
  owner to copy the store name and paste it; the API checks `confirm_name`. The store's products are removed with
  it (**Proposed**). Two-factor confirmation is planned (**Open**).
- **Migration `0020_store_approval_visibility`** adds `visibility`, `suspended_until` and `status_reason`, maps old
  `draft` stores to `pending` and old vendor-suspended stores to `active` + `draft`, and activates pending vendors.
- **Studio.** Store settings shows the store's approval state with a Published/Draft switch; the overview and
  store list show "Awaiting approval", "Live", "Hidden (draft)", "Suspended" or "Closed", with banners for
  pending, suspended and closed stores. Storefront links appear only for public stores.
- **Theme.** The status viewer follows the selected theme (text statuses keep their colour background, which an
  ordering bug had hidden). In light themes the Reels screen, its top bar, buttons and desktop action rail use
  theme colours, so icons and text stay visible; captions over the video stay white on a dark shade.
- **Local development data** (not part of the repository): the store "UI/UX combi", closed by its vendor while
  vendors could still close stores, was reopened with an audit record.
- **Verification:** backend `npm test` 94/94, typecheck, lint and module-boundary check pass; frontend typecheck
  and lint pass. Reels and status screens checked in light and dark themes at phone and desktop sizes.

## 2026-12-26 — Unique products, isolated tests and a 100-product demo catalogue

Follows the product owner's request to fix the failing tests, remove duplicated products, enforce unique products
and load 100 mock products with images before the Cloudinary work (DEC-0033, FR-0174, NFR-0070, NFR-0071).

- **Failing tests fixed.** Six discovery tests failed with `SLUG_EXHAUSTED`: every test run added products with the
  same names to the development database until a name's 50 numbered slugs were used up. `npm test` now recreates
  and migrates its own `<name>_test` database before each run (`backend/test/support/`; `TEST_DATABASE_URL`
  overrides), and generated slugs fall back to a random suffix after `-50`.
- **Unique products.** A store cannot list two products with the same name (case-insensitive, surrounding spaces
  ignored): create and rename return `409 DUPLICATE_PRODUCT`. Migration `0019_unique_product_names` soft-deletes
  existing in-store duplicates (keeping the earliest) and adds the `products_store_name_unique` index. Different
  stores may use the same name (**Proposed** scope).
- **Demo catalogue.** `npm run db:seed-demo -w @simbiz/backend` adds 100 published products with 1–3 images each
  (259 images) to six invented demo stores in Douala and Yaoundé, priced in XAF. Products and images come from
  DummyJSON, a free mock e-commerce API meant for demo apps; images are linked as `mock` media, not copied.
  Rerunning adds nothing. Images were not taken from Amazon, Jumia or similar stores (copyright, terms of
  service, hotlink blocking) — **Proposed** substitute. Demo stores have no WhatsApp number.
- **Local development data** (not part of the repository): 1,700 test-fixture products, 2,146 fixture stores and
  474 fixture categories left by earlier test runs were soft-deleted or deactivated; the real accounts' stores
  were not touched.
- **Verification:** backend `npm test` 94/94 on the test database; typecheck and lint pass. Explore, store and
  product pages checked in the browser with the seeded images.

## 2026-12-26 — Swagger covers every mounted endpoint

- `/api-docs` and `/openapi.json` now list the 13 endpoints that were missing: comment replies
  (`GET/POST /comments/{id}/replies`), store statuses (`GET /statuses`, `POST /statuses/{id}/view`,
  `GET /users/me/statuses`), following feeds (`GET /users/me/feed/posts`, `GET /users/me/feed/products`), public
  store list (`GET /stores`), engagement state (`GET /users/me/engagement-state`), password change
  (`POST /users/me/password`) and sessions (`GET /users/me/sessions`, `POST /users/me/sessions/revoke-others`,
  `DELETE /users/me/sessions/{id}`).
- Swagger UI now shows query parameters (paging, `sort`, `store_id`, `placement`, `min_rating`, id lists) for
  endpoints that take them. The post write body includes `placements` and `background`.
- New test `backend/test/openapi.test.mjs` fails when a route is mounted without a Swagger entry.

## 2026-12-26 — 90% display scale by default

Follows the product owner's request to make the 90% browser-zoom look the default (DEC-0032, NFR-0069).

- At 768 px and wider the whole interface renders at 90% (`zoom: 0.9` on the root, `--ui-zoom`). Text, spacing,
  icons, borders and radii all scale uniformly, as with browser zoom.
- Full-height and full-width sizes defined in viewport units are divided by `--ui-zoom`, so the sidebar, studio
  navigation, drawers, the 20% side panel, reels, the status viewer and auth pages still fill the screen. The side
  panel is now exactly 20% wide at 1440 px (288 px).
- Phones stay at 100% to keep touch targets at their minimum size (**Proposed**).
- Fix: on desktop the Reels previous/next arrows overlapped the Search button. They are now centred on the right
  edge.

## 2026-12-26 — Store reviews in the review panel

Follows the product owner's fourth review (traceability: FR-0170, "Store reviews").

- The storefront's reviews now open in the shared review panel, the same one product pages use: a 20% side panel
  on desktop and a bottom sheet on phones, with reviews on top and Write a review pinned below. The inline Reviews
  tab panel is removed.
- Open it from **Reviews** (with count) in the store tab row, or by tapping the **Rating** figure in the store
  header. `?reviews=open` links straight to it, and the old `?tab=reviews` links still work.
- Adding, editing or deleting a store review refreshes the store's rating and count.

## 2026-12-26 — Guest access and borderless desktop auth

Follows the product owner's third review and the SRS rule that accounts are optional (AC-0011 anonymous browsing,
AC-0014 social actions need an account). Traceability: FR-0173 and NFR-0068 in `docs/00-governance/traceability.md`.

- **Guests:** the app opens on Home. Signed-out visitors see a **Sign in** button in place of the profile avatar,
  a Sign in tab in the bottom bar, and a short sign-in prompt in the desktop sidebar. The member-only items
  (Notifications, Saved, Profile, Vendor studio) appear only after sign-in. Member-only actions (like, follow,
  save, comment, create) still lead to sign-in.
- **Continue as guest** on sign in and sign up returns to the public page the visitor came from, or Home.
- **Auth on desktop:** the form card's border, background and shadow are removed; the content sits centred.
- Copy: the sign-in subtitle no longer says "chat with vendors" (business-only, DEC-0024).

## 2026-12-26 — Second review: store page on phones, 20% panel, comment replies

Follows the product owner's second review. The traceability rows are FR-0170 (updated), NFR-0067 and FR-0172 under
"UI adjustments after review" in `docs/00-governance/traceability.md`. Two implementation choices are
**Proposed**: a 320 px minimum panel width and one-level reply threads.

- **Store page on phones:** the old `.page` padding no longer adds to the shell padding, so content uses the full
  width. Sort and availability filters sit on one row. Follow, WhatsApp and Share sit on one row (Share is
  icon-only). The store card and store list cards use a 10 px radius.
- **Reviews and comments panel:** 20% of the viewport wide on tablet and desktop (at least 320 px). Comments and
  reviews scroll on top, and the comment input or write-a-review area is pinned to the bottom. The rating summary
  and the rating filter share one row.
- **Comment replies (FR-0172):** migration `0018_comment_replies` adds `comments.parent_id`. New endpoints
  `GET/POST /api/v1/comments/{id}/replies` work for product and post comments. Lists return top-level comments
  with `reply_count`. Replying to a reply joins the same thread. The people answered get a
  `comment.reply_created` notification. Deleting a comment removes its replies.
- **Frontend:** a shared `CommentThread` component replaces the separate product and post comment sheets. It
  provides Reply, Edit and Delete on each comment, "View N replies", a "Replying to …" chip, and Enter to send.
- Tests: backend 92/92 (new replies test in `posts.test.mjs`, product reply checks in `social.test.mjs`).

## 2026-12-26 — UI adjustments after review: mobile density, side panel, centring, studio sync

Follows product-owner review of the UI enhancement. DEC-0031 (Confirmed) supersedes DEC-0028: the studio now
follows the user's theme. The traceability rows are under "UI adjustments after review" in
`docs/00-governance/traceability.md` (NFR-0064–NFR-0066, FR-0170, FR-0171).

- **Mobile density:** below 768 px, buttons, headings, prices, thumbnails, the social actions row (now a single
  three-column row), the store card, the breadcrumb and upload areas are smaller, mainly on product detail.
- **Off-design screens:** empty states, toasts, cards and dialog titles now use the shared design. The product
  editor no longer shows two Create product buttons on smaller screens. Dropzones are more compact. A broken
  product hero image shows a placeholder.
- **Reviews and comments panel:** on tablet and desktop it is a right-hand panel (30% width, full height) that
  slides in and out; on phones it stays a bottom sheet. Only the backdrop fades, so the panel stays opaque.
- **Desktop centring:** the top-bar search, notifications, updates, storefront posts and reviews, and the Vendor
  Studio main area are centred.
- **Vendor Studio:** follows the appearance theme (DEC-0031). It greets the signed-in owner by first name. A new
  Business profile card (Studio → Stores) shows and edits the business name and description.
  `PATCH /vendor/me` already existed. The "Good morning, string" greeting came from a business name that was
  literally saved as `string`.
- No backend changes.

## 2026-12-26 — UI enhancement: studio, create flows, notifications, profile, home/explore, storefront

Implements the product-owner UI brief (`UI_ENHANCEMENT.md`) and answers D1–D5. Decisions are recorded as
DEC-0024–DEC-0030; DEC-0025 (ranking weights) and DEC-0028 (studio always deep black) are still **Proposed**.
New open items: ODP-0011 (Google sign-in) and ODP-0012 (media moderation mode). The traceability rows are under
"UI enhancement brief" in `docs/00-governance/traceability.md`.

- **App-wide state:** TanStack Query with a shared key registry; a vendor context (vendor, stores, active store,
  totals) so every screen knows who owns a store; batched like/save/follow state with optimistic updates;
  persisted preferences (theme, text size, reduced motion, video autoplay).
- **Shell:** mobile bottom navigation with a centred Create button, a tablet icon rail and a desktop sidebar. The
  profile menu has View profile and View status.
- **Create flows (vendor-only, DEC-0024):** full-screen Add product, Share a photo (media + caption +
  placements, DEC-0030) and a WhatsApp-style Post a status composer, plus a status viewer.
- **Notifications:** a separate page with filters, day groups and mark read. The backend sends vendor-application,
  vendor-approved and store-live notifications.
- **Updates:** a followed-stores status rail with an add-status tile, and Community (daily new products from
  followed stores, and posts). The Chats tab was removed (business-only).
- **Home / Explore / Reels:** e-commerce sections, Google-Shopping-style product cards, a `popular` sort and
  trending rail, and full-screen Reels without a counter bar. References to Cameroon were removed from the
  copy.
- **Vendor Studio:** a new workspace (overview KPIs, launch checklist, products table with thumbnails, product
  editor with photo upload, posts manager, stores, logo/cover branding).
- **Profile / settings:** profile photo, themes, security (password, sessions), notification preferences,
  accessibility, privacy, help and account deletion. Follows and likes target stores only (DEC-0029).
- **Other screens:** product detail, storefront (Products/Posts/Reviews tabs), category, search, saved (product
  cards; the API now returns price, image and availability), auth (Google placeholder removed; `?from=` honoured),
  vendor onboarding, not found.
- **Clean-up:** the legacy maestro components, mock reels and `maestro.css` were removed. Heavy routes are
  code-split, bringing the main bundle from 583 kB to 465 kB.
- **Verification:** backend `npm test` 91/91, lint and boundary check pass; frontend type-check, lint and build
  pass. Pages were checked visually in a production build at 390 px, 1000 px and 1440 px. The authenticated Studio,
  Account and composer screens were not captured in this pass.
- **Known limits:** uploads stay `pending` until moderated (no admin queue screen yet; ODP-0012).
  Related-product notifications and personalised reels are deferred.

## 2026-12-19 — Maestro UI parity pass: responsiveness + exact reference alignment

- Icon set rewritten to the exact Lucide path data used by the reference UI
  (strokeWidth 2) with new glyphs (sliders, settings, shield-check,
  sparkles, layout-grid, help, image, arrow-left, shopping-bag).
- `AppShell` now renders the mockup's status bar (live clock + signal/battery
  indicators), a keyed `.screen-content` route-transition animation, nav-dot
  placeholders, and hides top bar/bottom nav on product detail and reels
  exactly like the reference. The create sheet matches the reference options
  (Post a status / Add a product / Share a photo) with chevron affordances and
  opens via a `simbiz:create` window event.
- Home page rebuilt to the reference HomeView: greeting + location pill,
  functional search bar, "Fresh from local" stories rail with add-story
  shortcut, hero reel with live label/overlay/counter, "Curated for you"
  discovery section, and the vendor banner.
- Explore page gained the reference heading copy, "MAESTRO'S PICK" feature
  card, category title + item count row, and a bottom-sheet filter drawer
  trigger on the search bar.
- Updates page rebuilt to the reference segmented Status/Chats layout with
  "My Status" rail, searchable store/conversation rows, follow-more CTA;
  real notifications and the community posts feed retained as extra sections.
- Reels viewer restructured to the reference DOM (top progress bar, right
  action rail, caption block, "Next reel"), arrow-left back, Follow and
  "Shop this find" CTAs.
- Product detail gained mockup accordions (About/Specifications/Options/
  Shipping & Availability/Store information), Contact vendor + Visit store
  actions, and a real "Related finds" row (same-category products).
- Profile page now shows real Following/Saved/Stores stats, settings button,
  reference menu labels, vendor promo card; auth pages use the shared
  brand-lockup card; search/category/store grids and empty states unified to
  the Maestro card/row styles; toast restyled to the reference pill.
- `maestro.css` additions: status bar, screen-in transition, nav dots, home
  indicator, desktop frame centering/sheet behavior, detail-page edge bleed,
  consolidated micro-interactions, small-screen (<360px) refinements.
- Validation: frontend `tsc -b`, `eslint`, `vite build` all clean.

## 2026-12-19 — Maestro mobile-UI redesign + posts backend

- Ported the `simbiz-maestro-mobile-ui` mockup design into the Vite frontend:
  dark purple palette, Geist fonts, `styles/maestro.css`, a mobile-app
  `AppShell` (bottom nav + create sheet), and reskinned Home, Explore,
  Product, Store, Profile, Saved, plus new Updates (notifications + posts
  feed) and Reels screens. API integrations preserved; new typed wrappers
  added for posts endpoints only.
- Added a backend posts module (migration `0016`, public feed/reels/detail/
  comments, vendor CRUD), enabled `target_type='post'` engagement in the
  social module, registered post like/save analytics events, and enabled
  `kind='video'` media uploads for reels.
- Added `test/posts.test.mjs` (4 integration tests). Validation: backend
  `npm test` 80/80 + lint/typecheck clean; frontend typecheck/lint/build
  clean. Stories render as a store rail from recent posts; no chat backend
  exists (out of approved scope).

## 2026-12-19 — Wave H review: frontend lint debt cleared

- Fixed all 11 pre-existing frontend lint errors so `npm run lint` is clean:
  `react-hooks/set-state-in-effect` violations in the Home, Explore, Search,
  Saved, Product, and Store pages were refactored to the tagged-state pattern
  (fetch results carry their query key; stale data derived away), the
  SearchPage URL→input sync now uses adjust-state-during-render, and
  product-keyed variant/media picks replace effect-time resets on
  `ProductPage`.
- Split auth context/types/`useAuth` into `frontend/src/app/auth-context.ts`
  so `app/auth.tsx` exports components only
  (`react-refresh/only-export-components`); all consumers repointed.
- Corrected `social-engagement-and-reviews.md` (notification preferences are
  implemented via migration `0014`) and added the TP-0804 progress note to
  TODO-0067. No product behavior changed; backend untouched.

## 2026-12-19 — TP-0805 social anti-abuse completion

- Added comment/product-review/store-review intake through authenticated
  `POST /api/v1/reports`, including validation, self-report prevention,
  10/min/IP throttling, and append-only audit records.
- Added accessible report dialogs to non-owned comments and reviews, plus typed
  client support for the generic social-report endpoint.
- Added integration tests for report authorization, validation, audit records,
  rate limiting, and BR-0019 reciprocal-vendor-review signalling.
- Moderation intake is now implemented; queue assignment, actions, appeals,
  and resolution remain Wave K scope.

## 2026-12-19 — Social engagement UI (Wave H, TP-0801/0802/0803 frontend)

- New `frontend/src/features/social/SocialSections.tsx` — the first frontend
  coverage for the `modules/social` backend (follows, likes, comments,
  reviews, engagement summaries):
  - `LikeButton` — heart toggle with like count on the product page.
  - `FollowButton` — follow/unfollow toggle with follower count, wired into
  the previously disabled "Follow — coming soon" slot on `StorePage`.
  - `CommentsSection` — paginated product comments with create/edit/delete
    for own comments; anonymous users get a sign-in prompt.
  - `ReviewsSection` — product and store reviews with star input, rating
    filter (`min_rating`), aggregate display gated on `rating_visible`,
    and own-review edit/delete. Reviews deliberately show no
    verified-purchase badge (OD-006/OD-018 still Open).
- `features/api.ts` gained typed wrappers for all social endpoints
  (follow/unfollow, list following, like/unlike, engagement summaries,
  comment + review CRUD for products and stores); DTOs added to
  `features/types.ts`.
- `ProductPage` now shows the engagement rating line, like button, reviews,
  and comments; `StorePage` shows follow + store reviews.
- Honest limitation recorded: the API exposes engagement counts but not the
  viewer's own like/follow state, so toggle buttons track state locally per
  session and rely on idempotent toggles.
- Wave H audit outcome: backend TP-0801–0805 already shipped (relations,
  comments, reviews, trust-boundary fields, anti-abuse rate limits/self-review
  blocks). Remaining: TP-0804 public trust-badge display, TP-0802 eligibility
  rules engine (decision-gated OD-006/OD-018), following-feed surface
  (release-gated TP-0606/REL-0002).

## 2026-12-19 — PWA installability hardening (TP-0706, Wave G)

- Manifest corrected and completed in `vite.config.ts`: product name
  "Simbingiz — Local Goods, Cameroon" / short "Simbingiz" (was generic
  "Local Goods Platform"), real description, `theme_color` aligned with
  `index.html` (`#1f6f4a`).
- Added PNG install icons — `public/icons/icon-{192,512}.png` (`any`) and
  `icon-maskable-{192,512}.png` (`maskable`, artwork inside the 80% safe
  zone) — rasterized from the existing `app-icon.svg` artwork by the new
  `frontend/scripts/generate-pwa-icons.mjs` (4x supersampled, zero-dep PNG
  encoder). SVG kept as an additional `any` icon.
- `docs/03-interfaces/responsive-pwa.md` gained §1.3 "Implementation status":
  as-built capability table (manifest/SW/offline/responsive shipped; push,
  background sync, custom install prompt not) plus a supported-browser
  matrix (Chrome/Edge full, Safari/Firefox partial, KaiOS best-effort).
- Wave G audit outcome: TP-0701/0702/0703 backend+vendor UI already shipped
  (T10 media pipeline, rights attestation, moderation states, approved-only
  public media); TP-0704 video remains release-gated; TP-0705/0707 verified
  as-built (responsive breakpoints, shell-only SW, honest offline banner,
  no cached private data). Progress notes updated for TODO-0055–0061.
- Verification: `npm run build` regenerates `manifest.webmanifest` with all
  five icon entries (precache now 10 entries).

## 2026-12-19 — Attribute-driven faceting (TP-0603, Wave F)

- `GET /products` (and `/stores/:slug/products`) now accept repeatable
  `attr[<key>]=<value>` filters: exact jsonb equality, OR within a key, AND
  across keys. Keys must be `is_filterable` attribute definitions — scoped to
  the category's effective schema when `category` is given, taxonomy-wide
  otherwise; category-scoped values are validated against the definition
  (enum membership, boolean literals, numeric bounds). Unknown keys and
  invalid values → `400`. Caps: 10 keys, 20 values/key, 100 chars/value.
- `GET /categories/:slug` now returns `filterable_attributes` from the
  *effective* schema (ancestors inherited, nearest wins) so inherited
  filterable attributes are usable.
- Category page (`/category/:slug`) renders typed controls for each
  filterable attribute (enum → select, boolean → yes/no, scalar → text) and
  all filter state — sort, availability, price range, subcategories,
  attributes, page — now lives in the URL query (`attr[key]=value` etc.),
  making filtered views shareable. Fixed the file's pre-existing
  `set-state-in-effect` lint violations via slug/query-key-tagged state.
- New `discovery.test.mjs` case covers equality matching, OR values,
  non-filterable/unknown key rejection, enum validation, and global scope.
- Verification: backend build + full `node --test` 74/74; frontend
  typecheck/eslint/build pass.

## 2026-12-19 — Admin taxonomy UI & physical-goods policy messaging (TP-0501/TP-0507)

- Added admin taxonomy reads to the catalogue module:
  `GET /admin/categories` (flat list of ALL categories including inactive —
  the public endpoints only expose active physical-goods-eligible ones) and
  `GET /admin/categories/:id` (category + direct attribute definitions), both
  guarded by `admin.catalogue_manage`. New repository method
  `listAllCategories()`; covered by extended `catalogue.test.mjs`.
- New `/admin/categories` screen (`features/admin/TaxonomyAdminPage.tsx`):
  client-side permission gate, category tree with active/physical/services
  badges, create/edit category modal (i18n names, slug, parent, ordering,
  policy flags — descendants excluded from parent options to prevent
  cycles), and per-category attribute-definition CRUD (key, en/fr labels,
  type, required, filterable, unit, ordering, enum allowed-values, validation
  JSON). This is the TP-0501 admin screen seed; the full Wave K admin portal
  shell (TP-1101) remains future work.
- TP-0507 vendor-facing policy messaging: the product editor's category
  picker now states the physical-goods-only rule, and `CATEGORY_NOT_ALLOWED`
  rejections map to an actionable vendor message. Service-listing text
  detection and moderator removal remain Wave K scope.
- Validation: backend `tsc` + `node --test test/catalogue.test.mjs` (12/12
  against the dev DB); frontend `typecheck`, `eslint` on changed files, and
  `npm run build` all pass.

## 2026-12-19 — Vendor studio & catalogue management UI (Wave E frontend)

- Replaced the `/vendor/*` placeholder with the vendor studio: dashboard
  (`/vendor`), store management (`/vendor/stores/:storeId`), per-store product
  list (`/vendor/stores/:storeId/products`), and the product editor
  (`/vendor/products/new`, `/vendor/products/:productId`).
- Product editor covers the TP-0503–0506 frontend scope: create/edit with
  category-driven dynamic attribute fields (effective schema = category +
  ancestors, nearest definition wins — matching backend validation),
  major-unit price input converted to `price_minor_units`, optional slug,
  availability; publish state-machine actions (submit for review / approve &
  publish / unpublish / delete where the API allows); variant CRUD; photo
  upload through the T10 signed media pipeline with approved-only linking; and
  the vendor-facing audit history.
- Store page edits profile/contact/location/opening hours and drives
  vendor-initiated status transitions; sub-store creation is intentionally not
  offered while `feature.substores` is gated (TODO-0005).
- New typed client coverage in `features/api.ts` (vendor stores/products/
  variants/media endpoints) plus `getCategoryAttributes`; shared helpers in
  `features/vendor/categoryUtils.ts` and `attributeForm.ts`.
- Honest states preserved: pending-moderation media cannot be linked,
  publication surfaces `PRODUCT_INCOMPLETE`/`LISTING_LIMIT_REACHED` errors,
  foreign resources 404, and no checkout/payment/service UI was added.
- Validation: `npm run typecheck`, `npm run build`, and `eslint` on the changed
  files pass in `frontend/`. Pre-existing `react-hooks/set-state-in-effect`
  lint errors remain in earlier public pages (`auth.tsx`, catalogue/discovery
  features) — untouched by this change.
- **Next starting task:** Wave F public discovery gaps (filters/facets, product
  detail completion) or Wave K admin taxonomy UI (TP-0501 admin screens).

## 2026-12-18 — Media upload backend (task T10)

- Added the `media` module (`backend/src/modules/media/`): Cloudinary media
  upload per DEC-0016 with **zero new dependencies** — signed uploads via
  `node:crypto` SHA-1 (`SHA1(sorted params + api_secret)`), Admin-API asset
  verification, and best-effort destroy. Credentials are env-only
  (`CLOUDINARY_*`); clients receive signed params, never the secret.
- Endpoints: `POST /media/upload-url` (auth, per-user 30/min, requires
  `rights_confirmed:true` — SRS FR-MEDIA-005; images only jpeg/png/webp/gif,
  `bytes` ≤ `MEDIA_MAX_UPLOAD_BYTES` default 10 MiB), `POST /media/confirm`
  (verifies provider asset → `media_assets` row `pending`, or `approved` with
  `MEDIA_AUTO_APPROVE`), `GET /media/mine`, `GET /media/:id` (public,
  approved-only metadata), `DELETE /media/:id` (owner soft-delete →
  `status='removed'` + provider destroy), `GET /admin/media` and
  `PATCH /admin/media/:id` (approve/reject; reject requires `reason`).
- Provider abstraction (`media.provider.ts`): `MediaProvider` interface +
  `CloudinaryProvider` + `MockMediaProvider`. Auto-selection: credentials
  present → Cloudinary; absent → labelled **non-production mock** (in-memory,
  fabricated metadata, `provider='mock'` rows, `.invalid` URLs, no binaries,
  no network). Mock is refused when `NODE_ENV=production` (config validation
  and module factory both enforce).
- Migration `0015_media_moderation`: new `media.moderate` permission (granted
  to `moderator`/`admin`/`super_admin`) and widened `media_assets.provider`
  CHECK to allow `'mock'`.
- Attach gate verified: `PUT /vendor/products/:id/media` already requires
  approved + vendor-owned media (`MEDIA_NOT_ELIGIBLE`); discovery/storefront
  queries filter `status='approved'`.
- Config: `MEDIA_PROVIDER` (auto|cloudinary|mock), `MEDIA_MAX_UPLOAD_BYTES`,
  `MEDIA_UPLOAD_TTL_SECONDS`, `MEDIA_AUTO_APPROVE` added to
  `config.ts`/`.env.example`.
- Docs: `docs/03-interfaces/media-content.md` §11 (implemented flow, provider
  adapters, recommended Cloudinary transforms `w_/q_auto/f_auto`, deferred
  items), `docs/03-interfaces/api.md` §4.8 implementation note + rate-limit
  row, `docs/06-operations/configuration.md`,
  `docs/02-domain-design/permissions-model.md`, module README.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (73/73 incl. 4 new
  media tests exercising the mock path end-to-end: validation 400s, pending →
  admin approve → public + product attach, unapproved attach rejection,
  ownership isolation, soft delete), and root `npm run check:boundaries`.
- Deferred: video kinds, real Cloudinary verification (needs credentials),
  automated content moderation, media analytics events, orphan-ticket GC.

## 2026-12-18 — Events, analytics & notifications backend (task T9)

- Added `backend/src/platform/events.ts`: canonical event registry (18
  event names, `EVENT_REGISTRY`/`EVENT_NAMES`), property sanitization
  (PII/free-text keys stripped/rejected — no message contents, query text,
  or PII in properties per SRS §13.3), `insertEvent`, `resolveActorUserId`,
  `anonymousSessionIdFrom`, and `createEventEmitter` (fire-and-forget)
  for module emitters.
- Added the `analytics` module (`backend/src/modules/analytics/`):
  `POST /events/ingest` (202, rate-limited, optional auth; unknown event
  names → 400 `UNKNOWN_EVENT`, PII properties rejected/redacted, DB CHECK
  requires actor or anonymous session), vendor analytics endpoints
  (`GET /vendor/analytics/overview|products|stores`, scoped by ownership —
  `analytics.own_view`), admin aggregate-only endpoint
  (`GET /admin/analytics/platform`, permission `admin.analytics_view`,
  aggregates only — no raw rows), notification endpoints
  (`GET /notifications`, `POST /notifications/:id/read`,
  `POST /notifications/read-all`), and notification preferences
  (`GET|PUT /users/me/notification-preferences` on
  `user_profiles.notification_preferences`, honored when emitting).
- Emitters wired: discovery (product/store views, search, no-results),
  social (follow/like/save/comment/review), contact (`USER_CLICKED_WHATSAPP`,
  `VENDOR_CONFIRMED_SALE`), catalogue (create/publish/unpublish/availability),
  vendor (`USER_VIEWED_STORE`). Registered-but-unemitted events
  (`VENDOR_COMPLETED_TRAINING`, `VENDOR_PURCHASED_SUBSCRIPTION`,
  `AI_GENERATION_REQUESTED`, `AI_GENERATION_COMPLETED`,
  `MODERATION_ACTION_TAKEN`) are accepted by ingest for forward
  compatibility.
- Migrations: `0013_analytics_permissions` (new `admin.analytics_view`
  permission + admin/super_admin grants; seeds four retention
  `platform_config` keys) and `0014_notification_prefs`
  (`user_profiles.notification_preferences` jsonb with object CHECK).
- Retention job `backend/src/platform/jobs/retention.ts` (wired in
  `server.ts`): anonymizes `events` actor/session ids after
  `analytics.events_anonymize_days` (365), deletes raw event rows after
  `analytics.events_retention_days` (730), purges `contact_clicks` after
  `retention.contact_clicks_days` (730), and deletes read notifications
  after `retention.notifications_read_days` (180); all windows are
  `platform_config`-configurable (DEC-0018).
- Updated `docs/03-interfaces/events.md`,
  `docs/03-interfaces/api.md` (notifications + analytics sections),
  `docs/04-capabilities/analytics-intelligence.md`, and
  `docs/02-domain-design/permissions-model.md` (implementation note for the
  analytics permission keys).
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (69/69 incl. 8
  new analytics tests covering ingest validation/rate-limit, vendor tenant
  isolation, admin aggregates, notification roundtrip + preferences, and
  retention), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Social engagement + contact/WhatsApp backend (task T8)

- Added the `social` module (`backend/src/modules/social/`): store follows
  (`PUT|DELETE /stores/{id}/follow`, `GET /users/me/following`), product
  likes/saves (`POST|DELETE /likes`, `PUT|DELETE /saves`,
  `GET /users/me/saved`), product comments (`GET|POST
  /products/{id}/comments`, `PATCH|DELETE /comments/{id}` with
  `visible`-default moderation status), product/store reviews as separate
  tables (`GET|POST /products|stores/{id}/reviews`, author-only
  `PUT|DELETE .../reviews/{reviewId}`), and public engagement summaries
  (`GET /products|stores/{id}/engagement`).
- Rules enforced: public-visibility SQL gate (mirrors discovery), DB
  uniqueness via partial indexes (409 `REVIEW_EXISTS` for reviews),
  BR-0017 self-review block (403 `REVIEW_NOT_ALLOWED`), FR-SOC-007
  product/store review separation, FR-SOC-009 rating threshold
  (`social.min_reviews_for_rating`, platform_config default 3 — count
  always shown, average hidden below threshold), rate limits on all
  engagement writes. The `post` target type is schema-reserved but
  returns 400 `TARGET_UNSUPPORTED`.
- **No verified-purchase claims**: review payloads carry no
  `is_verified_purchase` flag — WhatsApp contact is not proof of purchase
  and no approved verification method exists (SRS reviews guidance).
- Added the `contact` module (`backend/src/modules/contact/`): store-level
  contact config (`PUT /vendor/contact`, strict E.164, audited),
  anonymous-capable `POST /contact/click` (records `contact_clicks`,
  optional `client_event_id` dedupe, returns a server-computed `wa.me`
  URL), vendor-recorded inquiries (`GET|POST /vendor/inquiries`,
  `PATCH /vendor/inquiries/{id}` with transitions
  `new → in_discussion → confirmed_sale|not_sold|unknown`, terminal sale
  states), and `GET /vendor/analytics/contact` aggregates for T9.
- **A WhatsApp click is analytics-only** — it never creates an inquiry,
  never implies a conversation, and is never evidence of a sale
  (DEC-0005). `confirmed_sale` is a vendor-attested label, not verified.
- Notifications (minimal): `store.followed`, `product.review_created`,
  `store.review_created`, `product.comment_created` → vendor owner,
  deduped per recipient+target+UTC day. No `notification_preferences`
  table exists yet — preference checks deferred (FR-SOC-011 partial).
- Updated `docs/03-interfaces/api.md` §4.5/§4.6 with implemented
  contracts and explicit not-implemented markers, and added
  implementation-status notes to `docs/04-capabilities/
  social-engagement-and-reviews.md` and `whatsapp-integration.md`.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (61/61 incl.
  8 new social/contact tests), and root `npm run check:boundaries` all
  pass.

## 2026-12-18 — Public discovery backend (task T7)

- Added the `discovery` module (`backend/src/modules/discovery/`): anonymous
  public product browse (`GET /products` with category subtree, store, price,
  currency, availability, text-search and sort filters), product detail by
  slug or UUID (`GET /products/{slug-or-id}`), rate-limited search
  (`GET /search?type=products|stores|all`), store catalogue
  (`GET /stores/{slug}/products` — the T5 vendor placeholder route was removed
  and is now owned here), and collection rails (`GET /collections/new`,
  `/collections/trending`).
- Visibility is enforced in SQL: only `published` products of `active` stores
  + `active` vendors in active physical-goods categories; everything else is
  404/empty. Public projections carry no private fields; detail renders
  attributes against inherited category definitions, approved media, variants,
  store summary (incl. public WhatsApp), freshness timestamps, and
  `share_url`/`sponsored:false`/`rating` placeholder structure for T8/Wave N.
- Search uses PostgreSQL FTS (`tsvector`/`ts_rank`, 'simple') + pg_trgm — the
  ODP-0010 proposal, documented as undecided. Query text is never logged or
  stored; `/search` is limited to 30 req/min/IP.
- Ranking is honestly minimal: recency + relevance; `trending` and
  `popular_placeholder` alias `newest` pending engagement signals (TODO-0051).
- Discovery metrics upsert `daily_discovery_metrics` (date + category +
  requests/no_result counters only — DEC-0011 privacy).
- Migration `0012_discovery_indexes`: pg_trgm extension, GIN tsvector/trigram
  indexes, partial public-browse indexes. Products already had unique slugs —
  no slug migration needed.
- Updated `docs/03-interfaces/api.md` §4.2/§4.3/§4.4,
  `docs/04-capabilities/discovery-feed-ranking.md`,
  `docs/04-capabilities/product-catalogue-and-storefronts.md`, and module
  READMEs.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (53/53 incl. 5 new
  discovery tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Physical-goods catalogue backend (task T6)

- Added the `catalogue` module (`backend/src/modules/catalogue/`): category
  attribute engine (`attributes.ts`, pure validator), taxonomy reads
  (`GET /categories`, `/categories/{slug}`, `/categories/{slug}/attributes`),
  admin taxonomy writes (`/admin/categories...`, new permission
  `admin.catalogue_manage`), vendor product CRUD under
  `/vendor/stores/{storeId}/products` and `/vendor/products/{id}` (create,
  list, get, patch, soft-delete, availability, publish/unpublish, history,
  variants, media links), and `POST /products/{id}/report`.
- Physical goods only (DEC-0003): categories must be active,
  `is_physical_goods`, and not `allows_services` (`400 CATEGORY_NOT_ALLOWED`);
  product attributes are validated against `category_attribute_definitions`
  (types, required, enums, bounds, list item types; ancestors inherited).
- Money stays integer minor units + ISO 4217 with `platform.default_currency`
  fallback; listing limits resolve from `catalogue.free_listing_limit` +
  `vendor_entitlements`/`entitlements.limits.max_products` (DEC-0006).
- Product state machine (vendor subset): `draft|rejected|archived →
  pending_review → published`; `published → archived`; edits on published
  products return to `pending_review`; all transitions audited. Media links
  require vendor-owned, `approved` `media_assets`; no stock quantities.
- Migrations `0010_catalogue_permissions` (permission + admin/super_admin
  grants) and `0011_seed_categories` (seed/demo taxonomy: 12 top-level
  physical-goods categories, ~36 subcategories, attribute definitions for
  phones/clothing/groceries/furniture/personal-care/agricultural).
- Public discovery/search/product-detail endpoints remain Wave T7; media
  upload remains Wave G/T10; moderator approval of `pending_review` is Wave K.
- Updated `docs/03-interfaces/api.md` §4.3 and
  `docs/04-capabilities/product-catalogue-and-storefronts.md` with
  implementation notes; decisions documented in the module README.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (48/48 incl. 12
  new catalogue tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Vendor onboarding & store management backend (task T5)

- Added the `vendor` module (`backend/src/modules/vendor/`): vendor onboarding
  application (`POST /vendor/onboarding`, one per user, `vendor.onboard`),
  onboarding status, `GET/PATCH /vendor/me` (`vendor.manage`), store CRUD
  (`POST/GET/PATCH/DELETE /vendor/stores`, `store.manage`), vendor dashboard
  (`analytics.own_view`), and anonymous public storefront reads
  (`GET /stores/:slug`, `GET /stores/:slug/products` placeholder envelope).
- Onboarding creates the vendor row + main-store `draft` in one transaction,
  grants the `vendor` role idempotently, stores self-declared application data
  in `vendors.application` (ODP-0005 still Open), and auto-activates only under
  dev env `VENDOR_AUTO_ACTIVATE=true` (default `pending`).
- Store rules: exactly one main store per vendor (`409 MAIN_STORE_EXISTS`),
  sub-stores behind `feature.substores` platform flag (seeded `false`,
  TODO-0005), auto/custom slug uniqueness, vendor-initiated status machine
  `draft→active/suspended/closed` with publish requiring vendor `active` +
  `store.publish`, safe soft-delete blocked by live children or published
  products. Public visibility requires `store.status='active'` AND
  `vendor.status='active'`; foreign stores resolve to 404.
- Migration `0009_vendor_permissions`: adds `vendor.onboard`/`vendor.manage`
  permissions + role grants, `vendors.application` jsonb column, and the
  `feature.substores` config seed.
- No product CRUD, checkout/orders/delivery, or admin approval endpoints added.
- Updated `docs/03-interfaces/api.md` §4.2 to the implemented contract and
  `docs/04-capabilities/vendor-onboarding-verification.md` with an
  implementation-status note; documented decisions in the module README.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (36/36 incl. 6 new
  vendor tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Identity & authorization backend (task T4)

- Added the `identity` module (`backend/src/modules/identity/`) with register,
  login (email **or** phone identifier), refresh-token rotation with family
  reuse detection, logout, forgot/reset password, `GET /auth/me`,
  `PATCH /users/me`, deactivate, delete-request, and `GET /users/:id/public`.
- Token design: HS256 JWT access tokens via `jose` (15 min TTL, `sub`/roles/
  permissions/`auth_epoch` claims) plus opaque 256-bit rotating refresh tokens
  stored as SHA-256 hashes in `refresh_sessions` (30-day TTL).
- Passwords hashed with Argon2id (`@node-rs/argon2`); policy min 10 chars with
  letter+digit; 5-failure/15-minute lockout; dummy-hash verification for unknown
  accounts; identical `INVALID_CREDENTIALS` errors.
- Added platform authorization (`backend/src/platform/authz/`): `requireAuth`,
  `requirePermission`, `hasPermission`/`resolveGrants` services; permission keys
  mirror the seeded catalog (DEC-0015); direct deny grants win.
- Added in-memory sliding-window rate limiter (`platform/http/rate-limit.ts`),
  20 req/min/IP on auth endpoints.
- New migrations `0007_identity_extras` (`password_reset_tokens`, hash-only
  single-use reset tokens; dev-only token logging outside production) and
  `0008_identity_token_epoch` (`users.auth_epoch` so password reset invalidates
  outstanding access tokens).
- Deps added: `@node-rs/argon2`, `jose`. No vendor/store/product or
  checkout/order/delivery logic added.
- Updated `docs/03-interfaces/api.md` §4.1 to the implemented contract;
  documented decisions/deviations in `backend/src/modules/identity/README.md`.
- Verified: `npm run typecheck`, `npm run lint`, `npm test` (30/30 including 12
  new identity tests), and root `npm run check:boundaries` all pass.

## 2026-12-18 — Pilot database schema migrations (task T3)

- Added six ordered SQL migration pairs under `backend/db/migrations/` covering the full
  pilot-relevant schema: `0001_core` (pgcrypto, `set_updated_at`/`audit_row_change` helpers),
  `0002_identity` (users, user_profiles, auth_credentials, refresh_sessions,
  permissions/roles/user_roles/user_permissions per DEC-0015, append-only audit_log),
  `0003_vendor_store` (vendors with separate `verification_status`/`certification_status`
  per DEC-0007, stores with one-main-store partial unique index and same-vendor
  parent-store trigger per DEC-0004), `0004_catalogue` (categories with EN/FR `names`
  jsonb and cycle prevention, category_attribute_definitions per DEC-0013, products,
  product_variants, product_media, media_assets per DEC-0016, deferred avatar/branding FKs),
  `0005_social_contact` (follows, likes, saves, comments, product/store reviews,
  contact_clicks, inquiries, reports, moderation_cases, notifications, support_tickets),
  and `0006_analytics_billing` (events per DEC-0011, daily_discovery_metrics,
  plans/entitlements/vendor_entitlements, seeded platform_config defaults).
- Conventions enforced in the database: `uuid` PKs with `gen_random_uuid()` defaults,
  `timestamptz` UTC, money as `bigint` minor units + `char(3)` ISO currency (DEC-0017),
  i18n jsonb `{en,fr}` labels (DEC-0020), soft-delete-aware partial unique indexes
  (DEC-0014), and CHECK-constrained status enums. No buyer/order/payment/checkout/
  delivery/service tables were created (DEC-0002/DEC-0003).
- Verified against the local dev PostgreSQL: all six migrations apply, `db:migrate:down`
  reverses each cleanly, constraint triggers behave correctly (one main store per vendor,
  same-vendor parent stores, no self-parenting, category cycle prevention, non-negative
  money, uppercase currency, append-only audit_log), and `db:migrate:status` reports all
  applied. Added `backend/test/migrations.integration.test.mjs` asserting table presence,
  seeded config, roles, and audit append-only behavior (skips when DB unreachable).
- Updated the `database-schema.md` implementation note to reference the real migration
  files and document where the physical schema intentionally differs from the older
  target-design sections.

## 2026-12-18 — Frontend design system and application shell (task T2)

- Added `react-router-dom` v7 and routed the app: `/`, `/explore`, `/category/:slug`, `/product/:id`,
  `/store/:slug`, `/search`, `/saved`, `/account`, `/vendor/*`, `/auth/sign-in`, `/auth/sign-up`, and a 404 page.
- Established the design-token layer in `frontend/src/index.css` (warm-paper/green/amber palette, 12–20px radii,
  soft shadows) with light + dark themes persisted via `localStorage` and `prefers-color-scheme`, applied pre-paint.
- Built the shared component library in `frontend/src/components/` (documented in `frontend/src/components/README.md`):
  Button/IconButton, form controls with label/hint/error, Card/ProductCard/StoreCard, Badge/Chip, Avatar,
  RatingStars, Modal/Drawer (focus trap + ESC), Toast system, Skeleton/EmptyState/Spinner, Tabs, Pagination,
  SearchInput, Dropdown, SectionHeader, offline/connectivity indicators, and a hand-drawn inline SVG icon set —
  no icon or UI framework dependency.
- Added the responsive app shell in `frontend/src/app/`: desktop sidebar + mobile top bar, drawer menu,
  and bottom tab navigation; added `api.ts` (`API_BASE = '/api/v1'`) for future API orchestration.
- All non-home routes render designed "coming in next milestone" states — no fake product or vendor data.
  No checkout, cart, orders, payments, delivery, or service UI was added (out of approved scope).
- Rewrote `frontend/README.md` with real project documentation; removed the Vite template README and the
  obsolete `app.css` scaffold stylesheet.
- Validation: `npm run typecheck`, `npm run lint`, and `npm run build` all pass in `frontend/`.

## 2026-12-18 — Establish and validate the initial modular workspace

- Added npm workspaces for the TypeScript/Express API and React/Vite frontend.
- Added a versioned API composition layer, liveness/readiness MVC, PostgreSQL connection pool, local-only PostgreSQL
  Compose service, and a module-boundary check.
- Replaced the generic Vite starter page with a neutral development shell and static-asset PWA setup. Product
  workflows, offline catalogue data, production hosting, and application schema are not implemented.
- Recorded the user-approved stack and Catalogue-first scope in the decision log and updated current-workspace
  documentation.
- Automated checks passed: 4/4 tests, lint, typecheck, frontend/backend builds, module-boundary check, and Docker
  Compose configuration validation. The production dependency audit found no vulnerabilities; the full dependency
  tree has four moderate build-tool advisories through Workbox `glob`/`minimatch`.
- `npm ci` could not remove a locked Windows native module, so clean-install verification remains open. The live
  PostgreSQL connection, designated tester acceptance, and complete SRS traceability remain unverified.

## 2026-12-18 — Add API engineering foundation (task T1)

- Added a validated configuration module (`backend/src/platform/config/config.ts`): required `DATABASE_URL`,
  optional `PORT` (default 4001), `NODE_ENV`, and documented optional `JWT_SECRET`, token TTL, and Cloudinary
  placeholders. `server.ts` fails fast with a structured `config_invalid` event on invalid values;
  `backend/.env.example` documents all variables.
- Added request/correlation ID middleware: safe inbound `X-Request-Id` values are preserved, unsafe or missing
  values get a generated UUID, the ID is echoed on responses, included in the `NOT_FOUND`/`INTERNAL_ERROR`
  envelopes as `error.requestId`, and attached to the `unhandled_http_error` log.
- Added structured per-request logging (`event: "http_request"`) with method, route template or `unmatched`
  (never raw paths with identifiers), status, duration, and request ID.
- Added a SQL migration runner (`src/platform/database/migrations/migrate.ts`) with `schema_migrations`
  tracking, per-migration transactions, and `up`/`down`/`status` commands via `npm run db:migrate`,
  `db:migrate:status`, and `db:migrate:down`. Migration files live in `backend/db/migrations/` (currently empty;
  no business schema exists yet).
- Verification: `npm run typecheck`, `npm run lint`, and `npm test` (17/17, including apply→status→idempotent
  re-run against the live dev PostgreSQL) pass; `npm run check:boundaries` passes; manual smoke test confirmed
  the `X-Request-Id` header and error envelope against the running API.
