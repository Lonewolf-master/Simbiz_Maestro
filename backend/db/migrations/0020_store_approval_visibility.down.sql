-- Revert 0020_store_approval_visibility. Vendor accounts activated by the up
-- migration stay active: pending ones cannot be told apart afterwards.

DELETE FROM user_permissions WHERE permission_key = 'admin.stores_manage';
DELETE FROM role_permissions WHERE permission_key = 'admin.stores_manage';
DELETE FROM permissions WHERE key = 'admin.stores_manage';

DROP INDEX IF EXISTS stores_suspension_expiry_idx;

ALTER TABLE stores DROP CONSTRAINT stores_status_check;
UPDATE stores SET status = 'draft' WHERE status = 'pending';
-- A hidden active store was a vendor-suspended store before 0020.
UPDATE stores SET status = 'suspended', suspended_at = COALESCE(suspended_at, now())
WHERE status = 'active' AND visibility = 'draft';
ALTER TABLE stores
  ADD CONSTRAINT stores_status_check CHECK (status IN ('draft', 'active', 'suspended', 'closed'));
ALTER TABLE stores ALTER COLUMN status SET DEFAULT 'draft';

ALTER TABLE stores
  DROP COLUMN IF EXISTS status_reason,
  DROP COLUMN IF EXISTS suspended_until,
  DROP COLUMN IF EXISTS visibility;
