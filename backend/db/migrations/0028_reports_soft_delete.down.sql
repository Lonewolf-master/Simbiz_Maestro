-- Revert 0028_reports_soft_delete.
DROP INDEX IF EXISTS reports_live_status_idx;
ALTER TABLE reports
  DROP COLUMN IF EXISTS delete_reason,
  DROP COLUMN IF EXISTS deleted_by,
  DROP COLUMN IF EXISTS deleted_at;
