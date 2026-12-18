DROP TRIGGER IF EXISTS stores_parent_same_vendor ON stores;
DROP FUNCTION IF EXISTS enforce_store_parent_same_vendor();
DROP TABLE IF EXISTS stores;
DROP TABLE IF EXISTS vendors;
