-- 0001_core: shared extensions and helper functions.
--
-- Identifier strategy (documented choice): primary keys are `uuid` columns with a
-- `gen_random_uuid()` server-side default. The application may supply UUIDv7 values
-- for time-ordered inserts; PostgreSQL has no native UUIDv7 type, so `uuid` +
-- app-generated UUIDv7 is the agreed approach (see docs/02-domain-design/database-schema.md
-- implementation note and DEC-0009/DEC-0013). `pgcrypto` is enabled for digest/hash
-- helpers used by auth token hashing.
--
-- `schema_migrations` is created and managed by the migration runner
-- (backend/src/platform/database/migrations/migrate.ts) and is intentionally not
-- part of this file.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- updated_at maintenance for mutable tables.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Generic audit trigger function. Writes an append-only audit_log row capturing
-- TG_OP, the row id (NEW.id on insert/update, OLD.id on delete), and the full row
-- images as JSONB. Sensitive-field masking is an application concern documented in
-- data-integrity.md; the trigger captures raw row state for the platform to mask on read.
CREATE OR REPLACE FUNCTION audit_row_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  row_data jsonb;
  entity_id uuid;
BEGIN
  IF (TG_OP = 'DELETE') THEN
    row_data := to_jsonb(OLD);
    entity_id := OLD.id;
  ELSE
    row_data := to_jsonb(NEW);
    entity_id := NEW.id;
  END IF;

  INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata)
  VALUES (
    NULLIF(current_setting('app.actor_user_id', true), '')::uuid,
    lower(TG_OP),
    TG_TABLE_NAME,
    entity_id,
    jsonb_build_object('operation', TG_OP, 'row', row_data)
  );

  IF (TG_OP = 'DELETE') THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
