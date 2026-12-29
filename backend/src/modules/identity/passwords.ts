import { hash, verify, type Algorithm } from '@node-rs/argon2'

/**
 * Password hashing uses Argon2id (OWASP-recommended parameters for the pilot:
 * 19 MiB memory, 2 iterations, 1 lane). Hashes are PHC strings stored in
 * auth_credentials.password_hash. `Algorithm` is a const enum and cannot be
 * referenced under verbatimModuleSyntax, so the Argon2id discriminant (2) is
 * asserted through the imported type.
 */
const ARGON2_ALGORITHM_ARGON2ID = 2 as Algorithm

const ARGON2_OPTIONS = {
  algorithm: ARGON2_ALGORITHM_ARGON2ID,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
} as const

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS)
}

/**
 * A NULL hash (pending staff account, or an account that only signs in with
 * Google) never matches; the dummy hash keeps the timing the same as a real
 * failed check.
 */
export async function verifyPassword(passwordHash: string | null, password: string): Promise<boolean> {
  if (passwordHash === null) {
    await verifyPassword(await dummyPasswordHash(), password)
    return false
  }
  try {
    return await verify(passwordHash, password)
  } catch {
    return false
  }
}

let dummyHashPromise: Promise<string> | undefined

/**
 * A valid Argon2id hash of a random throwaway value, used to keep login
 * timing roughly constant when the account does not exist (mitigates
 * user-enumeration via response time).
 */
export function dummyPasswordHash(): Promise<string> {
  dummyHashPromise ??= hashPassword(`dummy-${Math.random().toString(36).slice(2)}`)
  return dummyHashPromise
}
