import type { Pool } from 'pg'

/**
 * Retention & anonymization job (T9 / Wave J, DEC-0018, SRS §13.3/§15.2).
 *
 * Policy (all windows configurable via platform_config, seeded by migration
 * 0013; code defaults match the seeds):
 *
 * | Data                    | Key                                   | Default | Action |
 * |-------------------------|---------------------------------------|---------|--------|
 * | events.actor/session    | analytics.events_anonymize_days       | 365     | NULL actor_user_id + anonymous_session_id, set anonymized_at (target/store/vendor ids kept for aggregates) |
 * | events rows             | analytics.events_retention_days       | 730     | DELETE raw rows (aggregates live in daily_discovery_metrics + dashboards) |
 * | contact_clicks          | retention.contact_clicks_days         | 730     | DELETE rows |
 * | notifications (read)    | retention.notifications_read_days     | 180     | DELETE rows where read_at is older than the window; unread kept |
 *
 * DEC-0018 base policy is 2y active / 5y archive / anonymized after; the pilot
 * uses the configurable hot windows above — raw events are the hot window only.
 * The job is deliberately simple and idempotent; it never throws per-statement
 * failures into the scheduler (errors are logged and the next run retries).
 */

export interface RetentionWindows {
  eventsAnonymizeDays: number
  eventsRetentionDays: number
  contactClicksDays: number
  notificationsReadDays: number
}

export interface RetentionResult {
  eventsAnonymized: number
  eventsPurged: number
  contactClicksPurged: number
  notificationsPurged: number
}

const DEFAULTS: RetentionWindows = {
  eventsAnonymizeDays: 365,
  eventsRetentionDays: 730,
  contactClicksDays: 730,
  notificationsReadDays: 180,
}

const CONFIG_KEYS: Record<keyof RetentionWindows, string> = {
  eventsAnonymizeDays: 'analytics.events_anonymize_days',
  eventsRetentionDays: 'analytics.events_retention_days',
  contactClicksDays: 'retention.contact_clicks_days',
  notificationsReadDays: 'retention.notifications_read_days',
}

function positiveIntOr(value: unknown, fallback: number): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback
}

/** Reads platform_config retention keys; falls back to documented defaults. */
export async function loadRetentionWindows(pool: Pick<Pool, 'query'>): Promise<RetentionWindows> {
  const result = await pool.query<{ key: string; value: unknown }>(
    `SELECT key, value FROM platform_config WHERE key = ANY($1::text[])`,
    [Object.values(CONFIG_KEYS)],
  )
  const byKey = new Map(result.rows.map((row) => [row.key, row.value]))
  const windows = { ...DEFAULTS }
  for (const [field, key] of Object.entries(CONFIG_KEYS) as Array<[keyof RetentionWindows, string]>) {
    if (byKey.has(key)) windows[field] = positiveIntOr(byKey.get(key), DEFAULTS[field])
  }
  return windows
}

/**
 * Executes one retention pass. `overrides` lets tests (and ops) pin windows
 * without touching platform_config. Returns per-table affected counts.
 */
export async function runRetentionJob(
  pool: Pick<Pool, 'query'>,
  overrides: Partial<RetentionWindows> = {},
): Promise<RetentionResult> {
  const configured = await loadRetentionWindows(pool)
  const windows: RetentionWindows = { ...configured, ...overrides }

  // 1. Anonymize: strip actor + session identifiers from events past the
  //    anonymize window. Target/store/vendor ids are kept (they are tenant
  //    attribution, not personal data). Idempotent via anonymized_at IS NULL.
  const anonymized = await pool.query(
    `UPDATE events
     SET actor_user_id = NULL,
         anonymous_session_id = NULL,
         anonymized_at = now()
     WHERE anonymized_at IS NULL
       AND occurred_at < now() - ($1 || ' days')::interval`,
    [String(windows.eventsAnonymizeDays)],
  )

  // 2. Purge raw events past the retention window — only aggregates remain.
  const eventsPurged = await pool.query(
    `DELETE FROM events
     WHERE occurred_at < now() - ($1 || ' days')::interval`,
    [String(windows.eventsRetentionDays)],
  )

  // 3. Purge contact click rows past their retention window.
  const clicksPurged = await pool.query(
    `DELETE FROM contact_clicks
     WHERE created_at < now() - ($1 || ' days')::interval`,
    [String(windows.contactClicksDays)],
  )

  // 4. Purge read notifications past their retention window. Unread
  //    notifications are kept — they may still be actionable.
  const notificationsPurged = await pool.query(
    `DELETE FROM notifications
     WHERE read_at IS NOT NULL
       AND read_at < now() - ($1 || ' days')::interval`,
    [String(windows.notificationsReadDays)],
  )

  return {
    eventsAnonymized: anonymized.rowCount ?? 0,
    eventsPurged: eventsPurged.rowCount ?? 0,
    contactClicksPurged: clicksPurged.rowCount ?? 0,
    notificationsPurged: notificationsPurged.rowCount ?? 0,
  }
}

export interface RetentionJobHandle {
  stop(): void
}

/**
 * Schedules a daily retention pass. The interval is unref'd so it never keeps
 * the process alive; the first run happens one interval after start (deploys
 * are expected to run `runRetentionJob` manually or rely on the daily tick).
 * Exposed for tests via runRetentionJob directly.
 */
export function startRetentionJob(
  pool: Pick<Pool, 'query'>,
  options: { intervalMs?: number } = {},
): RetentionJobHandle {
  const intervalMs = options.intervalMs ?? 24 * 60 * 60 * 1000

  async function tick() {
    try {
      const result = await runRetentionJob(pool)
      console.log(JSON.stringify({ event: 'retention_job_completed', ...result }))
    } catch (error) {
      console.error(JSON.stringify({
        event: 'retention_job_failed',
        errorType: error instanceof Error ? error.name : 'UnknownError',
      }))
    }
  }

  const timer = setInterval(() => {
    void tick()
  }, intervalMs)
  timer.unref()

  return {
    stop() {
      clearInterval(timer)
    },
  }
}
