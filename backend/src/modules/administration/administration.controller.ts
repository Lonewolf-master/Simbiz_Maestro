import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { collectMatchingIds, readBulkTarget, readReason } from '../../platform/http/bulk.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import {
  SERIES,
  type AdministrationRepository,
  type Granularity,
  type ModerationAction,
  type SeriesKey,
} from './administration.repository.ts'

/**
 * Admin portal API (DEC-0040). All routes sit behind requireAdminAuth plus a
 * specific permission (see administration.routes.ts). Staff accounts
 * (admin / super admin) can only be acted on by holders of `staff.manage`,
 * and nobody can act on their own account from here.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DAY_MS = 24 * 60 * 60 * 1000
const MAX_RANGE_DAYS = 366
const USER_STATUSES = ['pending_activation', 'active', 'suspended', 'deactivated']
const PROTECTED_ROLES = ['admin', 'super_admin']
const REPORT_STATUSES = ['open', 'in_review', 'resolved', 'dismissed']
const REPORT_TARGETS = ['comment', 'product_review', 'store_review', 'product']
const AUDIT_EXPORT_MAX_ROWS = 10_000

interface SettingDefinition {
  key: string
  label: string
  description: string
  group: 'Features' | 'Catalogue' | 'Data retention'
  type: 'boolean' | 'integer'
  min?: number
  max?: number
  unit?: string
}

/** Settings the portal may change (FR-ADM-008). Anything else is refused. */
export const SETTINGS: readonly SettingDefinition[] = [
  { key: 'feature.substores', label: 'Sub-stores', description: 'Let vendors create sub-stores under their main store.', group: 'Features', type: 'boolean' },
  { key: 'catalogue.free_listing_limit', label: 'Free listing limit', description: 'Products a store can list without a paid plan.', group: 'Catalogue', type: 'integer', min: 1, max: 10_000, unit: 'products' },
  { key: 'social.min_reviews_for_rating', label: 'Reviews before a rating shows', description: 'A store or product shows its average rating only after this many reviews.', group: 'Catalogue', type: 'integer', min: 1, max: 100, unit: 'reviews' },
  { key: 'analytics.events_anonymize_days', label: 'Anonymise analytics events after', description: 'Personal identifiers are removed from analytics events after this many days.', group: 'Data retention', type: 'integer', min: 30, max: 3650, unit: 'days' },
  { key: 'analytics.events_retention_days', label: 'Delete analytics events after', description: 'Raw analytics events are deleted after this many days.', group: 'Data retention', type: 'integer', min: 30, max: 3650, unit: 'days' },
  { key: 'retention.contact_clicks_days', label: 'Keep contact clicks for', description: 'WhatsApp and call click records are deleted after this many days.', group: 'Data retention', type: 'integer', min: 30, max: 3650, unit: 'days' },
  { key: 'retention.notifications_read_days', label: 'Keep read notifications for', description: 'Read notifications are deleted after this many days.', group: 'Data retention', type: 'integer', min: 7, max: 3650, unit: 'days' },
  { key: 'retention.auth_events_days', label: 'Keep sign-in events for', description: 'Sign-in monitoring records are deleted after this many days.', group: 'Data retention', type: 'integer', min: 30, max: 730, unit: 'days' },
]

export interface AdministrationControllerDeps {
  repository: AdministrationRepository
  authz: AuthzService
}

function pageParams(request: Request, defaultLimit = 25) {
  const page = Math.max(1, Number.parseInt(String(request.query.page ?? '1'), 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(request.query.limit ?? String(defaultLimit)), 10) || defaultLimit))
  return { page, limit }
}

function paged<T>(items: T[], total: number, page: number, limit: number) {
  return { items, page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)), has_next: page * limit < total }
}

function queryString(request: Request, name: string, maxLength = 120): string | undefined {
  const value = request.query[name]
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed === '' ? undefined : trimmed.slice(0, maxLength)
}

function oneOf(value: string | undefined, allowed: readonly string[]): string | undefined {
  return value !== undefined && allowed.includes(value) ? value : undefined
}

function parseDate(value: string | undefined): Date | null | undefined {
  if (value === undefined) return undefined
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) ? null : date
}

/** ?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive, UTC) or ?days=N; default last 30 days. */
function parseRange(request: Request, response: Response): { from: Date; to: Date; granularity: Granularity } | null {
  const fromValue = parseDate(queryString(request, 'from'))
  const toValue = parseDate(queryString(request, 'to'))
  if (fromValue === null || toValue === null) {
    sendApiError(response, 400, 'VALIDATION_ERROR', 'Dates must use the YYYY-MM-DD format.', request.requestId)
    return null
  }
  const today = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00.000Z')
  let from: Date
  let to: Date
  if (fromValue !== undefined || toValue !== undefined) {
    to = new Date((toValue ?? today).getTime() + DAY_MS)
    from = fromValue ?? new Date(to.getTime() - 30 * DAY_MS)
  } else {
    const days = Math.min(MAX_RANGE_DAYS, Math.max(1, Number.parseInt(String(request.query.days ?? '30'), 10) || 30))
    to = new Date(today.getTime() + DAY_MS)
    from = new Date(to.getTime() - days * DAY_MS)
  }
  if (from >= to) {
    sendApiError(response, 400, 'VALIDATION_ERROR', 'The start date must be before the end date.', request.requestId)
    return null
  }
  if ((to.getTime() - from.getTime()) / DAY_MS > MAX_RANGE_DAYS) {
    sendApiError(response, 400, 'VALIDATION_ERROR', `Choose a range of at most ${MAX_RANGE_DAYS} days.`, request.requestId)
    return null
  }
  const rangeDays = (to.getTime() - from.getTime()) / DAY_MS
  const requested = oneOf(queryString(request, 'granularity'), ['day', 'week', 'month']) as Granularity | undefined
  const granularity: Granularity = requested ?? (rangeDays > 180 ? 'month' : rangeDays > 62 ? 'week' : 'day')
  return { from, to, granularity }
}

/** CSV cell, quoted, with spreadsheet-formula injection neutralised. */
function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : typeof value === 'object' ? JSON.stringify(value) : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replace(/"/g, '""')}"`
}

export function createAdministrationController(deps: AdministrationControllerDeps) {
  const { repository, authz } = deps

  /** Why the actor may not act on this account, or null when they may. */
  async function targetProblem(actorId: string, userId: string, canManageStaff: () => Promise<boolean>): Promise<string | null> {
    if (userId === actorId) return 'You cannot take this action on your own account.'
    const roles = await repository.userRoles(userId)
    if (roles.includes('super_admin')) return 'Super Admin accounts cannot be changed from the portal.'
    if (roles.some((role) => PROTECTED_ROLES.includes(role)) && !(await canManageStaff())) return 'Only the Super Admin can act on staff accounts.'
    return null
  }

  /** Loads the target account id and refuses self-actions and staff targets without staff.manage. */
  async function guardTarget(request: Request, response: Response): Promise<string | null> {
    const actorId = request.auth?.userId ?? ''
    const userId = String(request.params.id ?? '')
    if (!UUID_PATTERN.test(userId)) {
      sendApiError(response, 404, 'NOT_FOUND', 'User not found.', request.requestId)
      return null
    }
    const problem = await targetProblem(actorId, userId, () => authz.hasPermission(actorId, PERMISSIONS.staffManage))
    if (problem !== null) {
      sendApiError(response, 403, 'FORBIDDEN', problem, request.requestId)
      return null
    }
    return userId
  }

  function reasonFrom(request: Request, response: Response, required: boolean): string | null | undefined {
    const body = (request.body ?? {}) as Record<string, unknown>
    const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    if (reason === '' && !required) return null
    if (reason.length < 5 || reason.length > 500) {
      sendApiError(response, 400, 'VALIDATION_ERROR', 'Give a reason of 5 to 500 characters. It is kept in the audit log.', request.requestId)
      return undefined
    }
    return reason
  }

  return {
    async overview(request: Request, response: Response) {
      const now = new Date()
      const to = new Date(now.toISOString().slice(0, 10) + 'T00:00:00.000Z')
      const end = new Date(to.getTime() + DAY_MS)
      const start = new Date(end.getTime() - 30 * DAY_MS)
      const previousStart = new Date(start.getTime() - 30 * DAY_MS)
      const keys: SeriesKey[] = ['signups', 'vendors_onboarded', 'stores_created', 'products_published', 'posts', 'likes', 'comments', 'follows', 'saves', 'contact_clicks', 'sign_ins', 'failed_sign_ins', 'active_accounts']
      const [totals, queues, current, previous, trend, recent] = await Promise.all([
        repository.totals(),
        repository.queues(),
        repository.windowCounts(keys, start, end),
        repository.windowCounts(keys, previousStart, start),
        repository.timeseries(['signups', 'products_published', 'posts', 'likes', 'comments', 'follows', 'contact_clicks', 'active_accounts', 'failed_sign_ins'], start, end, 'day'),
        repository.recentAudit(12),
      ])
      response.status(200).json({
        generated_at: now.toISOString(),
        window: { from: start.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10), days: 30 },
        totals,
        queues,
        last_30_days: current,
        previous_30_days: previous,
        trend,
        recent_activity: recent,
      })
    },

    async analytics(request: Request, response: Response) {
      const range = parseRange(request, response)
      if (range === null) return
      const keys = Object.keys(SERIES) as SeriesKey[]
      const [series, totals, breakdowns, search, topStores] = await Promise.all([
        repository.timeseries(keys, range.from, range.to, range.granularity),
        repository.windowCounts(keys, range.from, range.to),
        repository.breakdowns(),
        repository.searchDemand(range.from, range.to),
        repository.topStores(range.from, range.to),
      ])
      response.status(200).json({
        range: {
          from: range.from.toISOString().slice(0, 10),
          to: new Date(range.to.getTime() - DAY_MS).toISOString().slice(0, 10),
          granularity: range.granularity,
          timezone: 'UTC',
        },
        totals,
        series,
        breakdowns,
        search_demand: search,
        top_stores: topStores,
        definitions: {
          active_accounts: 'Distinct accounts with a successful sign-in in the period.',
          sign_ins: 'Successful password or Google sign-ins (web app and admin portal).',
          failed_sign_ins: 'Wrong passwords, unknown accounts and locked-account attempts.',
          contact_clicks: 'Clicks on a vendor contact button. A click is not an inquiry or a sale.',
          products_published: 'Products first published in the period that still exist.',
          search_demand: 'Anonymous daily search counts by category; no query text is stored.',
        },
      })
    },

    async listUsers(request: Request, response: Response) {
      const { page, limit } = pageParams(request)
      const sortValue = oneOf(queryString(request, 'sort'), ['created_desc', 'created_asc', 'last_login_desc', 'name_asc'])
      const q = queryString(request, 'q')
      const status = oneOf(queryString(request, 'status'), USER_STATUSES)
      const role = queryString(request, 'role', 40)
      const result = await repository.listUsers({
        page,
        limit,
        sort: (sortValue ?? 'created_desc') as 'created_desc',
        ...(q !== undefined ? { q } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(role !== undefined ? { role } : {}),
      })
      response.status(200).json(paged(result.items, result.total, page, limit))
    },

    async getUser(request: Request, response: Response) {
      const userId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(userId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'User not found.', request.requestId)
        return
      }
      const user = await repository.getUser(userId)
      if (user === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'User not found.', request.requestId)
        return
      }
      // Viewing someone's account details is itself recorded (privacy accountability).
      await repository.recordView(request.auth?.userId ?? '', userId)
      response.status(200).json(user)
    },

    async userActivity(request: Request, response: Response) {
      const userId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(userId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'User not found.', request.requestId)
        return
      }
      const { page, limit } = pageParams(request, 20)
      const result = await repository.userActivity(userId, page, limit)
      response.status(200).json(paged(result.items, result.total, page, limit))
    },

    async userSignIns(request: Request, response: Response) {
      const userId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(userId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'User not found.', request.requestId)
        return
      }
      const { page, limit } = pageParams(request, 20)
      const result = await repository.securityEvents({ userId, page, limit })
      response.status(200).json(paged(result.items, result.total, page, limit))
    },

    async userSessions(request: Request, response: Response) {
      const userId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(userId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'User not found.', request.requestId)
        return
      }
      response.status(200).json({ items: await repository.userSessions(userId) })
    },

    async suspendUser(request: Request, response: Response) {
      const userId = await guardTarget(request, response)
      if (userId === null) return
      const reason = reasonFrom(request, response, true)
      if (reason === undefined || reason === null) return
      const body = (request.body ?? {}) as Record<string, unknown>
      let until: Date | null = null
      if (body.days !== undefined && body.days !== null) {
        const days = Number(body.days)
        if (!Number.isInteger(days) || days < 1 || days > 365) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'A temporary suspension lasts 1 to 365 days; leave days out for a permanent one.', request.requestId)
          return
        }
        until = new Date(Date.now() + days * DAY_MS)
      }
      const done = await repository.suspendUser(request.auth?.userId ?? '', userId, reason, until)
      if (!done) {
        sendApiError(response, 409, 'INVALID_STATE', 'Only active or suspended accounts can be suspended.', request.requestId)
        return
      }
      response.status(200).json({ status: 'suspended', suspended_until: until?.toISOString() ?? null })
    },

    async reactivateUser(request: Request, response: Response) {
      const userId = await guardTarget(request, response)
      if (userId === null) return
      const reason = reasonFrom(request, response, true)
      if (reason === undefined || reason === null) return
      const done = await repository.reactivateUser(request.auth?.userId ?? '', userId, reason)
      if (!done) {
        sendApiError(response, 409, 'INVALID_STATE', 'Only suspended or deactivated accounts can be reactivated.', request.requestId)
        return
      }
      response.status(200).json({ status: 'active' })
    },

    async revokeUserSessions(request: Request, response: Response) {
      const userId = await guardTarget(request, response)
      if (userId === null) return
      const reason = reasonFrom(request, response, true)
      if (reason === undefined || reason === null) return
      const count = await repository.revokeUserSessions(request.auth?.userId ?? '', userId, reason)
      response.status(200).json({ status: 'signed_out', sessions_revoked: count })
    },

    /**
     * Deletes several accounts at once (DEC-0054): { ids, reason }, or every
     * account the list shows with its filters: { all: true, filters: { q,
     * status, role, scope: 'staff' }, expected, reason } (DEC-0060). Each one
     * passes the same checks as any other account action; the ones that do not
     * are listed in `skipped` with the reason, and the rest are deleted.
     */
    async deleteUsers(request: Request, response: Response) {
      const actorId = request.auth?.userId ?? ''
      const body = (request.body ?? {}) as Record<string, unknown>
      const target = readBulkTarget(body)
      if ('error' in target) {
        sendApiError(response, 400, 'VALIDATION_ERROR', target.error, request.requestId)
        return
      }
      const reason = readReason(body)
      if ('error' in reason) {
        sendApiError(response, 400, 'VALIDATION_ERROR', reason.error, request.requestId)
        return
      }
      let ids: { ids: string[] }
      if ('all' in target) {
        const { q, status, role, scope } = target.all.filters
        if (status !== undefined && oneOf(status, USER_STATUSES) === undefined) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'filters.status is not a known status.', request.requestId)
          return
        }
        const found = await collectMatchingIds(target.all, async (page, limit) => {
          const result = await repository.listUsers({
            page,
            limit,
            sort: 'created_desc',
            ...(q !== undefined ? { q: q.slice(0, 100) } : {}),
            ...(status !== undefined ? { status } : {}),
            ...(role !== undefined ? { role: role.slice(0, 40) } : {}),
            ...(scope === 'staff' ? { staffOnly: true } : {}),
          })
          return { ids: result.items.map((row) => String((row as { id: unknown }).id)), total: result.total }
        })
        if ('code' in found) {
          sendApiError(response, found.status, found.code, found.message, request.requestId)
          return
        }
        ids = found
      } else {
        ids = target
      }
      let staffManage: boolean | undefined
      const canManageStaff = async () => (staffManage ??= await authz.hasPermission(actorId, PERMISSIONS.staffManage))
      const deleted: string[] = []
      const skipped: { id: string; reason: string }[] = []
      let stores = 0
      let products = 0
      for (const id of ids.ids) {
        const problem = await targetProblem(actorId, id, canManageStaff)
        if (problem !== null) {
          skipped.push({ id, reason: problem })
          continue
        }
        const result = await repository.deleteAccount(actorId, id, reason.reason)
        if (!result.deleted) {
          skipped.push({ id, reason: 'This account no longer exists.' })
          continue
        }
        deleted.push(id)
        stores += result.stores
        products += result.products
      }
      response.status(200).json({ deleted, skipped, stores_removed: stores, products_removed: products })
    },

    async unlockUser(request: Request, response: Response) {
      const userId = await guardTarget(request, response)
      if (userId === null) return
      await repository.unlockUser(request.auth?.userId ?? '', userId)
      response.status(200).json({ status: 'unlocked' })
    },

    async securitySummary(request: Request, response: Response) {
      const days = Math.min(90, Math.max(1, Number.parseInt(String(request.query.days ?? '7'), 10) || 7))
      response.status(200).json(await repository.securitySummary(days))
    },

    async securityEvents(request: Request, response: Response) {
      const { page, limit } = pageParams(request, 50)
      const outcome = oneOf(queryString(request, 'outcome'), ['success', 'failure', 'locked', 'blocked'])
      const surface = oneOf(queryString(request, 'surface'), ['web', 'admin'])
      const method = oneOf(queryString(request, 'method'), ['password', 'totp', 'recovery_code', 'google'])
      const result = await repository.securityEvents({
        page,
        limit,
        ...(outcome !== undefined ? { outcome } : {}),
        ...(surface !== undefined ? { surface } : {}),
        ...(method !== undefined ? { method } : {}),
      })
      response.status(200).json(paged(result.items, result.total, page, limit))
    },

    async listAudit(request: Request, response: Response) {
      const filters = auditFilters(request, response)
      if (filters === null) return
      const result = await repository.listAudit(filters)
      response.status(200).json(paged(result.items, result.total, filters.page, filters.limit))
    },

    async auditFacets(_request: Request, response: Response) {
      response.status(200).json(await repository.auditFacets())
    },

    async exportAudit(request: Request, response: Response) {
      const filters = auditFilters(request, response)
      if (filters === null) return
      const rows = await repository.exportAudit(filters, AUDIT_EXPORT_MAX_ROWS)
      await repository.recordAudit(request.auth?.userId ?? '', 'audit.exported', 'audit_log', null, {
        rows: rows.length,
        filters: {
          action: filters.action ?? null,
          target_type: filters.targetType ?? null,
          actor_id: filters.actorId ?? null,
          from: filters.from?.toISOString() ?? null,
          to: filters.to?.toISOString() ?? null,
        },
      })
      const header = ['time_utc', 'action', 'target_type', 'target_id', 'actor_id', 'actor_name', 'actor_email', 'details']
      const lines = [header.map(csvCell).join(',')]
      for (const row of rows as Record<string, unknown>[]) {
        lines.push([row.created_at, row.action, row.target_type, row.target_id, row.actor_user_id, row.actor_name, row.actor_email, row.metadata].map(csvCell).join(','))
      }
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      response.setHeader('Content-Type', 'text/csv; charset=utf-8')
      response.setHeader('Content-Disposition', `attachment; filename="simbiz-audit-${stamp}.csv"`)
      response.setHeader('Cache-Control', 'no-store')
      response.status(200).send(`\uFEFF${lines.join('\r\n')}\r\n`)
    },

    async listReports(request: Request, response: Response) {
      const { page, limit } = pageParams(request, 20)
      const status = oneOf(queryString(request, 'status'), REPORT_STATUSES)
      const targetType = oneOf(queryString(request, 'target_type'), REPORT_TARGETS)
      const result = await repository.listReports({
        page,
        limit,
        ...(status !== undefined ? { status } : {}),
        ...(targetType !== undefined ? { targetType } : {}),
      })
      response.status(200).json({ ...paged(result.items, result.total, page, limit), counts: result.counts })
    },

    async updateReport(request: Request, response: Response) {
      const reportId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(reportId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'Report not found.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const status = typeof body.status === 'string' && ['in_review', 'resolved', 'dismissed'].includes(body.status) ? body.status as 'in_review' | 'resolved' | 'dismissed' : null
      const action = (body.action ?? 'none') as ModerationAction
      if (status === null || !['none', 'hide', 'remove'].includes(action)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Send status (in_review, resolved or dismissed) and action (none, hide or remove).', request.requestId)
        return
      }
      if (action !== 'none' && status !== 'resolved') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Hiding or removing content resolves the report: send status "resolved".', request.requestId)
        return
      }
      const note = typeof body.note === 'string' && body.note.trim() !== '' ? body.note.trim().slice(0, 1000) : null
      if (action !== 'none' && note === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Explain why the content is hidden or removed. The note is kept with the case.', request.requestId)
        return
      }
      const report = await repository.getReport(reportId)
      if (report === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'Report not found.', request.requestId)
        return
      }
      const result = await repository.resolveReport({
        actorId: request.auth?.userId ?? '',
        reportId,
        targetType: report.target_type,
        targetId: report.target_id,
        status,
        action,
        note,
      })
      response.status(200).json({ id: reportId, status, action, content_updated: result.applied })
    },

    /**
     * Deletes several reports at once, or every report the list shows
     * (DEC-0061, DEC-0060). A soft delete: the reported content stays as it is.
     */
    async deleteReports(request: Request, response: Response) {
      const actorId = request.auth?.userId ?? ''
      const body = (request.body ?? {}) as Record<string, unknown>
      const target = readBulkTarget(body)
      if ('error' in target) {
        sendApiError(response, 400, 'VALIDATION_ERROR', target.error, request.requestId)
        return
      }
      const reason = readReason(body)
      if ('error' in reason) {
        sendApiError(response, 400, 'VALIDATION_ERROR', reason.error, request.requestId)
        return
      }
      let ids: { ids: string[] }
      if ('all' in target) {
        const { status, target_type: targetType } = target.all.filters
        if (status !== undefined && oneOf(status, REPORT_STATUSES) === undefined) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'filters.status is not a known report status.', request.requestId)
          return
        }
        if (targetType !== undefined && oneOf(targetType, REPORT_TARGETS) === undefined) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'filters.target_type is not a known content type.', request.requestId)
          return
        }
        const found = await collectMatchingIds(target.all, async (page, limit) => {
          const result = await repository.listReports({
            page,
            limit,
            ...(status !== undefined ? { status } : {}),
            ...(targetType !== undefined ? { targetType } : {}),
          })
          return { ids: result.items.map((row) => String((row as { id: unknown }).id)), total: result.total }
        })
        if ('code' in found) {
          sendApiError(response, found.status, found.code, found.message, request.requestId)
          return
        }
        ids = found
      } else {
        ids = target
      }
      const deleted: string[] = []
      const skipped: { id: string; reason: string }[] = []
      for (const id of ids.ids) {
        if (await repository.deleteReport(actorId, id, reason.reason)) deleted.push(id)
        else skipped.push({ id, reason: 'This report no longer exists.' })
      }
      response.status(200).json({ deleted, skipped })
    },

    async listSettings(_request: Request, response: Response) {
      const rows = await repository.readSettings(SETTINGS.map((setting) => setting.key))
      const byKey = new Map(rows.map((row) => [row.key, row]))
      response.status(200).json({
        items: SETTINGS.map((setting) => {
          const row = byKey.get(setting.key)
          return {
            ...setting,
            value: row?.value ?? null,
            updated_at: row?.updated_at ?? null,
            updated_by: row?.updated_by_name ?? null,
          }
        }),
      })
    },

    async updateSetting(request: Request, response: Response) {
      const key = String(request.params.key ?? '')
      const setting = SETTINGS.find((item) => item.key === key)
      if (setting === undefined) {
        sendApiError(response, 404, 'NOT_FOUND', 'This setting cannot be changed from the portal.', request.requestId)
        return
      }
      const value = ((request.body ?? {}) as Record<string, unknown>).value
      if (setting.type === 'boolean' && typeof value !== 'boolean') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Value must be true or false.', request.requestId)
        return
      }
      if (setting.type === 'integer') {
        if (typeof value !== 'number' || !Number.isInteger(value) || value < (setting.min ?? 0) || value > (setting.max ?? Number.MAX_SAFE_INTEGER)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `Value must be a whole number from ${setting.min} to ${setting.max}.`, request.requestId)
          return
        }
      }
      if (key === 'analytics.events_anonymize_days') {
        const [retention] = await repository.readSettings(['analytics.events_retention_days'])
        if (typeof retention?.value === 'number' && (value as number) > retention.value) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'Events must be anonymised before they are deleted.', request.requestId)
          return
        }
      }
      await repository.updateSetting(request.auth?.userId ?? '', key, value)
      response.status(200).json({ key, value })
    },
  }
}

function auditFilters(request: Request, response: Response) {
  const { page, limit } = pageParams(request, 50)
  const actorId = queryString(request, 'actor_id', 36)
  const targetId = queryString(request, 'target_id', 36)
  if ((actorId !== undefined && !UUID_PATTERN.test(actorId)) || (targetId !== undefined && !UUID_PATTERN.test(targetId))) {
    sendApiError(response, 400, 'VALIDATION_ERROR', 'actor_id and target_id must be ids.', request.requestId)
    return null
  }
  const from = parseDate(queryString(request, 'from'))
  const to = parseDate(queryString(request, 'to'))
  if (from === null || to === null) {
    sendApiError(response, 400, 'VALIDATION_ERROR', 'Dates must use the YYYY-MM-DD format.', request.requestId)
    return null
  }
  const action = queryString(request, 'action', 80)
  const targetType = queryString(request, 'target_type', 40)
  return {
    page,
    limit,
    ...(actorId !== undefined ? { actorId } : {}),
    ...(targetId !== undefined ? { targetId } : {}),
    ...(action !== undefined ? { action } : {}),
    ...(targetType !== undefined ? { targetType } : {}),
    ...(from !== undefined ? { from } : {}),
    ...(to !== undefined ? { to: new Date(to.getTime() + DAY_MS) } : {}),
  }
}
