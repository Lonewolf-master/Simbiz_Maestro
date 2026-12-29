import { createHmac, randomInt, timingSafeEqual } from 'node:crypto'

/**
 * One-time numeric codes and keyed digests.
 *
 * An 8-digit code has only 10^8 possibilities, so a plain hash could be
 * reversed by brute force if the database leaked. Codes are therefore stored
 * as an HMAC-SHA-256 under a server-side pepper (AUTH_CODE_PEPPER) that never
 * touches the database.
 */

/** Uniformly random numeric code, zero-padded (crypto.randomInt has no modulo bias). */
export function generateNumericCode(digits = 8): string {
  if (!Number.isInteger(digits) || digits < 4 || digits > 12) throw new RangeError('digits must be 4–12')
  let code = ''
  for (let index = 0; index < digits; index += 1) code += String(randomInt(0, 10))
  return code
}

export function keyedDigest(pepper: string, purpose: string, value: string): string {
  return createHmac('sha256', pepper).update(`${purpose}\u0000${value}`, 'utf8').digest('hex')
}

/** Constant-time comparison of two hex digests. */
export function digestsEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}

/** Codes are typed by people: drop spaces and dashes, keep digits only. */
export function normalizeNumericCode(raw: unknown, digits = 8): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null
  const value = String(raw).replace(/[\s-]/g, '')
  return new RegExp(`^\\d{${digits}}$`).test(value) ? value : null
}

/** "obasi@example.com" → "o•••i@example.com"; keeps the domain so people recognise the inbox. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@')
  if (local.length <= 2) return `${local.slice(0, 1)}•••@${domain}`
  return `${local.slice(0, 1)}•••${local.slice(-1)}@${domain}`
}

/** "+237670000056" → "•••• 56". */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  return `•••• ${digits.slice(-2)}`
}
