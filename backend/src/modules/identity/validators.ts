const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const LETTER_PATTERN = /[A-Za-zÀ-ÖØ-öø-ÿ]/
const NUMBER_PATTERN = /\d/
const E164_LIKE_PATTERN = /^\+?[0-9][0-9\s().-]{4,19}$/

export const PASSWORD_MIN_LENGTH = 10
export const DISPLAY_NAME_MAX_LENGTH = 120
export const LOCALES = ['en', 'fr'] as const
export type Locale = (typeof LOCALES)[number]

export function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_PATTERN.test(value.trim())
}

export function isValidPhone(value: unknown): value is string {
  return typeof value === 'string' && E164_LIKE_PATTERN.test(value.trim())
}

/** Returns an error code when invalid, null when valid. Policy: min 10 chars, at least one letter and one digit. */
export function passwordPolicyError(password: unknown): string | null {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return 'PASSWORD_TOO_SHORT'
  }
  if (password.length > 256) {
    return 'PASSWORD_TOO_LONG'
  }
  if (!LETTER_PATTERN.test(password) || !NUMBER_PATTERN.test(password)) {
    return 'PASSWORD_POLICY'
  }
  return null
}

export function normalizeLocale(value: unknown): Locale | null {
  if (value === undefined || value === null || value === '') return 'en'
  if (typeof value === 'string' && (LOCALES as readonly string[]).includes(value)) {
    return value as Locale
  }
  return null
}

export function optionalString(value: unknown, maxLength: number): string | null | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  if (trimmed.length > maxLength) return null
  return trimmed
}
