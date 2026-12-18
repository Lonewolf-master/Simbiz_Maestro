DROP INDEX IF EXISTS product_media_order_idx;
DROP INDEX IF EXISTS stores_name_trgm_idx;
DROP INDEX IF EXISTS stores_name_fts_idx;
DROP INDEX IF EXISTS products_store_public_idx;
DROP INDEX IF EXISTS products_public_browse_idx;
DROP INDEX IF EXISTS products_name_trgm_idx;
DROP INDEX IF EXISTS products_fts_idx;

-- pg_trgm is only used by the discovery read path today; drop it with the
-- indexes. Re-create with `CREATE EXTENSION pg_trgm` if another module needs it.
DROP EXTENSION IF EXISTS pg_trgm;
