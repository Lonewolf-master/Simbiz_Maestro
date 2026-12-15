# Stakeholders, Roles & Permissions

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Actors (Stakeholders)

| Actor | Description | Authentication |
|-------|-------------|----------------|
| **Anonymous Visitor** | Browses public content without account | None |
| **Registered User** | Authenticated account; can perform social actions | Email/phone + password or IdP |
| **Vendor** | Registered user who completed vendor onboarding | Same as registered user |
| **Admin / Moderator** | Platform staff with elevated permissions | MFA required (SEC-0008) |
| **Support Agent** | Customer support staff with scoped permissions | MFA required |
| **System / Integration** | Automated processes, webhooks, background jobs | Service credentials |

---

## 2. Identity Model

### 2.1 Core Principle (DEC-0001)

> **One unified user account.** Users are **not** permanently classified as "customer" or "vendor" at registration. Vendor capability is an **additive onboarding step** that a registered user may complete at any time. A vendor retains all ordinary user capabilities.

### 2.2 Identity States

| State | Description | Capabilities |
|-------|-------------|--------------|
| **Anonymous** | No account; session-based only | Browse public products, stores, categories; view public profiles |
| **Registered User** | Authenticated account; no vendor onboarding | All anonymous + follow, like, comment, save, review, receive notifications |
| **Vendor (Onboarded)** | Registered user + completed vendor onboarding | All registered user + create stores, manage products, access vendor analytics, manage subscriptions, run AI marketing |

### 2.3 Identity Transitions

```mermaid
stateDiagram-v2
    [*] --> Anonymous
    Anonymous --> Registered: Sign up / Login
    Registered --> Vendor: Complete Vendor Onboarding
    Vendor --> Registered: (Vendor capabilities revoked)
    Registered --> Anonymous: Logout / Session expiry
```

> **Note**: Vendor capability revocation is an admin action (moderation, policy violation). The underlying user account remains.

---

## 3. Role Definitions

Roles are **permission bundles** for administrative convenience. **Authorization checks always use explicit permissions, not role names** (DEC-0015, FR-0028).

| Role | Description | Base Permissions |
|------|-------------|------------------|
| `anonymous` | Unauthenticated visitor | `product:read`, `store:read`, `category:read`, `search:read` |
| `user` | Authenticated registered user | `anonymous` + `social:*`, `notification:read`, `profile:write` |
| `vendor` | User with completed onboarding | `user` + `store:write`, `product:write`, `analytics:read:v own`, `subscription:manage:v own`, `ai:generate:v own` |
| `moderator` | Platform moderation staff | `user` + `content:moderate`, `report:manage`, `user:moderate`, `audit:read` |
| `admin` | Platform administrator | `moderator` + `config:write`, `user:admin`, `billing:admin`, `system:admin` |
| `support` | Customer support agent | `user` + `ticket:manage`, `user:read:limited`, `order:read:vendor-confirmed` |

---

## 4. Permission Matrix

### 4.1 Permission Naming Convention

`resource:action[:scope]`

- **Resource**: `product`, `store`, `category`, `user`, `review`, `media`, `analytics`, `subscription`, `ai`, `notification`, `report`, `config`, `audit`, `system`
- **Action**: `create`, `read`, `update`, `delete`, `publish`, `archive`, `moderate`, `manage`, `generate`
- **Scope** (optional): `own` (vendor's own resources), `all` (admin), `assigned` (support)

### 4.2 Permissions by Resource

#### Products

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `product:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `product:create` | ✗ | ✗ | ✓ (own store) | ✗ | ✓ | ✗ |
| `product:update` | ✗ | ✗ | ✓ (own store) | ✓ (moderation) | ✓ | ✗ |
| `product:delete` | ✗ | ✗ | ✓ (own store, archive) | ✓ (moderation) | ✓ | ✗ |
| `product:publish` | ✗ | ✗ | ✓ (own store) | ✓ (moderation) | ✓ | ✗ |
| `product:archive` | ✗ | ✗ | ✓ (own store) | ✓ (moderation) | ✓ | ✗ |

#### Stores

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `store:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `store:create` | ✗ | ✗ | ✓ (main + sub) | ✗ | ✓ | ✗ |
| `store:update` | ✗ | ✗ | ✓ (own stores) | ✓ (moderation) | ✓ | ✗ |
| `store:delete` | ✗ | ✗ | ✗ (archive only) | ✓ (moderation) | ✓ | ✗ |

#### Categories

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `category:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `category:create` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| `category:update` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| `category:manage_attributes` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |

#### Social Engagement

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `social:follow:create` | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `social:follow:delete` | ✗ | ✓ (own) | ✓ (own) | ✓ | ✓ | ✗ |
| `social:like:create` | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `social:like:delete` | ✗ | ✓ (own) | ✓ (own) | ✓ | ✓ | ✗ |
| `social:comment:create` | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ |
| `social:comment:update` | ✗ | ✓ (own) | ✓ (own) | ✓ (moderation) | ✓ | ✗ |
| `social:comment:delete` | ✗ | ✓ (own) | ✓ (own) | ✓ (moderation) | ✓ | ✗ |
| `social:save:create` | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `social:save:delete` | ✗ | ✓ (own) | ✓ (own) | ✓ | ✓ | ✗ |

#### Reviews

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `review:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `review:create` | ✗ | ✓ | ✓ (anti-abuse) | ✓ | ✓ | ✗ |
| `review:update` | ✗ | ✓ (own, time-limited) | ✓ (own, time-limited) | ✓ (moderation) | ✓ | ✗ |
| `review:delete` | ✗ | ✗ | ✗ | ✓ (moderation) | ✓ | ✗ |
| `review:moderate` | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ |

#### Media

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `media:read` | ✓ (public) | ✓ | ✓ | ✓ | ✓ | ✓ |
| `media:upload` | ✗ | ✗ | ✓ (own products) | ✗ | ✓ | ✗ |
| `media:delete` | ✗ | ✗ | ✓ (own) | ✓ (moderation) | ✓ | ✗ |

#### Analytics

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `analytics:read:v own` | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ |
| `analytics:read:platform` | ✗ | ✗ | ✗ | ✓ (aggregated) | ✓ | ✗ |
| `analytics:export:v own` | ✗ | ✗ | ✓ | ✓ | ✓ | ✗ |

#### Subscriptions & Billing (Vendor-to-Platform)

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `subscription:read:v own` | ✗ | ✗ | ✓ | ✓ | ✓ | ✓ |
| `subscription:manage:v own` | ✗ | ✗ | ✓ | ✗ | ✓ | ✗ |
| `billing:admin` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |

#### AI Marketing

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `ai:generate:v own` | ✗ | ✗ | ✓ (with credits) | ✗ | ✓ | ✗ |
| `ai:review:v own` | ✗ | ✗ | ✓ (mandatory pre-publish) | ✗ | ✓ | ✗ |
| `ai:moderate` | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ |

#### Notifications

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `notification:read` | ✗ | ✓ (own) | ✓ (own) | ✓ | ✓ | ✓ |
| `notification:send` | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ (support templates) |

#### Reports & Moderation

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `report:create` | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `report:read:assigned` | ✗ | ✗ | ✗ | ✓ | ✓ | ✓ |
| `report:manage` | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ |
| `moderation:case:manage` | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ |

#### Configuration & System

| Permission | Anonymous | User | Vendor | Moderator | Admin | Support |
|------------|-----------|------|--------|-----------|-------|---------|
| `config:read` | ✗ | ✗ | ✗ | ✓ (limited) | ✓ | ✗ |
| `config:write` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| `feature_flag:manage` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| `audit:read` | ✗ | ✗ | ✗ | ✓ | ✓ | ✗ |
| `system:admin` | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |

---

## 5. Ownership Enforcement Rules

> **Server-side enforcement required for every vendor-owned resource operation** (FR-0029, DB-0009).

| Resource | Ownership Check |
|----------|-----------------|
| **Store** | `store.vendor_id == current_user.vendor_profile_id` |
| **Product** | `product.store.vendor_id == current_user.vendor_profile_id` |
| **Product Media** | `media.product.store.vendor_id == current_user.vendor_profile_id` |
| **Product Variant** | `variant.product.store.vendor_id == current_user.vendor_profile_id` |
| **Analytics** | Query filtered by `vendor_id == current_user.vendor_profile_id` |
| **Subscription** | `subscription.vendor_profile_id == current_user.vendor_profile_id` |
| **AI Generation** | Credits deducted from `vendor_profile.ai_credits` |
| **Inquiry/Sales Outcome** | `inquiry.store.vendor_id == current_user.vendor_profile_id` |

---

## 6. Admin Permission Governance

| Rule | Description | Reference |
|------|-------------|-----------|
| **Separate Assignment** | Admin permissions granted separately from role | FR-0028 |
| **Logged** | Every admin permission grant/revoke logged | FR-0028 |
| **Reviewable** | Periodic review of admin permissions | SEC-0008 |
| **Least Privilege** | Admins receive minimum permissions needed | SEC-0008 |
| **MFA Required** | All admin accounts require MFA | SEC-0008 |

---

## 7. Vendor Anti-Abuse Rules

Vendors acting as ordinary users are subject to anti-abuse controls:

| Control | Description |
|---------|-------------|
| **Review Limits** | Vendors cannot review own products/stores |
| **Follow/Like Restrictions** | No automated/fake engagement; rate limited |
| **Sock Puppet Detection** | Multiple vendor accounts from same entity flagged |
| **Review Reciprocity** | Suspicious reciprocal review patterns flagged |
| **Content Attribution** | Vendor promotional content clearly labelled |

---

## 8. Permission Implementation Notes

### 8.1 Authorization Layer

- **Not role-based checks**: Do not use `if (user.role === 'vendor')`
- **Permission-based**: Use `if (user.can('product:create', { storeId }))`
- **Policy Engine**: Implement via policy classes (e.g., CASL, OPA, or custom)

### 8.2 Resource-Level Checks

Every API endpoint handling vendor resources must:
1. Authenticate request
2. Load target resource
3. Verify ownership/permission
4. Execute or return 403/404

### 8.3 Database-Level Reinforcement

- Row Level Security (RLS) policies where supported
- Foreign key constraints enforcing vendor ownership
- Unique indexes preventing duplicate social relations (DB-0028)

---

## 9. Cross-References

| Document | Purpose |
|----------|---------|
| [platform-overview.md](platform-overview.md) | High-level identity model |
| [requirements.md](requirements.md) | Functional requirements (FR-0023–FR-0029, FR-0051–FR-0057) |
| [business-rules.md](business-rules.md) | Business rules (BR-0001–BR-0004) |
| [../02-domain-design/permissions-model.md](../02-domain-design/permissions-model.md) | Technical permission implementation |
| [../02-domain-design/data-model.md](../02-domain-design/data-model.md) | User, VendorProfile, Store entities |
| [../02-domain-design/data-integrity.md](../02-domain-design/data-integrity.md) | Ownership constraints (DB-0023–DB-0029) |
| [../04-capabilities/vendor-onboarding-verification.md](../04-capabilities/vendor-onboarding-verification.md) | Onboarding flow details |
| [../05-security-quality/security-privacy.md](../05-security-quality/security-privacy.md) | Admin MFA, audit logging |

---

*This document reflects decisions recorded in [decision-log.md](../00-governance/decision-log.md) — specifically DEC-0001 (Unified Identity), DEC-0004 (Store Model), DEC-0007 (Verification ≠ Certification), DEC-0015 (Permission-Based Auth).*