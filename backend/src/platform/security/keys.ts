import { createHash } from 'node:crypto'
import type { AppConfig } from '../config/config.ts'

/**
 * Server-side keys for one-time codes and authenticator secrets. Production
 * must configure both; development and test fall back to clearly labelled
 * values so `npm run dev` works without extra setup (same pattern as
 * resolveJwtSecret).
 */
const DEVELOPMENT_ONLY_PEPPER = 'dev-only-insecure-auth-code-pepper-do-not-use-in-production'
const DEVELOPMENT_ONLY_MFA_KEY_SEED = 'dev-only-insecure-mfa-key-do-not-use-in-production'

export function resolveAuthCodePepper(config: AppConfig): string {
  if (config.authCodePepper !== undefined && config.authCodePepper !== '') return config.authCodePepper
  if (config.nodeEnv === 'production') throw new Error('AUTH_CODE_PEPPER is required when NODE_ENV=production.')
  return DEVELOPMENT_ONLY_PEPPER
}

export function resolveMfaEncryptionKey(config: AppConfig): Buffer {
  if (config.mfaEncryptionKey !== undefined) return config.mfaEncryptionKey
  if (config.nodeEnv === 'production') throw new Error('MFA_ENCRYPTION_KEY is required when NODE_ENV=production.')
  return createHash('sha256').update(DEVELOPMENT_ONLY_MFA_KEY_SEED).digest()
}
