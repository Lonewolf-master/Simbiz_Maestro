import { createHash } from 'node:crypto'
import type { Pool } from 'pg'

/**
 * Shared in-app notification writers (FR-NOT-001/002/004, FR-SOC-011).
 *
 * Modules cannot import each other, so producers that need the same delivery
 * contract (preference check + daily dedupe key) call these helpers. Read
 * state and preferences stay owned by `modules/analytics`.
 *
 * Preference contract (migration 0014): `user_profiles.notification_preferences`
 * may hold `{"in_app": false}` (mute everything) and/or
 * `{"disabled_types": ["type", ...]}` (mute specific types).
 */

export interface LocalizedText {
  en: string
  fr: string
}

export interface NotificationInput {
  userId: string
  type: string
  title: LocalizedText
  body?: LocalizedText | undefined
  link?: string | null | undefined
  /** Identifies the event; combined with type, recipient and UTC day. */
  dedupeSeed: string
}

export interface FollowerNotificationInput {
  storeId: string
  type: string
  title: LocalizedText
  body?: LocalizedText | undefined
  link?: string | null | undefined
  dedupeSeed: string
  /** Never notify this user (typically the acting vendor owner). */
  excludeUserId?: string | undefined
}

function utcDay(): string {
  return new Date().toISOString().slice(0, 10)
}

export function notificationDedupeKey(type: string, seed: string, userId: string, day = utcDay()): string {
  return createHash('sha256').update(`${type}:${seed}:${userId}:${day}`).digest('hex')
}

/** Inserts one notification unless muted by preferences or already sent today. */
export async function insertNotification(pool: Pick<Pool, 'query'>, input: NotificationInput): Promise<void> {
  const prefs = await pool.query<{ notification_preferences: unknown }>(
    `SELECT notification_preferences FROM user_profiles WHERE user_id = $1`,
    [input.userId],
  )
  const raw = prefs.rows[0]?.notification_preferences
  if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
    const record = raw as Record<string, unknown>
    if (record.in_app === false) return
    if (Array.isArray(record.disabled_types) && record.disabled_types.includes(input.type)) return
  }
  await pool.query(
    `INSERT INTO notifications (user_id, type, title, body, link, dedupe_key)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
    [
      input.userId,
      input.type,
      JSON.stringify(input.title),
      JSON.stringify(input.body ?? {}),
      input.link ?? null,
      notificationDedupeKey(input.type, input.dedupeSeed, input.userId),
    ],
  )
}

/**
 * Fans a notification out to every active follower of a store in one
 * statement, honouring each follower's preferences in SQL. The dedupe key
 * uses the same formula as `notificationDedupeKey`.
 */
export async function notifyStoreFollowers(pool: Pick<Pool, 'query'>, input: FollowerNotificationInput): Promise<number> {
  const result = await pool.query(
    `INSERT INTO notifications (user_id, type, title, body, link, dedupe_key)
     SELECT f.user_id, $2, $3::jsonb, $4::jsonb, $5,
            encode(sha256(convert_to($2 || ':' || $6 || ':' || f.user_id::text || ':' || $7, 'UTF8')), 'hex')
     FROM follows f
     JOIN users u ON u.id = f.user_id AND u.deleted_at IS NULL AND u.status = 'active'
     LEFT JOIN user_profiles up ON up.user_id = f.user_id
     WHERE f.store_id = $1
       AND f.deleted_at IS NULL
       AND ($8::uuid IS NULL OR f.user_id <> $8::uuid)
       AND COALESCE(up.notification_preferences->>'in_app', 'true') <> 'false'
       AND NOT COALESCE(
         jsonb_typeof(up.notification_preferences->'disabled_types') = 'array'
           AND (up.notification_preferences->'disabled_types') ? $2,
         false)
     ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
    [
      input.storeId,
      input.type,
      JSON.stringify(input.title),
      JSON.stringify(input.body ?? {}),
      input.link ?? null,
      input.dedupeSeed,
      utcDay(),
      input.excludeUserId ?? null,
    ],
  )
  return result.rowCount ?? 0
}
