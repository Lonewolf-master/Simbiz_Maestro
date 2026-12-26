-- 0016_posts: vendor-authored posts (status updates, reels) for the social
-- feed. Posts belong to a store (vendor-owned) and attach approved
-- media_assets (image or video). Likes/saves/comments reuse the existing
-- engagement tables via target_type='post' (schema-reserved since 0005).
--
-- Status lifecycle mirrors products: 'published' is publicly visible;
-- 'hidden'/'removed' are moderation/vendor states invisible to the public
-- feed. Physical deletion is avoided; deleted_at is the soft-delete marker.

CREATE TABLE posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  body text NOT NULL
    CHECK (char_length(btrim(body)) BETWEEN 1 AND 2000),
  status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('published', 'hidden', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX posts_store_id_idx ON posts (store_id) WHERE deleted_at IS NULL;
CREATE INDEX posts_status_created_idx ON posts (status, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX posts_author_idx ON posts (author_user_id) WHERE deleted_at IS NULL;

CREATE TRIGGER posts_set_updated_at
  BEFORE UPDATE ON posts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Ordered media attachments. Only media_assets rows with status='approved'
-- may be attached (enforced in the posts module, not by FK).
CREATE TABLE post_media (
  post_id uuid NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media_assets (id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, media_id)
);

CREATE INDEX post_media_media_idx ON post_media (media_id);
