DELETE FROM role_permissions WHERE permission_key = 'admin.analytics_view';
DELETE FROM permissions WHERE key = 'admin.analytics_view';
DELETE FROM platform_config
WHERE key IN (
  'analytics.events_anonymize_days',
  'analytics.events_retention_days',
  'retention.contact_clicks_days',
  'retention.notifications_read_days'
);
