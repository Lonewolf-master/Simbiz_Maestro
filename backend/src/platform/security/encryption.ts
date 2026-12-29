import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

/**
 * AES-256-GCM sealing for small secrets kept in the database (authenticator
 * shared secrets). Output: "v1.<iv>.<tag>.<ciphertext>" in base64url. The key
 * comes from MFA_ENCRYPTION_KEY and never touches the database.
 */
const VERSION = 'v1'

export function seal(key: Buffer, plaintext: string, associatedData = ''): string {
  if (key.length !== 32) throw new RangeError('Encryption key must be 32 bytes.')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(associatedData, 'utf8'))
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.')
}

/** Returns null when the value was tampered with, sealed under another key or bound to other data. */
export function open(key: Buffer, sealed: string, associatedData = ''): string | null {
  const [version, ivText, tagText, dataText] = sealed.split('.')
  if (version !== VERSION || ivText === undefined || tagText === undefined || dataText === undefined) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivText, 'base64url'))
    decipher.setAAD(Buffer.from(associatedData, 'utf8'))
    decipher.setAuthTag(Buffer.from(tagText, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(dataText, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
