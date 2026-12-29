import type { AuditEntry } from '../lib/endpoints.ts'

/** Plain-language descriptions for audit actions; unknown ones fall back to the key. */
const ACTIONS: Record<string, string> = {
  'auth.admin_login': 'Signed in to the admin portal',
  'auth.admin_logout': 'Signed out of the admin portal',
  'auth.login': 'Signed in to the web app',
  'auth.logout': 'Signed out of the web app',
  'auth.password_changed': 'Changed their password',
  'auth.password_reset_requested': 'Asked for a password reset code',
  'auth.password_reset_code_verified': 'Entered a correct password reset code',
  'messaging.whatsapp_delivery_failed': 'A WhatsApp code could not be delivered',
  'auth.password_reset_completed': 'Reset their password',
  'auth.mfa_enabled': 'Turned on the authenticator app',
  'auth.mfa_recovery_code_used': 'Used a recovery code to sign in',
  'auth.refresh_token_reuse_detected': 'Stolen-session alarm: an old sign-in token was reused',
  'auth.sessions_revoked': 'Signed out of every device',
  'user.registered': 'Created an account',
  'user.activated': 'Activated their account',
  'user.profile_updated': 'Updated their profile',
  'user.deactivated': 'Deactivated their account',
  'user.delete_requested': 'Asked to delete their account',
  'user.suspended': 'Suspended an account',
  'user.reactivated': 'Reactivated an account',
  'user.unlocked': 'Unlocked an account',
  'user.sessions_revoked_by_admin': 'Signed an account out everywhere',
  'staff.created': 'Created a staff account',
  'staff.activation_code_sent': 'Sent an activation code',
  'staff.role_granted': 'Granted a staff role',
  'staff.role_revoked': 'Removed a staff role',
  'staff.mfa_reset': 'Reset a staff member’s authenticator',
  'admin.user_viewed': 'Viewed an account’s details',
  'admin.category_created': 'Created a category',
  'admin.category_updated': 'Updated a category',
  'admin.attribute_created': 'Added a category attribute',
  'admin.attribute_updated': 'Updated a category attribute',
  'admin.attribute_deleted': 'Deleted a category attribute',
  'audit.exported': 'Exported the audit log',
  'moderation.report_updated': 'Updated a report',
  'config.updated': 'Changed a platform setting',
  'vendor.onboarding_submitted': 'Became a vendor',
  'store.created': 'Created a store',
  'store.status_changed': 'Changed a store’s status',
  'store.visibility_changed': 'Changed a store’s visibility',
  'store.deleted': 'Deleted a store',
  'product.created': 'Created a product',
  'product.published': 'Published a product',
  'product.deleted': 'Deleted a product',
  'product.reported': 'Reported a product',
  'social_content.reported': 'Reported a comment or review',
  'media.moderate': 'Reviewed media',
  'media.deleted': 'Deleted media',
}

export function describeAction(action: string): string {
  return ACTIONS[action] ?? action.replace(/[._]/g, ' ')
}

export function describeAudit(entry: AuditEntry): string {
  const base = describeAction(entry.action)
  const meta = entry.metadata ?? {}
  if (entry.action === 'config.updated' && typeof meta.key === 'string') return `${base}: ${meta.key}`
  if ((entry.action === 'staff.role_granted' || entry.action === 'staff.role_revoked') && typeof meta.role === 'string') return `${base}: ${meta.role}`
  if (entry.action === 'moderation.report_updated' && typeof meta.status === 'string') return `${base}: ${String(meta.status).replace('_', ' ')}${meta.action && meta.action !== 'none' ? `, content ${meta.action === 'hide' ? 'hidden' : 'removed'}` : ''}`
  return base
}
