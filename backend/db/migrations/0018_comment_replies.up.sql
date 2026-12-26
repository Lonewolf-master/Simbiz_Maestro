-- 0018_comment_replies: one-level comment threads (PO request, 2026-12-26).
--
-- A reply stores the id of the top-level comment it belongs to in parent_id;
-- replies to replies attach to the same top-level comment, so threads are
-- one level deep. A reply always shares its parent's target. Listing
-- endpoints return top-level comments with a reply count; replies are read
-- per thread. Soft-deleting a parent hides its thread through the parent
-- filter; the hard-delete cascade only covers physical cleanup.

ALTER TABLE comments
  ADD COLUMN parent_id uuid REFERENCES comments (id) ON DELETE CASCADE,
  ADD CONSTRAINT comments_parent_not_self CHECK (parent_id IS NULL OR parent_id <> id);

CREATE INDEX comments_parent_idx ON comments (parent_id, created_at)
  WHERE parent_id IS NOT NULL AND deleted_at IS NULL;
