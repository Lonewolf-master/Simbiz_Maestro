import type { Pool, PoolClient } from 'pg'

export type ChallengeStatus = 'pending' | 'approved' | 'denied' | 'skipped' | 'completed'

export interface SignupChallenge {
  id: string
  provider_subject: string
  email: string
  display_name: string | null
  locale: 'en' | 'fr'
  number: number
  choices: number[]
  status: ChallengeStatus
  confirm_attempts: number
  expires_at: Date
}

export interface GoogleRepository {
  findLinkedUser(subject: string): Promise<{ identity_id: string; user_id: string } | null>
  touchIdentity(identityId: string): Promise<void>
  /**
   * Links a Google account to an existing account. When the account's email
   * was never verified, whoever set its password may not own the address:
   * the password is removed and every session ends, so only the verified
   * Google owner keeps access. Returns false if the account already has a
   * different Google account linked.
   */
  linkToExisting(input: { userId: string; subject: string; email: string }): Promise<{ linked: boolean; passwordRemoved: boolean }>
  /** Creates an account that signs in with Google only (no password yet). */
  createGoogleAccount(input: { email: string; displayName: string; locale: 'en' | 'fr'; subject: string }): Promise<string>

  createChallenge(input: {
    tokenHash: string
    subject: string
    email: string
    displayName: string | null
    locale: 'en' | 'fr'
    number: number
    choices: number[]
    ttlMs: number
    userAgent: string | undefined
  }): Promise<SignupChallenge>
  findChallenge(id: string): Promise<SignupChallenge | null>
  findChallengeByToken(id: string, tokenHash: string): Promise<SignupChallenge | null>
  /** One guess on the second device; a wrong number denies the challenge. */
  decideChallenge(id: string, approved: boolean, userAgent: string | undefined): Promise<boolean>
  /** Pending or approved → skipped/completed, exactly once. */
  finishChallenge(id: string, from: ChallengeStatus[], to: 'skipped' | 'completed'): Promise<boolean>
  supersedeOpenChallenges(subject: string): Promise<void>
  purgeOldChallenges(): Promise<void>
}

const CHALLENGE_COLUMNS = `id, provider_subject, email, display_name, locale, number, choices, status, confirm_attempts, expires_at`

function toChallenge(row: Record<string, unknown>): SignupChallenge {
  return {
    id: String(row.id),
    provider_subject: String(row.provider_subject),
    email: String(row.email),
    display_name: (row.display_name as string | null) ?? null,
    locale: row.locale === 'fr' ? 'fr' : 'en',
    number: Number(row.number),
    choices: (row.choices as number[]).map(Number),
    status: row.status as ChallengeStatus,
    confirm_attempts: Number(row.confirm_attempts),
    expires_at: row.expires_at as Date,
  }
}

export function createGoogleRepository(pool: Pick<Pool, 'query' | 'connect'>): GoogleRepository {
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

  return {
    async findLinkedUser(subject) {
      const result = await pool.query<{ identity_id: string; user_id: string }>(
        `SELECT i.id AS identity_id, i.user_id
           FROM auth_identities i JOIN users u ON u.id = i.user_id
          WHERE i.provider = 'google' AND i.provider_subject = $1 AND u.deleted_at IS NULL`,
        [subject],
      )
      return result.rows[0] ?? null
    },

    async touchIdentity(identityId) {
      await pool.query('UPDATE auth_identities SET last_used_at = now() WHERE id = $1', [identityId])
    },

    async linkToExisting({ userId, subject, email }) {
      return withTransaction(async (client) => {
        // A deleted account's old link must not block this Google account.
        await client.query(
          `DELETE FROM auth_identities i USING users u
            WHERE i.user_id = u.id AND u.deleted_at IS NOT NULL AND i.provider = 'google' AND i.provider_subject = $1`,
          [subject],
        )
        const inserted = await client.query(
          `INSERT INTO auth_identities (user_id, provider, provider_subject, email_at_link, last_used_at)
           VALUES ($1, 'google', $2, $3, now())
           ON CONFLICT DO NOTHING`,
          [userId, subject, email],
        )
        if (inserted.rowCount !== 1) return { linked: false, passwordRemoved: false }
        const credential = await client.query<{ email_verified: boolean }>(
          'SELECT email_verified FROM auth_credentials WHERE user_id = $1 FOR UPDATE',
          [userId],
        )
        const verified = credential.rows[0]?.email_verified === true
        if (verified) return { linked: true, passwordRemoved: false }
        await client.query(
          `UPDATE auth_credentials
              SET password_hash = NULL, email_verified = true, email_verified_at = now(),
                  failed_login_attempts = 0, locked_until = NULL, updated_at = now()
            WHERE user_id = $1`,
          [userId],
        )
        await client.query('UPDATE users SET auth_epoch = auth_epoch + 1, updated_at = now() WHERE id = $1', [userId])
        await client.query('UPDATE refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId])
        return { linked: true, passwordRemoved: true }
      })
    },

    async createGoogleAccount({ email, displayName, locale, subject }) {
      return withTransaction(async (client) => {
        // A deleted account's old link must not block this Google account.
        await client.query(
          `DELETE FROM auth_identities i USING users u
            WHERE i.user_id = u.id AND u.deleted_at IS NOT NULL AND i.provider = 'google' AND i.provider_subject = $1`,
          [subject],
        )
        const user = await client.query<{ id: string }>(
          `INSERT INTO users (email, display_name, locale) VALUES ($1, $2, $3) RETURNING id`,
          [email, displayName, locale],
        )
        const userId = user.rows[0]?.id
        if (userId === undefined) throw new Error('user insert returned no id')
        await client.query('INSERT INTO user_profiles (user_id) VALUES ($1)', [userId])
        await client.query(
          `INSERT INTO auth_credentials (user_id, password_hash, email_verified, email_verified_at)
           VALUES ($1, NULL, true, now())`,
          [userId],
        )
        await client.query(`INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, 'user', $1)`, [userId])
        await client.query(
          `INSERT INTO auth_identities (user_id, provider, provider_subject, email_at_link, last_used_at)
           VALUES ($1, 'google', $2, $3, now())`,
          [userId, subject, email],
        )
        return userId
      })
    },

    async createChallenge(input) {
      const result = await pool.query<Record<string, unknown>>(
        `INSERT INTO google_signup_challenges
           (token_hash, provider_subject, email, display_name, locale, number, choices, requester_user_agent, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() + make_interval(secs => $9))
         RETURNING ${CHALLENGE_COLUMNS}`,
        [input.tokenHash, input.subject, input.email, input.displayName, input.locale, input.number, input.choices,
          input.userAgent?.slice(0, 512) ?? null, input.ttlMs / 1000],
      )
      return toChallenge(result.rows[0] as Record<string, unknown>)
    },

    async findChallenge(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${CHALLENGE_COLUMNS} FROM google_signup_challenges WHERE id = $1`,
        [id],
      )
      return result.rows[0] === undefined ? null : toChallenge(result.rows[0])
    },

    async findChallengeByToken(id, tokenHash) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${CHALLENGE_COLUMNS} FROM google_signup_challenges WHERE id = $1 AND token_hash = $2`,
        [id, tokenHash],
      )
      return result.rows[0] === undefined ? null : toChallenge(result.rows[0])
    },

    async decideChallenge(id, approved, userAgent) {
      const result = await pool.query(
        `UPDATE google_signup_challenges
            SET status = $2, decided_at = now(), confirm_attempts = confirm_attempts + 1,
                confirmer_user_agent = $3
          WHERE id = $1 AND status = 'pending' AND expires_at > now()`,
        [id, approved ? 'approved' : 'denied', userAgent?.slice(0, 512) ?? null],
      )
      return result.rowCount === 1
    },

    async finishChallenge(id, from, to) {
      const result = await pool.query(
        `UPDATE google_signup_challenges
            SET status = $3, completed_at = now(), decided_at = COALESCE(decided_at, now())
          WHERE id = $1 AND status = ANY($2::text[]) AND expires_at > now()`,
        [id, from, to],
      )
      return result.rowCount === 1
    },

    async supersedeOpenChallenges(subject) {
      await pool.query(
        `UPDATE google_signup_challenges SET status = 'denied', decided_at = now()
          WHERE provider_subject = $1 AND status IN ('pending', 'approved')`,
        [subject],
      )
    },

    async purgeOldChallenges() {
      await pool.query(`DELETE FROM google_signup_challenges WHERE expires_at < now() - interval '1 day'`)
    },
  }
}
