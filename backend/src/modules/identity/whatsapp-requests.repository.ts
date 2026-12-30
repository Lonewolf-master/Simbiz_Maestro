import type { Pool } from 'pg'

/** Storage for WhatsApp code requests (DEC-0052, migration 0026). */

export type WhatsAppRequestOutcome = 'code_sent' | 'no_account' | 'throttled' | 'failed'

export interface WhatsAppRequestRecord {
  id: string
  status: 'waiting' | 'answered' | 'superseded'
  expires_at: Date
}

const RETENTION_DAYS = 7

export function createWhatsAppRequestsRepository(pool: Pick<Pool, 'query'>) {
  return {
    /** Creates a waiting request; older waiting requests for the same number are superseded. */
    async create(input: { phoneDigest: string; tokenHash: string; ttlMs: number }): Promise<{ id: string; expires_at: Date }> {
      await pool.query(
        `UPDATE whatsapp_code_requests SET status = 'superseded'
          WHERE phone_digest = $1 AND status = 'waiting'`,
        [input.phoneDigest],
      )
      const result = await pool.query<{ id: string; expires_at: Date }>(
        `INSERT INTO whatsapp_code_requests (purpose, phone_digest, token_hash, expires_at)
         VALUES ('password_reset', $1, $2, now() + make_interval(secs => $3))
         RETURNING id, expires_at`,
        [input.phoneDigest, input.tokenHash, input.ttlMs / 1000],
      )
      const row = result.rows[0]
      if (row === undefined) throw new Error('whatsapp_code_requests insert returned no row')
      return row
    },

    async findForWatcher(id: string, tokenHash: string): Promise<WhatsAppRequestRecord | null> {
      const result = await pool.query<WhatsAppRequestRecord>(
        `SELECT id, status, expires_at FROM whatsapp_code_requests WHERE id = $1 AND token_hash = $2`,
        [id, tokenHash],
      )
      return result.rows[0] ?? null
    },

    /** True when this incoming message was already handled (Meta repeats callbacks). */
    async seenInbound(providerMessageId: string): Promise<boolean> {
      const result = await pool.query(`SELECT 1 FROM whatsapp_code_requests WHERE inbound_message_id = $1`, [providerMessageId])
      return (result.rowCount ?? 0) > 0
    },

    /**
     * Atomically takes the newest waiting, unexpired request for this number.
     * Only one incoming message can answer a request.
     */
    async claim(phoneDigest: string, providerMessageId: string): Promise<string | null> {
      const result = await pool.query<{ id: string }>(
        `UPDATE whatsapp_code_requests
            SET status = 'answered', inbound_message_id = $2, answered_at = now()
          WHERE id = (
                SELECT id FROM whatsapp_code_requests
                 WHERE phone_digest = $1 AND status = 'waiting' AND expires_at > now()
                 ORDER BY created_at DESC
                 LIMIT 1)
            AND status = 'waiting'
          RETURNING id`,
        [phoneDigest, providerMessageId],
      )
      return result.rows[0]?.id ?? null
    },

    async setOutcome(id: string, outcome: WhatsAppRequestOutcome): Promise<void> {
      await pool.query(`UPDATE whatsapp_code_requests SET outcome = $2 WHERE id = $1`, [id, outcome])
    },

    async purgeOld(): Promise<void> {
      await pool.query(`DELETE FROM whatsapp_code_requests WHERE created_at < now() - make_interval(days => $1)`, [RETENTION_DAYS])
    },
  }
}

export type WhatsAppRequestsRepository = ReturnType<typeof createWhatsAppRequestsRepository>
