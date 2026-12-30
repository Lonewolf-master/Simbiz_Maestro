-- 0027_email_verification_sms: email verification by link + number match, SMS codes,
-- and a once-only welcome email (DEC-0057).
--
-- email_verification_required is set only on accounts created by email and
-- password from now on, so existing accounts are not asked to verify.
-- email_verifications back the check: the sign-up device shows a number and
-- polls with its own token; the emailed link carries a second token and shows
-- three numbers; the right pick verifies the email. Only hashes of the two
-- tokens are stored.

ALTER TABLE auth_credentials
  ADD COLUMN email_verification_required boolean NOT NULL DEFAULT false;

ALTER TABLE users
  ADD COLUMN welcome_email_sent_at timestamptz;

ALTER TABLE one_time_codes DROP CONSTRAINT one_time_codes_channel_check;
ALTER TABLE one_time_codes
  ADD CONSTRAINT one_time_codes_channel_check CHECK (channel IN ('email', 'whatsapp', 'sms'));

CREATE TABLE email_verifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  device_token_hash text NOT NULL UNIQUE,
  link_token_hash text NOT NULL UNIQUE,
  number smallint NOT NULL CHECK (number BETWEEN 10 AND 99),
  choices smallint[] NOT NULL CHECK (cardinality(choices) = 3),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'denied', 'completed', 'superseded')),
  emailed_at timestamptz,
  requester_user_agent text,
  confirmer_user_agent text,
  expires_at timestamptz NOT NULL,
  decided_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expires_at > created_at)
);

CREATE INDEX email_verifications_user_idx ON email_verifications (user_id, created_at DESC);
CREATE INDEX email_verifications_expires_idx ON email_verifications (expires_at);
