-- 0014_notification_prefs: per-user notification preferences and the events
-- anonymization marker required by the retention job (DEC-0018).
--
-- user_profiles.notification_preferences is a constrained jsonb object:
--   { "in_app": boolean, "disabled_types": string[] }
-- See modules/analytics README for the contract.

ALTER TABLE user_profiles
  ADD COLUMN notification_preferences jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE user_profiles
  ADD CONSTRAINT user_profiles_notification_preferences_object
  CHECK (jsonb_typeof(notification_preferences) = 'object');

-- Anonymized events keep target/store/vendor ids for aggregates but lose all
-- actor identifiers. anonymized_at marks the transition so the original CHECK
-- (actor OR session required) still holds for live rows.
ALTER TABLE events
  ADD COLUMN anonymized_at timestamptz;

ALTER TABLE events DROP CONSTRAINT events_check;
ALTER TABLE events
  ADD CONSTRAINT events_identity_check
  CHECK (actor_user_id IS NOT NULL OR anonymous_session_id IS NOT NULL OR anonymized_at IS NOT NULL);

CREATE INDEX events_anonymized_at_idx ON events (anonymized_at)
  WHERE anonymized_at IS NULL;
