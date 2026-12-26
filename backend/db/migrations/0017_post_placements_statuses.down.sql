DROP TABLE IF EXISTS status_views;
DROP INDEX IF EXISTS posts_status_window_idx;
DROP INDEX IF EXISTS posts_placements_idx;
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_body_length;
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_background_valid;
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_placements_valid;
UPDATE posts SET body = '(media)' WHERE char_length(btrim(body)) = 0;
ALTER TABLE posts
  ADD CONSTRAINT posts_body_check CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000);
ALTER TABLE posts
  DROP COLUMN IF EXISTS background,
  DROP COLUMN IF EXISTS status_expires_at,
  DROP COLUMN IF EXISTS placements;
