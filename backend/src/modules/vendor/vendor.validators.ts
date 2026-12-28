/**
 * Hand-rolled validators for the vendor module, mirroring the identity module's
 * style (identity internals are not exported across module boundaries).
 */

export const BUSINESS_NAME_MAX_LENGTH = 255
export const DESCRIPTION_MAX_LENGTH = 5000
export const SHORT_TEXT_MAX_LENGTH = 255
export const PHONE_MAX_LENGTH = 32
export const SLUG_MAX_LENGTH = 80
export const SLUG_MIN_LENGTH = 2
export const STORE_NAME_MAX_LENGTH = 255
export const OPENING_HOURS_MAX_LENGTH = 1000

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const STRICT_E164_PATTERN = /^\+[1-9][0-9]{6,14}$/
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const STORE_STATUSES = ['pending', 'active', 'suspended', 'closed'] as const
export type StoreStatus = (typeof STORE_STATUSES)[number]
export const STORE_VISIBILITIES = ['draft', 'published'] as const
export type StoreVisibility = (typeof STORE_VISIBILITIES)[number]
/** Statuses an administrator may set (pending is only the initial state). */
export const ADMIN_STORE_STATUSES = ['active', 'suspended', 'closed'] as const
export type AdminStoreStatus = (typeof ADMIN_STORE_STATUSES)[number]
export const STATUS_REASON_MAX_LENGTH = 500
export const MAX_SUSPENSION_DAYS = 365

export function isStoreVisibility(value: unknown): value is StoreVisibility {
  return typeof value === 'string' && (STORE_VISIBILITIES as readonly string[]).includes(value)
}

export function isAdminStoreStatus(value: unknown): value is AdminStoreStatus {
  return typeof value === 'string' && (ADMIN_STORE_STATUSES as readonly string[]).includes(value)
}

export function isStoreStatus(value: unknown): value is StoreStatus {
  return typeof value === 'string' && (STORE_STATUSES as readonly string[]).includes(value)
}

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_PATTERN.test(value.trim())
}

/** Strict E.164 as enforced by the stores.whatsapp_e164 CHECK constraint. */
export function isValidWhatsappE164(value: unknown): value is string {
  return typeof value === 'string' && STRICT_E164_PATTERN.test(value.trim())
}

export function isValidPhone(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= PHONE_MAX_LENGTH
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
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

/** Returns trimmed string, undefined when absent/empty, null when invalid. */
export function optionalString(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (trimmed.length > maxLength) return null
  return trimmed
}

export function requiredString(value: unknown, maxLength: number): string | null {
  const result = optionalString(value, maxLength)
  return result === undefined ? null : result
}

/** Custom slug validation: lowercase alnum segments joined by single dashes. */
export function isValidCustomSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length >= SLUG_MIN_LENGTH &&
    value.length <= SLUG_MAX_LENGTH &&
    SLUG_PATTERN.test(value)
  )
}

const DIACRITICS_PATTERN = new RegExp(
  `[${String.fromCharCode(0x300)}-${String.fromCharCode(0x36f)}]`,
  'g',
)
/**
 * Derives a URL-safe slug base from a display name: lowercase, diacritics
 * stripped, non-alphanumerics collapsed to single dashes.
 */
export function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(DIACRITICS_PATTERN, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX_LENGTH)
    .replace(/-+$/g, '')
  return base === '' ? 'store' : base
}

export interface Coordinates {
  latitude: number | null
  longitude: number | null
}

/**
 * Validates a latitude/longitude pair. The DB CHECK requires both-or-neither;
 * `present` tracks whether either key was supplied in the request body.
 */
export function parseCoordinates(
  latitude: unknown,
  longitude: unknown,
  eitherPresent: boolean,
): Coordinates | 'invalid' | 'absent' {
  if (!eitherPresent) return 'absent'
  if (latitude === null && longitude === null) return { latitude: null, longitude: null }
  if (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 && latitude <= 90 &&
    longitude >= -180 && longitude <= 180
  ) {
    return { latitude, longitude }
  }
  return 'invalid'
}
