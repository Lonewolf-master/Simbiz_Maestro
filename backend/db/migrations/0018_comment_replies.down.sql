DROP INDEX IF EXISTS comments_parent_idx;
ALTER TABLE comments DROP CONSTRAINT IF EXISTS comments_parent_not_self;
-- Replies cannot be represented without parent_id; remove them first.
DELETE FROM comments WHERE parent_id IS NOT NULL;
ALTER TABLE comments DROP COLUMN IF EXISTS parent_id;
