-- 0012_discovery_indexes: public discovery read-path indexes (task T7).
-- ODP-0010 remains Open; the pilot uses PostgreSQL full-text search
-- (tsvector/tsquery, 'simple' config) plus pg_trgm fuzzy matching on names —
-- the documented proposal in docs/03-interfaces/integrations.md §10.1 and
-- docs/04-capabilities/discovery-feed-ranking.md §5.2. These indexes support
-- GET /products?q=, GET /search, and the public browse filters; no query text
-- is ever persisted.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Product full-text search vector: name weighted implicitly by position,
-- description appended. Expression must match discovery.repository.ts.
CREATE INDEX products_fts_idx ON products
  USING GIN (to_tsvector('simple', name || ' ' || COALESCE(description, '')))
  WHERE deleted_at IS NULL;

-- Trigram index for typo-tolerant name matching (`name % $q`) and ILIKE
-- fallbacks on the public browse/search paths.
CREATE INDEX products_name_trgm_idx ON products
  USING GIN (name gin_trgm_ops)
  WHERE deleted_at IS NULL;

-- Public browse: category + price range + recency ordering. Partial to the
-- only publicly visible status so draft/review rows never enter the index.
CREATE INDEX products_public_browse_idx ON products
  (category_id, price_minor_units, published_at DESC)
  WHERE status = 'published' AND deleted_at IS NULL;

-- Store-scoped public listing: published products of one store by recency.
CREATE INDEX products_store_public_idx ON products
  (store_id, published_at DESC)
  WHERE status = 'published' AND deleted_at IS NULL;

-- Store name search (FTS + trigram) for GET /search?type=stores.
CREATE INDEX stores_name_fts_idx ON stores
  USING GIN (to_tsvector('simple', name))
  WHERE deleted_at IS NULL;

CREATE INDEX stores_name_trgm_idx ON stores
  USING GIN (name gin_trgm_ops)
  WHERE deleted_at IS NULL;

-- Ordered media resolution: primary first, then vendor-chosen sort order.
CREATE INDEX product_media_order_idx ON product_media
  (product_id, is_primary DESC, sort_order);
