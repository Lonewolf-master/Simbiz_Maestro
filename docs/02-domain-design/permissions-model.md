# Permissions Model

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the authorization and permissions model for the Local Goods Discovery & Vendor Commerce Platform. It covers role-based access control, resource-level permissions, policy-based access checks, and administrator privileges.

### 1.1 Permission Conventions

| Symbol | Meaning |
|--------|---------|
| **→** | Implies has permission to |
| **⟷** | Equivalent to |
| **[RLS]** | Row-level security policy |
| **[Policy]** | Policy enforcement (OPA/Cedar) |
| **[Role]** | Assigned role |
| **[Feature Flag]** | Configurable via feature flag |

> **Implementation note (task T9):** the enforced permission catalog lives in
> `backend/src/platform/authz/permissions.ts` and the seeded `permissions` /
> `role_permissions` tables. Analytics keys: `analytics.own_view` (vendor-scoped
> analytics — granted to `vendor`, `admin`, `super_admin`) and
> `admin.analytics_view` (aggregate-only platform analytics — granted to
> `admin`, `super_admin`; added by migration `0013`). Media moderation key:
> `media.moderate` (approve/reject `media_assets`; granted to `moderator`,
> `admin`, `super_admin`; added by migration `0015`, task T10). The capability
> matrix below remains the draft target; current grants are authoritative.

---

## 2. User Roles

### 2.1 Role Definitions

| Role | Description | Inherited From | Key Permissions |
|------|-------------|----------------|-----------------|
| **customer** | Authenticated customer browsing and engaging | — | - Browse products and stores<br>- Follow stores and like products<br>- Save products<br>- Submit product/store reviews (if verified)<br>- Send WhatsApp inquiries<br>- View public vendor profiles |
| **vendor** | Store owner with full store management | customer | - Manage store profile (name, description, logo, location, hours)<br>- Add, edit, publish, unpublish products<br>- View product analytics (views, clicks, inquiries)<br>- Receive and respond to WhatsApp inquiries<br>- Access vendor dashboard<br>- Generate AI marketing content (if enabled)<br>- Report sales from WhatsApp conversations |
| **verified_vendor** | Vendor with "Verified Business" status | vendor | All vendor permissions +<br>- Display "Verified Business" badge<br>- Potential trust signal advantages<br>- May access verification-specific features |
| **certified_vendor** | Vendor who completed education/certification | verified_vendor | All verified_vendor permissions +<br>- Display "Certified Vendor" badge<br>- Access vendor education course completion records<br>- May receive priority in search/ranking (configurable via feature flag)<br>- Eligible for premium features post-pilot |
| **admin** | Platform administrator | — | All vendor/verified_vendor/certified_vendor permissions +<br>- User management (suspend, unsuspend, delete)<br>- Store moderation (suspend, archive)<br>- Product moderation (approve, reject, remove)<br>- Vendor verification and certification<br>- Analytics access (aggregated platform data)<br>- Feature flag management<br>- System configuration<br>- Audit log access<br>- WhatsApp Business API approval<br>- Media management across all vendors |

### 2.2 Role Hierarchy

```
customer
    ↑
verified_vendor (requires BR-0023 approval)
    ↑
certified_vendor (requires BR-0024 completion)
```

**Note**: `vendor` role is the base role unlocked after onboarding completes. `verified_vendor` requires business verification per FR-0016/FR-0081. `certified_vendor` requires education certification per FR-0015/FR-0044/FR-0082/FR-0083.

---

## 3. Resource-Level Permissions

### 3.1 Permission Matrix

| Action | Resource | Customer | Vendor | Verified Vendor | Certified Vendor | Admin |
|--------|----------|----------|--------|-----------------|------------------|-------|
| **View product detail** | Any product | ✅ | ✅ | ✅ | ✅ | ✅ |
| **View store detail** | Any store | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Create product** | Own store | ❌ | ✅ | ✅ | ✅ | ✅ (any store) |
| **Edit product** | Own product | ❌ | ✅ | ✅ | ✅ | ✅ (any product) |
| **Publish/unpublish product** | Own product | ❌ | ✅ | ✅ | ✅ | ✅ (any product) |
| **Delete/soft-delete product** | Own product | ❌ | ✅ | ✅ | ✅ | ✅ (any product) |
| **Add variant** | Own product | ❌ | ✅ | ✅ | ✅ | ✅ (any product) |
| **Edit variant** | Own variant | ❌ | ✅ | ✅ | ✅ | ✅ (any variant) |
| **Manage category** | Any category | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Upload media** | Own product/store | ❌ | ✅ | ✅ | ✅ | ✅ (any) |
| **View vendor analytics** | Own vendor stats | ❌ | ✅ | ✅ | ✅ | ✅ |
| **View platform analytics** | Aggregated data | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Suspend vendor store** | Any store | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Archive store** | Any store | ❌ | ❌ | ❌ | ❌ | ✅ |
| ** suspend user account** | Any user | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Approve vendor verification** | Vendor verification | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Certify vendor** | Vendor certification | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Modify feature flags** | Feature flags | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Access audit log** | Audit data | ❌ | ❌ | ❌ | ❌ | ✅ |
| **WhatsApp Business API** | WhatsApp integration | ❌ | ❌ ( Wa.me only) | ❌ ( Wa.me only) | ❌ ( Wa.me only) | ✅ (authorized only) |
| **AI content generation** | AI studio | ❌ | ✅ (if enabled) | ✅ (if enabled) | ✅ (if enabled) | ✅ (configure) |

### 3.2 Ownership Enforcement

| Rule | Description | Enforcement |
|------|-------------|-------------|
| **Vendor owns products in their store** | A vendor may only create/edit/products published in their own store(s) | Application-level check: `product.store_id → store.vendor_id = user.id`; RLS policy enforces |
| **Vendor manages own inquiries** | A vendor may only view/respond to inquiries for their own products/stores | Application-level check: `inquiry.entity_id → product.store_id → store.vendor_id = user.id` |
| **User can view own data** | Any user may view their own account, inquiries, reviews | `user_id = current_user.id` check |
| **Admin overrides ownership** | Admin may perform any action regardless of ownership | Admin role bypasses RLS; all actions audited |

### 3.3 Row-Level Security (RLS) Policies

| Table | Policy Name | Condition | Purpose |
|-------|-------------|-----------|---------|
| **products** | `pl_product_ownership` | `(vendor_id = current_setting('app.current_user_id')::uuid)` OR `is_public = true` | Vendors see own products; public products visible to all |
| **stores** | `pl_store_ownership` | `(vendor_id = current_setting('app.current_user_id')::uuid)` OR `is_public = true` | Vendors see own stores; public stores visible to all |
| **variants** | `pl_variant_ownership` | `(product_id IN (SELECT id FROM products WHERE vendor_id = current_setting('app.current_user_id')::uuid))` | Vendors see own variants |
| **reviews** | `pl_review_ownership` | `(user_id = current_setting('app.current_user_id')::uuid)` OR `(product_id IN products owned by current user) OR (store_id IN stores owned by current user)` | Review authors see own reviews; others may see approved reviews |
| **inquiries** | `pl_inquiry_ownership` | `(user_id = current_setting('app.current_user_id')::uuid) OR (entity_type = 'product' AND product.store_id IN (SELECT id FROM stores WHERE vendor_id = current_setting('app.current_user_id')::uuid)) OR (entity_type = 'store' AND vendor_id = current_setting('app.current_user_id')::uuid)` | Vendors see inquiries for own products/stores; users see own inquiries |
| **social_graph** | `pl_social_ownership` | `(follower_id = current_setting('app.current_user_id')::uuid) OR (following_id = current_setting('app.current_user_id')::uuid)` | Users see their own follows; no exposure of others' follow graph |
| **media** | `pl_media_ownership` | `(vendor_id = current_setting('app.current_user_id')::uuid) OR (is_public = true AND entity_type IN ('product', 'store'))` | Vendors see own media; public media visible to all |

**Note**: RLS policies are set via `SET app.current_user_id = <uuid>` at connection time based on authenticated JWT subject.

---

## 4. Administrator Special Permissions

### 4.1 Admin-Only Actions

| Action | Description | Authorization |
|--------|-------------|---------------|
| **User suspension/unsuspension** | Temporarily restrict user account | Admin justification required; all actions audited (FR-0028) |
| **User deletion** | Permanently mark user for deletion | Admin authorization required; data anonymized per CON-0024–CON-0028 |
| **Store suspension/archival** | Temporarily or permanently close store | Admin may act with or without vendor consent per policy |
| **Vendor verification** | Grant "Verified Business" status | Requires legal identity verification flow; BR-0023 compliance |
| **Vendor certification** | Grant "Certified Vendor" status | Requires education course completion; BR-0024 compliance |
| **Feature flag modification** | Toggle any feature flag | Admin-only; audit trail required (CON-0031) |
| **System configuration** | Modify platform settings | Admin-only; change management process |
| **Audit log access** | Query audit_log table | Admin-only; PII masking applied |
| **WhatsApp Business API approval** | Authorize vendor for WhatsApp Business integration | Admin approval; webhook HMAC validation (CON-0020) |
| **Media purge** | Remove orphaned media from object storage | Admin-only; cost optimization; referral tracking preserved |

### 4.2 Admin Authorization Workflow

```
Admin Action Requested
        ↓
Verify admin role (JWT 'role' = 'admin')
        ↓
Check admin-specific permission flag (CON-0031)
        ↓
Execute action with audit logging
        ↓
Record in audit_log: entity_type='admin_action', action=<action_type>, changed_by=admin_id
        ↓
Return success/failure response
```

---

## 5. Feature Flag–Based Permission Control

### 5.1 Configurable Permissions

All commercial parameters and access controls are configurable via feature flags, not hardcoded:

| Feature Flag | Controls | Default (Pilot) | Admin Override |
|--------------|----------|-----------------|----------------|
| **CON-0018** | `is_featured` on products | false | Admin may toggle |
| **CON-0029** | AI content rights verification & labeling | off (post-pilot) | Admin enables for AI studio |
| **CON-0047** | WhatsApp Business API access | off (Wa.me primary) | Admin enables for authorized vendors |
| **CON-0031** | Feature flag management scope | restricted | Super-admin only |
| **CON-0006** | Vendor onboarding approval required | false (pilot: auto) | Admin toggles for production |
| **CON-0050** | Premium feature access (listing limits, subscriptions) | off (pilot: free) | Admin enables post-pilot |
| **CON-0051** | AI credit system | off (pilot: free generations) | Admin enables post-pilot |
| **CON-0052** | Advanced analytics (premium insights) | off (pilot: basic) | Admin enables post-pilot |

### 5.2 Feature Flag Enforcement

```
Permission Check Flow:
1. Retrieve user's role and status
2. Look up applicable feature flags for the requested action
3. Evaluate: role_permissions ∧ feature_flags ∧ resource_ownership
4. Allow or deny with appropriate error response
5. Log the check (NFR-0022, audit trail)
```

---

## 6. Permission Cross-References

| Document | Purpose |
|----------|---------|
| [data-model.md](data-model.md) | Entity ownership via FK relationships |
| [database-schema.md](database-schema.md) | FK constraints and RLS setup |
| [business-rules.md](../01-product/business-rules.md) | BR-0023 (AI rights), BR-0024 (certification) |
| [constraints.md](../01-product/constraints.md) | CON-0001–CON-0008, CON-0029, CON-0047 |
| [decision-log.md](../00-governance/decision-log.md) | DEC-0001 (Unified Identity), DEC-0015 (Explicit Permissions) |
| [requirements.md](../01-product/requirements.md) | FR-0028 (admin actions audited), FR-0029 (vendor ownership) |
| [non-functional-requirements.md](../01-product/non-functional-requirements.md) | NFR-0022 (audit logging), NFR-0016 (PII minimization) |

*Permissions model evolves with approved decisions and feature flag changes. Update this document when roles, policies, or flag configurations change.*