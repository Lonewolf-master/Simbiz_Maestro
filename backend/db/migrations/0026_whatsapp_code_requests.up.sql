-- 0026_whatsapp_code_requests: WhatsApp codes by reply (DEC-0052).
--
-- Without an approved message template, WhatsApp lets the business send a
-- plain text only inside the 24-hour window that opens when the person
-- messages the business number. A request is created when someone confirms
-- their number on the forgot-password screen; the code is sent when a message
-- arrives from that same number.
--
-- Only a keyed digest of the phone number is kept (never the number, the
-- code or any message text), plus a hash of the token the browser uses to
-- watch the request. The application deletes rows older than 7 days.

CREATE TABLE whatsapp_code_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL CHECK (purpose IN ('password_reset')),
  phone_digest text NOT NULL CHECK (char_length(phone_digest) BETWEEN 16 AND 128),
  token_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'answered', 'superseded')),
  outcome text CHECK (outcome IS NULL OR outcome IN ('code_sent', 'no_account', 'throttled', 'failed')),
  inbound_message_id text UNIQUE CHECK (inbound_message_id IS NULL OR char_length(inbound_message_id) BETWEEN 1 AND 256),
  expires_at timestamptz NOT NULL,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX whatsapp_code_requests_waiting_idx
  ON whatsapp_code_requests (phone_digest, created_at DESC)
  WHERE status = 'waiting';
CREATE INDEX whatsapp_code_requests_created_idx ON whatsapp_code_requests (created_at);
