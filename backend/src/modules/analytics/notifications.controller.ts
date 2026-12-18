import type { Request, Response } from 'express'
import { isValidUuid } from '../../platform/events.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type { NotificationsRepository } from './notifications.repository.ts'

/**
 * In-app notification endpoints (T9 / Wave J, FR-NOT-*):
 * - GET  /notifications — own notifications, paginated, with unread_count
 * - POST /notifications/:id/read — mark one read (own only)
 * - POST /notifications/read-all — mark all own read
 * - GET  /users/me/notification-preferences — read preferences
 * - PUT  /users/me/notification-preferences — replace preferences
 *
 * Notification creation stays with the producing modules (social inserts
 * deduped rows); this controller owns read state and preferences only.
 * Email/push channels are deferred (FR-NOT scope: in-app pilot).
 */

const MAX_PAGE = 10_000

export interface NotificationsControllerDeps {
  repository: NotificationsRepository
}

function parsePageParams(request: Request): { page: number; limit: number } | null {
  const page = Number(request.query.page ?? 1)
  const limit = Number(request.query.limit ?? 20)
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return null
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return null
  return { page, limit }
}

function notificationView(row: {
  id: string
  type: string
  title: Record<string, unknown>
  body: Record<string, unknown>
  link: string | null
  read_at: Date | null
  created_at: Date
}) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    link: row.link,
    read_at: row.read_at === null ? null : row.read_at.toISOString(),
    created_at: row.created_at.toISOString(),
  }
}

export function createNotificationsController(deps: NotificationsControllerDeps) {
  const { repository } = deps

  return {
    async listNotifications(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const { items, total, unreadCount } = await repository.listNotifications(
        auth.userId,
        paging.page,
        paging.limit,
      )
      response.status(200).json({
        items: items.map(notificationView),
        unread_count: unreadCount,
        pagination: {
          page: paging.page,
          limit: paging.limit,
          total,
          has_next: paging.page * paging.limit < total,
        },
      })
    },

    async markRead(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const id = String(request.params.id ?? '')
      if (!isValidUuid(id)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const outcome = await repository.markRead(auth.userId, id)
      if (outcome === 'missing') {
        // 404 for foreign/missing ids — never leak existence.
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json({ id, read: true })
    },

    async markAllRead(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const updated = await repository.markAllRead(auth.userId)
      response.status(200).json({ read: true, updated })
    },

    async getPreferences(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const preferences = await repository.getPreferences(auth.userId)
      response.status(200).json({ preferences })
    },

    async putPreferences(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = request.body
      const preferences = await repository.putPreferences(
        auth.userId,
        typeof body === 'object' && body !== null ? (body as Record<string, unknown>).preferences ?? body : body,
      )
      if (preferences === null) {
        sendApiError(
          response,
          400,
          'VALIDATION_ERROR',
          'preferences must be an object with optional boolean "in_app" and string array "disabled_types".',
          request.requestId,
        )
        return
      }
      response.status(200).json({ preferences })
    },
  }
}

export type NotificationsController = ReturnType<typeof createNotificationsController>
