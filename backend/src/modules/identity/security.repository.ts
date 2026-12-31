import type { Pool, PoolClient } from 'pg'

/**
 * Identity-owned security data: sign-in events, one-time codes, the
 * authenticator-app factor and recovery codes, admin-portal sessions and
 * pending staff accounts (migration 0022). Kept apart from the main identity
 * repository so the account-facing queries stay small.
 */

export type Surface = 'web' | 'admin'
export type AuthMethod = 'password' | 'totp' | 'recovery_code' | 'google'
export type AuthOutcome = 'success' | 'failure' | 'locked' | 'blocked'
export type CodePurpose = 'account_activation' | 'password_reset'
export type CodeChannel = 'email' | 'whatsapp' | 'sms'

export interface AuthEventInput {
  userId?: string | null
  surface: Surface
  method: AuthMethod
  outcome: AuthOutcome
  reason?: string
  identifierHash?: string
  ip?: string | undefined
  userAgent?: string | undefined
}

export interface OneTimeCodeRecord {
  id: string
  user_id: string
  purpose: CodePurpose
  channel: CodeChannel
  code_hash: string
  attempts: number
  max_attempts: number
  expires_at: Date
  created_at: Date
}

export interface TotpFactorRecord {
  user_id: string
  secret_ciphertext: string
  status: 'pending' | 'active'
  last_used_step: number | null
  activated_at: Date | null
}

export interface AdminSessionRecord {
  id: string
  user_id: string
  family_id: string | null
  expires_at: Date
  revoked_at: Date | null
  last_used_at: Date | null
  created_at: Date
  surface: Surface
  replaced_by: string | null
  user_agent: string | null
}

export interface PendingAccountInput {
  email: string
  displayName: string
  phone?: string
  locale: 'en' | 'fr'
  roleKey: 'super_admin' | 'admin' | 'ambassador'
  createdBy: string
}

export interface SecurityRepository {
  recordAuthEvent(input: AuthEventInput): Promise<void>
  countRecentFailures(userId: string, methods: AuthMethod[], sinceMs: number): Promise<number>

  createCode(input: {
    userId: string
    purpose: CodePurpose
    channel: CodeChannel
    codeHash: string
    ttlMs: number
    maxAttempts: number
    createdBy?: string | null
    ip?: string | undefined
    userAgent?: string | undefined
  }): Promise<{ id: string; expires_at: Date }>
  codeIssueStats(userId: string, purpose: CodePurpose, windowMs: number): Promise<{ lastCreatedAt: Date | null; countInWindow: number }>
  findActiveCode(userId: string, purpose: CodePurpose): Promise<OneTimeCodeRecord | null>
  /** Adds one failed attempt; returns the new attempt count. */
  registerFailedAttempt(codeId: string): Promise<number>
  /** Marks the code used; false if it was already used or superseded (race). */
  consumeCode(codeId: string): Promise<boolean>
  supersedeCodes(userId: string, purpose: CodePurpose): Promise<void>

  findTotpFactor(userId: string): Promise<TotpFactorRecord | null>
  savePendingTotp(userId: string, secretCiphertext: string): Promise<boolean>
  activateTotp(userId: string, step: number, recoveryCodeHashes: string[]): Promise<boolean>
  /** Atomically records the step; false when this or a later step was already used (replay). */
  claimTotpStep(userId: string, step: number): Promise<boolean>
  useRecoveryCode(userId: string, codeHash: string): Promise<boolean>
  countUnusedRecoveryCodes(userId: string): Promise<number>
  removeTotp(userId: string): Promise<void>

  createAdminSession(input: {
    userId: string
    tokenHash: string
    familyId: string
    expiresAt: Date
    ip?: string | undefined
    userAgent?: string | undefined
  }): Promise<string>
  findSessionByTokenHash(tokenHash: string): Promise<AdminSessionRecord | null>
  findSessionById(sessionId: string): Promise<AdminSessionRecord | null>
  rotateAdminSession(oldSessionId: string, input: {
    userId: string
    tokenHash: string
    familyId: string
    expiresAt: Date
    ip?: string | undefined
    userAgent?: string | undefined
  }): Promise<string | null>
  revokeSession(sessionId: string): Promise<void>
  revokeFamily(familyId: string): Promise<void>

  createPendingAccount(input: PendingAccountInput): Promise<string>
  /** Sets the first password and activates; false unless the account was pending. */
  activateAccount(userId: string, passwordHash: string): Promise<boolean>
  liftExpiredSuspension(userId: string): Promise<boolean>
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const number = Number(value)
  return Number.isFinite(number) ? number : null
}

export function createSecurityRepository(pool: Pick<Pool, 'query' | 'connect'>): SecurityRepository {
  async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const result = await fn(client)
      await client.query('COMMIT')
      return result
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  async function insertSession(
    client: Pick<Pool, 'query'> | PoolClient,
    input: { userId: string; tokenHash: string; familyId: string; expiresAt: Date; ip?: string | undefined; userAgent?: string | undefined },
  ): Promise<string> {
    const result = await client.query<{ id: string }>(
      `INSERT INTO refresh_sessions (user_id, token_hash, family_id, expires_at, user_agent, ip, surface, last_used_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'admin', now())
       RETURNING id`,
      [input.userId, input.tokenHash, input.familyId, input.expiresAt, input.userAgent ?? null, input.ip ?? null],
    )
    const id = result.rows[0]?.id
    if (id === undefined) throw new Error('admin session insert returned no id')
    return id
  }

  return {
    async recordAuthEvent(input) {
      await pool.query(
        `INSERT INTO auth_events (user_id, surface, method, outcome, reason, identifier_hash, ip, user_agent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          input.userId ?? null,
          input.surface,
          input.method,
          input.outcome,
          input.reason ?? null,
          input.identifierHash ?? null,
          input.ip ?? null,
          input.userAgent === undefined ? null : input.userAgent.slice(0, 400),
        ],
      )
    },

    async countRecentFailures(userId, methods, sinceMs) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM auth_events
         WHERE user_id = $1 AND outcome = 'failure' AND method = ANY($2::text[])
           AND created_at > now() - ($3::bigint * interval '1 millisecond')`,
        [userId, methods, sinceMs],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async createCode(input) {
      return withTransaction(async (client) => {
        // Only the newest code for a purpose is ever valid.
        await client.query(
          `UPDATE one_time_codes SET superseded_at = now()
           WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL AND superseded_at IS NULL`,
          [input.userId, input.purpose],
        )
        const result = await client.query<{ id: string; expires_at: Date }>(
          `INSERT INTO one_time_codes
             (user_id, purpose, channel, code_hash, max_attempts, expires_at, created_by, ip, user_agent)
           VALUES ($1, $2, $3, $4, $5, now() + ($6::bigint * interval '1 millisecond'), $7, $8, $9)
           RETURNING id, expires_at`,
          [
            input.userId,
            input.purpose,
            input.channel,
            input.codeHash,
            input.maxAttempts,
            input.ttlMs,
            input.createdBy ?? null,
            input.ip ?? null,
            input.userAgent === undefined ? null : input.userAgent.slice(0, 400),
          ],
        )
        const row = result.rows[0]
        if (row === undefined) throw new Error('one-time code insert returned no row')
        return row
      })
    },

    async codeIssueStats(userId, purpose, windowMs) {
      const result = await pool.query<{ last_created_at: Date | null; count: string }>(
        `SELECT max(created_at) AS last_created_at,
                count(*) FILTER (WHERE created_at > now() - ($3::bigint * interval '1 millisecond'))::text AS count
         FROM one_time_codes WHERE user_id = $1 AND purpose = $2`,
        [userId, purpose, windowMs],
      )
      const row = result.rows[0]
      return { lastCreatedAt: row?.last_created_at ?? null, countInWindow: Number(row?.count ?? 0) }
    },

    async findActiveCode(userId, purpose) {
      const result = await pool.query<OneTimeCodeRecord>(
        `SELECT id, user_id, purpose, channel, code_hash, attempts, max_attempts, expires_at, created_at
         FROM one_time_codes
         WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL AND superseded_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId, purpose],
      )
      return result.rows[0] ?? null
    },

    async registerFailedAttempt(codeId) {
      const result = await pool.query<{ attempts: number }>(
        'UPDATE one_time_codes SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts',
        [codeId],
      )
      return result.rows[0]?.attempts ?? Number.MAX_SAFE_INTEGER
    },

    async consumeCode(codeId) {
      const result = await pool.query(
        `UPDATE one_time_codes SET consumed_at = now()
         WHERE id = $1 AND consumed_at IS NULL AND superseded_at IS NULL
           AND expires_at > now() AND attempts < max_attempts`,
        [codeId],
      )
      return (result.rowCount ?? 0) === 1
    },

    async supersedeCodes(userId, purpose) {
      await pool.query(
        `UPDATE one_time_codes SET superseded_at = now()
         WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL AND superseded_at IS NULL`,
        [userId, purpose],
      )
    },

    async findTotpFactor(userId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT user_id, secret_ciphertext, status, last_used_step, activated_at
         FROM mfa_totp_factors WHERE user_id = $1`,
        [userId],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        user_id: String(row.user_id),
        secret_ciphertext: String(row.secret_ciphertext),
        status: row.status === 'active' ? 'active' : 'pending',
        last_used_step: toNumberOrNull(row.last_used_step),
        activated_at: (row.activated_at as Date | null) ?? null,
      }
    },

    async savePendingTotp(userId, secretCiphertext) {
      // Never overwrite an active factor: enrolment only replaces a pending one.
      const result = await pool.query(
        `INSERT INTO mfa_totp_factors (user_id, secret_ciphertext, status)
         VALUES ($1, $2, 'pending')
         ON CONFLICT (user_id) DO UPDATE
           SET secret_ciphertext = EXCLUDED.secret_ciphertext, created_at = now(), last_used_step = NULL
           WHERE mfa_totp_factors.status = 'pending'`,
        [userId, secretCiphertext],
      )
      return (result.rowCount ?? 0) === 1
    },

    async activateTotp(userId, step, recoveryCodeHashes) {
      return withTransaction(async (client) => {
        const updated = await client.query(
          `UPDATE mfa_totp_factors SET status = 'active', activated_at = now(), last_used_step = $2
           WHERE user_id = $1 AND status = 'pending'`,
          [userId, step],
        )
        if ((updated.rowCount ?? 0) !== 1) return false
        await client.query('DELETE FROM mfa_recovery_codes WHERE user_id = $1', [userId])
        for (const hash of recoveryCodeHashes) {
          await client.query('INSERT INTO mfa_recovery_codes (user_id, code_hash) VALUES ($1, $2)', [userId, hash])
        }
        return true
      })
    },

    async claimTotpStep(userId, step) {
      const result = await pool.query(
        `UPDATE mfa_totp_factors SET last_used_step = $2
         WHERE user_id = $1 AND status = 'active' AND (last_used_step IS NULL OR last_used_step < $2)`,
        [userId, step],
      )
      return (result.rowCount ?? 0) === 1
    },

    async useRecoveryCode(userId, codeHash) {
      const result = await pool.query(
        `UPDATE mfa_recovery_codes SET used_at = now()
         WHERE id = (
           SELECT id FROM mfa_recovery_codes
           WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL
           LIMIT 1 FOR UPDATE SKIP LOCKED
         )`,
        [userId, codeHash],
      )
      return (result.rowCount ?? 0) === 1
    },

    async countUnusedRecoveryCodes(userId) {
      const result = await pool.query<{ count: string }>(
        'SELECT count(*)::text AS count FROM mfa_recovery_codes WHERE user_id = $1 AND used_at IS NULL',
        [userId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async removeTotp(userId) {
      await withTransaction(async (client) => {
        await client.query('DELETE FROM mfa_recovery_codes WHERE user_id = $1', [userId])
        await client.query('DELETE FROM mfa_totp_factors WHERE user_id = $1', [userId])
      })
    },

    async createAdminSession(input) {
      return insertSession(pool, input)
    },

    async findSessionByTokenHash(tokenHash) {
      const result = await pool.query<AdminSessionRecord>(
        `SELECT id, user_id, family_id, expires_at, revoked_at, last_used_at, created_at, surface, replaced_by, user_agent
         FROM refresh_sessions WHERE token_hash = $1`,
        [tokenHash],
      )
      return result.rows[0] ?? null
    },

    async findSessionById(sessionId) {
      const result = await pool.query<AdminSessionRecord>(
        `SELECT id, user_id, family_id, expires_at, revoked_at, last_used_at, created_at, surface, replaced_by, user_agent
         FROM refresh_sessions WHERE id = $1`,
        [sessionId],
      )
      return result.rows[0] ?? null
    },

    async rotateAdminSession(oldSessionId, input) {
      return withTransaction(async (client) => {
        // Lock the old row so two concurrent refreshes cannot both rotate it.
        const locked = await client.query(
          `SELECT id FROM refresh_sessions WHERE id = $1 AND revoked_at IS NULL FOR UPDATE`,
          [oldSessionId],
        )
        if ((locked.rowCount ?? 0) !== 1) return null
        const newId = await insertSession(client, input)
        await client.query(
          'UPDATE refresh_sessions SET revoked_at = now(), replaced_by = $2 WHERE id = $1',
          [oldSessionId, newId],
        )
        return newId
      })
    },

    async revokeSession(sessionId) {
      await pool.query('UPDATE refresh_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [sessionId])
    },

    async revokeFamily(familyId) {
      await pool.query('UPDATE refresh_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL', [familyId])
    },

    async createPendingAccount(input) {
      return withTransaction(async (client) => {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO users (email, phone, display_name, locale, status)
           VALUES ($1, $2, $3, $4, 'pending_activation')
           RETURNING id`,
          [input.email, input.phone ?? null, input.displayName, input.locale],
        )
        const userId = inserted.rows[0]?.id
        if (userId === undefined) throw new Error('staff account insert returned no id')
        await client.query('INSERT INTO user_profiles (user_id) VALUES ($1)', [userId])
        await client.query('INSERT INTO auth_credentials (user_id, password_hash) VALUES ($1, NULL)', [userId])
        await client.query(
          'INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, $2, $3)',
          [userId, input.roleKey, input.createdBy],
        )
        return userId
      })
    },

    async activateAccount(userId, passwordHash) {
      return withTransaction(async (client) => {
        const updated = await client.query(
          `UPDATE users SET status = 'active' WHERE id = $1 AND status = 'pending_activation' AND deleted_at IS NULL`,
          [userId],
        )
        if ((updated.rowCount ?? 0) !== 1) return false
        // Receiving the activation code proves the email address.
        await client.query(
          `UPDATE auth_credentials
           SET password_hash = $2, email_verified = true, email_verified_at = COALESCE(email_verified_at, now()),
               failed_login_attempts = 0, locked_until = NULL
           WHERE user_id = $1`,
          [userId, passwordHash],
        )
        await client.query('UPDATE users SET auth_epoch = auth_epoch + 1 WHERE id = $1', [userId])
        return true
      })
    },

    async liftExpiredSuspension(userId) {
      const result = await pool.query(
        `UPDATE users SET status = 'active', suspended_at = NULL, suspension_reason = NULL, suspended_until = NULL
         WHERE id = $1 AND status = 'suspended' AND suspended_until IS NOT NULL AND suspended_until <= now()`,
        [userId],
      )
      return (result.rowCount ?? 0) === 1
    },
  }
}
