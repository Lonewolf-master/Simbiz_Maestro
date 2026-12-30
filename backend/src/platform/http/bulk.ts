/**
 * Body helpers for the admin portal's bulk actions (DEC-0054): a list of ids
 * and a reason kept in the audit log.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The most items one bulk request may name (one portal page holds at most 100). */
export const BULK_MAX_ITEMS = 100

export const REASON_MIN_LENGTH = 5
export const REASON_MAX_LENGTH = 500

/** Unique ids from `body.ids`, or an error message. */
export function readBulkIds(body: Record<string, unknown>): { ids: string[] } | { error: string } {
  const raw = body.ids
  if (!Array.isArray(raw) || raw.length === 0) return { error: 'ids must be a non-empty list.' }
  if (raw.length > BULK_MAX_ITEMS) return { error: `Choose at most ${BULK_MAX_ITEMS} items at a time.` }
  if (!raw.every((id) => typeof id === 'string' && UUID_PATTERN.test(id))) return { error: 'Every id must be a valid id.' }
  return { ids: [...new Set((raw as string[]).map((id) => id.toLowerCase()))] }
}

/** The trimmed reason from `body.reason`, or an error message. */
export function readReason(body: Record<string, unknown>): { reason: string } | { error: string } {
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
  if (reason.length < REASON_MIN_LENGTH || reason.length > REASON_MAX_LENGTH) {
    return { error: `Give a reason of ${REASON_MIN_LENGTH} to ${REASON_MAX_LENGTH} characters. It is kept in the audit log.` }
  }
  return { reason }
}
