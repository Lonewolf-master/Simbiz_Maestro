ALTER TABLE stores
  DROP CONSTRAINT IF EXISTS stores_banner_media_fk,
  DROP CONSTRAINT IF EXISTS stores_logo_media_fk,
  DROP CONSTRAINT IF EXISTS stores_category_fk;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_avatar_media_fk;

DROP TABLE IF EXISTS product_media;
DROP TABLE IF EXISTS product_variants;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS media_assets;
DROP TABLE IF EXISTS category_attribute_definitions;
DROP TRIGGER IF EXISTS categories_no_cycle ON categories;
DROP FUNCTION IF EXISTS prevent_category_cycle();
DROP TABLE IF EXISTS categories;
