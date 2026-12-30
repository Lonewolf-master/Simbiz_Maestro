-- 0028_reports_soft_delete: staff can delete reports from the portal (DEC-0061).
--
-- Reports are moderation history (DEC-0014, DEC-0018), so a deleted report is
-- only hidden: it leaves the Reports list, its counts and the queue badge, and
-- the row stays with who deleted it, when and why. The reported content is not
-- changed by deleting a report.
ALTER TABLE reports
  ADD COLUMN deleted_at timestamptz,
  ADD COLUMN deleted_by uuid REFERENCES users (id) ON DELETE SET NULL,
  ADD COLUMN delete_reason text;

CREATE INDEX reports_live_status_idx ON reports (status, created_at DESC) WHERE deleted_at IS NULL;
