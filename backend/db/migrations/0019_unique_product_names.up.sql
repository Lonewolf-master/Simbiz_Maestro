-- DEC-0033: a store may not have two live products with the same name.
-- Names compare case-insensitively with surrounding whitespace ignored, so
-- "Rice 5kg" and " rice 5KG " count as the same product. Soft-deleted rows
-- (deleted_at IS NOT NULL) are excluded, so deleting a product frees its name.

-- Existing in-store duplicates are soft-deleted (DEC-0014), keeping the
-- earliest listing of each name, so the unique index below can be built.
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY store_id, lower(btrim(name))
           ORDER BY created_at, id
         ) AS position
  FROM products
  WHERE deleted_at IS NULL
)
UPDATE products p
SET deleted_at = now()
FROM ranked r
WHERE p.id = r.id AND r.position > 1;

CREATE UNIQUE INDEX products_store_name_unique
  ON products (store_id, lower(btrim(name)))
  WHERE deleted_at IS NULL;
