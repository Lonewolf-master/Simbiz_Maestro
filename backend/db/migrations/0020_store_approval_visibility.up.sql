-- 0020_store_approval_visibility (DEC-0034): stores need super-admin approval,
-- and vendors control only whether an active store is shown to the public.
--
-- * stores.status is now set by platform administrators only:
--     pending   - created, awaiting approval (was 'draft')
--     active    - approved
--     suspended - suspended by an administrator, until suspended_until
--     closed    - closed down by an administrator (not deleted)
-- * stores.visibility is set by the vendor: 'published' (shown to the public)
--   or 'draft' (hidden). A store is public only when status = 'active' AND
--   visibility = 'published'. New stores default to 'published', so approval
--   makes them live; the vendor can hide them afterwards.
-- * admin.stores_manage guards the admin store endpoints; only super_admin
--   holds it.

ALTER TABLE stores DROP CONSTRAINT stores_status_check;

ALTER TABLE stores
  ADD COLUMN visibility text NOT NULL DEFAULT 'published'
    CONSTRAINT stores_visibility_check CHECK (visibility IN ('draft', 'published')),
  ADD COLUMN suspended_until timestamptz,
  ADD COLUMN status_reason text
    CONSTRAINT stores_status_reason_length CHECK (status_reason IS NULL OR char_length(status_reason) <= 500);

-- Draft stores were awaiting their first activation: they now await approval.
UPDATE stores SET status = 'pending' WHERE status = 'draft';

-- Vendors could suspend their own store to hide it. That is now visibility.
UPDATE stores
SET status = 'active', visibility = 'draft', suspended_at = NULL
WHERE status = 'suspended';

ALTER TABLE stores
  ADD CONSTRAINT stores_status_check CHECK (status IN ('pending', 'active', 'suspended', 'closed'));
ALTER TABLE stores ALTER COLUMN status SET DEFAULT 'pending';

-- Finds suspensions whose duration has ended (lifted by the scheduler).
CREATE INDEX stores_suspension_expiry_idx
  ON stores (suspended_until)
  WHERE status = 'suspended' AND deleted_at IS NULL;

-- A vendor account is active as soon as it is created; the store is what an
-- administrator approves.
UPDATE vendors SET status = 'active' WHERE status = 'pending' AND deleted_at IS NULL;

INSERT INTO permissions (key, description) VALUES
  ('admin.stores_manage', 'List every store and approve, suspend, close or reopen stores')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_key, permission_key) VALUES
  ('super_admin', 'admin.stores_manage')
ON CONFLICT DO NOTHING;
