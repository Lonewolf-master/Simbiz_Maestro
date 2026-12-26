-- 0017_post_placements_statuses: vendor-chosen display placements for posts
-- and 24-hour store statuses (UI enhancement, PO decisions D1/D4 2026-12-26).
--
-- - placements: where a store post is displayed. 'community' = Updates
--   community feed, 'reels' = full-screen reels viewer (image or video media),
--   'status' = 24-hour status rail. A post may target several placements.
-- - status_expires_at: set when 'status' is a placement; the status rail only
--   shows rows whose window is still open. A status-only post stops being
--   publicly visible once its window closes.
-- - background: optional colour key for text-only statuses (presentation).
-- - status_views: one row per (post, viewer) so the rail can mark statuses as
--   seen. Vendors only ever receive an aggregate count (BR-022: no viewer
--   identities are exposed to vendors).
-- Posting stays vendor-only and store-attributed (D1); no person-to-person
-- messaging is introduced.

ALTER TABLE posts
  ADD COLUMN placements text[] NOT NULL DEFAULT ARRAY['community']::text[],
  ADD COLUMN status_expires_at timestamptz,
  ADD COLUMN background text;

ALTER TABLE posts
  ADD CONSTRAINT posts_placements_valid
    CHECK (cardinality(placements) >= 1
      AND placements <@ ARRAY['community', 'reels', 'status']::text[]),
  ADD CONSTRAINT posts_background_valid
    CHECK (background IS NULL OR background ~ '^[a-z][a-z0-9-]{0,23}$');

-- Captions become optional for media posts (the controller still requires a
-- body or at least one media item).
ALTER TABLE posts DROP CONSTRAINT IF EXISTS posts_body_check;
ALTER TABLE posts
  ADD CONSTRAINT posts_body_length CHECK (char_length(body) <= 2000);

-- Existing video posts keep appearing in the reels viewer.
UPDATE posts p
SET placements = ARRAY['community', 'reels']::text[]
WHERE EXISTS (
  SELECT 1 FROM post_media pm
  JOIN media_assets m ON m.id = pm.media_id
  WHERE pm.post_id = p.id AND m.kind = 'video'
);

CREATE INDEX posts_placements_idx ON posts USING gin (placements) WHERE deleted_at IS NULL;
CREATE INDEX posts_status_window_idx ON posts (store_id, status_expires_at)
  WHERE deleted_at IS NULL AND status_expires_at IS NOT NULL;

CREATE TABLE status_views (
  post_id uuid NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX status_views_user_idx ON status_views (user_id);
