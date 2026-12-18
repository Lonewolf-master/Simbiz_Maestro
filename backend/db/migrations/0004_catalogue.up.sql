-- 0004_catalogue: categories, attribute definitions, products, variants,
-- product-media links, and media assets. Money is integer minor units + ISO 4217
-- char(3) per DEC-0017; category labels and other user-facing text are jsonb
-- {"en","fr"} per DEC-0020; product attributes are JSONB validated against
-- category_attribute_definitions per DEC-0013.
--
-- This migration also attaches the deferred foreign keys from 0002/0003
-- (users.avatar_media_id, stores.category_id/logo_media_id/banner_media_id).

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES categories (id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE,
  names jsonb NOT NULL,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  -- DEC-0003: physical goods only; services are explicitly out of scope.
  is_physical_goods boolean NOT NULL DEFAULT true,
  allows_services boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (slug <> ''),
  CHECK (jsonb_typeof(names) = 'object'),
  CHECK (names ?& ARRAY['en', 'fr']) -- both launch locales required (DEC-0020)
);

CREATE INDEX categories_parent_id_idx ON categories (parent_id);
CREATE INDEX categories_is_active_idx ON categories (is_active);
CREATE INDEX categories_sort_order_idx ON categories (sort_order);

CREATE TRIGGER categories_set_updated_at
  BEFORE UPDATE ON categories
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Prevent circular parent references (hierarchy must remain a DAG).
CREATE OR REPLACE FUNCTION prevent_category_cycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  ancestor uuid;
  depth integer := 0;
BEGIN
  IF NEW.parent_id IS NULL THEN
    RETURN NEW;
  END IF;

  ancestor := NEW.parent_id;
  WHILE ancestor IS NOT NULL AND depth < 100 LOOP
    IF ancestor = NEW.id THEN
      RAISE EXCEPTION 'category % cannot be its own ancestor', NEW.id
        USING ERRCODE = 'check_violation';
    END IF;
    SELECT parent_id INTO ancestor FROM categories WHERE id = ancestor;
    depth := depth + 1;
  END LOOP;

  IF depth >= 100 THEN
    RAISE EXCEPTION 'category hierarchy exceeds maximum depth'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER categories_no_cycle
  BEFORE INSERT OR UPDATE OF parent_id ON categories
  FOR EACH ROW EXECUTE FUNCTION prevent_category_cycle();

-- Per-category attribute schema (DEC-0013): drives validation of
-- products.attributes / product_variants.attributes JSONB.
CREATE TABLE category_attribute_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories (id) ON DELETE CASCADE,
  key text NOT NULL,
  label jsonb NOT NULL,
  type text NOT NULL
    CHECK (type IN ('string', 'integer', 'decimal', 'boolean', 'enum', 'list')),
  required boolean NOT NULL DEFAULT false,
  allowed_values jsonb,
  unit text,
  sort_order integer NOT NULL DEFAULT 0,
  is_filterable boolean NOT NULL DEFAULT false,
  validation jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (category_id, key),
  CHECK (key <> ''),
  CHECK (jsonb_typeof(label) = 'object'),
  CHECK (label ?& ARRAY['en', 'fr']),
  CHECK (type <> 'enum' OR allowed_values IS NOT NULL)
);

CREATE INDEX category_attribute_definitions_category_id_idx
  ON category_attribute_definitions (category_id);
CREATE INDEX category_attribute_definitions_filterable_idx
  ON category_attribute_definitions (category_id)
  WHERE is_filterable;

CREATE TRIGGER category_attribute_definitions_set_updated_at
  BEFORE UPDATE ON category_attribute_definitions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- External media provider metadata (Cloudinary per DEC-0016). Binaries live in
-- the provider; this table stores identifiers, delivery URLs, ownership, and
-- moderation state only.
CREATE TABLE media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'cloudinary'
    CHECK (provider IN ('cloudinary')),
  provider_public_id text NOT NULL,
  url text,
  secure_url text NOT NULL,
  owner_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  store_id uuid REFERENCES stores (id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'image'
    CHECK (kind IN ('image', 'video', 'other')),
  mime_type text,
  width_px integer CHECK (width_px IS NULL OR width_px > 0),
  height_px integer CHECK (height_px IS NULL OR height_px > 0),
  duration_sec integer CHECK (duration_sec IS NULL OR duration_sec >= 0),
  file_size_bytes bigint CHECK (file_size_bytes IS NULL OR file_size_bytes >= 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected', 'removed')),
  rights_attested boolean NOT NULL DEFAULT false,
  rights_attested_at timestamptz,
  moderation_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (provider, provider_public_id)
);

CREATE INDEX media_assets_owner_user_id_idx ON media_assets (owner_user_id);
CREATE INDEX media_assets_store_id_idx ON media_assets (store_id);
CREATE INDEX media_assets_status_idx ON media_assets (status);
CREATE INDEX media_assets_deleted_at_idx ON media_assets (deleted_at);

CREATE TRIGGER media_assets_set_updated_at
  BEFORE UPDATE ON media_assets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Products. Status and availability enums follow state-machines.md; transitions
-- themselves are enforced in application code, the CHECK constraints bound the
-- allowed value sets.
CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores (id) ON DELETE RESTRICT,
  category_id uuid REFERENCES categories (id) ON DELETE SET NULL,
  name varchar(500) NOT NULL,
  slug text NOT NULL,
  description text,
  price_minor_units bigint NOT NULL CHECK (price_minor_units >= 0),
  currency char(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'published', 'rejected', 'archived', 'removed', 'suspended')),
  availability text NOT NULL DEFAULT 'available'
    CHECK (availability IN ('available', 'out_of_stock', 'temporarily_unavailable', 'discontinued', 'made_to_order')),
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (name <> ''),
  CHECK (slug <> '')
);

CREATE UNIQUE INDEX products_slug_unique
  ON products (slug)
  WHERE deleted_at IS NULL;

CREATE INDEX products_store_id_idx ON products (store_id);
CREATE INDEX products_category_id_idx ON products (category_id);
CREATE INDEX products_status_idx ON products (status);
CREATE INDEX products_availability_idx ON products (availability);
CREATE INDEX products_published_at_idx ON products (published_at);
CREATE INDEX products_deleted_at_idx ON products (deleted_at);

CREATE TRIGGER products_set_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Variants: optional per-product SKUs/option combinations with price overrides.
-- Stock quantities are deliberately not stored: this is a discovery platform
-- (DEC-0002); availability is an enumerated state, not an inventory ledger.
CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  sku text,
  option_values jsonb NOT NULL DEFAULT '{}'::jsonb,
  price_minor_units bigint CHECK (price_minor_units IS NULL OR price_minor_units >= 0),
  currency char(3) CHECK (currency IS NULL OR currency ~ '^[A-Z]{3}$'),
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  availability text NOT NULL DEFAULT 'available'
    CHECK (availability IN ('available', 'out_of_stock', 'temporarily_unavailable', 'discontinued', 'made_to_order')),
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX product_variants_sku_unique
  ON product_variants (sku)
  WHERE sku IS NOT NULL AND deleted_at IS NULL;

CREATE INDEX product_variants_product_id_idx ON product_variants (product_id);
CREATE INDEX product_variants_deleted_at_idx ON product_variants (deleted_at);

CREATE TRIGGER product_variants_set_updated_at
  BEFORE UPDATE ON product_variants
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Ordered product imagery. At most one primary asset per product.
CREATE TABLE product_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  media_id uuid NOT NULL REFERENCES media_assets (id) ON DELETE RESTRICT,
  sort_order integer NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, media_id)
);

CREATE UNIQUE INDEX product_media_one_primary
  ON product_media (product_id)
  WHERE is_primary;

CREATE INDEX product_media_product_id_idx ON product_media (product_id);
CREATE INDEX product_media_media_id_idx ON product_media (media_id);

-- Deferred foreign keys from earlier migrations.
ALTER TABLE users
  ADD CONSTRAINT users_avatar_media_fk
  FOREIGN KEY (avatar_media_id) REFERENCES media_assets (id) ON DELETE SET NULL;

ALTER TABLE stores
  ADD CONSTRAINT stores_category_fk
  FOREIGN KEY (category_id) REFERENCES categories (id) ON DELETE SET NULL,
  ADD CONSTRAINT stores_logo_media_fk
  FOREIGN KEY (logo_media_id) REFERENCES media_assets (id) ON DELETE SET NULL,
  ADD CONSTRAINT stores_banner_media_fk
  FOREIGN KEY (banner_media_id) REFERENCES media_assets (id) ON DELETE SET NULL;
