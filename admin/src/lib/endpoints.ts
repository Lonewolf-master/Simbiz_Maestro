/** Typed calls to the admin API. Shapes mirror the backend controllers. */

import { api, qs, type SessionGrant, type StaffUser } from './api.ts'

export interface Paged<T> {
  items: T[]
  page: number
  limit: number
  total: number
  total_pages: number
  has_next: boolean
}

/* ---------- Sign-in ---------- */

export type LoginStep =
  | { status: 'mfa_required' | 'mfa_enrollment_required'; mfa_ticket: string; expires_in: number }
  /** No authenticator app on the account (it is optional, DEC-0046): signed in with the password. */
  | ({ status: 'signed_in' } & SessionGrant)

export interface MfaEnrollment {
  secret: string
  otpauth_uri: string
  issuer: string
  account: string
  digits: number
  period: number
}

export const signIn = (email: string, password: string) =>
  api<LoginStep>('/admin/auth/login', { method: 'POST', body: { email, password }, auth: false })
export const startMfaEnrollment = (ticket: string) =>
  api<MfaEnrollment>('/admin/auth/mfa/enroll', { method: 'POST', body: { mfa_ticket: ticket }, auth: false })
export const activateMfa = (ticket: string, code: string) =>
  api<SessionGrant>('/admin/auth/mfa/activate', { method: 'POST', body: { mfa_ticket: ticket, code }, auth: false })
export const verifyMfa = (ticket: string, input: { code: string } | { recovery_code: string }) =>
  api<SessionGrant>('/admin/auth/mfa/verify', { method: 'POST', body: { mfa_ticket: ticket, ...input }, auth: false })
export const fetchMe = () => api<StaffUser>('/admin/auth/me')
/** Signed in: start turning on the authenticator app; needs the current password. */
export const startMfaSetup = (current_password: string) =>
  api<MfaEnrollment>('/admin/auth/mfa/setup', { method: 'POST', body: { current_password } })
export const confirmMfaSetup = (code: string) =>
  api<{ recovery_codes: string[]; user: StaffUser }>('/admin/auth/mfa/setup/confirm', { method: 'POST', body: { code } })
export const changePassword = (current_password: string, new_password: string) =>
  api<{ status: 'password_changed'; signed_out: boolean }>('/admin/auth/password', { method: 'POST', body: { current_password, new_password } })

/* ---------- Recovery and activation (public) ---------- */

export interface RecoveryOptions {
  channels: { email: boolean; sms: boolean; whatsapp: boolean }
  /** 'reply': the person messages the business number first, then gets the code (DEC-0052). */
  whatsapp_delivery?: 'reply' | 'template' | null
  code_length: number
}

/** Forgot-password answer: a code was sent, or (WhatsApp by reply) a message to send us first. */
export interface ResetCodeAnswer {
  status: 'ok' | 'awaiting_message'
  message: string
  code_length: number
  expires_in_seconds: number
  delivery?: 'reply'
  request_id?: string
  request_token?: string
  business_number?: string
  whatsapp_url?: string
}

export interface WhatsAppRequestStatus {
  status: 'waiting' | 'answered' | 'expired' | 'replaced'
  message: string
}

export const recoveryOptions = () => api<RecoveryOptions>('/auth/recovery-options', { auth: false })
export const watchWhatsAppRequest = (id: string, token: string) =>
  api<WhatsAppRequestStatus>(`/auth/whatsapp-requests/${encodeURIComponent(id)}`, { auth: false, headers: { 'x-request-token': token } })
export const requestResetCode = (identifier: string, channel: 'email' | 'sms' | 'whatsapp') =>
  api<ResetCodeAnswer>('/auth/forgot-password', {
    method: 'POST',
    body: { identifier, channel },
    auth: false,
  })
export const verifyResetCode = (identifier: string, code: string) =>
  api<{ reset_token: string; expires_in_seconds: number }>('/auth/reset-password/verify', { method: 'POST', body: { identifier, code }, auth: false })
export const resetPassword = (token: string, password: string) =>
  api<unknown>('/auth/reset-password', { method: 'POST', body: { token, password }, auth: false })
export const activateAccount = (email: string, code: string, password: string) =>
  api<{ status: 'activated'; message: string }>('/auth/activate', { method: 'POST', body: { email, code, password }, auth: false })

/* ---------- Overview and analytics ---------- */

export interface AuditEntry {
  id: string
  action: string
  target_type: string
  target_id: string | null
  metadata: Record<string, unknown> | null
  created_at: string
  actor_user_id?: string | null
  actor_name: string | null
  actor_email?: string | null
}

export interface Timeseries {
  buckets: string[]
  series: Record<string, number[]>
}

export interface Overview {
  generated_at: string
  window: { from: string; to: string; days: number }
  totals: Record<string, number>
  queues: Record<string, number>
  last_30_days: Record<string, number>
  previous_30_days: Record<string, number>
  trend: Timeseries
  recent_activity: AuditEntry[]
}

export interface KeyCount {
  key: string
  count: number
  label?: string
}

export interface Analytics {
  range: { from: string; to: string; granularity: 'day' | 'week' | 'month'; timezone: string }
  totals: Record<string, number>
  series: Timeseries
  breakdowns: {
    users_by_status: KeyCount[]
    stores_by_status: KeyCount[]
    products_by_status: KeyCount[]
    accounts_by_role: KeyCount[]
    top_categories: KeyCount[]
    contact_clicks_by_target: KeyCount[]
    posts_by_placement: KeyCount[]
  }
  search_demand: { day: string; requests: number; no_result: number }[]
  top_stores: { id: string; name: string; slug: string; follows: number; contact_clicks: number }[]
  definitions: Record<string, string>
}

export const fetchOverview = () => api<Overview>('/admin/overview')
export const fetchAnalytics = (params: { days?: number; from?: string; to?: string; granularity?: string }) =>
  api<Analytics>(`/admin/analytics/timeseries${qs(params)}`)

/* ---------- Users ---------- */

export interface UserRow {
  id: string
  display_name: string
  email: string | null
  phone: string | null
  status: string
  created_at: string
  last_login_at: string | null
  email_verified: boolean | null
  locked_until: string | null
  /** Computed by the server clock. */
  is_locked: boolean
  roles: string[]
  is_vendor: boolean
}

export interface UserDetail extends Omit<UserRow, 'is_vendor'> {
  locale: string
  updated_at: string
  suspended_at: string | null
  suspension_reason: string | null
  suspended_until: string | null
  deactivated_at: string | null
  phone_verified: boolean | null
  failed_login_attempts: number | null
  has_password: boolean
  bio: string | null
  mfa_enabled: boolean
  vendor: { id: string; business_name: string; status: string; verification_status: string; certification_status: string; created_at: string } | null
  stores: { id: string; name: string; slug: string; status: string; is_main: boolean; created_at: string }[]
  counts: Record<string, number>
  active_sessions: number
}

export interface AuthEvent {
  id: string
  user_id: string | null
  email: string | null
  display_name: string | null
  surface: 'web' | 'admin'
  method: string
  outcome: 'success' | 'failure' | 'locked' | 'blocked'
  reason: string | null
  ip: string | null
  user_agent: string | null
  created_at: string
}

export interface SessionRow {
  id: string
  surface: 'web' | 'admin'
  user_agent: string | null
  ip: string | null
  created_at: string
  last_used_at: string | null
  expires_at: string
}

export const listUsers = (params: { q?: string; status?: string; role?: string; sort?: string; page?: number; limit?: number }) =>
  api<Paged<UserRow>>(`/admin/users${qs(params)}`)
export const getUser = (id: string) => api<UserDetail>(`/admin/users/${encodeURIComponent(id)}`)
export const userActivity = (id: string, page = 1, limit?: number) => api<Paged<AuditEntry>>(`/admin/users/${encodeURIComponent(id)}/activity${qs({ page, limit })}`)
export const userSignIns = (id: string, page = 1, limit?: number) => api<Paged<AuthEvent>>(`/admin/users/${encodeURIComponent(id)}/sign-ins${qs({ page, limit })}`)
export const userSessions = (id: string) => api<{ items: SessionRow[] }>(`/admin/users/${encodeURIComponent(id)}/sessions`)
/** What a bulk delete did (DEC-0054): the ids deleted, and the ones left alone with why. */
export interface BulkDeleteResult {
  deleted: string[]
  skipped: { id: string; reason: string }[]
  stores_removed?: number
  products_removed?: number
}

/** Some items by id, or every item a list shows with its filters (DEC-0060). */
export type BulkTarget = { ids: string[] } | { all: true; filters: Record<string, string>; expected: number }

export const deleteUsers = (target: BulkTarget, reason: string) =>
  api<BulkDeleteResult>('/admin/users/delete', { method: 'POST', body: { ...target, reason } })

export const suspendUser = (id: string, reason: string, days: number | null) =>
  api<{ status: 'suspended'; suspended_until: string | null }>(`/admin/users/${encodeURIComponent(id)}/suspend`, {
    method: 'POST',
    body: days === null ? { reason } : { reason, days },
  })
export const reactivateUser = (id: string, reason: string) =>
  api<{ status: 'active' }>(`/admin/users/${encodeURIComponent(id)}/reactivate`, { method: 'POST', body: { reason } })
export const revokeUserSessions = (id: string, reason: string) =>
  api<{ status: 'signed_out'; sessions_revoked: number }>(`/admin/users/${encodeURIComponent(id)}/sessions/revoke`, { method: 'POST', body: { reason } })
export const unlockUser = (id: string) => api<{ status: 'unlocked' }>(`/admin/users/${encodeURIComponent(id)}/unlock`, { method: 'POST', body: {} })

/* ---------- Security ---------- */

export interface SecuritySummary {
  days: number
  daily: { day: string; surface: string; outcome: string; count: number }[]
  totals: { outcome: string; method: string; count: number }[]
  top_ips: { ip: string; failures: number; accounts: number; last_seen: string }[]
  top_accounts: { user_id: string; email: string | null; display_name: string; failures: number; last_seen: string }[]
  locked_accounts: { id: string; email: string | null; display_name: string; locked_until: string; failed_login_attempts: number }[]
  token_reuse_detections: number
}

export const fetchSecuritySummary = (days: number) => api<SecuritySummary>(`/admin/security/summary${qs({ days })}`)
export const fetchSecurityEvents = (params: { outcome?: string; surface?: string; method?: string; page?: number; limit?: number }) =>
  api<Paged<AuthEvent>>(`/admin/security/events${qs(params)}`)

/* ---------- Audit ---------- */

export interface AuditFilters {
  action?: string
  target_type?: string
  actor_id?: string
  target_id?: string
  from?: string
  to?: string
  page?: number
  limit?: number
}

export const listAudit = (filters: AuditFilters) => api<Paged<AuditEntry>>(`/admin/audit${qs({ ...filters })}`)
export const auditFacets = () => api<{ actions: { action: string; count: number }[]; target_types: string[] }>('/admin/audit/facets')

/* ---------- Reports ---------- */

export interface ReportRow {
  id: string
  target_type: 'comment' | 'product_review' | 'store_review' | 'product' | string
  target_id: string
  reason: string
  details: string | null
  status: 'open' | 'in_review' | 'resolved' | 'dismissed'
  created_at: string
  updated_at: string
  resolved_at: string | null
  reporter_id: string
  reporter_name: string
  target_title: string | null
  target_body: string | null
  target_rating: number | null
  target_status: string | null
  product_slug: string | null
  content_author_id: string | null
  reports_on_target: number
  resolution_action: string | null
  resolution_notes: string | null
  assigned_to: string | null
  assigned_name: string | null
}

export const listReports = (params: { status?: string; target_type?: string; page?: number; limit?: number }) =>
  api<Paged<ReportRow> & { counts: Record<string, number> }>(`/admin/reports${qs(params)}`)
/** Deletes reports (DEC-0061): a soft delete; the reported content stays as it is. */
export const deleteReports = (target: BulkTarget, reason: string) =>
  api<BulkDeleteResult>('/admin/reports/delete', { method: 'POST', body: { ...target, reason } })
export const updateReport = (id: string, body: { status: string; action: string; note?: string }) =>
  api<{ id: string; status: string; action: string; content_updated: boolean }>(`/admin/reports/${encodeURIComponent(id)}`, { method: 'PATCH', body })

/* ---------- Settings ---------- */

export interface SettingRow {
  key: string
  label: string
  description: string
  group: string
  type: 'boolean' | 'integer'
  min?: number
  max?: number
  unit?: string
  value: unknown
  updated_at: string | null
  updated_by: string | null
}

export const listSettings = () => api<{ items: SettingRow[] }>('/admin/settings')
export const updateSetting = (key: string, value: unknown) =>
  api<{ key: string; value: unknown }>(`/admin/settings/${encodeURIComponent(key)}`, { method: 'PATCH', body: { value } })

/* ---------- Staff ---------- */

export interface StaffRow {
  id: string
  email: string
  display_name: string
  phone: string | null
  status: string
  roles: string[]
  mfa_enabled: boolean
  last_login_at: string | null
  created_at: string
  created_by: string | null
}

export const listStaff = (params: { q?: string; role?: string; status?: string; page?: number; limit?: number }) =>
  api<Paged<StaffRow> & { email_delivery_available: boolean }>(`/admin/staff${qs(params)}`)
export const createStaff = (body: { email: string; display_name: string; role: 'super_admin' | 'admin' | 'ambassador'; phone?: string }) =>
  api<{ staff: StaffRow; activation: { status: string; destination?: string; expires_at?: string }; message: string }>('/admin/staff', { method: 'POST', body })
export const resendActivation = (id: string) =>
  api<{ status: 'sent'; destination: string; expires_at: string }>(`/admin/staff/${encodeURIComponent(id)}/resend-activation`, { method: 'POST', body: {} })
export const changeStaffRole = (id: string, role: 'super_admin' | 'admin' | 'ambassador', action: 'grant' | 'revoke') =>
  api<{ changed: boolean; staff: StaffRow | null }>(`/admin/staff/${encodeURIComponent(id)}/roles`, { method: 'POST', body: { role, action } })
export const resetStaffMfa = (id: string) =>
  api<{ status: 'mfa_reset'; message: string }>(`/admin/staff/${encodeURIComponent(id)}/mfa/reset`, { method: 'POST', body: {} })

/* ---------- Stores (vendor module) ---------- */

export interface AdminStore {
  id: string
  name: string
  slug: string
  description: string | null
  status: 'pending' | 'active' | 'suspended' | 'closed'
  visibility: 'draft' | 'published'
  is_public: boolean
  is_main: boolean
  suspended_until: string | null
  status_reason: string | null
  city: string | null
  country: string | null
  logo_url: string | null
  created_at: string
  vendor: { id: string; status: string; business_name: string }
  owner: { id: string; display_name: string; email: string | null }
  published_product_count: number
  total_product_count: number
  follower_count: number
}

export const listStores = (params: { status?: string; visibility?: string; q?: string; page?: number; limit?: number }) =>
  api<Paged<AdminStore>>(`/admin/stores${qs(params)}`)
export const deleteStores = (target: BulkTarget, reason: string) =>
  api<BulkDeleteResult>('/admin/stores/delete', { method: 'POST', body: { ...target, reason } })
export const updateStore = (id: string, body: { status: 'active' | 'suspended' | 'closed'; reason?: string; duration_days?: number }) =>
  api<AdminStore>(`/admin/stores/${encodeURIComponent(id)}`, { method: 'PATCH', body })

/* ---------- Media moderation (media module) ---------- */

export interface MediaAsset {
  id: string
  kind: 'image' | 'video'
  status: 'pending' | 'approved' | 'rejected' | string
  url: string | null
  secure_url: string | null
  mime_type: string | null
  width_px: number | null
  height_px: number | null
  file_size_bytes: number | null
  owner_user_id: string
  store_id: string | null
  rights_attested: boolean
  moderation_reason: string | null
  created_at: string
}

export const listMedia = (status: string, offset: number, limit: number) =>
  api<{ items: MediaAsset[]; total: number }>(`/admin/media${qs({ status, offset, limit })}`)
export const deleteMedia = (target: BulkTarget, reason: string) =>
  api<BulkDeleteResult>('/admin/media/delete', { method: 'POST', body: { ...target, reason } })
export const moderateMedia = (id: string, action: 'approve' | 'reject', reason?: string) =>
  api<unknown>(`/admin/media/${encodeURIComponent(id)}`, { method: 'PATCH', body: reason === undefined ? { action } : { action, reason } })
