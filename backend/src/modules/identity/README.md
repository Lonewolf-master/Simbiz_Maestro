# identity module (task T4)

Unified account identity and authentication/authorization backend. One account
serves both customers and vendors (DEC-0001); vendor capability is expressed via
the `vendors` table and role/permission grants, never a separate account type.

## Endpoints

| Method & path | Auth | Purpose |
| --- | --- | --- |
| `POST /api/v1/auth/register` | public, rate-limited | Create account (email + password, optional phone/display_name/locale); 202 `verification_required` when email verification is on (DEC-0057) |
| `POST /api/v1/auth/login` | public, rate-limited | Identifier = email **or** phone + password; 202 `verification_required` for an unconfirmed new account |
| `GET /api/v1/auth/email-verifications/:id` | device token header | Watch an email check (sign-up screen) |
| `POST /api/v1/auth/email-verifications/:id/{resend,choices,confirm,complete}` | token in body | Resend the link; the link page's numbers and pick; finish sign-in |
| `POST /api/v1/auth/refresh` | public, rate-limited | Rotate refresh token; reuse revokes the session family |
| `POST /api/v1/auth/logout` | public, rate-limited | Revoke a refresh session (idempotent) |
| `POST /api/v1/auth/forgot-password` | public, rate-limited | Generic answer; sends an 8-digit code by email, SMS or WhatsApp (DEC-0041, DEC-0057) |
| `POST /api/v1/auth/reset-password` | public, rate-limited | Consume reset token, set new password, revoke all sessions |
| `GET /api/v1/auth/me` | Bearer | Current user + permissions + vendor summary |
| `PATCH /api/v1/users/me` | Bearer | Update display_name, locale, preferred_currency, privacy |
| `POST /api/v1/users/me/deactivate` | Bearer | status → `deactivated`, revoke sessions |
| `POST /api/v1/users/me/delete-request` | Bearer | status → `deleted` + `deleted_at` (soft delete) |
| `GET /api/v1/users/:id/public` | public | Public profile fields only |

## Token design (decision)

- **Access token**: HS256 JWT signed with `JWT_SECRET` via `jose`. Claims:
  `sub` (user id), `roles`, `permissions`, `epoch`, `iss`/`aud`, 15 min TTL
  (`ACCESS_TOKEN_TTL`, default 900s). The claims snapshot is informational;
  `requireAuth` re-checks account status, `auth_epoch`, roles, and effective
  permissions against the database on every request.
- **`auth_epoch`** (`users.auth_epoch`, migration 0008): bumped on password
  reset. Access tokens carry the epoch at issuance; a mismatch rejects the
  token before its TTL expires. This is how "reset revokes all sessions"
  extends to already-issued access tokens.
- **Refresh token**: opaque 256-bit random (`base64url`), stored only as a
  SHA-256 hash in `refresh_sessions.token_hash`, 30-day TTL
  (`REFRESH_TOKEN_TTL`, default 2592000s). Rotation on every `/auth/refresh`:
  the old row is revoked with `replaced_by` pointing at the new session in the
  same `family_id`. Presenting a revoked/replaced token is treated as reuse →
  the entire family is revoked and audited (`auth.refresh_token_reuse_detected`).
- **JWT secret**: `resolveJwtSecret` requires `JWT_SECRET` in production and
  falls back to a clearly-labeled development-only constant otherwise.

## Passwords

Argon2id via `@node-rs/argon2` (19 MiB, t=2, p=1 — OWASP-aligned pilot
parameters), PHC string in `auth_credentials.password_hash`. Policy: min 10
chars, ≥1 letter and ≥1 digit, max 256. Login locks the credential for 15
minutes after 5 consecutive failures (`failed_login_attempts`/`locked_until`)
and verifies against a dummy hash for unknown accounts to blunt enumeration
timing. Unknown user / wrong password / missing credential all return the same
`401 INVALID_CREDENTIALS`.

## Authorization (platform/authz)

- `requireAuth` — verifies Bearer JWT, account `status='active'`, epoch match;
  attaches `req.auth { userId, roles, permissions }` resolved fresh from DB.
- `requirePermission(key)` — mount after `requireAuth`; fresh DB check,
  direct `user_permissions` deny grants win over role grants; expired grants
  ignored. 403 `FORBIDDEN` on failure.
- `hasPermission`/`resolveGrants` available via `createAuthzService` for
  non-HTTP callers.
- Permission keys (`platform/authz/permissions.ts`) mirror the seeded
  `permissions` table exactly (DEC-0015): `catalogue.read`, `catalogue.write`,
  `store.manage`, `store.publish`, `social.engage`, `review.create`,
  `inquiry.create`, `analytics.own_view`, `moderation.review`, `users.manage`,
  `vendors.review`, `catalogue.moderate`, `config.manage`, `audit.view`.
- **Ownership pattern** for later modules: combine `requireAuth` +
  `requirePermission` for the capability, then compare
  `resource.owner_user_id === req.auth.userId` (or an admin permission) in the
  controller. Never trust client-supplied owner ids.

## Password reset

> **Current flow (DEC-0041, DEC-0051, DEC-0057):** 8-digit one-time codes
> (`one-time-codes.ts`, `one_time_codes`) sent by email or SMS through Brevo
> (`account-messages.ts`) or by WhatsApp; `reset-password/verify` exchanges a
> code for a reset token. The paragraph below describes the original token
> design, which the reset step still uses.

`password_reset_tokens` (migration 0007) stores only SHA-256 hashes of opaque
32-byte tokens, 30-minute TTL, single-use (`used_at`). `forgot-password` always
returns `{status:'ok'}` (no enumeration). No email/SMS provider is approved, so
in `NODE_ENV !== 'production'` the raw token is logged once as
`password_reset_token_dev_only` for local development — never in production.
Reset bumps `auth_epoch` and revokes all refresh sessions.

## Privacy convention

`user_profiles.privacy` is a free-form jsonb merged shallowly via
`PATCH /users/me`. Convention: `privacy.public_profile === false` hides the
account from `GET /users/:id/public` (404). Only `display_name`, `avatar_url`
(resolved via `media_assets.secure_url`), `locale`, and `is_vendor` are exposed.

## Documented deviations / deferred items

- **Vendor summary read**: `GET /auth/me` and the public profile compute
  `is_vendor`/`vendor_status` via direct read-only SQL on the `vendors` table
  (identity cannot import the future vendor module). Replace with a vendor
  module interface when it lands.
- **Delete-request**: schema status enum has no `deletion_requested`; per the
  user state machine, user-initiated closure maps to `status='deleted'` +
  `deleted_at` (soft delete). PII anonymization and physical purge are deferred
  to retention jobs.
- **Hard user deletion is impossible by design**: `audit_log.actor_user_id`
  `ON DELETE SET NULL` fires an UPDATE on the append-only `audit_log`, which is
  rejected. Account removal must go through soft-delete + retention anonymize.
- **Rate limiting** is an in-memory sliding window (`platform/http/rate-limit.ts`),
  per IP+bucket, 20 req/min on auth endpoints; single-process only — needs a
  shared store before horizontal scaling.
- **Email verification** (DEC-0057): accounts created with email and password
  after migration 0027 (`auth_credentials.email_verification_required`) confirm
  their email by link + number match (`email-verification.controller.ts`,
  `email_verifications`); Google sign-ups are verified by Google. Older accounts
  are not asked. **Phone verification** is still not built.
- **Account emails** (`account-messages.ts`): verification link, reset code,
  welcome (once, `users.welcome_email_sent_at`) and "password changed", rendered
  by `platform/messaging/email-layout.ts` in the bright or dark Clarity tone.
- Avatar upload (`avatar_media_id`) is not settable via this module yet.
