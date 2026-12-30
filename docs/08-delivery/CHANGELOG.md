# Delivery Changelog and Session Handoff

This is an append-only work log for implementation and delivery-document changes. It helps a later agent resume without assuming that uncommitted work was merged. The canonical task list is [`implementation-todo.md`](implementation-todo.md); current setup instructions and required reading order are in [`README.md`](README.md).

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

## 2026-12-19 — Maestro UI parity pass: responsiveness + reference alignment

- **Icons:** `components/icons.tsx` rewritten to the exact Lucide path data
  used by the reference UI at strokeWidth 2; added sliders, settings,
  shield-check, sparkles, layout-grid, help, image, arrow-left,
  shopping-bag glyphs.
- **Shell:** status bar (live clock + indicators), keyed `.screen-content`
  route animation, nav dots, top bar/bottom nav hidden on `/product/*` and
  `/reels` per the reference; create sheet matches reference options with
  chevrons and opens via `simbiz:create` window event.
- **Pages:** Home rebuilt to reference HomeView (welcome+location pill,
  search bar, stories rail + add-story, hero reel overlay/counter,
  discovery, vendor banner); Explore gained reference heading/feature card/
  title+count; Updates rebuilt to segmented Status/Chats with status rail,
  store search rows, follow-more (notifications + posts feed kept as extra
  sections); ReelsViewer restructured to reference DOM (action rail,
  caption, next, arrow-left back, Follow, Shop this find); Product detail
  gained mockup accordion set, Contact vendor + Visit store actions, and a
  real same-category "Related finds" row; Profile shows real
  Following/Saved/Stores stats, settings button, reference menu, promo card;
  auth pages use the shared brand-lockup card.
- **Unification:** `catalogue/components.tsx` grids now render Maestro
  product cards and update-row store links; `Feedback.tsx` EmptyState and
  ProductGridSkeleton restyled; toast is the reference pill; scoped
  `.detail-page` overrides give comments/reviews/cards/fields the Maestro
  look without touching social logic.
- **CSS:** `maestro.css` gained status bar, screen-in animation, nav dots,
  home indicator, desktop frame/sheet behavior, detail-page edge bleed,
  micro-interactions, <360px refinements, and avatar-fill rules for
  story/status/update rings.
- **Validation:** frontend `tsc -b`, `eslint .`, `vite build` all clean.
  Vendor/admin surfaces intentionally keep the shared component styling —
  the reference mockup covers only the consumer app.

## 2026-12-19 — Maestro mobile-UI port + posts backend (frontend redesign wave)

- **Design system:** ported the `simbiz-maestro-mobile-ui` mockup aesthetic —
  dark palette (`#08090d` bg, `#f7f5fb` text, `#7900ff`/`#a51aff` accents),
  Geist + Geist Mono via `@fontsource-variable/geist`, and the full mockup
  stylesheet as `frontend/src/styles/maestro.css` (imported from `main.tsx`).
- **App shell:** `app/AppShell.tsx` — centered mobile frame (max 620px),
  status bar, brand topbar, bottom nav (Home/Explore/Updates/Profile) with a
  create button wired to the real vendor post composer; `/updates` and
  `/reels` routes added in `App.tsx`.
- **Shared components:** `features/discovery/maestro.tsx` — cards, stories
  rail, sheet modals, post feed card with like/save/comment/share, reel
  viewer, `PostComposer` (vendor post create with media upload), and
  `VendorPostsSection`.
- **Pages reskinned (API logic untouched):** Home (stories rail derived from
  recent posts, hero reel, category chips, product grid), Explore (mockup
  markup, filters intact), Product detail (accordions, contact vendor, visit
  store, related finds), Store (hero/profile-cover layout + posts feed),
  Account→Profile layout, Saved rows, and `UpdatesPage` (notifications +
  posts feed). `features/api.ts` wrappers unchanged; new typed wrappers added
  for posts/reels/comments/vendor-post CRUD.
- **Backend posts module (new):** `modules/posts/` — migration `0016`
  (`posts` + `post_media`, status lifecycle published/hidden/removed,
  soft-delete), public feed `GET /posts` (+`store_id`, `media=image|video`
  filters), `GET /posts/reels`, `GET /posts/:id`, comments CRUD with
  vendor-owner notification, and vendor CRUD under
  `/vendor/stores/:storeId/posts` (ownership → 404, approved-media gate,
  20/min write limit). Mounted in `api/v1/router.ts`.
- **Social module:** `target_type='post'` enabled for like/save/unlike/unsave
  via `findPublicPost` gate; `USER_LIKED_POST`/`USER_SAVED_POST` registered in
  `platform/events.ts` with `posts→stores→vendors` tenant resolution.
- **Media module:** `kind='video'` enabled end-to-end (provider union, mock
  provider, Cloudinary resource/verify paths, controller content types
  `video/mp4|quicktime|webm`) for reels.
- **Tests:** new `test/posts.test.mjs` — 4 integration tests (public feed
  visibility/filters/reels, vendor CRUD auth/ownership/validation, comments +
  notification, post like engagement). Backend `npm test` 80/80, lint and
  typecheck clean; frontend `typecheck`/`lint`/`build` clean.
- **Scope notes:** the mockup's "stories" are rendered as a rail of stores
  with recent posts (no separate stories backend exists or was added); the
  mockup's chat/conversations surface is not implemented — no approved
  backend scope for it (AGENTS.md §3). Analytics README updated for the new
  emitters.
- **Next starting task:** remaining mockup gaps (full-screen reel polish,
  stories backend if approved) or resume `TASK_PLAN.md` wave sequencing.

## 2026-12-19 — Wave H review & discrepancy cleanup (TP-0801–0805)

- **Audit outcome:** TP-0801–0805 verified as-built against the exit gate —
  authenticated follows/likes/saves/comments/reviews with anonymous sign-in
  prompts, product/store reviews fully separated (FR-SOC-007), BR-0017
  self-review block, `social.min_reviews_for_rating` threshold, rate limits,
  report intake + audit, BR-0019 reciprocity flag, and trust badges that
  cannot conflate Verified Business with Certified Vendor (DEC-0007).
- **Lint debt cleared:** the 11 pre-existing frontend lint errors
  (`react-hooks/set-state-in-effect` in Home/Explore/Search/Saved/Product/
  Store pages, `react-refresh/only-export-components` in `app/auth.tsx`) are
  fixed. Data fetching now uses the tagged-state pattern already established
  in `CategoryPage` (results carry their query key; stale data is
  derived-away), URL→input sync uses adjust-state-during-render, and
  `useAuth`/auth types moved to `app/auth-context.ts` so `auth.tsx` exports
  components only. `npm run lint`, `typecheck`, and `build` are clean.
- **Docs corrected:** `social-engagement-and-reviews.md` no longer claims
  `notification_preferences` is missing (migration `0014` exists and
  `insertNotification` honors `in_app`/`disabled_types`); TODO-0067 gained a
  progress note reflecting the shipped trust-boundary display.
- **Still open (by design, not discrepancies):** viewer-state endpoint for
  like/follow toggles (session-local state, documented); review eligibility
  rules engine decisions OD-006/OD-018 (Product Owner/Legal gate, TODO-0065);
  vendor review-response policy and moderation queue (Wave K); badge
  issuance/evidence/expiry/appeal rules (OD-005, Wave N); comments/release
  gate REL-0002 for TODO-0064.
- **Verification:** backend `npm test` 76/76; frontend typecheck/lint/build
  pass; `check:boundaries` passes.

## 2026-12-19 — TP-0805 social anti-abuse completion

- Added authenticated social-content report intake for comments, product
  reviews, and store reviews: validation, self-report block, 10/min/IP limit,
  append-only audit records, and API/module/capability documentation.
- Added accessible report dialogs for non-owned comments and reviews.
- Added integration coverage for report authorization/validation/audit/limit
  behavior and the BR-0019 reciprocal-vendor-review flag-only event.
- **Boundary:** this delivers intake and signals only. Wave K still owns the
  moderation queue, assignment, enforcement actions, and appeals.

## 2026-12-19 — Social engagement UI (Wave H frontend, TP-0801/0802/0803)

- New `features/social/SocialSections.tsx`: `LikeButton`, `FollowButton`,
  `CommentsSection`, `ReviewsSection` (product + store, star input,
  `min_rating` filter, `rating_visible`-gated aggregate, own-item
  edit/delete, anonymous → sign-in prompt).
- `features/api.ts` + `types.ts`: typed wrappers/DTOs for follows,
  following list, likes, engagement summaries, comment/review CRUD.
- `ProductPage`: rating line, like button, reviews, comments.
  `StorePage`: working follow button (replaces disabled slot), store
  reviews, engagement fetch.
- Audit: social backend includes rate limits, self-review block (BR-0017),
  report intake/audit and BR-0019 reciprocity signals, moderation states, and
  vendor notifications; this is not a Wave K moderation queue.
  Remaining Wave H: TP-0804 trust-badge display components; TP-0802
  eligibility rules engine pending OD-006/OD-018; following feed
  release-gated (REL-0002). No verified-purchase UI shipped — reviews show
  author/rating/text only.
- **Verification:** frontend typecheck/build pass; eslint clean on new
  files (3 pre-existing set-state-in-effect errors remain in
  ProductPage/StorePage load effects — baseline debt); boundaries pass.
- Known limitation: API has no viewer-state endpoint for likes/follows, so
  toggle state is session-local; counts refresh from engagement endpoint.

## 2026-12-19 — PWA installability hardening (TP-0706, Wave G)

- Manifest: correct Simbiz branding, description, theme color; PNG 192/512
  `any` + `maskable` icons generated from `app-icon.svg` artwork via new
  `frontend/scripts/generate-pwa-icons.mjs`.
- responsive-pwa.md §1.3 documents as-built PWA state + browser matrix.
- Wave G audit: media pipeline (TP-0701–0703) already shipped; video gated;
  responsive/offline verified; TODO-0055–0061 progress notes updated.
- **Verification:** frontend build emits complete manifest + precache.

## 2026-12-19 — Attribute-driven faceting (TP-0603, Wave F)

- Backend: `attr[<key>]=<value>` repeatable filters on `GET /products` and
  `GET /stores/:slug/products` — filterable-definition keys only, effective
  category schema when scoped, value validation (enum/boolean/numeric
  bounds), caps on keys/values/length. `GET /categories/:slug` now exposes
  effective `filterable_attributes`.
- Frontend: category page attribute filter controls (enum select, boolean
  select, scalar input) + full URL-synced filter state; pre-existing
  set-state-in-effect lint violations in `CategoryPage.tsx` fixed.
- **Verification:** backend build, `node --test` 74/74; frontend
  typecheck/eslint/build pass.
- Deviations/deferred: global (uncategorized) browse validates filter keys
  only, not values — same key may be defined differently across categories;
  multi-value OR per key supported, no range operators on numeric attrs;
  location filtering remains gated (TODO-0053/OD-008).

## 2026-12-19 — Admin taxonomy UI & physical-goods policy messaging (TP-0501/TP-0507)

- Backend: added `GET /admin/categories` (all categories incl. inactive,
  flat) and `GET /admin/categories/:id` (category + attribute definitions)
  under `admin.catalogue_manage`; repository gained `listAllCategories()`.
  The public taxonomy endpoints intentionally stay active+eligible-only.
- Frontend: `/admin/categories` admin screen — permission-gated taxonomy
  tree, category create/edit (names en/fr, slug, parent, sort order,
  is_active/is_physical_goods/allows_services), and attribute-definition
  CRUD per category. Cycle-safe parent selection (self + descendants
  excluded).
- TP-0507: product editor surfaces the physical-goods-only policy next to
  the category picker and maps `CATEGORY_NOT_ALLOWED` to vendor-friendly
  copy. Detection heuristics and moderator removal stay with Wave K.
- **Verification:** backend build + `catalogue.test.mjs` 12/12 (dev DB);
  frontend typecheck/lint/build pass.
- Deviations/deferred: TP-0501's "prohibited-category policy controls
  beyond `allows_services`" remain open; the admin screen is a focused
  seed until the Wave K portal shell (TP-1101).

## 2026-12-18 — Media upload backend (task T10)

- Implemented `backend/src/modules/media/` (DEC-0016, Cloudinary): signed
  upload tickets (`POST /media/upload-url`, auth + per-user rate limit +
  mandatory `rights_confirmed`), provider-verified registration
  (`POST /media/confirm` → `media_assets` `pending`), owner listing
  (`GET /media/mine`), public approved-only metadata (`GET /media/:id`),
  owner soft-delete (`DELETE /media/:id` → `removed` + best-effort provider
  destroy), and moderation (`GET /admin/media`, `PATCH /admin/media/:id`
  approve/reject, permission `media.moderate` via migration `0015`).
- Zero-dependency Cloudinary adapter: `node:crypto` SHA-1 signatures for
  upload params, Admin-API `resources/image/upload` verification, and
  `image/destroy`; SDK deliberately not added. `api_secret` never leaves the
  server.
- `MockMediaProvider` for credential-less dev/test: auto-selected when
  `CLOUDINARY_*` are absent (`MEDIA_PROVIDER` override supported), labeled
  `provider='mock'`, fabricated metadata, `.invalid` URLs, refused in
  production. Full flow is testable end-to-end without Cloudinary.
- Migration `0015_media_moderation`: `media.moderate` permission seeded for
  moderator/admin/super_admin; `media_assets.provider` CHECK widened for
  `'mock'`. Migration applied to the dev database.
- Verified attach gate: catalogue `PUT /vendor/products/:id/media` requires
  approved + vendor-owned assets; unapproved media cannot attach (400
  `MEDIA_NOT_ELIGIBLE`).
- Docs updated: media-content.md §11, api.md §4.8 + rate limits,
  configuration.md (MEDIA_* vars), permissions-model.md, module README,
  root CHANGELOG.
- **Verification:** typecheck, lint, `npm test` (73/73 — 4 new media tests on
  the mock path), `check:boundaries` all pass.
- Deviations/deferred: video deferred; real Cloudinary calls unverifiable
  without credentials (signature scheme is documented and unit-shaped, but
  end-to-end upload/verify/destroy against Cloudinary remains to be smoke-
  tested with real keys); `MEDIA_AUTO_APPROVE` bypasses moderation for dev;
  no media analytics events yet.

## 2026-12-18 — Events, analytics & notifications backend (task T9)

- Implemented the analytics module (`backend/src/modules/analytics/`)
  plus the platform event pipeline (`backend/src/platform/events.ts`).
  Contract details in `backend/src/modules/analytics/README.md` and
  `docs/03-interfaces/events.md`.
- Event pipeline: canonical `EVENT_REGISTRY` (18 names, versions 1) in
  `platform/events.ts`; `POST /api/v1/events/ingest` accepts registered
  events (202, rate-limited, optional auth) with DB CHECK requiring
  `actor_user_id` or `anonymous_session_id`; property sanitization strips
  PII/free-text keys (email, phone, message, query, tokens, …) per SRS
  §13.3 — search query text is never stored.
- Analytics reads: `GET /vendor/analytics/overview|products|stores`
  (`analytics.own_view`, ownership-scoped) and
  `GET /admin/analytics/platform` (new `admin.analytics_view` via
  migration `0013`, aggregate counts only — no raw event rows or per-user
  data exposed).
- Notifications: `GET /notifications`, `POST /notifications/:id/read`,
  `POST /notifications/read-all`, `GET|PUT /users/me/notification-preferences`
  backed by `user_profiles.notification_preferences` (migration `0014`,
  jsonb object CHECK); emitters in social now honor preferences.
- Emitters wired in discovery, social, contact, catalogue, and vendor
  controllers via `createEventEmitter` (fire-and-forget, never blocks the
  request). Five registry events remain `emitted:false` placeholders
  (training, subscription, AI generation, moderation).
- Retention (DEC-0018, `platform/jobs/retention.ts`, started in
  `server.ts`): events anonymize at 365d, raw events delete at 730d,
  contact_clicks at 730d, read notifications at 180d — all windows seeded
  in `platform_config` by migration `0013` and operator-tunable.
- Privacy boundaries kept: anonymous session IDs are separate from
  verified identity; vendors only ever see their own scope; admin sees
  aggregates only.
- Docs updated: `docs/03-interfaces/events.md` (implemented envelope +
  registry), `docs/03-interfaces/api.md` (§notifications, §vendor/admin
  analytics, store-analytics pointer), `docs/04-capabilities/
  analytics-intelligence.md` (implementation boundary),
  `docs/02-domain-design/permissions-model.md` (analytics keys note).
- **Verification:** `npm run typecheck`, `npm run lint`, `npm test`
  (69/69 — 8 new `analytics.test.mjs` tests: ingest validation + PII
  rejection + rate limit, vendor isolation, admin aggregates, notification
  roundtrip + preferences, retention job), and root
  `npm run check:boundaries` all pass.
- Deviations/deferred: AI/moderation/training/subscription events have no
  emitting module yet; no scheduled-job infrastructure beyond the in-process
  retention interval; `daily_discovery_metrics` remains the coarse public
  aggregate while vendor dashboards compute from `events` directly.

## 2026-12-18 — Social engagement + contact/WhatsApp backend (task T8)

- Implemented the `social` module (store follows, product likes/saves,
  comments with `visible`-default moderation, product/store reviews as
  separate tables with `REVIEW_EXISTS` dedupe, `REVIEW_NOT_ALLOWED`
  self-review block, `social.min_reviews_for_rating` threshold, engagement
  summaries) and the `contact` module (vendor contact config, anonymous
  `POST /contact/click` with `client_event_id` dedupe + server-computed
  `wa.me` URL, vendor inquiry lifecycle `new → in_discussion →
  confirmed_sale|not_sold|unknown`, `GET /vendor/analytics/contact`).
- WhatsApp clicks are analytics-only — never inquiries or sales
  (DEC-0005); `confirmed_sale` is vendor-attested, not verified; no
  verified-purchase flag exists on reviews.
- Minimal notifications emitted for follow/review/comment events,
  deduped per recipient+target+UTC day; preference checks deferred until
  T9 added `notification_preferences`.
- Docs updated: `docs/03-interfaces/api.md` §4.5/§4.6 and implementation
  notes in `social-engagement-and-reviews.md` + `whatsapp-integration.md`.
- Verification at the time: typecheck, lint, `npm test` 61/61, and
  `check:boundaries` all passed.

## 2026-12-18 — Public discovery backend (task T7)

- Implemented the discovery module (`backend/src/modules/discovery/`):
  `GET /products` browse (category subtree, store, price range, currency
  defaulting to `platform.default_currency`, availability, `q` FTS+trigram,
  sort `newest|price_asc|price_desc|popular_placeholder`, page/limit ≤50),
  `GET /products/{slug-or-id}` detail (attributes rendered against inherited
  category defs, variants, approved media, store summary with public
  WhatsApp, freshness, `share_url`, rating/sponsored placeholders),
  `GET /search` (products/stores/all; 30 req/min/IP; query text never
  persisted), `GET /stores/:slug/products` (vendor T5 placeholder removed —
  discovery owns the path, same visibility gate incl. `feature.substores`),
  and `GET /collections/{new,trending}` with honest placeholder ranking
  (TODO-0051) and reserved `sponsored:false` slots.
- Visibility invariant in SQL only: `published` + active physical category +
  active store + active vendor, all non-deleted; non-public → 404/empty.
- Search decision: PostgreSQL FTS + pg_trgm chosen as the ODP-0010 *proposal*
  implementation — ODP-0010 remains Open; documented in module README,
  api.md §4.4, and discovery-feed-ranking.md. No query text logging/storage.
- Metrics: fire-and-forget upsert into `daily_discovery_metrics`
  (metric_date + category_id + requests/no_result) on product list, store
  products, search, and collection requests; update-then-insert is race-safe
  vs. the COALESCE unique index.
- Migration `0012_discovery_indexes` (pg_trgm, GIN tsvector/trigram, partial
  browse indexes). No product-slug migration needed — `products.slug` was
  already unique (0004).
- Cross-module reads documented in `discovery.repository.ts`; no cross-module
  imports (boundary check passes).
- Tests: `backend/test/discovery.test.mjs` (5 tests — filters/sort/pagination,
  detail projection + 404 rules, suspended-store hiding, search types +
  rate limit, store products + collections + metrics). Suite: 53/53 pass.
- Docs updated: `docs/03-interfaces/api.md` (§4.2 note, §4.3 note, new §4.4
  implementation block), `docs/04-capabilities/discovery-feed-ranking.md`
  (implementation-status note), `docs/04-capabilities/
  product-catalogue-and-storefronts.md`, vendor/catalogue/discovery READMEs.
- Deviations/deferred: trending/popular are placeholders (TODO-0051); rating
  null until T8; ODP-0010 undecided; attribute-value filtering (TODO-0050),
  feeds, sponsored placements, location discovery remain out of scope.

## 2026-12-18 — Physical-goods catalogue backend (task T6)

- Implemented the catalogue module (`backend/src/modules/catalogue/`):
  attribute engine, public taxonomy reads, admin taxonomy seed endpoints,
  vendor product CRUD/variants/media/status/history, and product report
  intake. Full contract in `backend/src/modules/catalogue/README.md`.
- Permission keys: reused `catalogue.write` (vendor product writes) and
  `store.publish` (publish/unpublish); added `admin.catalogue_manage` via
  migration `0010_catalogue_permissions` for the admin taxonomy endpoints.
- State rules chosen (module README §State machine): vendor edges
  `draft|rejected|archived → pending_review → published`,
  `published → archived`, `pending_review → draft`; delete allowed only from
  `draft|rejected|archived`; any content edit on `published` returns it to
  `pending_review`; `pending_review → published` is pilot self-approval until
  the Wave K moderation queue lands.
- Listing limit: max of `platform_config['catalogue.free_listing_limit']`
  (seeded 25) and active entitlement `limits.max_products`; enforced on
  create (non-deleted count) and on publish (published count).
- Attribute validation: known keys only, required enforcement (skipped for
  variant payloads), type checks per `category_attribute_definitions.type`,
  `allowed_values` for enums, `validation` jsonb bounds (`min_length`,
  `max_length`, `min`, `max`, `item_type`, `min_items`, `max_items`);
  effective schema = category + ancestors, nearest wins.
- Media: `PUT /vendor/products/{id}/media` replaces links transactionally;
  assets must be vendor-owned (user or store) and `status='approved'`.
- Migration `0011_seed_categories`: seed/demo taxonomy only — 12 top-level
  physical-goods categories matching SRS §3.4, subcategories, and attribute
  definitions for phones, clothing, groceries, furniture, personal-care, and
  agricultural; admin-editable via the new endpoints.
- Cross-module reads documented in `catalogue.repository.ts` (vendors,
  stores, media_assets, platform_config, vendor_entitlements, entitlements,
  audit_log) — same monolith pattern as vendor/identity.
- Updated `docs/03-interfaces/api.md` §4.3 (implementation note; draft shapes
  marked superseded) and `docs/04-capabilities/product-catalogue-and-storefronts.md`
  (implementation-status note). No deviation to approved decisions; deferred
  items listed in the module README (discovery T7, upload T10, moderation
  Wave K, stock quantities out of scope).
- **Verification:** `npm run typecheck`, `npm run lint`, `npm test` (48/48 —
  12 new catalogue tests covering the attribute engine unit cases, taxonomy
  reads, admin CRUD + permission, product CRUD/ownership/validation/category
  policy/listing limit, publish state machine + completeness + audit history,
  variants, media ownership/approval, delete guards, and reporting), and root
  `npm run check:boundaries` all pass.

## 2026-12-18 — Vendor onboarding & store management backend (task T5)

- Implemented the vendor module (`backend/src/modules/vendor/`):
  `POST /api/v1/vendor/onboarding` (one application per user; creates vendor +
  main-store draft transactionally; grants `vendor` role; `pending` unless
  `VENDOR_AUTO_ACTIVATE=true`), `GET /vendor/onboarding/status`,
  `GET/PATCH /vendor/me`, `GET /vendor/dashboard`, store CRUD under
  `/vendor/stores`, and anonymous `GET /stores/{slug}` +
  `/stores/{slug}/products` (empty pagination envelope pending Wave E/F).
- Permission keys: reused seeded `store.manage`, `store.publish`,
  `analytics.own_view`; added `vendor.onboard` + `vendor.manage` via migration
  `0009_vendor_permissions` (also adds `vendors.application` jsonb and seeds
  `platform_config.feature.substores=false`).
- State rules chosen (see module README): store creation allowed while vendor
  is `pending`/`active` but only `draft`; publish to `active` requires vendor
  `active` + `store.publish`; vendor transitions `draft→{active,closed}`,
  `active→{suspended,closed}`, `suspended→{active,closed}`, `closed` terminal;
  soft-delete blocked by live sub-stores (`STORE_HAS_CHILDREN`) or published
  products (`STORE_HAS_PRODUCTS`). Public store URLs require active store +
  active vendor; sub-store URLs additionally require `feature.substores`.
- Open gates preserved: ODP-0005 (self-declared onboarding data only, admin
  review deferred to Wave K) and TODO-0005 (sub-stores disabled by default).
- Cross-module reads documented in `vendor.repository.ts` (categories,
  media_assets, products counts, platform_config, user_roles grant) — same
  monolith pattern as identity.
- Updated `docs/03-interfaces/api.md` §4.2 (implemented contract replaces the
  earlier draft shapes) and `docs/04-capabilities/vendor-onboarding-verification.md`
  (implementation-status note). No deviation to approved decisions; the
  `stores.visibility` concept from FR-STORE-006 has no column and is expressed
  via `status` — flagged as deferred in the module README.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm test` (36/36 —
  6 new vendor tests covering onboarding/status/update, 409 duplicate,
  main-store uniqueness, sub-store flag + same-vendor parent + cross-vendor
  rejection, slug uniqueness, PATCH ownership 404, public visibility
  draft/suspended/closed → 404, dashboard shape, delete rules), and root
  `npm run check:boundaries` all pass.

## 2026-12-18 — Identity & authorization backend (task T4)

- Implemented the identity module (`backend/src/modules/identity/`): register,
  login by email-or-phone identifier, rotating refresh tokens with reuse
  detection (family revocation), logout, forgot/reset password, `GET
  /api/v1/auth/me`, `PATCH /api/v1/users/me`, `POST /users/me/deactivate`,
  `POST /users/me/delete-request`, and `GET /users/:id/public`.
- Access tokens are HS256 JWTs (`jose`) with `sub`/roles/permissions/`auth_epoch`
  claims, 15-minute TTL; refresh tokens are opaque 256-bit values stored as
  SHA-256 hashes in `refresh_sessions`, 30-day TTL, rotated per use.
- Passwords use Argon2id (`@node-rs/argon2`, 19 MiB/t=2/p=1); 10-char
  letter+digit policy; 5-failure lockout; uniform `INVALID_CREDENTIALS`.
- Platform authz (`backend/src/platform/authz/`): `requireAuth` re-resolves
  status, epoch, roles, and effective permissions from the DB per request;
  `requirePermission` honours role grants plus direct allow/deny overrides
  (deny wins). Permission keys match the seeded catalog — no deviation, so
  `permissions-model.md` was not changed (note: that document's role names
  predate the seeded role keys and remain a known doc/spec gap).
- Rate limiting: in-memory sliding window, 20 req/min per IP per auth bucket.
- Migrations `0007_identity_extras` (password_reset_tokens) and
  `0008_identity_token_epoch` (users.auth_epoch; reset bumps it so outstanding
  access tokens die before TTL). Password reset delivery is dev-log only —
  no email/SMS provider approved; flagged as deferred.
- Documented deviations in `backend/src/modules/identity/README.md`: vendors
  existence check is a direct read-only SQL query pending a vendor-module
  interface; delete-request maps to `status='deleted'` soft-delete (schema has
  no `deletion_requested`); hard user deletion is impossible because
  `audit_log.actor_user_id ON DELETE SET NULL` conflicts with the append-only
  trigger — retention anonymization is deferred.
- Updated `docs/03-interfaces/api.md` §4.1 (implemented markers, real field
  names `display_name`/`locale`, `PATCH /users/me`, new lifecycle/public
  endpoints) and the auth rate-limit row (20/min).
- **Verification:** `npm run typecheck`, `npm run lint`, `npm test` (30/30 —
  12 new identity tests covering register/login/me/refresh/logout, duplicate
  email, weak passwords, uniform login errors, rotation, reuse-family revocation,
  bad tokens, requirePermission 403/200, PATCH /users/me, deactivate, forgot/
  reset flow incl. epoch invalidation and single-use tokens, public profile,
  delete-request), and `npm run check:boundaries` all pass. Test users are
  soft-deleted in cleanup because hard delete is blocked by design (above).

## 2026-12-18 — Pilot database schema migrations (task T3)

- Created `backend/db/migrations/0001_core` through `0006_analytics_billing` (up + down
  pairs) implementing the pilot-relevant physical schema: identity and auth
  (users, user_profiles, auth_credentials, refresh_sessions), permission-based
  authorization catalog (permissions, roles, role_permissions, user_roles,
  user_permissions — DEC-0015), append-only audit_log, vendors (separate
  verification_status and certification_status — DEC-0007), store hierarchy with
  one-main-store and same-vendor parent enforcement (DEC-0004), categories with
  EN/FR names and attribute definitions (DEC-0013, DEC-0020), products/variants/
  media (DEC-0016, DEC-0017 money rules), social/contact/review/moderation tables,
  analytics events and daily discovery metrics (DEC-0011), plans/entitlements, and
  seeded `platform_config` pilot defaults (free listing limit 25, default currency
  XAF — configurable per DEC-0006, not committed commercial terms).
- Schema conventions: uuid PKs (`gen_random_uuid()` default; UUIDv7 remains an
  application-side generation strategy), timestamptz UTC, bigint minor-unit money +
  char(3) currency, jsonb `{en,fr}` i18n labels, soft-delete-aware partial unique
  indexes, CHECK-constrained status enums matching state-machines.md value sets.
  Explicitly excluded: carts, orders, payments, checkout, delivery, and service
  listings (DEC-0002, DEC-0003).
- **Verification:** `npm run db:migrate` applied all six migrations to the dev
  database; `db:migrate:status` reports 6 applied / 0 pending; all six `.down.sql`
  reversals were exercised and migrations re-applied cleanly. A transactional probe
  verified one-main-store uniqueness, same-vendor parent enforcement, self-parent and
  category-cycle rejection, non-negative price, uppercase currency, EN/FR label
  requirements, and audit_log append-only triggers. `backend && npm run typecheck`,
  `npm run lint`, `npm test` (18/18, including new
  `test/migrations.integration.test.mjs`), and root `npm run check:boundaries` all
  pass. One `smoke_test` row remains in dev `audit_log` from the append-only probe
  (deletion is intentionally impossible).
- Updated `docs/02-domain-design/database-schema.md` implementation note to cite the
  actual migration files and record intentional deviations from the older
  target-design sections (typed review/inquiry FKs, media_assets + product_media,
  store-targeted follows, bigint money columns).

## 2026-12-18 — API engineering foundation (task T1)

- Added validated startup configuration (`src/platform/config/config.ts`): required `DATABASE_URL` (postgres URL
  validated), optional `PORT` defaulting to 4001, `NODE_ENV` restricted to development/test/production, and
  optional `JWT_SECRET`, `ACCESS_TOKEN_TTL`/`REFRESH_TOKEN_TTL` (seconds), and `CLOUDINARY_*` placeholders reserved
  for future work. `server.ts` exits non-zero with a `config_invalid` structured event on invalid values.
  `backend/.env.example` documents every variable; `docs/06-operations/configuration.md` updated.
- Added request/correlation ID middleware (`src/platform/http/request-id.ts`): safe inbound `X-Request-Id` values
  (≤128 chars, `[A-Za-z0-9._:-]` after an alphanumeric first char) are preserved, unsafe/missing values get a UUID,
  the ID is echoed on every response, added to `error.requestId` in the `NOT_FOUND` and `INTERNAL_ERROR` envelopes,
  and included in the `unhandled_http_error` log.
- Added structured request logging (`src/platform/http/request-logger.ts`): one `http_request` JSON line per
  request with method, route template (`baseUrl + route.path`) or `unmatched` for 404s, status, durationMs, and
  requestId. Raw paths with identifiers are never logged; no bodies or PII.
- Added the migration runner (`src/platform/database/migrations/migrate.ts`) and `backend/db/migrations/`
  (README + `.gitkeep`, currently no business migrations). Runner tracks applied files in an auto-created
  `schema_migrations` table, applies pending `NNNN_*.up.sql` files in lexical order inside per-migration
  transactions, supports `down` reversals via optional `.down.sql` files, and exposes `up`/`down`/`status`
  commands through `npm run db:migrate`, `db:migrate:down`, and `db:migrate:status`. `docs/06-operations/
  migrations.md` and `runbook.md` updated to match this checkout.
- **Verification:** `npm run typecheck`, `npm run lint`, and `npm test` all pass — 17/17 tests including new
  config validator cases, request-ID/logger coverage, and migration apply→status→idempotent re-run proven both
  with temporary probe migrations and against the live dev PostgreSQL (tests skip cleanly if it is unreachable).
  `npm run check:boundaries` passes. Manual smoke test against `dist/server.js` confirmed the `X-Request-Id`
  echo, generated IDs, and `error.requestId` on 404s. No business features, dependencies, or schema changes were
  introduced; health endpoints and `{status:'live'}`/`{status:'ready'}` shapes are unchanged.

## 2026-12-18 — Establish and validate the initial modular workspace

- Added the initial TypeScript/Express API and React/Vite PWA workspaces, health MVC, PostgreSQL readiness adapter,
  local-only PostgreSQL Compose service, and module-boundary check. Catalogue remains a documented boundary only;
  no product behavior or empty future-domain modules were added.
- Recorded user-approved workspace direction in DEC-0021–DEC-0023 and updated the root README, implementation plan,
  architecture, runbook, configuration guide, and source inventory. The source inventory now distinguishes the
  current scaffold from older delivery notes that describe a different branch snapshot.
- **Internal validation:** `npm test` passed 4/4; lint, typecheck, backend/frontend builds, module-boundary check, and
  Docker Compose configuration validation passed. Production dependency audit reported zero vulnerabilities; the
  full tree reported four moderate Workbox build-tool advisories through `glob`/`minimatch`.
- **Open verification:** `npm ci` could not unlink a locked Windows Rolldown native module; `npm install` restored
  dependencies, but clean-install verification remains open. No live PostgreSQL container was started. Designated
  tester acceptance and item-level SRS traceability remain pending.

## 2026-12-11 — Add baseline API response security headers (TODO-0019/TODO-0034 in progress)

- API responses now set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: no-referrer`; added response-header assertions. This does not claim full CSP/edge-security review. Verification remains deferred.

## 2026-12-11 — Improve sort control semantics (TODO-0062 in progress)

- Sort selection is now a labelled control group with native buttons and `aria-pressed` state instead of menu roles without arrow-key navigation. This is a narrow accessibility improvement, not a WCAG conformance claim; review and test evidence remain deferred.

## 2026-12-11 — Surface store-search loading, empty, and retry states (TODO-0048 in progress)

- Store search now displays localized loading and no-match states, and a retryable alert if the API fails instead of silently hiding failures. The public store detail modal now offers retry on load failure, and failed product deep links show a persistent, recoverable error state rather than only a transient toast. Search remains query-driven and public; no unapproved location signal was added. Frontend verification remains deferred.

## 2026-12-11 — Add cycle-safe category hierarchy metadata (TODO-0041/TODO-0048 in progress)

- Migration 0009 adds a category self-reference, self-parent constraint, active-child index, and recursive trigger preventing hierarchy cycles. Category detail now returns parent labels and active direct subcategories; no new taxonomy names were invented. Added PGlite coverage for subcategory output and cycle rejection. Admin taxonomy controls and full discovery browse remain open; verification is deferred.

## 2026-12-11 — Validate filter values against category attribute schemas (TODO-0050 in progress)

- Public product filters now reject attribute values outside declared scalar type, enum, and numeric/string bounds; frontend serialization applies matching checks before sending requests. Added backend unit/API coverage and frontend utility cases. API docs describe the stronger contract; verification remains deferred.

## 2026-12-11 — Enforce public store visibility from active published products (TODO-0048 in progress)

- Store search now counts only products that are published and belong to active categories; store detail returns not-found when no such product exists. Added database-backed coverage to ensure an emptied store is absent from both surfaces. Existing seeded stores are restored in the test cleanup. Verification remains deferred.

## 2026-12-11 — Tighten category-attribute schema validation (TODO-0025 in progress)

- Category attribute validation now rejects unknown keys and unsupported schema definitions, and enforces declared required fields, types, enums, numeric bounds, string lengths, array item types, and item counts. Added unit cases for strict keys, bounds, and invalid schema. This validator is used by demo seeding; no authenticated product-write endpoint exists yet. Verification is deferred.

## 2026-12-11 — Return stable client errors for malformed request bodies (TODO-0018/TODO-0111 in progress)

- API body-parser failures now return bounded `INVALID_JSON`, `REQUEST_TOO_LARGE`, or `UNSUPPORTED_MEDIA_TYPE` responses with request IDs, rather than being mislabeled as service outages. All implemented controller and health error bodies now echo the correlation ID as well. Error bodies omit parser internals; OpenAPI and security/error docs reflect the request ID and code contract. Frontend error mapping is bilingual. Added tests; all verification remains deferred.

## 2026-12-11 — Drain API and database resources on shutdown (TODO-0019 in progress)

- SIGTERM/SIGINT now trigger idempotent graceful shutdown: stop accepting connections, close idle connections, wait for HTTP completion, then close PostgreSQL; a bounded 10-second deadline prevents indefinite hangs. Database idle-client errors now use safe structured metadata instead of raw exception messages. Updated the runbook/observability boundary. Verification remains deferred.

## 2026-12-11 — Guard modular-monolith domain boundaries (TODO-0017 in progress)

- Added a backend architecture test that rejects direct imports between domain implementation folders and documented explicit gateway composition. The remaining domain modules/interfaces are not represented as implemented. Tests are added but not run, per the final-verification instruction.

## 2026-12-11 — Add bounded in-process request metrics (TODO-0019 in progress)

- Added count, duration-total, and server-error aggregates keyed by safe HTTP method, route template, and status; the server periodically emits/reset batches as structured JSON logs and flushes on shutdown. Metrics are not exposed through a public endpoint. Added utility tests for aggregation, reset, and label bounds. Verification remains deferred; tests/build are not run.
- Durable export to an approved monitoring stack, distributed traces, dashboards, and alerting remain open.

## 2026-12-11 — Aggregate no-result discovery signals (TODO-0050/TODO-0074 in progress)

- Product-list requests now asynchronously increment daily discovery and no-result counters grouped only by canonical category (`all`/`other` buckets for non-category requests/unknown values). Query text, user IDs, sessions, and IP addresses are never written. Metrics are best-effort and do not block the catalogue response.
- Added a versioned table with configurable archive/delete ages (defaults: archive after 2 years, purge after 7 total years) aligned to DEC-0018, plus PGlite-backed tests for archive/purge behavior. Environment values are validated and documented, with config tests for valid and invalid schedules. The backend now runs an independent startup-and-daily retention job, so cleanup is not dependent on new catalogue traffic; safe failure logs and scheduler tests were added. Graceful shutdown stops the scheduler and waits for any in-flight maintenance query before closing PostgreSQL. Verification is deferred until the finished product as directed; tests/migrations have not been run. Dashboards and the remaining analytics event families stay open.

## 2026-12-11 — Localize stable API errors without exposing backend details (TODO-0007 in progress)

- Catalogue API error codes now map to bilingual, user-safe messages; unknown server codes show a generic localized message instead of raw backend text. Added frontend coverage for known and unknown codes. Tests/build remain deferred until final verification.

## 2026-12-11 — Build schema-driven category filters (TODO-0050 in progress)

- Exposed only category fields explicitly marked `filterable` and supported by the API's exact-match semantics. Added server-side enforcement, category-schema-driven string/integer/boolean controls, input validation, and a versioned migration for pilot filter metadata. Array-valued ingredients are deliberately not offered as exact-match filters.
- Added frontend utility tests for category slugs, visible fields, and safe filter serialization, plus a seed-schema assertion. **Verification remains deferred until the end of the finished product as directed; tests/build are not run.** TODO-0050 remains open for privacy-safe no-result measurement and final verification.

## 2026-12-11 — Reduce sensitive data in API logs (TODO-0019 in progress)

- HTTP request logs now prefer Express route templates over raw request paths, avoiding dynamic resource identifiers in log labels. API error logs record an allow-listed error type and safe code only; exception messages, stack traces, and arbitrary error properties are not serialized.
- Added backend unit tests for safe error metadata. **Verification is deferred until the end of the finished product as directed; tests have not been run for this change.** TODO-0019 remains open for full health/observability, metrics/traces, actionable reporting, and end-of-project verification.

## 2026-12-11 — Expand the English/French interface foundation (TODO-0007 remains open)

- Extended locale resources through catalogue cards/details, store detail/search, pagination, availability, vendor preview copy, offline/error states, sorting, and share feedback. Number and date formatting now follow the selected language. Product/vendor-provided names and descriptions continue to display as authored; no automatic translation was added.
- This remains partial: raw API errors and some secondary surfaces still need localization and translation review. Added a test that checks literal and known dynamic labels against the French resource; tests/build are intentionally not run until final verification per the Product Owner. The language-policy decision gates remain open; TODO-0007 is not complete.

## 2026-12-11 — Implement shareable public product links (TODO-0048 in progress)

- Product and public-store details now use shareable `?product=<id>` / `?store=<slug>` URLs, so either can open from a shared link, survive reloads, and follow browser back/forward navigation. Added share actions using the native share sheet where available and clipboard fallback otherwise.
- Added frontend utility tests for URL parsing/building and share behavior. **Verification is deferred until the end of the finished product as directed; these tests have not been run for this change.** TODO-0048 remains open pending its full scope and end-of-project verification.
- No login, checkout, product payment, delivery, or seller claims were introduced. **Next coding task:** continue TODO-0048's remaining discovery/category/visibility surfaces; the full ten-TODO batch is not complete.

## 2026-12-11 — Begin bilingual frontend implementation (TODO-0007 remains open)

- Added an accessible English/French language selector, persisted locale preference, and `html[lang]` updates. Began translating the primary navigation, discovery hero, category labels, and catalogue filters; user-authored/sample catalogue text and several secondary states remain untranslated.
- Added frontend unit coverage for locale validation, persistence, unavailable storage, and strict missing-string detection. This is a partial implementation, not completion or acceptance of TODO-0007; translation ownership/review, user-generated text policy, fallback behavior, and full-surface coverage remain open.
- **Checks:** after the final text-label edits, `npm test`, `npm run build`, `git diff --check`, and a check of all 77 directly used/dynamic French message keys passed. **Acceptance:** pending frontend preview review; user acceptance has not been recorded.

## 2026-12-11 — Product Owner clarified success measures and launch languages

- Accepted the existing pilot success-measures proposal as a provisional planning baseline. TODO-0006 is checked; targets remain hypotheses, not guarantees or commitments.
- Confirmed English and French as launch languages. Added DEC-0020 and a product language policy. TODO-0007 remains open for translation ownership, user-generated text policy, fallback behavior, and implementation; automatic translation is not approved.
- Kept the existing 2026-12-12 dates in DEC-0017–0019 as the user requested. The sub-store release-placement question TODO-0005 remains intentionally unresolved.
- **Commit/PR state:** documentation changes remain uncommitted on the active branch; system testing is deferred to the user.

## 2026-12-11 — Reconcile merged TODO and decision records

- Fast-forwarded the active branch to `9add75f` (mainline PRs #8 and #9) and verified that both are merged. No branch switch was made.
- Moved approved ODP-0002, ODP-0007, and ODP-0008 out of the open-decision register; the authoritative decisions are DEC-0017–0019. Updated the open-decision summary to list unresolved decisions only. TODO-0008–0010 remain completed as recorded in the latest merged backlog; TODO-0005–0007 remain open.
- Reopened TODO-0048–0056 and TODO-0058–0063 because the checked boxes overstated the current implementation or acceptance evidence (including missing search/location approvals, ranking/telemetry, persistent following, contact routes, upload/video workflows, and team system testing).
- Corrected the root `CHANGELOG.md`: its claim that TODO-0047 delivered product reviews was unsupported and conflicted with the canonical TODO-0047 definition (reports and vendor change history). The root file now points to the canonical backlog and withdraws those unsupported completion claims.
- Updated delivery handoff status for merged PRs #7–#9. The latest decision records currently use approval dates of 2026-12-12, which are later than this handoff date (2026-12-11); dates were left untouched pending authoritative confirmation.
- **Validation:** after syncing mainline, `npm test` passed 36/36, `npm run build` passed, `npm audit --audit-level=high` reported 0 vulnerabilities, JavaScript syntax checks passed, and `git diff --check` passed. Docker/Compose execution is not available in this sandbox.
- **Commit/PR state:** documentation reconciliation is uncommitted on the active branch; no new PR created.
- **Next:** continue feature work from the merged code while keeping reopened TODOs open until their full behavior, approvals, and user system tests are complete.

## 2026-12-11 — Local PostgreSQL catalogue environment verified

- Started the project-only `simbiz-vitrigo-postgres` Docker container for database use; frontend and API continue to run through local npm commands on ports 5174 and 4001.
- Applied migrations `0001_initial_catalogue.sql` and `0002_pilot_core_domains.sql`, then seeded eight synthetic demo products across six categories. The seed remains development-only and demo identities cannot sign in.
- Verified the running `/api/health` response and PostgreSQL-backed `/api/products` response through the frontend proxy; eight products are returned.
- Image references in the new `image/` folder were reviewed for visual direction. They do not override written scope: checkout, orders, delivery, and payment flows remain excluded.
- `TODO-0131`–`TODO-0134` remain open for team acceptance; implementation evidence is recorded here, but no acceptance is claimed.
- **Next:** continue with the next unblocked, traceable implementation task and add its test evidence here before requesting acceptance.

## 2026-12-11 — Team acceptance workflow confirmed

- The product owner confirmed that acceptance testing may be performed by another designated team tester.
- Updated the delivery handoff and TODO verification rules to accept frontend, Swagger UI, and document-viewer evidence from that tester while retaining the requirement for task-specific tests and recorded results.
- Added [`acceptance-template.md`](acceptance-template.md) for consistent tester, surface, result, and evidence recording.

## 2026-12-11 — Source inventory refreshed for current worktree

- Updated the source inventory for the current `Wisdom` worktree, the new showcase image folder, migration `0003_category_attributes.sql`, local PostgreSQL verification, current ports, and designated team acceptance workflow.
- Verified required source files, acceptance template, migration, image folder, and whitespace checks.
- `TODO-0001` remains open pending designated team tester review of the inventory; no completion is claimed.
- **Next:** continue with the next unblocked engineering task after the inventory review path is available.

## 2026-12-11 — Workspace conventions documented

- Documented Node.js 22+, npm workspace ownership, `package-lock.json`/`npm ci` policy, local npm startup, and frontend/backend boundaries in the root README.
- Verified workspace scripts and `git diff --check`; `npm test` passed 18/18.
- `TODO-0012` remains open pending designated team tester review of the documented setup path.

## 2026-12-11 — API request correlation added

- Added safe `X-Request-Id` generation/preservation middleware to the API application and included the correlation ID in gateway error responses.
- Added route tests for generated IDs, caller-provided IDs, and not-found error correlation; documented the current `/api` implementation boundary in the API specification.
- Internal validation: `npm test` passed 15/15, `npm run build` passed, backend syntax checks passed, and `git diff --check` passed.
- `TODO-0018` remains open because versioning, authentication hooks, idempotency, and the remaining standard API behaviors are not complete; team acceptance is pending.

## 2026-12-11 — Runtime configuration centralized

- Added centralized environment parsing for Node environment, port, PostgreSQL URL/pool size, demo-seed flag, and Cloudinary credentials.
- Startup now rejects invalid ports and partial Cloudinary credential groups; secrets remain server-side and are not exposed to Vite.
- Added configuration tests for valid defaults, invalid ports, and incomplete provider credentials.
- Internal validation: `npm test` passed 18/18, `npm run build` passed, syntax checks passed, and `git diff --check` passed.
- `TODO-0013` remains open pending designated team tester review of local/deployment configuration behavior.

## 2026-12-11 — Deployment containers hardened

- Updated backend and frontend Dockerfiles to run as the non-root `node` user and expose container health checks.
- Corrected the deployment Compose frontend command to override the local npm port and serve on deployment port 5173; local npm development remains on 5174/4001.
- Internal validation: `docker compose config` passed, `npm test` passed 18/18, `npm run build` passed, and `git diff --check` passed. The full deployment stack was not started because local development uses npm plus the project-only database container.
- `TODO-0014` remains open pending deployment-environment acceptance by the designated team tester.

## 2026-12-11 — Implementation continues while acceptance is pending

- The product owner directed the implementation to continue without waiting for designated team acceptance results.
- Acceptance remains explicitly pending and will be recorded separately; pending acceptance does not block the next implementation task or its automated verification.

## 2026-12-11 — Continuous integration workflow added

- Added `.github/workflows/ci.yml` for Node.js 22 setup, clean `npm ci`, workspace/syntax checks, tests, frontend build, Compose configuration validation, and high-severity dependency audit.
- Internal validation: `npm test` passed 18/18, `npm run build` passed, local syntax/workflow file checks passed, and `git diff --check` passed.
- `TODO-0015` remains open for CI execution and deployment-team review; implementation continues without waiting for acceptance.

## 2026-12-11 — Ten-TODO implementation batches confirmed

- The product owner directed implementation to proceed in batches of ten TODO IDs at a time.
- Updated the handoff and backlog rules: automated evidence is recorded per batch, designated team acceptance remains separate and non-blocking, and blocked/partial TODOs cannot be falsely closed to fill a batch.
- **Next batch:** `TODO-0011` through `TODO-0020`, with decision-gated items retained as open where their required authority approval is absent.

## 2026-12-11 — Ten-TODO engineering batch advanced

- Added contribution/review/release controls in `CONTRIBUTING.md`, including migration review, security review, stable TODO references, and clean-install requirements.
- Documented modular-monolith domain boundaries and dependency rules in `architecture.md`.
- Added structured request-completion and API-error logs with correlation IDs; logs exclude query strings and personal payloads.
- Added the root `npm run audit` command and aligned CI/contribution checks with high-severity dependency auditing.
- Internal validation: `npm test` passed 18/18, `npm run build` passed, `npm run audit` found 0 vulnerabilities, syntax checks passed, and `git diff --check` passed.
- Batch status: `TODO-0011` and decision-gated items remain open; `TODO-0012`–`TODO-0015`, `TODO-0017`–`TODO-0020` have implementation evidence but acceptance or remaining scope is pending. No TODO was falsely closed.

## 2026-12-11 — Liveness and readiness separated

- Added `GET /api/live` for process liveness while retaining `GET /api/health` as database readiness.
- Added the liveness operation to OpenAPI and covered it with an API test; this keeps deployment checks from confusing a running process with a ready catalogue.
- Internal validation: `npm test` passed 19/19, `npm run build` passed, OpenAPI JSON parsing passed, and `git diff --check` passed.
- `TODO-0019` remains open for metrics, traces, alert ownership, and the full observability policy.

## 2026-12-11 — Migration policy documented

- Added [`docs/06-operations/migrations.md`](../06-operations/migrations.md) covering local PostgreSQL use, migration order, transactional failure behavior, repeatability, forward-fix policy, and recovery boundaries.
- Updated the documentation index to point to the canonical migration document.
- Verified the migration/seed tests still pass and the new documentation target exists; production backup/restore acceptance remains open.

## 2026-12-11 — Migration recovery guidance expanded

- Documented the current PostgreSQL migration order, transactional failure behavior, repeat-run semantics, forward-fix policy, local container boundary, and production recovery limitations in `docs/06-operations/migrations.md`.
- Promoted the migration document from Planned to the canonical documentation index.
- Internal validation: `npm test` passed 19/19, migration documentation targets were verified, and `git diff --check` passed.
- Production backup/restore and release rollback decisions remain open; implementation continues without waiting for acceptance.

## 2026-12-11 — Core data invariants strengthened

- Added migration `0004_core_data_invariants.sql` with non-empty category/store/product identifiers and uppercase currency constraints for products and variants.
- Added a migration test proving invalid empty category slugs are rejected; migration repeatability remains covered.
- Updated the migration and physical-schema documentation.

## 2026-12-11 — Core data invariants verified

- Applied migration `0004_core_data_invariants.sql` with non-empty identifier and uppercase currency constraints for catalogue records and variants.
- Internal validation: `npm test` passed 19/19, `npm run build` passed, migration naming checks passed, and `git diff --check` passed.
- This is implementation evidence for the data-integrity work; API write validation and team acceptance remain pending.

## 2026-12-11 — Validation and error contract documented

- Added [`validation-and-errors.md`](../05-security-quality/validation-and-errors.md) with implemented query rules, stable error envelopes, request-correlation behavior, database constraints, ownership, and planned-domain boundaries.
- Updated the documentation index to make the canonical validation/error document discoverable.
- Verified the document target and Markdown whitespace; no unimplemented authentication or write behavior is advertised as available.

## 2026-12-11 — Category attributes validated during seed

- Added reusable backend attribute validation for required fields, primitive types, allowed values, and numeric minimums.
- Demo seeding now rejects invalid category attributes before writing products; focused tests cover valid, invalid, and non-object inputs.

## 2026-12-11 — Category attribute validation enforced

- Added reusable catalogue attribute validation for required fields, types, allowed values, and numeric minimums.
- Demo seeding now validates every synthetic product against its category schema before database writes.
- Internal validation: `npm test` passed 22/22, `npm run build` passed, backend syntax checks passed, and `git diff --check` passed.
- Product create/edit APIs remain future work; this validation is ready to be reused when those routes are implemented.

## 2026-12-11 — Public storefront endpoint added

- Added read-only `GET /api/stores/{slug}` through the MVC catalogue layers; it returns public store metadata and published products.
- Added stable `STORE_NOT_FOUND` behavior, tests for known/unknown stores, and an implemented OpenAPI/Swagger contract.
- Internal validation: `npm test` passed 24/24, OpenAPI JSON parsing passed, backend syntax checks passed, and `git diff --check` passed.
- No checkout, cart, payment, order, delivery, or vendor-write behavior was added.

## 2026-12-11 — Storefront integrated into product details

- Product details now open a read-only storefront modal backed by `GET /api/stores/{slug}` and display the store's published products.
- Added store slugs to catalogue product responses and preserved the direct-transaction disclaimer in the storefront UI.
- Internal validation: `npm test` passed 24/24, `npm run build` passed, backend syntax checks passed, and `git diff --check` passed.

## 2026-12-11 — Store hierarchy integrity enforced

- Added migration `0005_store_hierarchy_integrity.sql` with a database trigger preventing a sub-store from referencing a parent owned by another vendor.
- Added a database-compatible rejection test for cross-vendor parent/store relationships and updated migration documentation.
- Internal validation: `npm test` passed 24/24 and `git diff --check` passed.

## 2026-12-11 — Category attribute foundation added

- Added migration `0003_category_attributes.sql` with JSONB attribute schemas on categories and JSONB attributes on products, both constrained to JSON objects.
- Seeded illustrative category definitions and attributes for the eight synthetic products; repeatable seeding and migration reruns pass.
- Internal validation: `npm test` passed 16/16, `npm run build` passed, live `/api/health` passed, live product search returned the seeded headphones listing, and `git diff --check` passed.
- `TODO-0025` remains open: product-write validation, category-definition management, and acceptance evidence are not yet complete.
- **Next:** implement the next unblocked catalogue capability only after its task-specific tests are defined and passing.

## 2026-12-11 — Product details expose category attributes

- Added category-specific demo attributes to the public product response and accessible product-detail dialog. Array values are presented as readable comma-separated values.
- Updated OpenAPI to document the implemented `attributes` response field while stating that attribute-management and product-write APIs remain unimplemented.
- Internal validation: `npm test` passed 18/18, `npm run build` passed, and the running API was refreshed after migration/seed completion.
- `TODO-0025` remains open because write-time schema validation and tester acceptance are pending.

## 2026-12-11 — PostgreSQL follow-on after PR #4 merge

- GitHub now reports PR #4 merged into `main`; it contains the earlier discovery/PWA slice. Its TODO-0121–TODO-0130 acceptance checkboxes remain open because no user test results were received here.
- The user confirmed: seed the existing eight sample products, use public database-backed browsing before sign-in, use versioned SQL migrations, and Cloudinary remains the selected media provider.
- PostgreSQL/Docker/seed follow-on is committed as `ef39da2` and pushed to the active branch. A new draft PR is being opened from this same branch; no new branch is created.
- The live preview currently serves the migrated/seeded catalogue through an ephemeral PGlite instance; it is **not** a persistent Docker/Postgres deployment. Docker is absent in the sandbox, so the Compose stack remains unverified here.
- Opened draft [PR #5](https://github.com/Lonewolf-master/Simbiz_vitrigo/pull/5) from the same active branch. TODO-0131–TODO-0134 remain unchecked pending user acceptance.
- **Next:** provide the user browser steps for the eight sample listings and await browser acceptance; Docker Compose still needs a real local run.

## 2026-12-11 — PostgreSQL-backed demo catalogue follow-on in progress

- The user approved seeding the existing eight demo listings, public database-backed browsing before authentication, and versioned SQL migrations. Cloudinary was selected earlier and is recorded as DEC-0016. The unresolved production login method and pilot sub-store scope were not inferred.
- Added local Docker Compose services for frontend, Express API, and PostgreSQL 16; ignored local env files plus root/backend env examples; backend-only Cloudinary credential configuration; PostgreSQL pool/repository; a first-stage catalogue migration and repeatable migration runner; and a guarded, idempotent development seed for eight demo listings, six categories, and disabled demo identities/vendors/stores.
- The API now reads category/product/search/price/detail data from PostgreSQL. Seed image URLs remain third-party sample references and are not uploaded to Cloudinary. No sign-in or image-upload route was added.
- Corrected schema-document draft issues (UUID is the PostgreSQL type, no hard-coded USD default) and recorded Cloudinary provider choice in DEC-0016. Added TODO-0131–TODO-0134 with user-visible checks; none are marked complete.
- Internal checks: `npm test` passed 9/9, including PGlite migration repeatability, idempotent seed, and repository query integration; `npm run build` passed; backend/Vite syntax checks and `git diff --check` passed.
- **Limitation:** Docker is not installed in this sandbox, so `docker compose up` and real Docker/PostgreSQL service acceptance could not be run here. The live UI preview is served against a temporary in-memory PGlite database after applying the same migration and seed; it is not persistent Docker data. No real Cloudinary credentials were provided or needed; image upload remains future work.
- **Next:** update the current draft PR with this scope, push the branch, then ask the user to start the local Compose stack and verify the catalogue through the browser. Keep every implementation TODO unchecked until required acceptance evidence is obtained.

## 2026-12-11 — Draft PR opened on the active branch

- At the user's request, committed the implementation/docs changes as `9e8e82f` (`Add discovery filters and installable offline frontend`) and pushed to `arena/2ac0221c-simbiz-vitrigo`.
- Opened draft [PR #4](https://github.com/Lonewolf-master/Simbiz_vitrigo/pull/4) against `main`; no merge was performed. PR text explicitly says frontend acceptance is pending and warns not to merge before all ten tests pass.
- No TODO-0121–0130 is checked complete yet. User browser-preview acceptance is still outstanding; TODO-0005–0010 remain open.
- Internal validation recorded in the PR: API tests 8/8, frontend build, syntax checks, and `git diff --check` passed.
- **Next:** user runs the ten frontend tests in the live preview; fix issues, then update TODO status and PR readiness only after their confirmation.

## 2026-12-11 — Ten-task frontend batch implemented; acceptance pending

- The user chose a separate, requirement-traceable frontend batch TODO-0121–TODO-0130 and asked to keep TODO-0005–0010 open. The candidate batch was checked against the current discovery prototype; no parent production TODO was closed.
- Implemented catalogue search clear/loading behavior, API-derived categories, inclusive price filtering (frontend and API validation), accessible sorting, full-filter empty-state reset, keyboard-managed product detail dialog, demo-only Saved/Like disclosures and state indicators, responsive PWA manifest/icons/service worker, and explicit offline-shell/connectivity behavior.
- Added backend price-range tests. Internal checks: `npm test` passed 8/8; `npm run build` passed; `node --check` for backend and service worker passed; `git diff --check` passed.
- **User acceptance is pending:** no TODO-0121–0130 is marked complete. All ten remain open until the user runs the listed frontend tests in the live preview and reports results. No PR has been created; all current changes remain uncommitted.
- The source inventory document-viewer review is still awaiting user feedback; TODO-0005–0010 remain untouched/open as instructed.
- **Next:** run the frontend preview and give the user one exact browser test per TODO-0121–0130; fix any failures, then update statuses/changelog and open the PR only after all ten tests pass.

## 2026-12-11 — Ten-TODO PR batch requested

- The user changed the target from five TODOs per PR to ten TODOs per PR; the handoff README and backlog conventions now reflect ten completed tasks per PR.
- The candidate first ten are not all unblocked: TODO-0001 is drafted and awaiting document-viewer review; TODO-0002–0004 are open; TODO-0005 is explicitly held; TODO-0006–0010 require owner/legal/operations decisions. No decision was inferred and no task was marked complete.
- The user asked to test the finished items by running the system; application tests remain frontend-preview only, with the previously approved document-viewer review for docs-only tasks. Do not create a PR until ten tasks are complete and individually verified.
- **Next:** present the source inventory for review; then reconcile/re-scope the batch without overriding held decisions.

## 2026-12-11 — Frontend-only user acceptance verification

- The user clarified that acceptance verification should be performed only through the frontend.
- Updated the handoff README and TODO conventions: provide browser-preview test steps per TODO; do not ask the user for terminal, curl, direct API, database, or API-client checks. Agent-run automated checks remain supporting QA, not a substitute for frontend acceptance.
- For a TODO with no frontend-visible behavior, keep it open and ask before using a non-frontend review path; do not invent a UI success.
- No TODO was completed in this update. Internal delivery-document link and formatting checks passed; no application behavior changed.
- **Next:** when the five-task batch is re-scoped, define one frontend test per user-visible TODO before implementation.

## 2026-12-11 — First batch scope held

- The user chose to keep the sub-store pilot release question unresolved; no option was adopted and `TODO-0005` remains open.
- The proposed first batch (`TODO-0001`–`TODO-0005`) is not ready for a PR. Unblocked tasks may proceed, but do not claim all five complete or open a PR until the batch is explicitly re-scoped/approved.
- No implementation TODO was completed in this update. `npm test`, `npm run build`, Markdown link checks, and `git diff --check` passed for the workflow-document update above.
- **Next starting task:** `TODO-0001` — write down the current source inventory and authority classification; do not infer the pilot scope decision.

## 2026-12-11 — Five-TODO PR and verification workflow

- Recorded the user's workflow: plan five cohesive TODO IDs per PR; define and run task-specific tests; give the user exact test steps for every TODO; only mark tasks complete and add completion entries to this changelog after the required checks pass.
- Updated the handoff README and TODO conventions. A blocked decision/test must not be hidden by padding a PR or marking a partial task complete.
- No implementation TODO was completed or marked done by this process update.
- **Current next batch:** TODO-0001–TODO-0005, with TODO-0005 blocked on the Product Owner's pilot sub-store scope decision (the SRS/product decision and roadmap differ on timing).
- **Verification:** `npm test` passed (6/6); `npm run build` passed; handoff/index/TODO Markdown links resolved; `git diff --check` passed. No application behavior changed in this entry.
- **Next starting task:** record source inventory for TODO-0001; get Product Owner direction before claiming TODO-0005 complete.

## 2026-12-11 — Delivery handoff created

- Added `docs/08-delivery/README.md` with agent reading order, repo commands, current implementation snapshot, backlog status, scope guardrails, and handoff procedure.
- Added this changelog so work, validation, commit/PR state, unresolved decisions, and the next task have one chronological record.
- Added both files to the documentation index.
- No application code was changed in this entry.
- **Commit/PR state:** handoff README, this changelog, and related index edits are uncommitted; the API follow-up edits also remain uncommitted and are not part of merged PR #3.
- **Validation run:** `npm test` passed 6/6; `npm run build` passed; handoff/index/TODO links resolve; the TODO list contains 120 sequential task IDs; `git diff --check` passed.
- **Next starting task:** `TODO-0001` — write down the current source inventory and authority classification. Continue with `TODO-0002` and `TODO-0003`; keep pilot scope open until the identified conflicts are reconciled.

## 2026-12-11 — Full-system implementation backlog and README cross-check

- Added [`implementation-todo.md`](implementation-todo.md) with 120 stable TODOs covering source reconciliation, engineering/data foundations, MVP capabilities, pilot readiness, later capabilities, and ongoing operations.
- Cross-checked both repository README files. The docs index had 12 destinations with no corresponding file/directory: six security/quality documents, five operations documents, and the ADR directory.
- Added TODO-0108–TODO-0119 for those destinations, TODO-0120 to maintain the root project README, and TODO-0011 as the index-wide reconciliation gate.
- Updated `docs/README.md` so absent targets are visibly marked Planned rather than linked as existing files.
- **Validation:** verified the 120 task identifiers are sequential, local Markdown links resolve, and there is no trailing whitespace.
- **Commit/PR state:** documentation edits are uncommitted in the current workspace at this handoff.
- **Next starting task:** `TODO-0001`; documentation target creation is not complete until its evidence is present and index links are checked.

## 2026-12-11 — Discovery API follow-up (uncommitted)

- Separated Express route/application setup into `backend/src/app.js` and kept `backend/src/server.js` as the process entry point.
- Added API-side search/category filters, pagination and query validation; updated the React client to fetch search/category results through the Vite `/api` proxy.
- Added six Node test-runner API tests in `backend/test/api.test.js` and `npm test` scripts.
- Updated root README developer commands.
- **Validation run:** `npm test` passed 6/6; `npm run build` passed; `node --check backend/src/server.js` passed; search via Vite proxy returned the expected result.
- **Commit/PR state:** these follow-up code changes are uncommitted and are not part of merged PR #3. Re-run `git status` and tests before continuing.
- **Next:** do not treat the starter API as production search or mark TODO-0018/0048/0049 complete; persistent storage, auth, domain scope, and acceptance coverage remain outstanding.

## 2026-12-11 — Initial full-stack discovery prototype (merged)

- Added separate `frontend/` (Vite + React) and `backend/` (Node.js + Express) workspaces, a development proxy, an in-memory sample catalogue, responsive discovery UI, and root setup instructions.
- Implemented a sample product browse/detail experience with local-only like/save state. No real account, persistence, vendor contact integration, or buyer transaction flow was connected.
- **Validation at the time:** frontend production build succeeded; API health and sample catalogue were checked.
- **Commit:** `474c049` — `Build initial full-stack product discovery slice`.
- **PR:** [#3](https://github.com/Lonewolf-master/Simbiz_vitrigo/pull/3), merged to `main`.
- **Important:** the UI/data were demo-only. Do not treat the merged prototype as completing production requirements in the TODO.

---

## 2026-12-11 — MVC backend structure and price-filter validation

- Reorganized the catalogue domain into MVC layers: PostgreSQL catalogue model, request controllers, Express routes, and JSON response views. Extracted gateway readiness handling into a health controller; the gateway remains the single in-process modular-monolith entry point.
- Fixed the frontend whole-price range validator (the previous escaped-digit regex rejected ordinary numeric prices), added pure-helper unit tests, and expanded root `npm test` to run frontend and backend tests.
- Added backend/frontend `.gitignore` files and documented the MVC responsibility split.
- **Validation:** `npm test` passed 16 tests (3 frontend and 13 backend); `npm run build`, syntax checks, package JSON parsing, and `git diff --check` passed. Live preview now uses MVC routes with ephemeral PGlite; Docker/real PostgreSQL remain unverified.
- **System testing:** deferred to the user as requested. TODO-0123 and TODO-0135–0144 remain open; no TODO completion is claimed.
- **Commit/PR state:** commit `567a9d3` (“Refactor catalogue backend into MVC layers”) is pushed on the active branch. Draft PR [#7](https://github.com/Lonewolf-master/Simbiz_vitrigo/pull/7) is open; PR #6 is merged.
- **Next:** user system-tests the updated browser preview when ready; continue feature implementation without marking acceptance-dependent TODOs complete.

## 2026-12-11 — Per-app ignore rules after gateway PR merge

- Verified draft PR #6 is now merged into `main`; TODO-0135–0144 remain open pending the acceptance recorded below.
- Added `backend/.gitignore` and `frontend/.gitignore` for app-local dependencies, build/test output, local env files, logs, and OS metadata. `.env.example` remains trackable.
- **Validation:** `git check-ignore` confirmed backend/frontend env files, dependencies, frontend build output, and backend coverage output are ignored; the env example files remain trackable. `git diff --check` passed.
- **Commit/PR state:** the ignore files and handoff update are uncommitted on the active branch; no PR created for this follow-up.
- **Next:** clarify/choose the next TODO batch. Do not mark TODO-0135–0144 complete without the agreed user acceptance; TODO-0141–0143 remain open by user direction.

## 2026-12-11 — API gateway, pilot schema, and OpenAPI follow-on (acceptance pending)

- Added an Express `/api` gateway composition point that delegates catalogue requests to an in-process catalogue domain router (modular monolith; no separately deployed services).
- Added migration `0002_pilot_core_domains.sql` for variants, media metadata, follows, saved products, likes, and moderated reviews. These are persistence foundations only; no corresponding unimplemented routes are advertised.
- Added same-origin Swagger UI at `/api/docs/` and `/api/openapi.json`; the contract documents implemented health/category/product read paths only.
- Updated architecture/schema/source-inventory docs and added the separate TODO-0135–0144 acceptance batch. All tasks remain open; backend-only verification exceptions require user approval.
- **Internal validation:** `npm test` passed 13/13 (including PGlite migration/idempotence, gateway/OpenAPI scope, Swagger UI, and 404 tests); `npm run build`, JavaScript syntax checks, OpenAPI JSON parse, Prettier check, and `git diff --check` passed. This is not user acceptance and does not verify real PostgreSQL or Docker Compose.
- **User acceptance:** pending; browser preview review is required for frontend-visible tasks. The user explicitly chose to keep backend-only TODO-0141–0143 open; internal tests do not count as acceptance, and these tasks must not close until an acceptable review method is agreed.
- **Commit/PR state:** commit `558d515` (“Add API gateway and pilot core schema”) is pushed on the active branch. Draft PR [#6](https://github.com/Lonewolf-master/Simbiz_vitrigo/pull/6) was opened after the user explicitly approved a draft exception to the ten-task acceptance gate. PR #5 is merged.
- **Next:** build/lint/syntax checks, inspect the live browser preview for `/api/docs/`, then offer frontend-only acceptance steps and keep TODOs open until the user confirms. Preserve the unresolved sub-store pilot question and do not add auth/upload routes.

## 2026-12-11 — Public product availability foundation

- Added migration `0006_product_availability.sql` with the explicit `in_stock`, `out_of_stock`, `pre_order`, and `discontinued` states plus a public-catalogue index.
- Extended the repeatable demo seed, catalogue model, OpenAPI `Product` schema, and product detail modal to expose seller-provided availability. This remains descriptive catalogue information only; it does not create inventory, ordering, fulfilment, or delivery behavior.
- Updated the database migration guide and API documentation to preserve the implementation boundary.
- **Internal validation:** `npm test` passed 24/24, `npm run build` passed, and `git diff --check` passed. The first parallel test attempt had one transient API-suite failure; the isolated rerun and complete rerun both passed.
- **TODO status:** this advances the implementation evidence for TODO-0045 and TODO-0054 but does not close either task; authentication, vendor write flows, acceptance, and the remaining availability/variant requirements are still open.
- **Next starting task:** continue the next cohesive catalogue/domain slice; do not mark acceptance-dependent TODOs complete without the designated team tester's review.

## 2026-12-11 — Public product variants exposed read-only

- Seeded representative variant choices for the headphone and sandal demo products and made the seed repeatable by replacing only those synthetic demo variants.
- Extended product detail responses with active variant metadata and rendered the choices in the product modal. Variant writes, stock management, checkout, and fulfilment remain unavailable.
- Updated the OpenAPI contract, API/architecture documentation, and database-backed/API tests.
- **Internal validation:** `npm test` passed 24/24, `npm run db:seed` passed against the approved local PostgreSQL container, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0045 and TODO-0054 evidence but does not close them; vendor authorization, variant editing, exact quantity policy, and team acceptance remain open.
- **Next starting task:** continue the next catalogue-domain slice while preserving the modular-monolith and direct-transaction boundaries.

## 2026-12-11 — Availability filtering across API and preview

- Added validated `availability` filtering to `GET /api/products`, supporting `in_stock`, `out_of_stock`, `pre_order`, and `discontinued`.
- Added the filter to Swagger/OpenAPI and the frontend filter panel, including clear/reset behavior and safe empty-result handling.
- Added API coverage for valid availability filtering and rejection of unsupported values; aligned demo fixtures with the database default of `in_stock`.
- **Internal validation:** `npm test` passed 26/26, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0050 and TODO-0054 evidence but does not close them; authenticated/vendor-managed availability, approved location rules, and acceptance remain open.
- **Next starting task:** continue the public catalogue/storefront slice with remaining documented discovery behavior.

## 2026-12-11 — Server-side catalogue sorting

- Added explicit `sort` modes to `GET /api/products`: `recommended`, `price_asc`, and `rating_desc`.
- Connected the frontend sort control to the API and documented the allowed values in OpenAPI/API documentation; arbitrary sort expressions are rejected.
- Added API tests for deterministic price ordering and invalid sort validation.
- **Internal validation:** `npm test` passed 28/28, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0048 and TODO-0051 evidence but does not close either task; production ranking policy, relevance evaluation, fairness monitoring, and acceptance remain open.
- **Next starting task:** continue the public discovery/storefront implementation slice.

## 2026-12-11 — Catalogue pagination metadata

- Added `total_pages` and `has_next` to public product-list metadata.
- Updated OpenAPI/API documentation and added first-page/final-page regression coverage.
- **Internal validation:** `npm test` passed 29/29, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0048 evidence but does not close it; cursor pagination, production discovery ranking, and acceptance remain open.
- **Next starting task:** finish validation, then continue the public storefront/discovery slice.

## 2026-12-11 — Public product media metadata

- Seeded the existing `product_media` table with ordered synthetic demo image references and exposed read-only `media` metadata on product detail responses.
- Updated the product detail preview to use primary media metadata when present, and added the OpenAPI `ProductMedia` schema.
- Upload, transformation, rights confirmation, moderation, and deletion remain outside this slice and are not implied by the demo media records.
- **Internal validation:** `npm test` passed 29/29, `npm run db:seed` passed against the approved local PostgreSQL container, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0054 and TODO-0055 evidence but does not close either task; the secure upload pipeline and acceptance remain open.
- **Next starting task:** continue the public storefront/discovery implementation slice.

## 2026-12-11 — Persisted product descriptions in detail view

- Added the stored product `description` to the public product model, OpenAPI response, API test fixture, and product detail modal.
- The UI now renders the catalogue description and only uses a neutral fallback when no description exists; it no longer substitutes a generic transaction narrative.
- **Internal validation:** `npm test` passed 29/29, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0042 and TODO-0054 evidence but does not close them; vendor editing, publication workflow, moderation, and acceptance remain open.
- **Next starting task:** continue the public storefront/discovery implementation slice.

## 2026-12-11 — Product freshness disclosure

- Exposed the persisted product `updated_at` timestamp on public catalogue records and rendered it with the availability state in the product detail modal.
- Documented that this timestamp describes catalogue maintenance only; it does not verify stock, fulfilment, or a sale.
- **Internal validation:** `npm test` passed 29/29, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0054 evidence but does not close it; vendor freshness controls and acceptance remain open.
- **Next starting task:** finish validation, then continue the public storefront/discovery implementation slice.

## 2026-12-11 — Public store search endpoint

- Added paginated `GET /api/stores` search for public stores by store name, seller, city, or locality.
- Added published product counts, stable pagination metadata, Swagger/OpenAPI documentation, and API coverage for matching stores.
- Kept vendor administration and store mutation routes out of the public gateway.
- **Internal validation:** `npm test` passed 30/30, `npm run build` passed, OpenAPI JSON parsing passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0048 evidence but does not close it; ranking, location policy, authorization, and acceptance remain open.
- **Next starting task:** finish validation, then continue the public storefront/discovery implementation slice.

## 2026-12-11 — Store-to-product detail navigation

- Made products in the public storefront modal keyboard-focusable buttons that open the shared product detail modal.
- Preserved the direct-transaction disclaimer and avoided creating a separate checkout or store-management flow.
- **Internal validation:** `npm test` passed 30/30, `npm run build` passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0054 and TODO-0059 evidence but does not close either task; accessibility review and acceptance remain open.
- **Next starting task:** finish validation, then continue the public storefront/discovery implementation slice.

## 2026-12-11 — Public category attribute schemas

- Added read-only `GET /api/categories/{slug}` for active category metadata and JSON attribute schemas.
- Added stable not-found behavior, OpenAPI documentation, and API tests; category administration remains unimplemented.
- **Internal validation:** `npm test` passed 32/32, `npm run build` passed, OpenAPI JSON parsing passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0041 evidence but does not close it; admin taxonomy controls, localization, prohibited-category policy, and acceptance remain open.
- **Next starting task:** finish validation, then continue the catalogue/discovery implementation slice.

## 2026-12-11 — Canonical category-slug filtering

- Updated public product filtering to accept category names and canonical category slugs with parameterized matching.
- Updated OpenAPI/API documentation and added regression coverage for slug-based filtering.
- **Internal validation:** `npm test` passed 33/33, `npm run build` passed, OpenAPI JSON parsing passed, and `git diff --check` passed.
- **TODO status:** this advances TODO-0041 and TODO-0048 evidence but does not close either task; taxonomy administration, localization, and acceptance remain open.
- **Next starting task:** finish validation, then continue the catalogue/discovery implementation slice.

## 2026-12-11 — Security and quality documentation owners

- Created canonical security/privacy, legal/compliance, moderation/trust-safety, testing, and audit/observability documents for the documentation index.
- Recorded current implemented controls separately from planned or legally open decisions; no legal conclusion, moderation capability, or production security certification is claimed.
- Updated `docs/README.md` to link the new owners instead of marking them absent.
- **Internal validation:** `npm test` passed 33/33, `npm run build` passed, all six security/quality targets exist, and `git diff --check` passed.
- **TODO status:** advances TODO-0011 and TODO-0108–TODO-0113 but does not close them until traceability and review evidence are complete.
- **Next starting task:** finish link validation, then continue the next implementation/documentation batch.

## 2026-12-11 — Operations and architecture decision documentation

- Created configuration, deployment/CI, backup/recovery, and local runbook documents for the operations index.
- Resolved the ADR directory entry with navigation and three mirrors of existing confirmed decisions: modular monolith, PostgreSQL/JSONB, and PWA delivery.
- Preserved the canonical decision log as authoritative and marked hosting, restore, retention, on-call, and production ownership as open where approval is absent.
- **Internal validation:** `npm test` passed 33/33, `npm run build` passed, all operations/ADR targets exist, and `git diff --check` passed.
- **TODO status:** advances TODO-0011 and TODO-0114–TODO-0119 but does not close decision-gated operations work.
- **Next starting task:** finish link/command validation, then continue the next implementation/documentation batch.

## 2026-12-11 — Frontend store search results

- Connected the header search to `GET /api/stores` and added a public store-results section alongside product results.
- Store result cards open the existing read-only storefront modal; no vendor administration or transaction behavior was added.
- **Internal validation:** `npm test` passed 33/33, `npm run build` passed, and `git diff --check` passed after removing a formatting-only trailing-space issue.
- **TODO status:** advances TODO-0048 and TODO-0059 evidence but does not close them; ranking, accessibility review, and acceptance remain open.
- **Next starting task:** finish validation, then continue the discovery/storefront implementation slice.

## 2026-12-11 — Source inventory and documentation traceability refresh

- Reconciled `source-inventory.md` with the current working tree: migrations 0001–0006, public store/category/product routes, product variants/media/availability metadata, and the created security, operations, and ADR documentation are now recorded as present.
- Corrected the internal verification record from the earlier 18/18 baseline to the current 33/33 test suite and retained the distinction between implementation evidence and team acceptance.
- Corrected the documentation index wording so the existing moderation/trust-safety document is described as draft rather than absent.
- **TODO status:** advances TODO-0001 and TODO-0011 evidence but does not close either task; full requirement reconciliation and designated tester review remain open.
- **Validation:** file inventory checks and documentation-target checks passed; `npm test` passed 33/33, `npm run build` passed, and `git diff --check` passed. No code behavior changed in this slice.
- **Next starting task:** continue the next traceable implementation batch while keeping acceptance-dependent TODOs open.

## 2026-12-11 — Public catalogue pagination controls

- Connected the frontend catalogue to the API's `page`, `total_pages`, and `has_next` metadata.
- Added accessible Previous/Next controls and reset the page when search, category, sort, feed, or filter criteria change.
- The result count now reflects the server-side catalogue total for the public feed while preserving local saved/following counts; no checkout, ordering, or account behavior was added.
- **TODO status:** advances TODO-0048 and TODO-0054 evidence but does not close either task; acceptance, ranking policy, and the remaining discovery decisions remain open.
- **Validation:** `npm test` passed 33/33, `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked discovery/PWA slice.

## 2026-12-11 — Category-specific catalogue attribute filtering

- Added the public `attribute=key:value` product-list filter for a selected category, backed by parameterized PostgreSQL JSONB extraction.
- Added frontend category-detail filter input, OpenAPI documentation, API documentation, and validation for missing categories and unsafe formats.
- Kept the filter scalar and bounded; arbitrary JSON/SQL expressions and array semantics remain outside this slice.
- **TODO status:** advances TODO-0050 evidence but does not close it; approved attribute vocabulary, richer operators, no-result analytics, and team acceptance remain open.
- **Validation:** `npm test` passed 35/35, `npm run build` passed, OpenAPI JSON parsing passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked discovery/PWA slice.

## 2026-12-11 — PWA install affordance and update check

- Added a browser-supported `beforeinstallprompt` flow with an Install button when the browser exposes installation criteria.
- Added service-worker update checks during registration and cleanup for install lifecycle listeners.
- Preserved the honest offline boundary: the shell/static assets may be available offline, while catalogue/API actions still require connectivity.
- **TODO status:** advances TODO-0059, TODO-0060, and TODO-0061 evidence but does not close them; supported-browser verification and team acceptance remain open.
- **Validation:** `npm test` passed 35/35, `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked PWA/accessibility slice.

## 2026-12-11 — Keyboard-safe secondary dialogs

- Added shared keyboard behavior for the public store and vendor-access dialogs: initial focus, Escape-to-close, and Tab focus containment.
- Added dialog focus semantics without changing the preview's account or vendor-onboarding boundary.
- **TODO status:** advances TODO-0059 and TODO-0062 evidence but does not close either task; full viewport, screen-reader, localization, and team acceptance review remain open.
- **Validation:** `npm test` passed 35/35, `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked PWA/accessibility slice.

## 2026-12-11 — Structured catalogue error display

- Updated the frontend catalogue request handling to read safe structured API error messages instead of presenting validation failures as generic outages.
- Retry behavior remains available for both connection failures and invalid-request responses; no sensitive server details are exposed.
- **TODO status:** advances TODO-0018 and TODO-0050 evidence but does not close either task; broader error-contract coverage and acceptance remain open.
- **Validation:** `npm test` passed 35/35, `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Automated PWA asset boundary checks

- Added frontend tests for the installable manifest, required 192px/512px icons, and the service worker's shell-only caching boundary.
- The tests explicitly verify that `/api/` requests are bypassed, preserving the documented requirement that catalogue data is not claimed available offline.
- **TODO status:** advances TODO-0060 and TODO-0061 evidence but does not close them; browser installability, viewport coverage, and team acceptance remain open.
- **Validation:** frontend and backend test coverage now passes 40/40 (5 frontend, 35 backend), with the production build and `git diff --check` also required for this slice.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Paginated public store search

- Connected store search results to the API's `page`, `total_pages`, and `has_next` metadata.
- Added Previous/Next controls and reset store pagination when the search query changes or is cleared.
- **TODO status:** advances TODO-0048 and TODO-0059 evidence but does not close either task; location policy, ranking, accessibility review, and acceptance remain open.
- **Validation:** frontend and backend tests passed 40/40 (5 frontend, 35 backend), `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — CI database verification

- Extended the GitHub Actions validation workflow with a PostgreSQL 16 service, migration execution, repeat-run verification, guarded demo seeding, and `git diff --check`.
- CI remains separate from local development: local work continues through npm commands with the project PostgreSQL container, while Compose configuration remains validated for deployment topology.
- **TODO status:** advances TODO-0015 and TODO-0022 evidence but does not close either task; CI execution, release controls, and production migration recovery remain open.
- **Validation:** workflow YAML was reviewed locally; project tests/build continue to pass, and `git diff --check` passed. Hosted CI execution remains pending its next push/PR run.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Versioned API gateway alias

- Added `/api/v1` as the versioned monolithic gateway path while retaining `/api` for backward compatibility with the current frontend.
- Updated OpenAPI server targets, API documentation, and route coverage; both paths dispatch to the same in-process MVC catalogue router.
- No authentication, write route, microservice, or transaction capability was introduced.
- **TODO status:** advances TODO-0018 evidence but does not close it; authentication hooks, idempotency, timeouts, and broader API standardization remain open.
- **Validation:** 41/41 tests passed (5 frontend, 36 backend), `npm run build` passed, OpenAPI JSON parsing passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Frontend migrated to versioned API path

- Switched frontend catalogue, category, and store requests to `/api/v1`.
- Kept `/api` as a compatibility alias and updated the root/API documentation to distinguish the two paths.
- **TODO status:** advances TODO-0018 and TODO-0120 evidence but does not close either task; full API standardization and clean-checkout review remain open.
- **Validation:** 41/41 tests passed (5 frontend, 36 backend), `npm run build` passed, and `git diff --check` passed; no new backend capability was added.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — OpenAPI contract cleanup

- Normalized the OpenAPI store path entry and corrected the API guide's health URLs to use `/api/v1`.
- **TODO status:** advances TODO-0018 documentation accuracy; remaining API standardization and review remain open.
- **Validation:** OpenAPI parsing, full project tests/build, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Implementation backlog checkpoint refreshed

- Updated the delivery plan's current-state summary to match the PostgreSQL-backed catalogue, versioned `/api/v1` frontend calls, current public discovery capabilities, Swagger/OpenAPI scope, and remaining prototype boundaries.
- Corrected root README crosswalk entries for the API proxy and audit command while keeping the broad TODOs unchecked.
- **TODO status:** improves traceability and handoff accuracy for TODO-0018, TODO-0048, TODO-0050, TODO-0059–0062, and TODO-0120–0134; no broader task is marked complete.
- **Validation:** checked referenced paths and TODO IDs; `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Local setup and handoff instructions aligned

- Updated the root README and delivery handoff to match local npm development, the PostgreSQL database container on 5432, frontend port 5174, API port 4001, `/api/v1` browser requests, current catalogue features, and deployment-only Compose ports.
- Removed stale handoff wording that described local development as Compose-based or still listed documentation targets as absent.
- **TODO status:** advances TODO-0012 and TODO-0120 evidence; clean-checkout verification remains open.
- **Validation:** `npm test` passed 41/41, `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Keyboard shortcut for catalogue search

- Made Ctrl+K / Command+K focus the product-and-store search field and updated the visible shortcut hint to `Ctrl K`.
- The shortcut prevents the browser's default action and cleans up its key listener when the app unmounts.
- **TODO status:** advances TODO-0059/TODO-0062 interaction evidence; keyboard and screen-reader review remains open.
- **Validation:** `npm test` passed 41/41 (5 frontend, 36 backend), `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Product card image descriptions

- Included stored primary-media alt text in product list responses and used it on catalogue cards, with the product name as a fallback; documented the response field in OpenAPI.
- **TODO status:** advances TODO-0062 accessibility evidence; broader keyboard, contrast, localization, WCAG target reconciliation, and team review remain open.
- **Validation:** `npm test` passed 41/41 (5 frontend, 36 backend), `npm run build` passed, OpenAPI JSON parsing passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-11 — Product-specific social control labels

- Updated save and like buttons to announce the product name and the action they will perform, including the current pressed state.
- **TODO status:** advances TODO-0062 and TODO-0127–0128 accessibility evidence; keyboard/screen-reader review and team acceptance remain open.
- **Validation:** `npm test` passed 41/41 (5 frontend, 36 backend), `npm run build` passed, and `git diff --check` passed.
- **Next starting task:** continue the next unblocked implementation slice.

## 2026-12-18 — Frontend design system and application shell (task T2)

- Added `react-router-dom` v7 routing and the full route table (`/`, `/explore`, `/category/:slug`,
  `/product/:id`, `/store/:slug`, `/search`, `/saved`, `/account`, `/vendor/*`, `/auth/sign-in`,
  `/auth/sign-up`, `*`).
- Established CSS design tokens in `frontend/src/index.css` with light/dark themes (localStorage +
  `prefers-color-scheme`, pre-paint script in `index.html`).
- Created the shared component library under `frontend/src/components/` (buttons, forms, cards, badges,
  avatars, ratings, modal/drawer with focus trap, toasts, skeletons/empty states, tabs, pagination,
  dropdown, connectivity indicators, inline SVG icon set) documented in `frontend/src/components/README.md`.
- Added the responsive `AppShell` (desktop sidebar, mobile top bar + drawer + bottom tabs), theme hook,
  and `api.ts` (`/api/v1` base). All business routes render designed placeholders; no fake data and no
  commerce transaction UI (checkout/cart/orders/payments/delivery remain out of scope).
- Rewrote `frontend/README.md`; removed template README and obsolete `src/app/app.css`.
- **TODO status:** T2 design-system/shell slice complete; catalogue, identity, and vendor features remain
  open per TASK_PLAN. i18n copy extraction, real API wiring, and screen-reader review are deferred.
- **Validation:** `npm run typecheck`, `npm run lint`, and `npm run build` passed in `frontend/`
  (Vite 8 + PWA build, service worker generated). Backend untouched; no backend tests re-run.
- **Next starting task:** continue with the next unblocked implementation slice (catalogue milestone).

## 2026-12-18 — Social engagement + contact/WhatsApp backend (task T8)

- Added `backend/src/modules/social/` (follows, likes, saves, product comments, product/store reviews, engagement summaries, vendor-owner notifications) and `backend/src/modules/contact/` (store contact config, anonymous-capable WhatsApp click tracking, vendor-recorded inquiries with pilot status machine, contact analytics). Wired both into `src/api/v1/router.ts` after discovery.
- Enforced: public-visibility SQL gates, DB uniqueness (409 `REVIEW_EXISTS`), BR-0017 self-review block (`REVIEW_NOT_ALLOWED`), FR-SOC-007 review separation, FR-SOC-009 threshold aggregates (`social.min_reviews_for_rating`, default 3), rate limits. `post` target → 400 `TARGET_UNSUPPORTED`.
- Hard rules kept: clicks are analytics-only (never inquiries/sales), no verified-purchase flags, no WhatsApp content access, no checkout.
- Added `backend/test/social.test.mjs` + `backend/test/contact.test.mjs`; module READMEs; api.md §4.5/§4.6 contracts; capability-doc status notes; root CHANGELOG entry.
- **Validation:** `npm run typecheck`, `npm run lint`, `npm test` (61/61), root `npm run check:boundaries` — all pass.
- **Next starting task:** T9 vendor analytics dashboards consuming `GET /vendor/analytics/contact` and engagement endpoints; Wave K moderation (reports → cases → hide/remove) remains open.

## 2026-12-19 — Vendor studio & catalogue management UI (Wave E frontend)

- Replaced the `/vendor/*` placeholder (`VendorStudioPage`) with real vendor
  surfaces: `VendorDashboardPage` (`/vendor`), `StoreManagePage`
  (`/vendor/stores/:storeId`), `ProductsPage`
  (`/vendor/stores/:storeId/products`), and `ProductFormPage`
  (`/vendor/products/new?store=…`, `/vendor/products/:productId`). Routes wired
  in `frontend/src/app/App.tsx` behind `RequireVendor`.
- Product editor (TP-0503–0506 frontend): create/edit form with dynamic
  attribute fields driven by the category's effective schema (ancestors merged
  nearest-wins via `categoryUtils.fetchEffectiveAttributes`, matching
  `listEffectiveAttributeDefinitions`), price entered in major units and sent
  as `price_minor_units`, optional slug, availability select; lifecycle
  actions mapped to the API edges — submit for review (draft/rejected/archived
  → pending_review), approve & publish (pending_review → published with
  completeness + listing-limit guards surfaced as errors), unpublish
  (published → archived), delete (draft/rejected/archived only); variant CRUD
  (`ProductVariantsSection`); photo upload + approved-only linking
  (`ProductMediaSection`, T10 signed-upload flow); audit history
  (`ProductHistorySection`).
- Store management (TP-0402 frontend): profile/contact/location/opening-hours
  editing and vendor-initiated status transitions only (draft→active/closed,
  active→suspended/closed, suspended→active/closed); sub-store creation not
  offered pending `feature.substores` (TODO-0005).
- Client additions in `frontend/src/features/api.ts`: vendor dashboard/stores/
  products/variants/media wrappers, `getCategoryAttributes`, media upload
  ticket/confirm/list/delete, and `uploadProductImage` (provider POST +
  confirm). Types added to `features/types.ts` (VendorStore, VendorProduct,
  VendorVariant, VendorProductMedia, ProductAuditEntry, MediaAsset,
  MediaUploadTicket, status enums/labels, price conversion helpers).
- Guardrails kept: pending media cannot be linked (moderation gate), publish
  errors surface verbatim, no checkout/orders/payments/service UI, synthetic
  copy only, EN strings (i18n extraction still open per TODO-0007).
- **TODO status:** advances frontend portions of TODO-0038 (vendor dashboard),
  TODO-0042 (product forms), TODO-0044 (status UI/history), TODO-0045 (variant
  editor + availability), TODO-0047 (vendor history view), and TODO-0055/0056
  (media upload UI). Admin taxonomy screens remain Wave K; service-listing
  text detection remains open (TODO-0043).
- **Validation:** `npm run typecheck` and `npm run build` pass in `frontend/`;
  `eslint` clean on all changed/new files. Pre-existing
  `react-hooks/set-state-in-effect` errors in earlier public pages
  (`app/auth.tsx`, `features/catalogue/*`, `features/discovery/*`,
  `features/auth/AccountPage`-adjacent code) are unchanged baseline debt.
  Backend untouched — backend tests not re-run.
- **Next starting task:** Wave F gaps (attribute filters/facets TP-0603,
  product-detail completion TP-0605) or Wave K admin portal shell (TP-1101)
  which unblocks the admin taxonomy UI (TP-0501).

## Entry template for future sessions

Append new work above this template; do not overwrite earlier history.

```md
## YYYY-MM-DD — Short work title

- Summary of changes and files/tasks affected.
- TODO IDs completed (include evidence) or still in progress.
- Validation commands run and results; do not list tests that were not run.
- Commit and PR status; clearly mark uncommitted/unpushed changes.
- Decisions/open blockers and whether scope approval is required.
- **Next starting task:** `TODO-XXXX` — one actionable next step.
```
