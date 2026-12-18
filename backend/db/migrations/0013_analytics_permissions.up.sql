-- 0013_analytics_permissions: admin aggregate-analytics permission and the
-- platform_config retention keys consumed by the retention job (DEC-0018).
--
-- admin.analytics_view grants AGGREGATE-ONLY platform reporting
-- (GET /api/v1/admin/analytics/platform). It never exposes raw event rows or
-- per-user data (SRS §13.3). analytics.own_view (seeded in 0002) already
-- covers vendor-scoped analytics.

INSERT INTO permissions (key, description) VALUES
  ('admin.analytics_view', 'View aggregated platform analytics (no raw event or per-user data)')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_key, permission_key) VALUES
  ('admin',       'admin.analytics_view'),
  ('super_admin', 'admin.analytics_view')
ON CONFLICT DO NOTHING;

-- Retention policy keys (DEC-0018: configurable per-entity policies; values are
-- days). Consumed by src/platform/jobs/retention.ts:
-- - analytics.events_anonymize_days: events older than this lose actor and
--   session identifiers (aggregates keep target/store/vendor ids).
-- - analytics.events_retention_days: raw event rows are deleted after this
--   window; only aggregates (daily_discovery_metrics, dashboards) remain.
-- - retention.contact_clicks_days: contact click rows purged after this window.
-- - retention.notifications_read_days: read notifications purged after this
--   window (unread notifications are kept).
INSERT INTO platform_config (key, value) VALUES
  ('analytics.events_anonymize_days', '365'::jsonb),
  ('analytics.events_retention_days', '730'::jsonb),
  ('retention.contact_clicks_days', '730'::jsonb),
  ('retention.notifications_read_days', '180'::jsonb)
ON CONFLICT (key) DO NOTHING;
