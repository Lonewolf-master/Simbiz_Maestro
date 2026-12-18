-- Revert 0015_media_moderation.

DELETE FROM role_permissions WHERE permission_key = 'media.moderate';
DELETE FROM permissions WHERE key = 'media.moderate';

-- Fold mock-provider rows back to 'cloudinary' before restoring the original
-- CHECK. product_media/media FKs are unaffected (no rows are deleted).
UPDATE media_assets SET provider = 'cloudinary' WHERE provider = 'mock';

ALTER TABLE media_assets DROP CONSTRAINT media_assets_provider_check;
ALTER TABLE media_assets
  ADD CONSTRAINT media_assets_provider_check
  CHECK (provider IN ('cloudinary'));
