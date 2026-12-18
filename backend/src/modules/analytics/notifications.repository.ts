import type { Pool } from 'pg'

/**
 * Data access for in-app notifications and notification preferences (T9).
 *
 * Owns reads/writes against `notifications` (rows are created by the social
 * module's deduped insert; this module owns the read state and the list API)
 * and `user_profiles.notification_preferences` (migration 0014).
 *
 * Documented cross-module READ-ONLY queries: `users` (existence is implicit
 * via FK), `user_profiles` (preference storage owned by identity; the column
 * was added by migration 0014 for this feature).
 */

export interface NotificationRow {
  id: string
  type: string
  title: Record<string, unknown>
  body: Record<string, unknown>
  link: string | null
  read_at: Date | null
  created_at: Date
}

export interface NotificationPreferences {
  in_app: boolean
  disabled_types: string[]
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  in_app: true,
  disabled_types: [],
}

const MAX_DISABLED_TYPES = 100
const MAX_TYPE_LENGTH = 100

export interface NotificationsRepository {
  listNotifications(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: NotificationRow[]; total: number; unreadCount: number }>
  markRead(userId: string, notificationId: string): Promise<'updated' | 'missing'>
  markAllRead(userId: string): Promise<number>
  getPreferences(userId: string): Promise<NotificationPreferences>
  /** Validates and persists preferences; returns null on invalid input. */
  putPreferences(userId: string, preferences: unknown): Promise<NotificationPreferences | null>
  /**
   * Returns true when a notification of `type` should be delivered under the
   * user's preferences. Used by producers before inserting.
   */
  shouldDeliver(userId: string, type: string): Promise<boolean>
}

function parsePreferences(raw: unknown): NotificationPreferences {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES }
  }
  const record = raw as Record<string, unknown>
  const inApp = record.in_app === false ? false : true
  const disabled = Array.isArray(record.disabled_types)
    ? record.disabled_types.filter((t): t is string => typeof t === 'string').slice(0, MAX_DISABLED_TYPES)
    : []
  return { in_app: inApp, disabled_types: disabled }
}

function mapNotificationRow(row: Record<string, unknown>): NotificationRow {
  return {
    id: row.id as string,
    type: row.type as string,
    title: (row.title as Record<string, unknown>) ?? {},
    body: (row.body as Record<string, unknown>) ?? {},
    link: (row.link as string | null) ?? null,
    read_at: (row.read_at as Date | null) ?? null,
    created_at: row.created_at as Date,
  }
}

export function createNotificationsRepository(pool: Pick<Pool, 'query'>): NotificationsRepository {
  async function getPreferences(userId: string): Promise<NotificationPreferences> {
    const result = await pool.query<{ notification_preferences: unknown }>(
      `SELECT notification_preferences FROM user_profiles WHERE user_id = $1`,
      [userId],
    )
    return parsePreferences(result.rows[0]?.notification_preferences)
  }

  return {
    async listNotifications(userId, page, limit) {
      const where = 'WHERE n.user_id = $1'
      const [pageResult, unreadResult] = await Promise.all([
        pool.query<Record<string, unknown>>(
          `SELECT n.id, n.type, n.title, n.body, n.link, n.read_at, n.created_at,
                  count(*) OVER ()::text AS total_count
           FROM notifications n
           ${where}
           ORDER BY n.created_at DESC, n.id DESC
           LIMIT $2 OFFSET $3`,
          [userId, limit, (page - 1) * limit],
        ),
        pool.query<{ count: string }>(
          `SELECT count(*)::text AS count FROM notifications
           WHERE user_id = $1 AND read_at IS NULL`,
          [userId],
        ),
      ])
      const total = Number(pageResult.rows[0]?.total_count ?? 0)
      return {
        items: pageResult.rows.map(mapNotificationRow),
        total,
        unreadCount: Number(unreadResult.rows[0]?.count ?? 0),
      }
    },

    async markRead(userId, notificationId) {
      const result = await pool.query(
        `UPDATE notifications SET read_at = now()
         WHERE id = $1 AND user_id = $2 AND read_at IS NULL`,
        [notificationId, userId],
      )
      if ((result.rowCount ?? 0) > 0) return 'updated'
      // Distinguish "already read" from "not yours/missing": both resolve to a
      // 200 idempotent response for reads of own notifications; missing/foreign
      // ids are handled by the controller via an existence check.
      const exists = await pool.query<{ exists: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM notifications WHERE id = $1 AND user_id = $2) AS exists`,
        [notificationId, userId],
      )
      return exists.rows[0]?.exists === true ? 'updated' : 'missing'
    },

    async markAllRead(userId) {
      const result = await pool.query(
        `UPDATE notifications SET read_at = now()
         WHERE user_id = $1 AND read_at IS NULL`,
        [userId],
      )
      return result.rowCount ?? 0
    },

    getPreferences,

    async putPreferences(userId, preferences) {
      if (typeof preferences !== 'object' || preferences === null || Array.isArray(preferences)) {
        return null
      }
      const record = preferences as Record<string, unknown>
      const allowedKeys = new Set(['in_app', 'disabled_types'])
      for (const key of Object.keys(record)) {
        if (!allowedKeys.has(key)) return null
      }
      if ('in_app' in record && typeof record.in_app !== 'boolean') return null
      if ('disabled_types' in record) {
        if (!Array.isArray(record.disabled_types)) return null
        if (record.disabled_types.length > MAX_DISABLED_TYPES) return null
        for (const entry of record.disabled_types) {
          if (typeof entry !== 'string' || entry.length === 0 || entry.length > MAX_TYPE_LENGTH) return null
        }
      }
      const normalized = parsePreferences(record)
      await pool.query(
        `INSERT INTO user_profiles (user_id, notification_preferences)
         VALUES ($1, $2::jsonb)
         ON CONFLICT (user_id)
         DO UPDATE SET notification_preferences = $2::jsonb`,
        [userId, JSON.stringify(normalized)],
      )
      return normalized
    },

    async shouldDeliver(userId, type) {
      const prefs = await getPreferences(userId)
      if (!prefs.in_app) return false
      return !prefs.disabled_types.includes(type)
    },
  }
}
