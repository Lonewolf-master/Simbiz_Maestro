DROP INDEX IF EXISTS events_anonymized_at_idx;
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_identity_check;
ALTER TABLE events
  ADD CONSTRAINT events_check
  CHECK (actor_user_id IS NOT NULL OR anonymous_session_id IS NOT NULL);
ALTER TABLE events DROP COLUMN IF EXISTS anonymized_at;

ALTER TABLE user_profiles DROP CONSTRAINT IF EXISTS user_profiles_notification_preferences_object;
ALTER TABLE user_profiles DROP COLUMN IF EXISTS notification_preferences;
