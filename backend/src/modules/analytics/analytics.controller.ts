import type { Request, Response } from 'express'
import type { Pool } from 'pg'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { anonymousSessionIdFrom, insertEvent, resolveActorUserId } from '../../platform/events.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type { AnalyticsRepository } from './analytics.repository.ts'

/**
 * Analytics endpoints (T9 / Wave J, SRS §13):
 * - POST /events/ingest — public event ingestion (optional auth actor).
 * - GET /vendor/analytics/{overview,products,stores,insights} — tenant-scoped metrics.
 * - GET /admin/analytics/platform — aggregate-only platform reporting.
 *
 * Privacy (SRS §13.3, DEC-0011):
 * - No query text, message bodies, emails, phones, or other PII in events or
 *   analytics payloads; the registry + property sanitizer enforce this.
 * - Vendors see ONLY their own store hierarchy (scoped via vendors.user_id).
 * - Admin output is aggregates only — never raw event rows or per-user data.
 */

const MAX_INGEST_BODY_KEYS = 20
const DEFAULT_WINDOW_DAYS = 30
const MAX_WINDOW_DAYS = 365
/** Insights return one row per day for twice the window, so the window is capped lower. */
const MAX_INSIGHTS_DAYS = 180

export interface AnalyticsControllerDeps {
  repository: AnalyticsRepository
  authz: AuthzService
  /** Used by the ingest endpoint for the single events-table writer. */
  pool: Pick<Pool, 'query'>
}

type Body = Record<string, unknown>

function bodyOf(request: Request): Body {
  const body = request.body
  return typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Body) : {}
}

function parseWindowDays(request: Request, response: Response, requestId?: string): number | null {
  const raw = request.query.days
  if (raw === undefined || raw === null || raw === '') return DEFAULT_WINDOW_DAYS
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_WINDOW_DAYS) {
    sendApiError(response, 400, 'VALIDATION_ERROR', `days must be an integer between 1 and ${MAX_WINDOW_DAYS}.`, requestId)
    return null
  }
  return parsed
}

export function createAnalyticsController(deps: AnalyticsControllerDeps) {
  const { repository, authz, pool } = deps

  return {
    /**
     * POST /events/ingest — accepts the versioned SRS §13.1 envelope.
     * Auth is OPTIONAL: a valid Bearer token sets actor_user_id; anonymous
     * callers supply anonymous_session_id (body or x-anonymous-session-id
     * header). Neither is strictly required — insertEvent generates a
     * random per-event id to satisfy the actor-or-session invariant.
     */
    async ingest(request: Request, response: Response) {
      const body = bodyOf(request)
      if (Object.keys(body).length > MAX_INGEST_BODY_KEYS) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Too many fields in event envelope.', request.requestId)
        return
      }

      // Actor identity comes only from a verified Bearer token — a client
      // cannot claim another user id.
      const actorUserId = await resolveActorUserId(authz, request)
      const anonymousSessionId =
        (typeof body.anonymous_session_id === 'string' && body.anonymous_session_id !== ''
          ? body.anonymous_session_id
          : null) ?? anonymousSessionIdFrom(request)

      try {
        const id = await insertEvent(pool, {
          event_name: body.event_name as string,
          event_version: body.event_version as number | undefined,
          occurred_at: body.occurred_at as string | undefined,
          actor_user_id: actorUserId,
          anonymous_session_id: anonymousSessionId,
          target_type: body.target_type as string | undefined,
          target_id: body.target_id as string | undefined,
          vendor_id: body.vendor_id as string | undefined,
          store_id: body.store_id as string | undefined,
          source_surface: body.source_surface as string | undefined,
          properties: body.properties as Record<string, unknown> | undefined,
        })
        response.status(202).json({ accepted: true, event_id: id })
      } catch (error) {
        if (error instanceof Error && error.name === 'EventValidationError') {
          const code = (error as { code?: string }).code ?? 'VALIDATION_ERROR'
          sendApiError(response, 400, code, error.message, request.requestId)
          return
        }
        throw error
      }
    },

    // ---- Vendor analytics (tenant-scoped) ---------------------------------

    async vendorOverview(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const days = parseWindowDays(request, response, request.requestId)
      if (days === null) return
      const scope = await repository.ownedScope(auth.userId)
      const overview = await repository.vendorOverview(scope, days)
      response.status(200).json(overview)
    },

    async vendorProducts(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const days = parseWindowDays(request, response, request.requestId)
      if (days === null) return
      const scope = await repository.ownedScope(auth.userId)
      const items = await repository.vendorProductBreakdown(scope, days)
      response.status(200).json({ window_days: days, items })
    },

    async vendorStores(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const days = parseWindowDays(request, response, request.requestId)
      if (days === null) return
      const scope = await repository.ownedScope(auth.userId)
      const items = await repository.vendorStoreBreakdown(scope, days)
      response.status(200).json({ window_days: days, items })
    },

    /**
     * GET /vendor/analytics/insights?days=N&store_id= — the Studio dashboard:
     * daily series, window-over-window totals, funnel, ratings and catalogue
     * health. `store_id` narrows to one owned store (404 for any other id).
     */
    async vendorInsights(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const days = parseWindowDays(request, response, request.requestId)
      if (days === null) return
      if (days > MAX_INSIGHTS_DAYS) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `days must be at most ${MAX_INSIGHTS_DAYS} for insights.`, request.requestId)
        return
      }
      const scope = await repository.ownedScope(auth.userId)
      const rawStore = request.query.store_id
      let storeIds = scope.storeIds
      let storeId: string | null = null
      if (typeof rawStore === 'string' && rawStore !== '') {
        if (!scope.storeIds.includes(rawStore)) {
          sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
          return
        }
        storeIds = [rawStore]
        storeId = rawStore
      }
      const insights = await repository.vendorInsights(storeIds, days)
      response.status(200).json({ ...insights, store_id: storeId })
    },

    // ---- Admin analytics (aggregates only) ---------------------------------

    async adminPlatform(request: Request, response: Response) {
      const days = parseWindowDays(request, response, request.requestId)
      if (days === null) return
      const analytics = await repository.adminPlatformAnalytics(days)
      response.status(200).json(analytics)
    },
  }
}

export type AnalyticsController = ReturnType<typeof createAnalyticsController>
