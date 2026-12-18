-- 0005_social_contact: social graph, engagement, reviews, contact/inquiry
-- tracking, reports, moderation cases, notifications, and support tickets.
-- Discovery and contact only (DEC-0002): no orders, carts, payments, or delivery.

-- Follows are user -> store (vendor follow), not user -> user.
CREATE TABLE follows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX follows_active_unique
  ON follows (user_id, store_id)
  WHERE deleted_at IS NULL;

CREATE INDEX follows_user_id_idx ON follows (user_id);
CREATE INDEX follows_store_id_idx ON follows (store_id);

-- Polymorphic engagement targets are constrained to catalogue entities.
CREATE TABLE likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('product', 'post')),
  target_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX likes_active_unique
  ON likes (user_id, target_type, target_id)
  WHERE deleted_at IS NULL;

CREATE INDEX likes_target_idx ON likes (target_type, target_id);

CREATE TABLE saves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('product', 'post')),
  target_id uuid NOT NULL,
  folder text, -- optional private organisation of saved items
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX saves_active_unique
  ON saves (user_id, target_type, target_id)
  WHERE deleted_at IS NULL;

CREATE INDEX saves_user_id_idx ON saves (user_id);
CREATE INDEX saves_target_idx ON saves (target_type, target_id);

CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  target_type text NOT NULL CHECK (target_type IN ('product', 'post')),
  target_id uuid NOT NULL,
  body text NOT NULL CHECK (body <> ''),
  status text NOT NULL DEFAULT 'visible'
    CHECK (status IN ('visible', 'hidden', 'removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX comments_target_idx ON comments (target_type, target_id);
CREATE INDEX comments_user_id_idx ON comments (user_id);

CREATE TRIGGER comments_set_updated_at
  BEFORE UPDATE ON comments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Reviews are split by target so each carries a real FK (no polymorphic target).
-- At most one non-deleted review per user per target; re-review after moderation
-- removal is handled by the deleted_at/status lifecycle, not hard deletes.
CREATE TABLE product_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES products (id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text,
  body text,
  status text NOT NULL DEFAULT 'visible'
    CHECK (status IN ('visible', 'hidden', 'removed')),
  edited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX product_reviews_one_active_per_user
  ON product_reviews (user_id, product_id)
  WHERE deleted_at IS NULL AND status <> 'removed';

CREATE INDEX product_reviews_product_id_idx ON product_reviews (product_id);
CREATE INDEX product_reviews_user_id_idx ON product_reviews (user_id);

CREATE TRIGGER product_reviews_set_updated_at
  BEFORE UPDATE ON product_reviews
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE store_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE RESTRICT,
  store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title text,
  body text,
  status text NOT NULL DEFAULT 'visible'
    CHECK (status IN ('visible', 'hidden', 'removed')),
  edited_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE UNIQUE INDEX store_reviews_one_active_per_user
  ON store_reviews (user_id, store_id)
  WHERE deleted_at IS NULL AND status <> 'removed';

CREATE INDEX store_reviews_store_id_idx ON store_reviews (store_id);
CREATE INDEX store_reviews_user_id_idx ON store_reviews (user_id);

CREATE TRIGGER store_reviews_set_updated_at
  BEFORE UPDATE ON store_reviews
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Contact clicks: WhatsApp click-to-chat and similar contact events. Identified
-- users link via user_id; anonymous visitors via anonymous_session_id. AI must
-- not infer sales from clicks alone (DEC-0005).
CREATE TABLE contact_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  anonymous_session_id text,
  target_type text NOT NULL CHECK (target_type IN ('product', 'store')),
  target_id uuid NOT NULL,
  store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  dedupe_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (user_id IS NOT NULL OR anonymous_session_id IS NOT NULL)
);

CREATE UNIQUE INDEX contact_clicks_dedupe_unique
  ON contact_clicks (dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX contact_clicks_store_id_idx ON contact_clicks (store_id);
CREATE INDEX contact_clicks_target_idx ON contact_clicks (target_type, target_id);
CREATE INDEX contact_clicks_created_at_idx ON contact_clicks (created_at);

-- Vendor inquiries/outcomes. Status lifecycle follows state-machines.md §6
-- (new/in_discussion/confirmed_sale/not_sold/unknown are the pilot set).
CREATE TABLE inquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  product_id uuid REFERENCES products (id) ON DELETE SET NULL,
  customer_user_id uuid REFERENCES users (id) ON DELETE SET NULL,
  source_contact_click_id uuid REFERENCES contact_clicks (id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_discussion', 'confirmed_sale', 'not_sold', 'unknown')),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX inquiries_store_id_idx ON inquiries (store_id);
CREATE INDEX inquiries_product_id_idx ON inquiries (product_id);
CREATE INDEX inquiries_customer_user_id_idx ON inquiries (customer_user_id);
CREATE INDEX inquiries_status_idx ON inquiries (status);
CREATE INDEX inquiries_deleted_at_idx ON inquiries (deleted_at);

CREATE TRIGGER inquiries_set_updated_at
  BEFORE UPDATE ON inquiries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- User-submitted reports feeding moderation cases.
CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  reason text NOT NULL CHECK (reason <> ''),
  details text,
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_review', 'resolved', 'dismissed')),
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reports_target_idx ON reports (target_type, target_id);
CREATE INDEX reports_status_idx ON reports (status);
CREATE INDEX reports_reporter_user_id_idx ON reports (reporter_user_id);

CREATE TRIGGER reports_set_updated_at
  BEFORE UPDATE ON reports
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Moderation cases: one report may spawn a case; cases carry assignment and the
-- resolution action taken.
CREATE TABLE moderation_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid REFERENCES reports (id) ON DELETE SET NULL,
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  state text NOT NULL DEFAULT 'open'
    CHECK (state IN ('open', 'assigned', 'resolved', 'escalated', 'appealed')),
  assigned_to uuid REFERENCES users (id) ON DELETE SET NULL,
  resolution_action text NOT NULL DEFAULT 'none'
    CHECK (resolution_action IN ('none', 'edit_request', 'hide', 'remove', 'warn', 'suspend')),
  resolution_notes text,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX moderation_cases_state_idx ON moderation_cases (state);
CREATE INDEX moderation_cases_assigned_to_idx ON moderation_cases (assigned_to);
CREATE INDEX moderation_cases_target_idx ON moderation_cases (target_type, target_id);

CREATE TRIGGER moderation_cases_set_updated_at
  BEFORE UPDATE ON moderation_cases
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- In-app notifications. title/body are i18n jsonb; dedupe_key prevents duplicate
-- emissions for the same logical event.
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  type text NOT NULL,
  title jsonb NOT NULL,
  body jsonb NOT NULL DEFAULT '{}'::jsonb,
  link text,
  read_at timestamptz,
  dedupe_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (jsonb_typeof(title) = 'object' AND title ?& ARRAY['en', 'fr']),
  CHECK (jsonb_typeof(body) = 'object')
);

CREATE UNIQUE INDEX notifications_dedupe_unique
  ON notifications (dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX notifications_user_id_idx ON notifications (user_id);
CREATE INDEX notifications_unread_idx ON notifications (user_id)
  WHERE read_at IS NULL;

-- Support tickets (platform support, distinct from vendor inquiries).
CREATE TABLE support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  category text NOT NULL,
  subject text NOT NULL CHECK (subject <> ''),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX support_tickets_user_id_idx ON support_tickets (user_id);
CREATE INDEX support_tickets_status_idx ON support_tickets (status);

CREATE TRIGGER support_tickets_set_updated_at
  BEFORE UPDATE ON support_tickets
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
