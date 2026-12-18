DROP FUNCTION IF EXISTS audit_row_change();
DROP FUNCTION IF EXISTS set_updated_at();
-- pgcrypto is left installed; extensions are not rolled back per-migration.
