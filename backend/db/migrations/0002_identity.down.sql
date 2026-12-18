DROP TABLE IF EXISTS user_permissions;
DROP TABLE IF EXISTS user_roles;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS refresh_sessions;
DROP TABLE IF EXISTS auth_credentials;
DROP TABLE IF EXISTS user_profiles;
-- Dropping the table also removes its triggers.
DROP TABLE IF EXISTS audit_log;
DROP FUNCTION IF EXISTS prevent_audit_log_mutation();
DROP TABLE IF EXISTS users;
