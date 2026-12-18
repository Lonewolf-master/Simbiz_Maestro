-- 0007_identity_extras: password reset tokens for the identity module (task T4).
--
-- Reset tokens are opaque random values; only a SHA-256 digest is stored, never
-- the raw token (same convention as refresh_sessions.token_hash). Tokens are
-- single-use (used_at) and short-lived. No email/SMS provider is approved yet,
-- so delivery is out of band; the API returns a generic response and, in
-- non-production environments only, logs the token under a dev-only key.

CREATE TABLE password_reset_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE INDEX password_reset_tokens_user_id_idx ON password_reset_tokens (user_id);
CREATE INDEX password_reset_tokens_expires_at_idx ON password_reset_tokens (expires_at);
