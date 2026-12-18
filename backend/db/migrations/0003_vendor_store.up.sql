-- 0003_vendor_store: vendor profiles and the store hierarchy.
-- DEC-0004: one main store per vendor plus optional sub-stores. DEC-0007:
-- verification_status (business/identity verification) and certification_status
-- (education/training certification) are SEPARATE fields and must never be merged.
--
-- stores.category_id, stores.logo_media_id, and stores.banner_media_id are plain
-- uuid columns here; their foreign keys to categories/media_assets are added by
-- 0004_catalogue once those tables exist.

CREATE TABLE vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users (id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'active', 'rejected', 'suspended')),
  business_name text,
  business_description text,
  -- DEC-0007: business verification and training certification are distinct.
  verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  verification_submitted_at timestamptz,
  verified_at timestamptz,
  verification_notes text,
  certification_status text NOT NULL DEFAULT 'none'
    CHECK (certification_status IN ('none', 'in_progress', 'certified', 'expired')),
  certified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX vendors_status_idx ON vendors (status);
CREATE INDEX vendors_deleted_at_idx ON vendors (deleted_at);

CREATE TRIGGER vendors_set_updated_at
  BEFORE UPDATE ON vendors
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE stores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES vendors (id) ON DELETE RESTRICT,
  parent_store_id uuid REFERENCES stores (id) ON DELETE RESTRICT,
  is_main boolean NOT NULL DEFAULT false,
  name varchar(255) NOT NULL,
  slug text NOT NULL,
  description text,
  category_id uuid, -- FK to categories added in 0004
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'suspended', 'closed')),
  -- Contact channels (WhatsApp click-to-chat is primary per DEC-0005).
  whatsapp_e164 text,
  phone text,
  email text,
  website text,
  -- Location.
  country text,
  city text,
  area text,
  latitude numeric(10, 7)
    CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  longitude numeric(10, 7)
    CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  -- Branding; FKs to media_assets added in 0004.
  logo_media_id uuid,
  banner_media_id uuid,
  opening_hours text,
  suspended_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CHECK (slug <> ''),
  CHECK (parent_store_id IS NULL OR parent_store_id <> id),
  CHECK (whatsapp_e164 IS NULL OR whatsapp_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  CHECK (email IS NULL OR email <> ''),
  CHECK ((latitude IS NULL) = (longitude IS NULL)) -- coordinates supplied as a pair
);

-- DEC-0004: at most one live main store per vendor.
CREATE UNIQUE INDEX stores_one_main_per_vendor
  ON stores (vendor_id)
  WHERE is_main AND deleted_at IS NULL;

-- Public storefront URLs: slug is globally unique among live stores.
CREATE UNIQUE INDEX stores_slug_unique
  ON stores (slug)
  WHERE deleted_at IS NULL;

CREATE INDEX stores_vendor_id_idx ON stores (vendor_id);
CREATE INDEX stores_parent_store_id_idx ON stores (parent_store_id);
CREATE INDEX stores_status_idx ON stores (status);
CREATE INDEX stores_category_id_idx ON stores (category_id);
CREATE INDEX stores_deleted_at_idx ON stores (deleted_at);

CREATE TRIGGER stores_set_updated_at
  BEFORE UPDATE ON stores
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- A sub-store's parent must belong to the same vendor. Self-parenting is already
-- blocked by the CHECK constraint above; this trigger enforces cross-row vendor
-- equality that CHECK constraints cannot express.
CREATE OR REPLACE FUNCTION enforce_store_parent_same_vendor()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_vendor uuid;
BEGIN
  IF NEW.parent_store_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT vendor_id INTO parent_vendor
    FROM stores
   WHERE id = NEW.parent_store_id;

  IF parent_vendor IS NULL THEN
    RAISE EXCEPTION 'parent store % does not exist', NEW.parent_store_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF parent_vendor <> NEW.vendor_id THEN
    RAISE EXCEPTION 'sub-store vendor % must match parent store vendor %',
      NEW.vendor_id, parent_vendor
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER stores_parent_same_vendor
  BEFORE INSERT OR UPDATE OF parent_store_id, vendor_id ON stores
  FOR EACH ROW EXECUTE FUNCTION enforce_store_parent_same_vendor();
