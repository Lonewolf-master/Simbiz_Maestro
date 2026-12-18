-- 0006_analytics_billing: analytics event store, discovery aggregates,
-- plans/entitlements, and platform configuration.
-- DEC-0011: versioned event envelope; anonymous session IDs kept separate from
-- verified identity; no message contents or sensitive PII in properties.
-- DEC-0006/DEC-0017: commercial parameters are configuration, not hardcoded;
-- money remains integer minor units + ISO 4217.

-- Raw analytics events. Retention is policy-driven (DEC-0018); this table holds
-- the hot window only.
CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_name text NOT NULL CHECK (event_name <> ''),
  event_version integer NOT NULL DEFAULT 1 CHECK (event_version >= 1),
  occurred_at timestamptz NOT NULL,
  actor_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  anonymous_session_id text,
  target_type text,
  target_id uuid,
  vendor_id uuid,
  store_id uuid REFERENCES stores (id) ON DELETE SET NULL,
  source_surface text,
  properties jsonb NOT NULL DEFAULT '{}'::jsonb,
  received_at timestamptz NOT NULL DEFAULT now(),
  CHECK (actor_user_id IS NOT NULL OR anonymous_session_id IS NOT NULL)
);

CREATE INDEX events_occurred_at_idx ON events (occurred_at);
CREATE INDEX events_event_name_idx ON events (event_name);
CREATE INDEX events_actor_user_id_idx ON events (actor_user_id);
CREATE INDEX events_store_id_idx ON events (store_id);
CREATE INDEX events_vendor_occurred_idx ON events (vendor_id, occurred_at);

-- Daily discovery aggregates (category/day counters; no query text or identity
-- fields, per DEC-0011 privacy protections). category_id NULL = all categories.
CREATE TABLE daily_discovery_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_date date NOT NULL,
  category_id uuid REFERENCES categories (id) ON DELETE CASCADE,
  requests bigint NOT NULL DEFAULT 0 CHECK (requests >= 0),
  no_result bigint NOT NULL DEFAULT 0 CHECK (no_result >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- NULL category_id must still dedupe to one 'all categories' row per day, so the
-- uniqueness is an expression index over COALESCE.
CREATE UNIQUE INDEX daily_discovery_metrics_unique
  ON daily_discovery_metrics (metric_date, COALESCE(category_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE INDEX daily_discovery_metrics_category_idx
  ON daily_discovery_metrics (category_id, metric_date);

CREATE TRIGGER daily_discovery_metrics_set_updated_at
  BEFORE UPDATE ON daily_discovery_metrics
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Commercial plans (post-pilot capability; pilot vendors are free per DEC-0006).
CREATE TABLE plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name jsonb NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (code <> ''),
  CHECK (jsonb_typeof(name) = 'object' AND name ?& ARRAY['en', 'fr'])
);

CREATE TRIGGER plans_set_updated_at
  BEFORE UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Entitlements: reusable limit/feature-flag bundles. plan_id links an
-- entitlement to a plan; standalone entitlements (pilot/manual grants) may have
-- plan_id NULL.
CREATE TABLE entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  plan_id uuid REFERENCES plans (id) ON DELETE SET NULL,
  name jsonb NOT NULL,
  limits jsonb NOT NULL DEFAULT '{}'::jsonb,
  feature_flags jsonb NOT NULL DEFAULT '{}'::jsonb,
  effective_from timestamptz,
  effective_to timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (code <> ''),
  CHECK (jsonb_typeof(name) = 'object' AND name ?& ARRAY['en', 'fr']),
  CHECK (effective_from IS NULL OR effective_to IS NULL OR effective_to > effective_from)
);

CREATE INDEX entitlements_plan_id_idx ON entitlements (plan_id);

CREATE TRIGGER entitlements_set_updated_at
  BEFORE UPDATE ON entitlements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Vendor entitlement grants with provenance and validity window.
CREATE TABLE vendor_entitlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id uuid NOT NULL REFERENCES vendors (id) ON DELETE CASCADE,
  entitlement_id uuid NOT NULL REFERENCES entitlements (id) ON DELETE RESTRICT,
  source text NOT NULL DEFAULT 'manual'
    CHECK (source IN ('plan', 'pilot', 'manual')),
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);

CREATE INDEX vendor_entitlements_vendor_id_idx ON vendor_entitlements (vendor_id);
CREATE INDEX vendor_entitlements_entitlement_id_idx ON vendor_entitlements (entitlement_id);
CREATE INDEX vendor_entitlements_active_idx ON vendor_entitlements (vendor_id, starts_at, ends_at);

CREATE TRIGGER vendor_entitlements_set_updated_at
  BEFORE UPDATE ON vendor_entitlements
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Platform configuration: all commercial and policy parameters live here as
-- versioned JSONB values (DEC-0006), never hardcoded. updated_by records the
-- admin responsible; changes should also emit audit_log entries at the app layer.
CREATE TABLE platform_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER platform_config_set_updated_at
  BEFORE UPDATE ON platform_config
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Pilot defaults (all configurable per DEC-0006; not committed commercial terms):
-- - catalogue.free_listing_limit: max published products per store during pilot
-- - platform.default_currency: ISO 4217 display/pricing-entry currency (DEC-0017)
-- - retention.discovery_metrics_days: hot retention for daily aggregates (DEC-0018)
-- - retention.audit_log_days: hot audit retention before archival (DEC-0018)
INSERT INTO platform_config (key, value) VALUES
  ('catalogue.free_listing_limit', '25'::jsonb),
  ('platform.default_currency', '"XAF"'::jsonb),
  ('retention.discovery_metrics_days', '730'::jsonb),
  ('retention.audit_log_days', '365'::jsonb);
