# Data Integrity

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the data integrity rules and business logic constraints for the Local Goods Discovery & Vendor Commerce Platform. It covers referential integrity, business rules enforcement, soft delete patterns, and auditability.

### 1.1 Integrity Conventions

| Symbol | Meaning |
|--------|---------|
| **→** | Implies enforced by |
| **⟷** | Equivalent to |
| **[Trigger]** | Database trigger enforcing rule |
| **[Application]** | Rule enforced in application code |
| **[Policy]** | Policy/ruleset enforced via OPA/Cedar |

---

## 2. Referential Integrity

### 2.1 Foreign Key Constraints

| Table | Column | Reference | On Delete | Notes |
|-------|--------|-----------|-----------|-------|
| **stores** | vendor_id | users(id) | RESTRICT | Vendor must exist; cannot delete user with active stores |
| **products** | store_id | stores(id) | RESTRICT | Store must exist; cascade not permitted |
| **products** | vendor_id | users(id) | RESTRICT | Vendor must exist |
| **products** | category_id | categories(id) | SET NULL | Category may be deleted; products become unclassified |
| **products** | media_id | media(id) | SET NULL | Media may be deleted; product loses primary image |
| **variants** | product_id | products(id) | CASCADE | Product deleted → variants deleted |
| **categories** | parent_id | categories(id) | RESTRICT | Self-reference; prevent orphaned subcategories |
| **media** | vendor_id | users(id) | SET NULL | Vendor deleted; media remains as system-generated |
| **media** | entity_id | products.id or stores.id | RESTRICT | Must reference existing entity |
| **variants** | id | (inherited) | — | See variants CASCADE above |
| **reviews** | product_id | products(id) | SET NULL | Product deleted; review retains row but loses link |
| **reviews** | store_id | stores(id) | SET NULL | Store deleted; review retains row but loses link |
| **reviews** | user_id | users(id) | RESTRICT | Review must have an author |
| **inquiries** | entity_id | products.id or stores.id | RESTRICT | Inquiry must reference existing entity |
| **inquiries** | user_id | users(id) | SET NULL | Inquirer may be anonymous; FK allows NULL with wa_id |
| **social_graph** | follower_id | users(id) | RESTRICT | Cannot delete user with followers without handling |
| **social_graph** | following_id | users(id) | RESTRICT | Cannot delete user being followed without handling |
| **audit_log** | changed_by | users(id) | SET NULL | System action; changed_by may be system |

### 2.2 Exclusion of Hard Deletes

| Entity | Deletion Policy | Reason |
|--------|----------------|--------|
| **users** | Soft delete only (`deleted_at` set) | Preserve audit trail; anonymize data per privacy constraints |
| **stores** | Soft delete only (`archived_at` set) | Retain business history; vendor may reinstate |
| **products** | Soft delete only (`deleted_at` set) | Retain catalog history; products may be restored |
| **variants** | Cascade on product delete | Product-variant ownership |
| **reviews** | Soft delete via moderation status | `moderation_status = 'removed'`; row preserved |
| **inquiries** | Status-based | Status transition to 'closed'/'abandoned'; no hard delete |
| **media** | Orphaned on entity delete | S3 key remains; DB row may be soft-deleted or left as orphan with flag |
| **categories** | Inactive, not deleted | `is_active = false`; hierarchy preserved |

---

## 3. Business Rule Enforcement

> **Implementation boundary (updated for T6):** The rule tables in this section describe the intended full schema unless specifically identified as a current pilot control; several trigger names below are target design, not objects present in migrations 0001–0011. The catalogue module now implements the code-level category-attribute validator (`backend/src/modules/catalogue/attributes.ts`) supporting required fields, declared types/enums, numeric/string/array bounds, array item types, and rejection of unknown fields by default; it is enforced by the vendor product write APIs. PostgreSQL JSON Schema triggers remain unimplemented. Current SQL constraints are listed in the migration files and `database-schema.md`.

### 3.1 Category Attribute Schema Validation

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| Attribute schema must be valid JSON Schema | CON-0007 | [Trigger] `trg_categories_attribute_schema_valid` | Validates attribute_schema is valid JSON Schema before insert/update |
| Attribute values must conform to category schema | BR-0001 | [Application] | Validated on product/variant creation/update |
| Invalid attribute values rejected at DB level | CON-0007 | [Trigger] | `trg_categories_attribute_schema_valid` trigger |

### 3.2 Product Variant Default Constraint

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| At least one variant per product must have `is_default = true` | CON-0001 | [Trigger] `trg_variants_at_least_one_default` | Ensures at least one default variant exists per product |
| Prevents all-variant `is_default = false` state | | [Trigger] | Fails insert/update if no default variant exists |

### 3.3 Store-Vendor One-to-One Constraint

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| A vendor may have only one main store | CON-0002 | [Trigger] `trg_stores_one_main_per_vendor` | Ensures vendor has exactly one store with main store marker |
| Admins may add sub-stores via admin UI | | [Application] | Admin override with justification |

### 3.4 Price Non-Negativity

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| Price in cents must be ≥ 0 | CON-0003 | [Trigger] `trg_products_price_non_negative` | Ensures `price_cents >= 0` on product/variant create/update |
| Prevents negative pricing errors | | [Trigger] | DB-level constraint catches errors early |

### 3.5 Stock Non-Negativity

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| Stock count must be ≥ 0 | CON-0004 | [Trigger] `trg_variants_stock_non_negative` | Ensures `stock >= 0` on variant create/update |
| Zero stock = out of stock; no negative stock | | [Trigger] | DB-level constraint |

### 3.6 Self-Follow Prevention

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| A user cannot follow themselves | CON-0005 | [Trigger] `trg_no_self_follow` | `CHECK (follower_id != following_id)` on social_graph insert/update |
| Prevents meaningless self-follow records | | [Trigger] | Enforced at DB level |
| A store owner cannot follow their own store | FR-0179 | API (`PUT /stores/{id}/follow` → `403 FOLLOW_NOT_ALLOWED`) | Implemented 2026-12-26 in the social module; the web app hides the Follow button for owners. No DB trigger yet (follows reference stores, not users) |

### 3.7 Product or Store Required in Reviews

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| Every review must be for either a product or a store (not both, not neither) | BR-0002 | [Trigger] `trg_product_or_store_check` | `CHECK ((product_id IS NOT NULL) != (store_id IS NOT NULL))` |
| Ensures review is always anchored to an entity | | [Trigger] | Enforced at DB level; application must set exactly one |

### 3.8 MIME Type Validation for Media

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| MIME type must be whitelisted image or video type | CON-0006 | [Trigger] `trg_valid_mime_type` | CHECK constraint on media table |
| Prevents non-image/video files from being stored as media | | [Trigger] | Enforced at DB level |

### 3.9 No Circular Category References

| Rule | ID | Enforcement | Description |
|------|-----|-------------|-------------|
| Category parent_id must not create circular references | CON-0008 | [Trigger] `trg_categories_no_circular_refs` | Recursive check prevents A→B→A patterns |
| Hierarchy must remain a DAG | | [Trigger] | Enforced via recursive trigger function |

---

## 4. Soft Delete Pattern

### 4.1 Tables Using Soft Delete

| Table | Column | Behavior |
|-------|--------|----------|
| **users** | `deleted_at` | Set on soft delete; row preserved; data anonymized per CON-0024–CON-0028 |
| **stores** | `archived_at` | Set on archival; row preserved; data retention policy applied |
| **products** | `deleted_at` | Set on soft delete; row preserved; product may be restored |
| **categories** | `is_active` | Set to false; category excluded from browse but preserved |
| **media** | No dedicated column | Orphaned on entity delete; S3 key remains; may be garbage-collected |

### 4.2 Soft Delete Triggers

| Trigger | Table | When Fired | Action |
|---------|-------|------------|--------|
| `trg_products_soft_delete` | products | BEFORE UPDATE WHEN `NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL` | Sets `deleted_at = NOW()`; preserves row |
| `trg_stores_soft_delete` | stores | BEFORE UPDATE WHEN `NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL` | Sets `archived_at = NOW()`; preserves row |
| Application-level | users | On account closure | Also triggers data anonymization (CON-0024–CON-0028) |

### 4.3 Restoration

| Entity | Restoration Mechanism |
|--------|----------------------|
| **products** | Vendor or admin clears `deleted_at`; product returns to previous status |
| **stores** | Admin clears `archived_at`; store returns to previous status |
| **users** | Admin-initiated only; clears `deleted_at` and re-anonymizes if needed |

---

## 5. Audit Logging

### 5.1 Tables with Audit Triggers

| Table | Actions Logged | Trigger |
|-------|---------------|---------|
| **users** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |
| **stores** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |
| **products** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |
| **categories** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |
| **variants** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |
| **media** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |
| **reviews** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |
| **inquiries** | INSERT, UPDATE, DELETE | `trg_audit_log_on_change` |

### 5.2 Audit Log Entry Structure

| Field | Type | Description |
|-------|------|-------------|
| `id` | UUIDv7 | Primary key |
| `entity_type` | varchar(100) | e.g., 'product', 'user', 'store' |
| `entity_id` | UUIDv7 | The entity affected |
| `action` | varchar(100) | e.g., 'create', 'update', 'delete', 'suspend', 'archive' |
| `old_values` | JSONB | State before change |
| `new_values` | JSONB | State after change |
| `changed_by` | UUIDv7 | User who made change; NULL for system auto-actions |
| `changed_at` | timestamptz | UTC timestamp; default NOW() |

### 5.3 Audit Log Notes

- Append-only design; no UPDATE or DELETE on audit_log rows
- `changed_by = NULL` for system auto-actions (soft deletes, trigger-based actions)
- Sensitive PII masked in `old_values`/`new_values` per NFR-0016
- Retention: 30 days hot; 1 year cold (compliance requirements)
- Used for: breach investigation, compliance, change tracking, system diagnostics

---

## 6. Data Integrity Cross-References

| Document | Purpose |
|----------|---------|
| [data-model.md](data-model.md) | Entity-relationship overview |
| [database-schema.md](database-schema.md) | Physical table definitions |
| [permissions-model.md](permissions-model.md) | Row-level security and RLS policies |
| [non-functional-requirements.md](../01-product/non-functional-requirements.md) | NFR-0016 (PII minimization), NFR-0022 (audit logging) |
| [decision-log.md](../00-governance/decision-log.md) | DEC-0009 (Soft delete), DEC-0010 (Audit logging) |
| [constraints.md](../01-product/constraints.md) | CON-0001–CON-0008 (integrity constraints) |

*Data integrity rules evolve with approved decisions. Update this document when constraints or business rules change.*