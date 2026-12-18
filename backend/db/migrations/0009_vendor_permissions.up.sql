-- 0009_vendor_permissions: permission keys for the vendor module (T5), the
-- self-declared onboarding payload column on vendors, and the pilot feature
-- flag gating sub-store exposure (TODO-0005 / ODP gates).
--
-- vendors.application stores the self-declared business information captured at
-- onboarding (category interest, contact details, location extras, consent
-- flags) as submitted by the applicant. Verification evidence policy is still
-- Open (ODP-0005): this is self-declared data for later admin review, not
-- verified documentation. DEC-0007 fields (verification_status,
-- certification_status) remain untouched and separate.

INSERT INTO permissions (key, description) VALUES
  ('vendor.onboard', 'Submit a vendor onboarding application and view its status'),
  ('vendor.manage',  'View and update own vendor profile');

INSERT INTO role_permissions (role_key, permission_key) VALUES
  ('user',       'vendor.onboard'),
  ('vendor',     'vendor.onboard'),
  ('vendor',     'vendor.manage'),
  ('admin',      'vendor.onboard'),
  ('admin',      'vendor.manage'),
  ('super_admin','vendor.onboard'),
  ('super_admin','vendor.manage');

ALTER TABLE vendors
  ADD COLUMN application jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Sub-store pilot exposure is an Open decision (TODO-0005). Default DISABLED:
-- the full sub-store API exists but parent_id creation and public sub-store
-- URLs return FEATURE_DISABLED until the flag is flipped by an admin with
-- config.manage. Stored as jsonb boolean to match platform_config conventions.
INSERT INTO platform_config (key, value) VALUES
  ('feature.substores', 'false'::jsonb)
ON CONFLICT (key) DO NOTHING;
