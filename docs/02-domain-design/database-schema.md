# Database Schema

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document provides the physical database schema for the Local Goods Discovery & Vendor Commerce Platform. It defines table structures, column types, constraints, and indexes for the PostgreSQL database.

> **Implementation note (updated 2026-12-18, task T3):** The runnable pilot schema is the ordered versioned migration set in `backend/db/migrations/`: [`0001_core.up.sql`](../../backend/db/migrations/0001_core.up.sql) (pgcrypto, `set_updated_at`, `audit_row_change` helpers), [`0002_identity.up.sql`](../../backend/db/migrations/0002_identity.up.sql) (users, user_profiles, auth_credentials, refresh_sessions, permissions/roles/grant tables, append-only audit_log), [`0003_vendor_store.up.sql`](../../backend/db/migrations/0003_vendor_store.up.sql) (vendors with separate `verification_status`/`certification_status` per DEC-0007, stores with one-main-store partial unique index and same-vendor parent trigger), [`0004_catalogue.up.sql`](../../backend/db/migrations/0004_catalogue.up.sql) (categories with EN/FR `names` jsonb and cycle prevention, category_attribute_definitions, products, product_variants, product_media, media_assets, plus deferred FKs for avatars/store branding/category), [`0005_social_contact.up.sql`](../../backend/db/migrations/0005_social_contact.up.sql) (follows, likes, saves, comments, product/store reviews, contact_clicks, inquiries, reports, moderation_cases, notifications, support_tickets), and [`0006_analytics_billing.up.sql`](../../backend/db/migrations/0006_analytics_billing.up.sql) (events, daily_discovery_metrics, plans, entitlements, vendor_entitlements, seeded platform_config). Each migration has a matching `.down.sql`. The tables establish persistence boundaries only; account, social, review, variant, attribute-management, upload, and API workflows are not implemented. Where this document's target-design sections differ from the migrations, the migration files are authoritative: money is `bigint` minor units + `char(3)` currency per DEC-0017 (not `price_cents` integer with a currency default); product/store media live in `media_assets` + `product_media` rather than a single `media` row; reviews are split into `product_reviews`/`store_reviews`; inquiries use typed `store_id`/`product_id` FKs rather than polymorphic `entity_type`/`entity_id`; social follows target stores, not users; and status values follow the enums listed in the migration CHECK constraints. PostgreSQL stores UUID values in the `UUID` type; UUIDv7 refers to a generation strategy, not a PostgreSQL column type. The configured media provider is Cloudinary; third-party demo images remain external references.

### 1.1 Schema Conventions

| Convention | Description |
|-----------|-------------|
| **Type** | PostgreSQL data type |
| **PK** | Primary key constraint |
| **FK** | Foreign key constraint |
| **NN** | Not-null constraint |
| **UNQ** | Unique constraint |
| **CHK** | Check constraint |
| **INDEX** | Index definition |
| **TRIGGER** | Database trigger name |

---

## 2. Table Definitions

### 2.1 Table: users

```sql
CREATE TABLE users (
    id UUID PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'customer',
    status VARCHAR(50) NOT NULL DEFAULT 'unverified',
    onboarding_status VARCHAR(50) NOT NULL DEFAULT 'pending_verification',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login TIMESTAMPTZ,
    verification_token VARCHAR(255),
    suspension_reason VARCHAR(255),
    suspended_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

-- Indexes
CREATE UNIQUE INDEX idx_users_email ON users (email);
CREATE INDEX idx_users_status ON users (status);
CREATE INDEX idx_users_onboarding_status ON users (onboarding_status);
CREATE INDEX idx_users_deleted_at ON users (deleted_at);

-- Triggers
CREATE TRIGGER trg_users_before_insert
    BEFORE INSERT ON users
    FOR EACH ROW EXECUTE FUNCTION trg_users_before_insert();

CREATE TRIGGER trg_audit_log_on_change
    AFTER UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.2 Table: stores

```sql
CREATE TABLE stores (
    id UUID PRIMARY KEY,
    vendor_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    logo_url VARCHAR(500),
    location VARCHAR(255),
    hours VARCHAR(100),
    is_public BOOLEAN NOT NULL DEFAULT true,
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    suspended_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_stores_vendor_id ON stores (vendor_id);
CREATE INDEX idx_stores_status ON stores (status);
CREATE INDEX idx_stores_is_public ON stores (is_public);
CREATE INDEX idx_stores_vendor_id_status ON stores (vendor_id, status);

-- Triggers
CREATE TRIGGER trg_stores_one_main_per_vendor
    BEFORE INSERT OR UPDATE ON stores
    FOR EACH ROW EXECUTE FUNCTION trg_stores_one_main_per_vendor();

CREATE TRIGGER trg_stores_soft_delete
    BEFORE UPDATE ON stores
    FOR EACH ROW WHEN (NEW.status = 'archived' AND OLD.status != 'archived')
    EXECUTE FUNCTION trg_stores_soft_delete();

CREATE TRIGGER trg_audit_log_on_change
    AFTER INSERT OR UPDATE OR DELETE ON stores
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.3 Table: products

```sql
CREATE TABLE products (
    id UUID PRIMARY KEY,
    store_id UUID NOT NULL REFERENCES stores(id),
    vendor_id UUID NOT NULL REFERENCES users(id),
    title VARCHAR(500) NOT NULL,
    description TEXT,
    price_amount BIGINT NOT NULL CHECK (price_amount >= 0),
    currency VARCHAR(3) NOT NULL,
    is_public BOOLEAN NOT NULL DEFAULT true,
    availability VARCHAR(50) NOT NULL DEFAULT 'in_stock',
    category_id UUID REFERENCES categories(id),
    media_id UUID REFERENCES media(id),
    is_featured BOOLEAN NOT NULL DEFAULT false,
    published_at TIMESTAMPTZ,
    archived_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_products_store_id ON products (store_id);
CREATE INDEX idx_products_vendor_id ON products (vendor_id);
CREATE INDEX idx_products_category_id ON products (category_id);
CREATE INDEX idx_products_is_public ON products (is_public);
CREATE INDEX idx_products_availability ON products (availability);
CREATE INDEX idx_products_published_at ON products (published_at);
CREATE INDEX idx_products_deleted_at ON products (deleted_at);

-- Triggers
CREATE TRIGGER trg_products_price_non_negative
    BEFORE INSERT OR UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION trg_products_price_non_negative();

CREATE TRIGGER trg_products_soft_delete
    BEFORE UPDATE ON products
    FOR EACH ROW WHEN (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL)
    EXECUTE FUNCTION trg_products_soft_delete();

CREATE TRIGGER trg_audit_log_on_change
    AFTER INSERT OR UPDATE OR DELETE ON products
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.4 Table: variants

```sql
CREATE TABLE variants (
    id UUID PRIMARY KEY,
    product_id UUID NOT NULL REFERENCES products(id),
    price_amount BIGINT NOT NULL CHECK (price_amount >= 0),
    currency VARCHAR(3) NOT NULL,
    attributes JSONB NOT NULL DEFAULT '{}',
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    is_public BOOLEAN NOT NULL DEFAULT true,
    is_default BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_variants_product_id ON variants (product_id);
CREATE INDEX idx_variants_is_default ON variants (is_default);
CREATE INDEX idx_variants_is_public ON variants (is_public);

-- Constraints & Triggers
CREATE TRIGGER trg_variants_at_least_one_default
    BEFORE INSERT OR UPDATE ON variants
    FOR EACH ROW WHEN (NEW.is_default = true)
    EXECUTE FUNCTION trg_variants_at_least_one_default();

CREATE TRIGGER trg_audit_log_on_change
    AFTER INSERT OR UPDATE OR DELETE ON variants
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.5 Table: categories

```sql
CREATE TABLE categories (
    id UUID PRIMARY KEY,
    parent_id UUID REFERENCES categories(id),
    name VARCHAR(255) NOT NULL,
    description TEXT,
    attribute_schema JSONB NOT NULL DEFAULT '{}',
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_categories_parent_id ON categories (parent_id);
CREATE INDEX idx_categories_is_active ON categories (is_active);
CREATE INDEX idx_categories_sort_order ON categories (sort_order);

-- Triggers
CREATE TRIGGER trg_categories_no_circular_refs
    BEFORE UPDATE ON categories
    FOR EACH ROW EXECUTE FUNCTION trg_categories_no_circular_refs();

CREATE TRIGGER trg_categories_attribute_schema_valid
    BEFORE INSERT OR UPDATE ON categories
    FOR EACH ROW EXECUTE FUNCTION trg_categories_attribute_schema_valid();

CREATE TRIGGER trg_audit_log_on_change
    AFTER INSERT OR UPDATE OR DELETE ON categories
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.6 Table: media

```sql
CREATE TABLE media (
    id UUID PRIMARY KEY,
    vendor_id UUID REFERENCES users(id),
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    variant_id UUID REFERENCES variants(id),
    provider VARCHAR(50) NOT NULL CHECK (provider = 'cloudinary'),
    public_id VARCHAR(1000) NOT NULL,
    secure_url TEXT NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    width_px INTEGER,
    height_px INTEGER,
    duration_sec NUMERIC(8, 3),  -- fractional seconds (migration 0021)
    file_size_bytes INTEGER NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_media_entity_type ON media (entity_type);
CREATE INDEX idx_media_vendor_id ON media (vendor_id);
CREATE INDEX idx_media_is_primary ON media (is_primary);
CREATE INDEX idx_media_entity_id ON media (entity_id);

-- Constraints & Triggers
CREATE TRIGGER trg_valid_mime_type
    CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/avif', 'video/mp4', 'video/quicktime', 'video/x-m4v'));

CREATE TRIGGER trg_audit_log_on_change
    AFTER INSERT OR UPDATE OR DELETE ON media
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.7 Table: social_graph

```sql
CREATE TABLE social_graph (
    follower_id UUID NOT NULL REFERENCES users(id),
    following_id UUID NOT NULL REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    PRIMARY KEY (follower_id, following_id)
);

-- Indexes
CREATE INDEX idx_social_follower ON social_graph (follower_id);
CREATE INDEX idx_social_following ON social_graph (following_id);

-- Constraints & Triggers
CREATE TRIGGER trg_no_self_follow
    CHECK (follower_id != following_id);
```

### 2.8 Table: reviews

```sql
CREATE TABLE reviews (
    id UUID PRIMARY KEY,
    product_id UUID REFERENCES products(id),
    store_id UUID REFERENCES stores(id),
    user_id UUID NOT NULL REFERENCES users(id),
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    title VARCHAR(255),
    content TEXT,
    is_verified_only BOOLEAN NOT NULL DEFAULT false,
    moderation_status VARCHAR(50) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_reviews_product_id ON reviews (product_id);
CREATE INDEX idx_reviews_store_id ON reviews (store_id);
CREATE INDEX idx_reviews_user_id ON reviews (user_id);
CREATE INDEX idx_reviews_moderation_status ON reviews (moderation_status);

-- Constraints & Triggers
CREATE TRIGGER trg_product_or_store_check
    CHECK ((product_id IS NOT NULL) != (store_id IS NOT NULL));

CREATE TRIGGER trg_audit_log_on_change
    AFTER INSERT OR UPDATE OR DELETE ON reviews
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.9 Table: inquiries

```sql
CREATE TABLE inquiries (
    id UUID PRIMARY KEY,
    entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('product', 'store')),
    entity_id UUID NOT NULL,
    user_id UUID REFERENCES users(id),
    wa_id VARCHAR(100),
    status VARCHAR(50) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    abandoned_at TIMESTAMPTZ,
    sale_confirmed_at TIMESTAMPTZ,
    abandoned BOOLEAN NOT NULL DEFAULT false,
    sale_reported BOOLEAN NOT NULL DEFAULT false
);

-- Indexes
CREATE INDEX idx_inquiries_entity_type ON inquiries (entity_type);
CREATE INDEX idx_inquiries_entity_id ON inquiries (entity_id);
CREATE INDEX idx_inquiries_status ON inquiries (status);
CREATE INDEX idx_inquiries_wa_id ON inquiries (wa_id);

-- Constraints & Triggers
CREATE TRIGGER trg_audit_log_on_change
    AFTER INSERT OR UPDATE OR DELETE ON inquiries
    FOR EACH ROW EXECUTE FUNCTION trg_audit_log_on_change();
```

### 2.10 Table: audit_log

```sql
CREATE TABLE audit_log (
    id UUID PRIMARY KEY,
    entity_type VARCHAR(100) NOT NULL,
    entity_id UUID NOT NULL,
    action VARCHAR(100) NOT NULL,
    old_values JSONB,
    new_values JSONB,
    changed_by UUID REFERENCES users(id),
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_audit_log_entity ON audit_log (entity_type, entity_id);
CREATE INDEX idx_audit_log_changed_at ON audit_log (changed_at);
CREATE INDEX idx_audit_log_action ON audit_log (action);
```

---

## 3. Schema Summary

| Table | PK | FK Relationships | Key Columns |
|-------|-----|------------------|-------------|
| **users** | id | stores.vendor_id, inquiries.user_id, reviews.user_id, social_graph.follower/following, audit_log.changed_by | email, role, status, onboarding_status |
| **stores** | id | vendor_id → users.id | vendor_id, is_public, status |
| **products** | id | store_id → stores.id; vendor_id → users.id; category_id → categories.id; media_id → media.id | title, price_amount, currency, availability, is_featured |
| **variants** | id | product_id → products.id | attributes (JSONB), stock, is_default |
| **categories** | id | parent_id → categories.id (self) | attribute_schema (JSONB), is_active, sort_order |
| **media** | id | vendor_id → users.id (optional) | entity_type, entity_id, provider, public_id, secure_url, mime_type |
| **social_graph** | composite PK (follower_id, following_id) | follower_id → users.id; following_id → users.id | — |
| **reviews** | id | product_id → products.id; store_id → stores.id; user_id → users.id | rating 1–5, moderation_status |
| **inquiries** | id | entity_type/entity_id → products/stores; user_id → users.id (optional) | wa_id, status |
| **audit_log** | id | entity_type + entity_id (polymorphic); changed_by → users.id | action, old_values, new_values |

---

## 4. Index Strategy Summary

| Index Name | Table | Columns | Type |
|------------|-------|---------|------|
| `idx_users_email` | users | email | UNIQUE |
| `idx_users_status` | users | status | BTREE |
| `idx_users_onboarding_status` | users | onboarding_status | BTREE |
| `idx_users_deleted_at` | users | deleted_at | BTREE |
| `idx_stores_vendor_id` | stores | vendor_id | BTREE |
| `idx_stores_status` | stores | status | BTREE |
| `idx_stores_is_public` | stores | is_public | BTREE |
| `idx_products_store_id` | products | store_id | BTREE |
| `idx_products_vendor_id` | products | vendor_id | BTREE |
| `idx_products_category_id` | products | category_id | BTREE |
| `idx_products_is_public` | products | is_public | BTREE |
| `idx_products_availability` | products | availability | BTREE |
| `idx_products_published_at` | products | published_at | BTREE |
| `idx_products_deleted_at` | products | deleted_at | BTREE |
| `idx_variants_product_id` | variants | product_id | BTREE |
| `idx_variants_is_default` | variants | is_default | BTREE |
| `idx_variants_is_public` | variants | is_public | BTREE |
| `idx_categories_parent_id` | categories | parent_id | BTREE |
| `idx_categories_is_active` | categories | is_active | BTREE |
| `idx_categories_sort_order` | categories | sort_order | BTREE |
| `idx_media_entity_type` | media | entity_type | BTREE |
| `idx_media_vendor_id` | media | vendor_id | BTREE |
| `idx_media_is_primary` | media | is_primary | BTREE |
| `idx_media_entity_id` | media | entity_id | BTREE |
| `idx_social_follower` | social_graph | follower_id | BTREE |
| `idx_social_following` | social_graph | following_id | BTREE |
| `idx_reviews_product_id` | reviews | product_id | BTREE |
| `idx_reviews_store_id` | reviews | store_id | BTREE |
| `idx_reviews_moderation_status` | reviews | moderation_status | BTREE |
| `idx_inquiries_entity_type` | inquiries | entity_type | BTREE |
| `idx_inquiries_entity_id` | inquiries | entity_id | BTREE |
| `idx_inquiries_status` | inquiries | status | BTREE |
| `idx_inquiries_wa_id` | inquiries | wa_id | BTREE |
| `idx_audit_log_entity` | audit_log | entity_type, entity_id | BTREE |
| `idx_audit_log_changed_at` | audit_log | changed_at | BTREE |
| `idx_audit_log_action` | audit_log | action | BTREE |

---

## 5. Trigger Summary

| Trigger Name | Table | Event | Purpose |
|--------------|-------|-------|---------|
| `trg_users_before_insert` | users | BEFORE INSERT | Lowercase email; set default status |
| `trg_stores_one_main_per_vendor` | stores | BEFORE INSERT/UPDATE | Ensure vendor has exactly one main store |
| `trg_stores_soft_delete` | stores | BEFORE UPDATE SET archived_at | Set archived_at on store archival |
| `trg_products_price_non_negative` | products | BEFORE INSERT/UPDATE | Ensure price_amount >= 0 |
| `trg_products_soft_delete` | products | BEFORE UPDATE SET deleted_at | Soft delete: set deleted_at instead of hard delete |
| `trg_variants_at_least_one_default` | variants | BEFORE INSERT/UPDATE | Ensure at least one default variant per product |
| `trg_categories_no_circular_refs` | categories | BEFORE UPDATE | Prevent circular parent_id references |
| `trg_categories_attribute_schema_valid` | categories | BEFORE INSERT/UPDATE | Validate attribute_schema is valid JSON Schema |
| `trg_valid_mime_type` | media | CHECK | Validate MIME type whitelist |
| `trg_audit_log_on_change` | products, stores, users, categories | AFTER INSERT/UPDATE/DELETE | Append change to audit_log |

---

## 6. Cross-References

| Document | Purpose |
|----------|---------|
| [data-model.md](data-model.md) | Entity-relationship overview and attribute details |
| [data-integrity.md](data-integrity.md) | Business integrity rules and constraints |
| [permissions-model.md](permissions-model.md) | Row-level security policies |
| [non-functional-requirements.md](../01-product/non-functional-requirements.md) | NFR-XXXX impacting schema (connection pool, partitioning) |
| [decision-log.md](../00-governance/decision-log.md) | DEC-XXXX affecting schema design (UUID, soft delete, JSONB) |

*Schema evolves with approved decisions. Update this document when tables, columns, or constraints change.*
