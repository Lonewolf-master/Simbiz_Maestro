-- 0010_catalogue_permissions: permission key for the admin taxonomy seed
-- endpoints introduced by the catalogue module (T6). Vendor product writes
-- reuse the existing `catalogue.write` key (0002) and publish/unpublish
-- additionally requires `store.publish` ("publish or unpublish own store and
-- products"). Product moderation approval remains Wave K (`catalogue.moderate`
-- / `moderation.review` already exist).

INSERT INTO permissions (key, description) VALUES
  ('admin.catalogue_manage', 'Manage categories and category attribute definitions (admin taxonomy endpoints)');

INSERT INTO role_permissions (role_key, permission_key) VALUES
  ('admin',       'admin.catalogue_manage'),
  ('super_admin', 'admin.catalogue_manage');
