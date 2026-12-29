-- 0022_admin_portal_auth: admin portal sign-in, staff accounts, one-time codes,
-- sign-in monitoring and authenticator-app (TOTP) two-factor authentication.
--
-- Decisions: DEC-0040 (admin portal), DEC-0041 (staff/ambassador accounts and
-- one-time codes). Requirements: FR-ADM-001/002/007, NFR-SEC-003 (admin MFA).

-- Staff and ambassador accounts are created by the Super Admin and stay in
-- 'pending_activation' until the owner proves the email address with a code
-- and sets their own password. Temporary suspensions carry an end time.
ALTER TABLE users DROP CONSTRAINT users_status_check;
ALTER TABLE users
  ADD CONSTRAINT users_status_check
  CHECK (status IN ('pending_activation', 'active', 'suspended', 'deactivated', 'deleted'));
ALTER TABLE users ADD COLUMN suspended_until timestamptz;

-- A credential row may exist without a password: pending staff accounts and
-- (later) accounts that only sign in with Google. Password sign-in treats a
-- NULL hash as invalid credentials.
ALTER TABLE auth_credentials ALTER COLUMN password_hash DROP NOT NULL;

-- Sessions record which app they belong to so a web-app refresh token can
-- never renew an admin session or the reverse. last_used_at drives the
-- admin portal's idle timeout.
ALTER TABLE refresh_sessions
  ADD COLUMN surface text NOT NULL DEFAULT 'web' CHECK (surface IN ('web', 'admin')),
  ADD COLUMN last_used_at timestamptz;
CREATE INDEX refresh_sessions_surface_idx ON refresh_sessions (surface) WHERE revoked_at IS NULL;

-- Ambassador role: every ordinary user capability except vendor onboarding.
-- Ambassador-specific features are not built yet.
INSERT INTO roles (key, name, description) VALUES
  ('ambassador', '{"en":"Ambassador","fr":"Ambassadeur"}', 'Platform ambassador; ordinary user features without vendor onboarding')
ON CONFLICT (key) DO NOTHING;

INSERT INTO permissions (key, description) VALUES
  ('admin.portal_access', 'Sign in to the admin portal'),
  ('staff.manage',        'Create staff and ambassador accounts and grant or revoke staff roles'),
  ('users.view',          'View user accounts, sessions, sign-in history and activity in the admin portal'),
  ('security.monitor',    'View sign-in events and security alerts')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_key, permission_key) VALUES
  ('admin',       'admin.portal_access'),
  ('admin',       'users.view'),
  ('admin',       'security.monitor'),
  ('super_admin', 'admin.portal_access'),
  ('super_admin', 'users.view'),
  ('super_admin', 'security.monitor'),
  ('super_admin', 'staff.manage'),
  ('ambassador',  'catalogue.read'),
  ('ambassador',  'social.engage'),
  ('ambassador',  'review.create'),
  ('ambassador',  'inquiry.create')
ON CONFLICT DO NOTHING;

-- One-time numeric codes (8 digits) for account activation and password
-- reset. Only a keyed HMAC of the code is stored. A newer code for the same
-- user and purpose supersedes older ones (superseded_at).
CREATE TABLE one_time_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('account_activation', 'password_reset')),
  channel text NOT NULL CHECK (channel IN ('email', 'whatsapp')),
  code_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  superseded_at timestamptz,
  created_by uuid REFERENCES users (id) ON DELETE SET NULL,
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);
CREATE INDEX one_time_codes_user_purpose_idx ON one_time_codes (user_id, purpose, created_at DESC);
CREATE INDEX one_time_codes_expires_at_idx ON one_time_codes (expires_at);

-- Sign-in monitoring: every password, MFA and Google sign-in attempt on either
-- app, successful or not. user_id is NULL when the identifier matched no
-- account; identifier_hash (keyed) lets repeated attempts be grouped without
-- storing the typed identifier.
CREATE TABLE auth_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  surface text NOT NULL CHECK (surface IN ('web', 'admin')),
  method text NOT NULL CHECK (method IN ('password', 'totp', 'recovery_code', 'google')),
  outcome text NOT NULL CHECK (outcome IN ('success', 'failure', 'locked', 'blocked')),
  reason text,
  identifier_hash text,
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_events_created_at_idx ON auth_events (created_at DESC);
CREATE INDEX auth_events_user_idx ON auth_events (user_id, created_at DESC);
CREATE INDEX auth_events_outcome_idx ON auth_events (outcome, created_at DESC);

-- Authenticator-app factor (RFC 6238). The shared secret is encrypted with
-- AES-256-GCM under MFA_ENCRYPTION_KEY; last_used_step blocks code replay.
CREATE TABLE mfa_totp_factors (
  user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  secret_ciphertext text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active')),
  last_used_step bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz
);

-- Single-use recovery codes issued when the authenticator is activated.
CREATE TABLE mfa_recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX mfa_recovery_codes_user_idx ON mfa_recovery_codes (user_id) WHERE used_at IS NULL;

INSERT INTO platform_config (key, value) VALUES
  ('retention.auth_events_days', '180'::jsonb)
ON CONFLICT (key) DO NOTHING;
