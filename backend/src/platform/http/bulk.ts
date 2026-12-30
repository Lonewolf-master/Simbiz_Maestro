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

/**
 * "Select all" across pages (DEC-0060): instead of ids, a bulk request may say
 * `{ all: true, filters: {...}, expected: N }`: delete everything the list
 * shows with these filters. The server finds the matching items itself, so
 * one request covers every page. `expected` is the count the person was
 * shown; if more items match now, the request is refused rather than delete
 * things they never saw.
 */
export const BULK_ALL_MAX_ITEMS = 5000

export interface BulkAll {
  /** The list's own filters (strings only); each endpoint reads the ones it knows. */
  filters: Record<string, string>
  expected: number
}

export type BulkTarget = { ids: string[] } | { all: BulkAll }

/** `{ ids }` or `{ all: true, filters, expected }`, or an error message. */
export function readBulkTarget(body: Record<string, unknown>): BulkTarget | { error: string } {
  if (body.all !== true) return readBulkIds(body)
  if (body.ids !== undefined) return { error: 'Send either ids or all, not both.' }
  const expected = body.expected
  if (typeof expected !== 'number' || !Number.isInteger(expected) || expected < 1 || expected > BULK_ALL_MAX_ITEMS) {
    return { error: `expected must be the number of items shown, from 1 to ${BULK_ALL_MAX_ITEMS}.` }
  }
  const raw = body.filters ?? {}
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { error: 'filters must be an object.' }
  const filters: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined || value === null || value === '') continue
    if (typeof value !== 'string' || value.length > 200) return { error: `filters.${key} must be a short text.` }
    filters[key] = value.trim()
  }
  return { all: { filters, expected } }
}

export type MatchProblem = { status: 400 | 409; code: string; message: string }

/**
 * Collects every id a list would show, page by page, with the list's own
 * query (so the filters mean exactly what they mean on screen).
 */
export async function collectMatchingIds(
  all: BulkAll,
  fetchPage: (page: number, limit: number) => Promise<{ ids: string[]; total: number }>,
): Promise<{ ids: string[] } | MatchProblem> {
  const limit = BULK_MAX_ITEMS
  const first = await fetchPage(1, limit)
  if (first.total > BULK_ALL_MAX_ITEMS) {
    return { status: 400, code: 'TOO_MANY', message: `${first.total} items match. Narrow the filters to ${BULK_ALL_MAX_ITEMS} or fewer and try again.` }
  }
  if (first.total > all.expected) {
    return { status: 409, code: 'SELECTION_CHANGED', message: `${first.total} items match now, not ${all.expected}. Nothing was deleted. Check the list and try again.` }
  }
  const ids = [...first.ids]
  for (let page = 2; ids.length < first.total && page <= Math.ceil(BULK_ALL_MAX_ITEMS / limit) + 1; page++) {
    const next = await fetchPage(page, limit)
    if (next.ids.length === 0) break
    ids.push(...next.ids)
  }
  return { ids: [...new Set(ids)] }
}
