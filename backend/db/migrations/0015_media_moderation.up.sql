-- 0015_media_moderation: permission key for media moderation (task T10) and a
-- 'mock' provider value for the local development media adapter.
--
-- media.moderate guards PATCH /api/v1/admin/media/:id (approve/reject) and
-- DELETE on other users' assets. It is seeded for moderator/admin/super_admin,
-- mirroring catalogue.moderate (0002). Vendors moderate nothing; owners manage
-- only their own assets.
--
-- The media_assets.provider CHECK is widened to allow 'mock' so rows created
-- through the dev-only mock provider (used when Cloudinary credentials are
-- absent) are honestly labeled. Production deployments must configure real
-- CLOUDINARY_* credentials; the media module refuses the mock provider when
-- NODE_ENV=production.

INSERT INTO permissions (key, description) VALUES
  ('media.moderate', 'Approve or reject uploaded media assets (moderation gate before catalogue attach)')
ON CONFLICT (key) DO NOTHING;

INSERT INTO role_permissions (role_key, permission_key) VALUES
  ('moderator',   'media.moderate'),
  ('admin',       'media.moderate'),
  ('super_admin', 'media.moderate')
ON CONFLICT DO NOTHING;

ALTER TABLE media_assets DROP CONSTRAINT media_assets_provider_check;
ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_provider_check
  CHECK (provider IN ('cloudinary', 'mock'));
