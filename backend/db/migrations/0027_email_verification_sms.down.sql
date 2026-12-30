-- Revert 0027_email_verification_sms.
DROP TABLE IF EXISTS email_verifications;
DELETE FROM one_time_codes WHERE channel = 'sms';
ALTER TABLE one_time_codes DROP CONSTRAINT one_time_codes_channel_check;
ALTER TABLE one_time_codes
  ADD CONSTRAINT one_time_codes_channel_check CHECK (channel IN ('email', 'whatsapp'));
ALTER TABLE users DROP COLUMN IF EXISTS welcome_email_sent_at;
ALTER TABLE auth_credentials DROP COLUMN IF EXISTS email_verification_required;
