# Data Model

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the data model for the Local Goods Discovery & Vendor Commerce Platform. It describes the PostgreSQL schema, entity relationships, and data structures across all bounded contexts.

### 1.1 Conventions

| Notation | Meaning |
|----------|---------|
| **PK** | Primary key |
| **FK** | Foreign key |
| **JSONB** | JSONB column (PostgreSQL) |
| **TSVECTOR** | Full-text search vector |
| **UUIDv7** | UUID version 7 |
| **PK → FK** | Relationship direction |

---

## 2. Core Entity Relationship Diagram

```
┌─────────────────────┐
│         users       │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ email: CITECITE    │
│ password_hash:     │
│ argon2id           │
│ role: varchar       │
│ status: varchar     │
│ onboarding_status:  │
 │ varchar            │
│ created_at: timestamptz │
│ updated_at: timestamptz │
│ last_login: timestamptz │
│ verification_token: varchar │
│ suspension_reason: varchar │
│ suspended_at: timestamptz │
│ deleted_at: timestamptz │
│                     │
│ 1:N → stores        │
│ 1:N → inquiries     │
│ 1:N → follows       │
│ 1:N → likes         │
│ 1:N → saves         │
│ 1:N → reviews       │
│                     │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│      stores         │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ vendor_id: UUIDv7 FK→users │
│ name: varchar       │
│ description: text   │
│ logo_url: varchar   │
│ location: varchar   │
│ hours: varchar      │
│ is_public: boolean  │
│ status: varchar     │
│ suspended_at: timestamptz │
│ archived_at: timestamptz │
│ created_at: timestamptz │
│ updated_at: timestamptz │
│                     │
│ 1:N → products      │
│ 1:N → categories    │
│                     │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│      products       │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ store_id: UUIDv7 FK→stores │
│ vendor_id: UUIDv7 FK→users │
│ title: varchar      │
│ description: text   │
│ price_cents: integer │
│ currency: varchar   │
│ is_public: boolean  │
│ availability: varchar │
│ category_id: UUIDv7 FK→categories │
│ media_id: UUIDv7 FK→media │
│ is_featured: boolean │
│ published_at: timestamptz │
│ archived_at: timestamptz │
│ deleted_at: timestamptz │
│ created_at: timestamptz │
│ updated_at: timestamptz │
│                     │
│ N:1 → variants      │
│ N:1 → categories    │
│ 1:N → media         │
│ 1:N → reviews       │
│ 1:N → likes         │
│                     │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│     variants        │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ product_id: UUIDv7 FK→products │
│ price_cents: integer │
│ currency: varchar   │
│ attributes: JSONB   │
│ stock: integer      │
│ is_public: boolean  │
│ is_default: boolean │
│                     │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│     categories      │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ parent_id: UUIDv7 FK→categories (self-rel) │
│ name: varchar       │
│ description: text   │
│ attribute_schema: JSONB │
│ is_active: boolean  │
│ sort_order: integer │
│                     │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│      media          │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ vendor_id: UUIDv7 FK→users │
│ entity_type: varchar │
│ entity_id: UUIDv7   │
│ variant_id: UUIDv7 FK→variants │
│ s3_key: varchar     │
│ s3_bucket: varchar  │
│ mime_type: varchar  │
│ width_px: integer   │
│ height_px: integer  │
│ duration_sec: numeric │
│ file_size_bytes: integer │
│ is_primary: boolean │
│ created_at: timestamptz │
│                     │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│    social_graph     │
│ ──────────────────  │
│ follower_id: UUIDv7 FK→users │
│ following_id: UUIDv7 FK→users │
│ created_at: timestamptz │
│                     │
│ PK: (follower_id, following_id) │
│                       │
│ 1:N → likes           │
│ 1:N → saves           │
│ 1:N → comments        │
│                       │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│     reviews         │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ product_id: UUIDv7 FK→products │
│ store_id: UUIDv7 FK→stores │
│ user_id: UUIDv7 FK→users │
│ rating: integer (1-5) │
│ title: varchar      │
│ content: text       │
│ is_verified_only: boolean │
│ moderation_status: varchar │
│ created_at: timestamptz │
│ updated_at: timestamptz │
│                     │
│ 1:N → helpful_votes │
│                       │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│    inquiries        │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ entity_type: varchar │
│ entity_id: UUIDv7   │
│ user_id: UUIDv7 FK→users │
│ wa_id: varchar      │
│ status: varchar     │
│ created_at: timestamptz │
│ resolved_at: timestamptz │
│ abandoned_at: timestamptz │
│ sale_confirmed_at: timestamptz │
│ abandoned: boolean  │
│ sale_reported: boolean │
│                     │
└─────────────────────┘
                       │
                       │ 1:N
                       ▼
┌─────────────────────┐
│    audit_log        │
│ ──────────────────  │
│ id: UUIDv7 PK       │
│ entity_type: varchar │
│ entity_id: UUIDv7   │
│ action: varchar     │
│ old_values: JSONB   │
│ new_values: JSONB   │
│ changed_by: UUIDv7 FK→users │
│ changed_at: timestamptz │
│                     │
└─────────────────────┘
```

---

## 3. Entity Details

### 3.1 Users Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `email` | CITECITE | NOT NULL, UNIQUE | Lowercased |
| `password_hash` | varchar(255) | NOT NULL | Argon2id hash |
| `role` | varchar(50) | NOT NULL | Default: 'customer' |
| `status` | varchar(50) | NOT NULL | Default: 'unverified'; values: unverified, active, suspended, deleted |
| `onboarding_status` | varchar(50) | DEFAULT 'pending_verification' | pending_verification, identity_verified, profile_completed, product_added, active |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `updated_at` | timestamptz | NOT NULL, default now() | UTC |
| `last_login` | timestamptz | | UTC |
| `verification_token` | varchar(255) | | Nullable; set on account creation |
| `suspension_reason` | varchar(255) | | Nullable |
| `suspended_at` | timestamptz | | Nullable |
| `deleted_at` | timestamptz | | Nullable; soft delete |

**Indexes**: `idx_users_email` (unique), `idx_users_status`, `idx_users_onboarding_status`, `idx_users_deleted_at`

### 3.2 Stores Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `vendor_id` | UUIDv7 | FK → users, NOT NULL | The user who owns this store; one main store per vendor |
| `name` | varchar(255) | NOT NULL | Store name |
| `description` | text | | Optional |
| `logo_url` | varchar(500) | | Reference to media.id |
| `location` | varchar(255) | | Optional city/region |
| `hours` | varchar(100) | | Optional operating hours |
| `is_public` | boolean | NOT NULL, default true | Visible on platform |
| `status` | varchar(50) | NOT NULL, default 'pending' | pending, active, suspended, archived |
| `suspended_at` | timestamptz | | Nullable |
| `archived_at` | timestamptz | | Nullable |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `updated_at` | timestamptz | NOT NULL, default now() | UTC |

**Constraints**: `chk_one_main_store_per_vendor` — enforced via trigger; no vendor may have more than one store with `is_main_store = true` (or equivalent marker). Main store = first/store with no sub-store marker.

**Indexes**: `idx_stores_vendor_id`, `idx_stores_status`, `idx_stores_is_public`, `idx_stores_vendor_id_status`

### 3.3 Products Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `store_id` | UUIDv7 | FK → stores, NOT NULL | The parent store |
| `vendor_id` | UUIDv7 | FK → users, NOT NULL | The vendor/owner |
| `title` | varchar(500) | NOT NULL | Product title |
| `description` | text | | Optional |
| `price_cents` | integer | NOT NULL, default 0 | Price in smallest currency unit |
| `currency` | varchar(3) | NOT NULL, default 'USD' | ISO 4217 |
| `is_public` | boolean | NOT NULL, default true | Visible on platform |
| `availability` | varchar(50) | NOT NULL, default 'in_stock' | in_stock, out_of_stock, pre_order, discontinued |
| `category_id` | UUIDv7 | FK → categories | Optional; may be NULL for unclassified |
| `media_id` | UUIDv7 | FK → media | Reference to primary media |
| `is_featured` | boolean | NOT NULL, default false | Controlled via feature flag (CON-0018) |
| `published_at` | timestamptz | | Nullable; set on publish |
| `archived_at` | timestamptz | | Nullable; soft delete |
| `deleted_at` | timestamptz | | Nullable; permanent deletion |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `updated_at` | timestamptz | NOT NULL, default now() | UTC |

**Constraints**: `chk_price_non_negative` → `price_cents >= 0`

**Indexes**: `idx_products_store_id`, `idx_products_vendor_id`, `idx_products_category_id`, `idx_products_is_public`, `idx_products_availability`, `idx_products_published_at`, `idx_products_deleted_at`

### 3.4 Variants Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `product_id` | UUIDv7 | FK → products, NOT NULL | Parent product |
| `price_cents` | integer | NOT NULL, default 0 | Variant price |
| `currency` | varchar(3) | NOT NULL, default 'USD' | ISO 4217 |
| `attributes` | JSONB | | Dynamic attributes per category schema |
| `stock` | integer | NOT NULL, default 0 | Stock count; 0 = out of stock |
| `is_public` | boolean | NOT NULL, default true | Visible on platform |
| `is_default` | boolean | NOT NULL, default false | Default variant for product |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `updated_at` | timestamptz | NOT NULL, default now() | UTC |

**Constraints**: `chk_stock_non_negative` → `stock >= 0`; `chk_at_least_default_variant` → at least one variant per product has `is_default = true`

**Indexes**: `idx_variants_product_id`, `idx_variants_is_default`, `idx_variants_is_public`

### 3.5 Categories Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `parent_id` | UUIDv7 | FK → categories (self-rel) | Nullable; for hierarchical categories |
| `name` | varchar(255) | NOT NULL | Category name |
| `description` | text | | Optional |
| `attribute_schema` | JSONB | NOT NULL, default '{}' | JSON Schema validating product/variant attributes |
| `is_active` | boolean | NOT NULL, default true | Inactive categories excluded from browse |
| `sort_order` | integer | NOT NULL, default 0 | Display order |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `updated_at` | timestamptz | NOT NULL, default now() | UTC |

**Constraints**: `chk_no_circular_references` → prevented via trigger; `chk_attribute_schema_valid` → validated before insert/update

**Indexes**: `idx_categories_parent_id`, `idx_categories_is_active`, `idx_categories_sort_order`

### 3.6 Media Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `vendor_id` | UUIDv7 | FK → users | uploader; Nullable (system-generated) |
| `entity_type` | varchar(50) | NOT NULL | 'product', 'store', 'banner', 'avatar', etc. |
| `entity_id` | UUIDv7 | NOT NULL | Referenced entity |
| `variant_id` | UUIDv7 | FK → variants | Nullable; per-variant media |
| `s3_key` | varchar(1000) | NOT NULL | S3/MinIO/R2 key |
| `s3_bucket` | varchar(255) | NOT NULL | Bucket name |
| `mime_type` | varchar(100) | NOT NULL | e.g., 'image/jpeg', 'video/mp4' |
| `width_px` | integer | | Nullable |
| `height_px` | integer | | Nullable |
| `duration_sec` | numeric(8,3) | | Nullable; for video. Fractional seconds as measured by Cloudinary (migration 0021, DEC-0037) |
| `file_size_bytes` | integer | NOT NULL | |
| `is_primary` | boolean | NOT NULL, default false | Primary product image/video |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `updated_at` | timestamptz | NOT NULL, default now() | UTC |

**Constraints**: `chk_valid_mime_type` → whitelisted list; `chk_image_or_video` → either image or video dimensions/duration present

**Indexes**: `idx_media_entity_type`, `idx_media_vendor_id`, `idx_media_is_primary`, `idx_media_entity_id`

### 3.7 Social Graph Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `follower_id` | UUIDv7 | FK → users, PK | The user who follows |
| `following_id` | UUIDv7 | FK → users, PK | The user being followed |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |

**Constraints**: `chk_no_self_follow` → `follower_id != following_id`; prevented via trigger

**Indexes**: `idx_social_follower`, `idx_social_following`, `idx_social_unique_follow` (partial unique index where not exists) — actually a composite PK handles uniqueness.

### 3.8 Reviews Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `product_id` | UUIDv7 | FK → products | Nullable; one of product_id or store_id must be set |
| `store_id` | UUIDv7 | FK → stores | Nullable; one of product_id or store_id must be set |
| `user_id` | UUIDv7 | FK → users, NOT NULL | The reviewer |
| `rating` | integer | NOT NULL, CHECK (rating >= 1 AND rating <= 5) | 1–5 star rating |
| `title` | varchar(255) | | Optional |
| `content` | text | | Optional |
| `is_verified_only` | boolean | NOT NULL, default false | Only verified purchasers can review |
| `moderation_status` | varchar(50) | NOT NULL, default 'pending' | pending, approved, flagged, removed |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `updated_at` | timestamptz | NOT NULL, default now() | UTC |

**Constraints**: `chk_product_or_store` → `(product_id IS NOT NULL) != (store_id IS NOT NULL)`; exactly one must be set

**Indexes**: `idx_reviews_product_id`, `idx_reviews_store_id`, `idx_reviews_user_id`, `idx_reviews_moderation_status`

### 3.9 Inquiries Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `entity_type` | varchar(50) | NOT NULL | 'product' or 'store' |
| `entity_id` | UUIDv7 | NOT NULL | Referenced product or store |
| `user_id` | UUIDv7 | FK → users | The inquirer (may be anonymous; FK allows NULL with wa_id) |
| `wa_id` | varchar(100) | | WhatsApp ID; set when inquirer is authenticated |
| `status` | varchar(50) | NOT NULL, default 'pending' | pending, active, resolved, abandoned, escalated, closed, sale_confirmed |
| `created_at` | timestamptz | NOT NULL, default now() | UTC |
| `resolved_at` | timestamptz | | Nullable |
| `abandoned_at` | timestamptz | | Nullable; set after TTL (default 48h) |
| `sale_confirmed_at` | timestamptz | | Nullable; vendor-reported |
| `abandoned` | boolean | NOT NULL, default false | |
| `sale_reported` | boolean | NOT NULL, default false | Vendor confirmed sale |

**Constraints**: `chk_entity_type_valid` → `entity_type IN ('product', 'store')`

**Indexes**: `idx_inquiries_entity_type`, `idx_inquiries_entity_id`, `idx_inquiries_status`, `idx_inquiries_wa_id`

### 3.10 Audit Log Table

| Column | Type | Constraints | Notes |
|--------|------|-------------|-------|
| `id` | UUIDv7 | PK | Primary identifier |
| `entity_type` | varchar(100) | NOT NULL | e.g., 'product', 'user', 'store' |
| `entity_id` | UUIDv7 | NOT NULL | The entity affected |
| `action` | varchar(100) | NOT NULL | e.g., 'create', 'update', 'delete, 'suspend', 'archive' |
| `old_values` | JSONB | | State before change |
| `new_values` | JSONB | | State after change |
| `changed_by` | UUIDv7 | FK → users | Nullable; system for auto-actions |
| `changed_at` | timestamptz | NOT NULL, default now() | UTC |

**Indexes**: `idx_audit_log_entity`, `idx_audit_log_changed_at`, `idx_audit_log_action`

---

## 4. Entity-Relationship Summary

| Entity | PK | FK Relationships | Key Attributes |
|--------|-----|------------------|----------------|
| **users** | id | stores.vendor_id, inquiries.user_id, reviews.user_id, social_graph.follower_id/following_id, audit_log.changed_by | onboarding_status, status, verification_token |
| **stores** | id | vendor_id → users.id; products.store_id → stores.id | vendor_id (unique per vendor for main store), is_public, status |
| **products** | id | store_id → stores.id; vendor_id → users.id; category_id → categories.id; media_id → media.id; variants.product_id → variants.id | title, price_cents, availability, is_featured, published_at |
| **variants** | id | product_id → products.id | attributes (JSONB), stock, is_default, price_cents |
| **categories** | id | parent_id → categories.id (self) | attribute_schema (JSONB), is_active, sort_order |
| **media** | id | vendor_id → users.id (optional); entity_type + entity_id references | s3_key, s3_bucket, mime_type, is_primary |
| **social_graph** | composite PK (follower_id, following_id) | follower_id → users.id; following_id → users.id | — |
| **reviews** | id | product_id → products.id; store_id → stores.id; user_id → users.id | rating 1–5, moderation_status |
| **inquiries** | id | entity_type, entity_id → products/stores; user_id → users.id (optional) | wa_id, status, sale_reported |
| **audit_log** | id | entity_type + entity_id (polymorphic); changed_by → users.id | action, old_values, new_values |

---

## 5. Index Strategy

| Index Name | Table | Columns | Type | Purpose |
|------------|-------|---------|------|---------|
| `idx_users_email` | users | email | UNIQUE | Fast lookup by email |
| `idx_users_status` | users | status | BTREE | Filter by account status |
| `idx_users_onboarding_status` | users | onboarding_status | BTREE | Filter by onboarding progress |
| `idx_stores_vendor_id` | stores | vendor_id | BTREE | Find all stores by vendor |
| `idx_stores_status` | stores | status | BTREE | Filter by store status |
| `idx_products_store_id` | products | store_id | BTREE | Products in a store |
| `idx_products_vendor_id` | products | vendor_id | BTREE | Products by vendor |
| `idx_products_category_id` | products | category_id | BTREE | Products by category |
| `idx_products_is_public` | products | is_public | BTREE | Public products only |
| `idx_products_availability` | products | availability | BTREE | Filter by stock status |
| `idx_products_published_at` | products | published_at | BTREE | Timeline queries |
| `idx_variants_product_id` | variants | product_id | BTREE | Variants per product |
| `idx_variants_is_default` | variants | is_default | BTREE | Default variant lookups |
| `idx_categories_parent_id` | categories | parent_id | BTREE | Hierarchical queries |
| `idx_categories_is_active` | categories | is_active | BTREE | Active categories only |
| `idx_media_entity_type` | media | entity_type | BTREE | Media by type |
| `idx_media_vendor_id` | media | vendor_id | BTREE | Vendor's media |
| `idx_media_is_primary` | media | is_primary | BTREE | Primary media per entity |
| `idx_social_follower` | social_graph | follower_id | BTREE | Who someone follows |
| `idx_social_following` | social_graph | following_id | BTREE | Who follows someone |
| `idx_reviews_product_id` | reviews | product_id | BTREE | Product reviews |
| `idx_reviews_store_id` | reviews | store_id | BTREE | Store reviews |
| `idx_reviews_moderation_status` | reviews | moderation_status | BTREE | Moderation queue |
| `idx_inquiries_entity_type` | inquiries | entity_type | BTREE | Inquiries by type |
| `idx_inquiries_entity_id` | inquiries | entity_id | BTREE | Inquiries per entity |
| `idx_inquiries_status` | inquiries | status | BTREE | Inquiry status filtering |
| `idx_audit_log_entity` | audit_log | entity_type, entity_id | BTREE | Audit by entity |
| `idx_audit_log_changed_at` | audit_log | changed_at | BTREE | Temporal audit queries |

**Partial indexes** where applicable for performance (e.g., `idx_products_is_public WHERE is_public = true`).

---

## 6. Triggers

| Trigger Name | Table | When | Action |
|--------------|-------|------|--------|
| `trg_users_before_insert` | users | BEFORE INSERT | Lowercase email; set default status |
| `trg_stores_one_main_per_vendor` | stores | BEFORE INSERT/UPDATE | Ensure vendor has exactly one main store; raise error if violated |
| `trg_categories_no_circular_refs` | categories | BEFORE UPDATE | Prevent circular parent_id references via recursive check |
| `trg_categories_attribute_schema_valid` | categories | BEFORE INSERT/UPDATE | Validate attribute_schema is valid JSON Schema |
| `trg_products_price_non_negative` | products | BEFORE INSERT/UPDATE | Ensure price_cents >= 0 |
| `trg_variants_stock_non_negative` | variants | BEFORE INSERT/UPDATE | Ensure stock >= 0 |
| `trg_variants_at_least_one_default` | variants | BEFORE INSERT/UPDATE | Ensure at least one variant per product has is_default = true |
| `trg_products_soft_delete` | products | BEFORE UPDATE SET deleted_at | Soft delete: set deleted_at instead of hard delete; preserve row |
| `trg_stores_soft_delete` | stores | BEFORE UPDATE SET archived_at | Soft delete: set archived_at instead of hard delete |
| `trg_audit_log_on_change` | products, stores, users, categories | AFTER UPDATE/DELETE | Append old/new values + action to audit_log; handle changed_by = system |

---

## 7. Data Model — Notes

- All major entities use UUIDv7 for global uniqueness and ordering
- Soft delete pattern via `deleted_at` / `archived_at`; no hard deletes for core business entities
- JSONB used for dynamic category attributes and variant attributes; validated against JSON Schema
- All timestamps stored in UTC; client converts to locale for display
- No binaries in DB; media references via UUID → media table → object storage (S3/R2/CDN)
- Audit log append-only; triggered on sensitive tables (products, stores, users)
- Category hierarchy is self-referential; circular references prevented at DB level
- Inquiries support both authenticated (user_id) and anonymous (wa_id) inquirers

---

## 8. Cross-References

| Document | Purpose |
|----------|---------|
| [database-schema.md](database-schema.md) | Physical schema details (tables, columns, types, constraints) |
| [data-integrity.md](data-integrity.md) | Integrity rules and business logic |
| [permissions-model.md](permissions-model.md) | Authorization model and RLS policies |
| [non-functional-requirements.md](non-functional-requirements.md) | NFR-XXXX impacting schema design (partitioning, connection pool) |
| [decision-log.md](../00-governance/decision-log.md) | DEC-XXXX affecting data model (UUIDv7, soft delete, JSONB) |

*Data model evolves with schema changes. Update this document when tables, columns, or constraints change.*