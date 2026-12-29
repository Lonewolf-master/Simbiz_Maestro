-- 0023_whatsapp_messages: delivery tracking for one-time codes sent on
-- WhatsApp (DEC-0042). Only the account, the purpose, Meta's message id and
-- the delivery status are kept: never the phone number, the code or any
-- message content. Rows older than 90 days are purged by the application.

CREATE TABLE outbound_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL CHECK (channel IN ('whatsapp')),
  purpose text NOT NULL CHECK (purpose IN ('password_reset', 'account_activation')),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  provider_message_id text NOT NULL UNIQUE CHECK (char_length(provider_message_id) BETWEEN 1 AND 256),
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'sent', 'delivered', 'read', 'failed')),
  error_code text CHECK (error_code IS NULL OR char_length(error_code) <= 32),
  status_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX outbound_messages_created_idx ON outbound_messages (created_at);
CREATE INDEX outbound_messages_user_idx ON outbound_messages (user_id, created_at DESC);
