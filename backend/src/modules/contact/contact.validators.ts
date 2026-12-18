/**
 * Hand-rolled validators for the contact module (same style as vendor/social;
 * cross-module imports are forbidden).
 */

export const NOTES_MAX_LENGTH = 5000
export const CLIENT_EVENT_ID_MAX_LENGTH = 128
export const ANONYMOUS_SESSION_ID_MAX_LENGTH = 128

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STRICT_E164_PATTERN = /^\+[1-9][0-9]{6,14}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

/** Strict E.164 — mirrors the stores.whatsapp_e164 CHECK constraint. */
export function isValidWhatsappE164(value: unknown): value is string {
  return typeof value === 'string' && STRICT_E164_PATTERN.test(value.trim())
}

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_PATTERN.test(value.trim())
}

export function isValidPhone(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 32
}

export function isValidWebsite(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > 500) return false
  try {
    const url = new URL(trimmed)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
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
