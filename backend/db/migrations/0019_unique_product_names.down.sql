-- Drops the per-store unique product name rule. Duplicates soft-deleted by the
-- up migration stay soft-deleted: they cannot be told apart from products
-- vendors deleted themselves.
DROP INDEX IF EXISTS products_store_name_unique;
