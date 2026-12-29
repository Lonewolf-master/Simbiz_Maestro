/**
 * Permission catalog (DEC-0015). Keys mirror the seeded `permissions` table in
 * migration 0002_identity.up.sql exactly; authorization checks resolve these
 * granted keys, never role-name comparisons. Roles are grouping conveniences
 * only (see docs/02-domain-design/permissions-model.md).
 */
export const PERMISSIONS = {
  catalogueRead: 'catalogue.read',
  catalogueWrite: 'catalogue.write',
  storeManage: 'store.manage',
  storePublish: 'store.publish',
  socialEngage: 'social.engage',
  reviewCreate: 'review.create',
  inquiryCreate: 'inquiry.create',
  analyticsOwnView: 'analytics.own_view',
  adminAnalyticsView: 'admin.analytics_view',
  moderationReview: 'moderation.review',
  usersManage: 'users.manage',
  vendorsReview: 'vendors.review',
  catalogueModerate: 'catalogue.moderate',
  configManage: 'config.manage',
  auditView: 'audit.view',
  vendorOnboard: 'vendor.onboard',
  vendorManage: 'vendor.manage',
  adminCatalogueManage: 'admin.catalogue_manage',
  mediaModerate: 'media.moderate',
  adminStoresManage: 'admin.stores_manage',
  adminPortalAccess: 'admin.portal_access',
  staffManage: 'staff.manage',
  usersView: 'users.view',
  securityMonitor: 'security.monitor',
} as const

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS]

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = Object.values(PERMISSIONS)

/** Reference role keys seeded in migration 0002 (grouping only, not enforced by name). */
export const ROLE_KEYS = {
  user: 'user',
  vendor: 'vendor',
  moderator: 'moderator',
  support: 'support',
  admin: 'admin',
  superAdmin: 'super_admin',
  ambassador: 'ambassador',
} as const

export type RoleKey = (typeof ROLE_KEYS)[keyof typeof ROLE_KEYS]
