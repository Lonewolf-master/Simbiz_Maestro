DELETE FROM platform_config WHERE key = 'feature.substores';

ALTER TABLE vendors DROP COLUMN application;

DELETE FROM role_permissions
WHERE permission_key IN ('vendor.onboard', 'vendor.manage');

DELETE FROM permissions
WHERE key IN ('vendor.onboard', 'vendor.manage');
