import type { Pool, PoolClient } from 'pg'

/**
 * Email verification by link + number match (DEC-0057). Two secrets per
 * check, stored only as SHA-256 hashes: the device token (held by the screen
 * that signed up, used to watch and finish) and the link token (in the email).
 */

export type EmailVerificationStatus = 'pending' | 'approved' | 'denied' | 'completed' | 'superseded'

export interface EmailVerification {
  id: string
  user_id: string
  number: number
  choices: number[]
  status: EmailVerificationStatus
  emailed_at: Date | null
  expires_at: Date
  created_at: Date
}

const COLUMNS = 'id, user_id, number, choices, status, emailed_at, expires_at, created_at'

function toRecord(row: Record<string, unknown>): EmailVerification {
  return {
    id: String(row.id),
    user_id: String(row.user_id),
    number: Number(row.number),
    choices: (row.choices as unknown[]).map(Number),
    status: row.status as EmailVerificationStatus,
    emailed_at: (row.emailed_at as Date | null) ?? null,
    expires_at: row.expires_at as Date,
    created_at: row.created_at as Date,
  }
}

export function createEmailVerificationRepository(pool: Pick<Pool, 'query' | 'connect'>) {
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
    /** The newest check that can still be answered, if any. */
    async latestPending(userId: string): Promise<EmailVerification | null> {
      const result = await pool.query(
        `SELECT ${COLUMNS} FROM email_verifications
          WHERE user_id = $1 AND status = 'pending' AND expires_at > now()
          ORDER BY created_at DESC LIMIT 1`,
        [userId],
      )
      return result.rows[0] === undefined ? null : toRecord(result.rows[0])
    },

    /** Starts a new check; every older open check for the account stops working. */
    async create(input: { userId: string; deviceTokenHash: string; linkTokenHash: string; number: number; choices: number[]; ttlMs: number; userAgent?: string | undefined }): Promise<EmailVerification> {
      return withTransaction(async (client) => {
        await client.query(
          `UPDATE email_verifications SET status = 'superseded'
            WHERE user_id = $1 AND status IN ('pending', 'approved')`,
          [input.userId],
        )
        const result = await client.query(
          `INSERT INTO email_verifications (user_id, device_token_hash, link_token_hash, number, choices, requester_user_agent, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, now() + make_interval(secs => $7::double precision / 1000))
           RETURNING ${COLUMNS}`,
          [input.userId, input.deviceTokenHash, input.linkTokenHash, input.number, input.choices, input.userAgent?.slice(0, 512) ?? null, input.ttlMs],
        )
        return toRecord(result.rows[0] as Record<string, unknown>)
      })
    },

    /** A new screen takes over a pending check (signing in again soon after). */
    async replaceDeviceToken(id: string, deviceTokenHash: string): Promise<boolean> {
      const result = await pool.query(
        `UPDATE email_verifications SET device_token_hash = $2
          WHERE id = $1 AND status = 'pending' AND expires_at > now()`,
        [id, deviceTokenHash],
      )
      return (result.rowCount ?? 0) > 0
    },

    /** "Send the link again": the old link stops working. */
    async replaceLinkToken(id: string, linkTokenHash: string): Promise<boolean> {
      const result = await pool.query(
        `UPDATE email_verifications SET link_token_hash = $2, emailed_at = NULL
          WHERE id = $1 AND status = 'pending' AND expires_at > now()`,
        [id, linkTokenHash],
      )
      return (result.rowCount ?? 0) > 0
    },

    async markEmailed(id: string): Promise<void> {
      await pool.query('UPDATE email_verifications SET emailed_at = now() WHERE id = $1', [id])
    },

    async findByDeviceToken(id: string, deviceTokenHash: string): Promise<EmailVerification | null> {
      const result = await pool.query(`SELECT ${COLUMNS} FROM email_verifications WHERE id = $1 AND device_token_hash = $2`, [id, deviceTokenHash])
      return result.rows[0] === undefined ? null : toRecord(result.rows[0])
    },

    async findByLinkToken(id: string, linkTokenHash: string): Promise<EmailVerification | null> {
      const result = await pool.query(`SELECT ${COLUMNS} FROM email_verifications WHERE id = $1 AND link_token_hash = $2`, [id, linkTokenHash])
      return result.rows[0] === undefined ? null : toRecord(result.rows[0])
    },

    /**
     * Records the pick (one try). The right number also marks the email as
     * verified, in the same transaction.
     */
    async decide(id: string, approved: boolean, userAgent: string | undefined): Promise<string | null> {
      return withTransaction(async (client) => {
        const result = await client.query<{ user_id: string }>(
          `UPDATE email_verifications
              SET status = $2, decided_at = now(), confirmer_user_agent = $3
            WHERE id = $1 AND status = 'pending' AND expires_at > now()
            RETURNING user_id`,
          [id, approved ? 'approved' : 'denied', userAgent?.slice(0, 512) ?? null],
        )
        const userId = result.rows[0]?.user_id
        if (userId === undefined) return null
        if (approved) {
          await client.query(
            `UPDATE auth_credentials
                SET email_verified = true, email_verified_at = COALESCE(email_verified_at, now()),
                    email_verification_required = false, updated_at = now()
              WHERE user_id = $1`,
            [userId],
          )
        }
        return userId
      })
    },

    /** The signing-up screen finishes an approved check, once. */
    async complete(id: string): Promise<boolean> {
      const result = await pool.query(
        `UPDATE email_verifications SET status = 'completed', completed_at = now()
          WHERE id = $1 AND status = 'approved'`,
        [id],
      )
      return (result.rowCount ?? 0) > 0
    },

    /** True the first time only: the welcome email goes out once per account. */
    async claimWelcome(userId: string): Promise<boolean> {
      const result = await pool.query(
        'UPDATE users SET welcome_email_sent_at = now() WHERE id = $1 AND welcome_email_sent_at IS NULL',
        [userId],
      )
      return (result.rowCount ?? 0) > 0
    },

    async purgeOld(): Promise<void> {
      await pool.query(`DELETE FROM email_verifications WHERE expires_at < now() - interval '7 days'`)
    },
  }
}

export type EmailVerificationRepository = ReturnType<typeof createEmailVerificationRepository>
