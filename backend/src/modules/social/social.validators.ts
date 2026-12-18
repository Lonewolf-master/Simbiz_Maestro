/**
 * Hand-rolled validators for the social module, mirroring the vendor module's
 * style (cross-module imports are forbidden; each module keeps its own copy).
 */

export const COMMENT_BODY_MAX_LENGTH = 2000
export const REVIEW_TITLE_MAX_LENGTH = 200
export const REVIEW_BODY_MAX_LENGTH = 5000
export const FOLDER_MAX_LENGTH = 100
export const DISPLAY_NAME_MAX_LENGTH = 255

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

/** Optional bounded string: undefined when absent/empty, null when invalid. */
export function optionalBoundedString(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (trimmed.length > maxLength) return null
  return trimmed
}

/** Rating must be an integer in [1,5] (product_reviews.rating CHECK). */
export function parseRating(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 1 || value > 5) return null
  return value
}
