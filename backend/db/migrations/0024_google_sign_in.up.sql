-- 0024_google_sign_in: Google sign-in through Firebase (DEC-0043).
--
-- auth_identities links a Google account (its stable `sub`) to one SiMBBiZ
-- account. A Google account with a verified email that matches an existing
-- account is linked to it, so the person keeps all their resources.
--
-- google_signup_challenges back the optional second-device check on a first
-- sign-up: the new device shows a number, the person picks the same number on
-- another device signed in with the same Google account, or says they only
-- have this device. Only hashes of the secret tokens are stored.

CREATE TABLE auth_identities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google')),
  provider_subject text NOT NULL CHECK (char_length(provider_subject) BETWEEN 1 AND 255),
  email_at_link text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  UNIQUE (provider, provider_subject),
  UNIQUE (user_id, provider)
);

CREATE TABLE google_signup_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  provider_subject text NOT NULL,
  email text NOT NULL,
  display_name text,
  locale char(2) NOT NULL DEFAULT 'en' CHECK (locale IN ('en', 'fr')),
  number smallint NOT NULL CHECK (number BETWEEN 10 AND 99),
  choices smallint[] NOT NULL CHECK (cardinality(choices) = 3),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'denied', 'skipped', 'completed')),
  confirm_attempts smallint NOT NULL DEFAULT 0 CHECK (confirm_attempts >= 0),
  requester_user_agent text,
  confirmer_user_agent text,
  expires_at timestamptz NOT NULL,
  decided_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE INDEX google_signup_challenges_subject_idx ON google_signup_challenges (provider_subject, created_at DESC);
CREATE INDEX google_signup_challenges_expires_idx ON google_signup_challenges (expires_at);
