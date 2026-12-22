/**
 * Hand-rolled validators for the posts module (same style as the other
 * modules — cross-module imports are forbidden).
 */

export const POST_BODY_MAX_LENGTH = 2000
export const COMMENT_BODY_MAX_LENGTH = 2000
export const MAX_POST_MEDIA = 10

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

/** Returns trimmed non-empty string within maxLength, else null. */
export function boundedString(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.length > maxLength) return null
  return trimmed
}

/**
 * Parses a media_ids array: must be an array of UUIDs, deduplicated,
 * at most MAX_POST_MEDIA entries. Returns null when absent/empty is OK
 * handled by caller; invalid shape returns 'invalid'.
 */
export function parseMediaIds(value: unknown): string[] | 'invalid' | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) return 'invalid'
  const ids = new Set<string>()
  for (const item of value) {
    if (!isValidUuid(item)) return 'invalid'
    ids.add(item)
  }
  if (ids.size > MAX_POST_MEDIA) return 'invalid'
  return [...ids]
}
