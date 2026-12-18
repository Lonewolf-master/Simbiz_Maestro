-- 0002_identity: users, profiles, credentials, sessions, permissions, audit log.
-- Unified identity per DEC-0001: one account for customers and vendors; vendor
-- capability is granted via the vendors table (0003) and role grants, never a
-- separate account type. Authorization is permission-based per DEC-0015.

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  phone text,
  display_name text NOT NULL,
  avatar_media_id uuid, -- FK to media_assets added in 0004 (forward reference)
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'suspended', 'deactivated', 'deleted')),
  locale char(2) NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'fr')),
  last_login_at timestamptz,
  suspended_at timestamptz,
  suspension_reason text,
  deactivated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (email <> ''),
  CHECK (phone IS NULL OR phone <> '')
);

-- Case-insensitive email uniqueness (citext avoided to keep dependencies minimal;
-- a functional unique index on lower(email) is equivalent and soft-delete aware).
CREATE UNIQUE INDEX users_email_unique
  ON users (lower(email))
  WHERE deleted_at IS NULL;

-- Phone is optional; unique among live accounts only.
CREATE UNIQUE INDEX users_phone_unique
  ON users (phone)
  WHERE phone IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX users_status_idx ON users (status);
CREATE INDEX users_deleted_at_idx ON users (deleted_at);

CREATE TRIGGER users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Privacy/visibility and profile extension fields kept separate from the core
-- identity row so auth lookups stay narrow.
CREATE TABLE user_profiles (
  user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  bio text,
  preferred_currency char(3) NOT NULL DEFAULT 'XAF'
    CHECK (preferred_currency ~ '^[A-Z]{3}$'),
  privacy jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER user_profiles_set_updated_at
  BEFORE UPDATE ON user_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Credential material is isolated from the users row: one credential record per
-- user holding the argon2id password hash and channel verification state.
CREATE TABLE auth_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users (id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  email_verified boolean NOT NULL DEFAULT false,
  email_verified_at timestamptz,
  phone_verified boolean NOT NULL DEFAULT false,
  phone_verified_at timestamptz,
  failed_login_attempts integer NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER auth_credentials_set_updated_at
  BEFORE UPDATE ON auth_credentials
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Refresh-token sessions. token_hash stores a keyed digest, never the raw token.
-- replaced_by supports refresh-token rotation chains; revoked_at marks
-- server-side invalidation.
CREATE TABLE refresh_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  family_id uuid,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  replaced_by uuid REFERENCES refresh_sessions (id) ON DELETE SET NULL,
  user_agent text,
  ip inet,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE INDEX refresh_sessions_user_id_idx ON refresh_sessions (user_id);
CREATE INDEX refresh_sessions_expires_at_idx ON refresh_sessions (expires_at);

-- Permission catalog (DEC-0015): authorization checks resolve granted permission
-- keys, never role-name comparisons.
CREATE TABLE permissions (
  key text PRIMARY KEY,
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Reference roles for the pilot. Roles are grouping conveniences only; the
-- permission grants below are what enforcement evaluates.
CREATE TABLE roles (
  key text PRIMARY KEY,
  name jsonb NOT NULL, -- {"en": "...", "fr": "..."} i18n-ready label
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE role_permissions (
  role_key text NOT NULL REFERENCES roles (key) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES permissions (key) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role_key, permission_key)
);

-- Per-user role grants; revoked_at soft-removes the grant without losing history.
CREATE TABLE user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  role_key text NOT NULL REFERENCES roles (key) ON DELETE RESTRICT,
  granted_by uuid REFERENCES users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE UNIQUE INDEX user_roles_active_unique
  ON user_roles (user_id, role_key)
  WHERE revoked_at IS NULL;

CREATE INDEX user_roles_user_id_idx ON user_roles (user_id);

-- Direct per-user permission grants (allow or explicit deny) for exceptions that
-- should not require a role change. Deny wins at evaluation time (application).
CREATE TABLE user_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  permission_key text NOT NULL REFERENCES permissions (key) ON DELETE CASCADE,
  effect text NOT NULL DEFAULT 'allow' CHECK (effect IN ('allow', 'deny')),
  granted_by uuid REFERENCES users (id) ON DELETE SET NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Permanent grants are unique per (user, permission, effect); expiring grants
-- (expires_at set) are exempt because index predicates must be IMMUTABLE and
-- cannot compare against now(). Time-bounded grant overlap is enforced at the
-- application layer.
CREATE UNIQUE INDEX user_permissions_permanent_unique
  ON user_permissions (user_id, permission_key, effect)
  WHERE expires_at IS NULL;

CREATE INDEX user_permissions_user_id_idx ON user_permissions (user_id);

-- Audit log (append-only). actor_user_id NULL denotes system-initiated actions.
CREATE TABLE audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_log_target_idx ON audit_log (target_type, target_id);
CREATE INDEX audit_log_created_at_idx ON audit_log (created_at);
CREATE INDEX audit_log_action_idx ON audit_log (action);

-- Append-only enforcement: UPDATE and DELETE are rejected outright.
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log is append-only: % is not permitted', TG_OP
    USING ERRCODE = 'restrict_violation';
END;
$$;

CREATE TRIGGER audit_log_no_update
  BEFORE UPDATE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

CREATE TRIGGER audit_log_no_delete
  BEFORE DELETE ON audit_log
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- Reference data: roles required for the pilot.
INSERT INTO roles (key, name, description) VALUES
  ('user',       '{"en":"User","fr":"Utilisateur"}',                    'Standard platform account'),
  ('vendor',     '{"en":"Vendor","fr":"Vendeur"}',                      'User with an active vendor profile and store'),
  ('moderator',  '{"en":"Moderator","fr":"Modérateur"}',                'Reviews reports and moderation cases'),
  ('support',    '{"en":"Support","fr":"Support"}',                     'Handles support tickets and user assistance'),
  ('admin',      '{"en":"Administrator","fr":"Administrateur"}',        'Platform administration'),
  ('super_admin', '{"en":"Super Administrator","fr":"Super Administrateur"}', 'Highest-privilege administration incl. feature flags');

-- Reference data: permission catalog covering pilot-relevant actions.
INSERT INTO permissions (key, description) VALUES
  ('catalogue.read',            'Browse public catalogue, stores, and product detail'),
  ('catalogue.write',           'Create and edit own products, variants, and media'),
  ('store.manage',              'Manage own store profile, contact, location, and branding'),
  ('store.publish',             'Publish or unpublish own store and products'),
  ('social.engage',             'Follow stores, like and save products, comment'),
  ('review.create',             'Submit product and store reviews'),
  ('inquiry.create',            'Contact vendors via click-to-chat and inquiries'),
  ('analytics.own_view',        'View own vendor analytics'),
  ('moderation.review',         'Review reports and resolve moderation cases'),
  ('users.manage',              'Suspend, deactivate, or delete user accounts'),
  ('vendors.review',            'Approve or reject vendor verification and certification'),
  ('catalogue.moderate',        'Remove or suspend any product or store'),
  ('config.manage',             'Modify platform configuration and feature flags'),
  ('audit.view',                'Read the audit log');

INSERT INTO role_permissions (role_key, permission_key) VALUES
  ('user',       'catalogue.read'),
  ('user',       'social.engage'),
  ('user',       'review.create'),
  ('user',       'inquiry.create'),
  ('vendor',     'catalogue.read'),
  ('vendor',     'catalogue.write'),
  ('vendor',     'store.manage'),
  ('vendor',     'store.publish'),
  ('vendor',     'social.engage'),
  ('vendor',     'review.create'),
  ('vendor',     'inquiry.create'),
  ('vendor',     'analytics.own_view'),
  ('moderator',  'catalogue.read'),
  ('moderator',  'moderation.review'),
  ('moderator',  'catalogue.moderate'),
  ('support',    'catalogue.read'),
  ('support',    'users.manage'),
  ('admin',      'catalogue.read'),
  ('admin',      'catalogue.write'),
  ('admin',      'store.manage'),
  ('admin',      'store.publish'),
  ('admin',      'social.engage'),
  ('admin',      'review.create'),
  ('admin',      'inquiry.create'),
  ('admin',      'analytics.own_view'),
  ('admin',      'moderation.review'),
  ('admin',      'users.manage'),
  ('admin',      'vendors.review'),
  ('admin',      'catalogue.moderate'),
  ('admin',      'audit.view'),
  ('super_admin','catalogue.read'),
  ('super_admin','catalogue.write'),
  ('super_admin','store.manage'),
  ('super_admin','store.publish'),
  ('super_admin','social.engage'),
  ('super_admin','review.create'),
  ('super_admin','inquiry.create'),
  ('super_admin','analytics.own_view'),
  ('super_admin','moderation.review'),
  ('super_admin','users.manage'),
  ('super_admin','vendors.review'),
  ('super_admin','catalogue.moderate'),
  ('super_admin','audit.view'),
  ('super_admin','config.manage');
