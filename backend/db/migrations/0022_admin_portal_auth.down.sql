-- Revert 0022_admin_portal_auth. Pending staff accounts cannot exist under the
-- old status rule, so they are marked deactivated first.

DELETE FROM platform_config WHERE key = 'retention.auth_events_days';

DROP TABLE IF EXISTS mfa_recovery_codes;
DROP TABLE IF EXISTS mfa_totp_factors;
DROP TABLE IF EXISTS auth_events;
DROP TABLE IF EXISTS one_time_codes;

DELETE FROM user_permissions WHERE permission_key IN ('admin.portal_access', 'staff.manage', 'users.view', 'security.monitor');
DELETE FROM role_permissions WHERE permission_key IN ('admin.portal_access', 'staff.manage', 'users.view', 'security.monitor');
DELETE FROM role_permissions WHERE role_key = 'ambassador';
UPDATE user_roles SET revoked_at = now() WHERE role_key = 'ambassador' AND revoked_at IS NULL;
DELETE FROM user_roles WHERE role_key = 'ambassador';
DELETE FROM permissions WHERE key IN ('admin.portal_access', 'staff.manage', 'users.view', 'security.monitor');
DELETE FROM roles WHERE key = 'ambassador';

DROP INDEX IF EXISTS refresh_sessions_surface_idx;
ALTER TABLE refresh_sessions DROP COLUMN IF EXISTS last_used_at, DROP COLUMN IF EXISTS surface;

-- Accounts without a password cannot be represented under NOT NULL.
DELETE FROM auth_credentials WHERE password_hash IS NULL;
ALTER TABLE auth_credentials ALTER COLUMN password_hash SET NOT NULL;

UPDATE users SET status = 'deactivated', deactivated_at = COALESCE(deactivated_at, now())
WHERE status = 'pending_activation';
ALTER TABLE users DROP COLUMN IF EXISTS suspended_until;
ALTER TABLE users DROP CONSTRAINT users_status_check;
ALTER TABLE users
  ADD CONSTRAINT users_status_check
  CHECK (status IN ('active', 'suspended', 'deactivated', 'deleted'));
