import type { Pool } from 'pg'
import type { DeliveryStatus } from '../../platform/messaging/whatsapp.ts'

export type MessagePurpose = 'password_reset' | 'account_activation'

export interface MessagingRepository {
  recordAccepted(input: { userId: string; purpose: MessagePurpose; providerMessageId: string }): Promise<void>
  /**
   * Moves a message forward (accepted → sent → delivered → read; failed is
   * final). Replays and out-of-order callbacks change nothing. Returns the
   * message when its status changed, null otherwise.
   */
  applyStatus(input: { providerMessageId: string; status: DeliveryStatus; at: Date; errorCode: string | null }): Promise<{ user_id: string | null; purpose: MessagePurpose } | null>
  insertAudit(input: { action: string; targetId: string | null; metadata: Record<string, unknown> }): Promise<void>
  purgeOlderThan(days: number): Promise<number>
}

const RANK = `CASE %s WHEN 'accepted' THEN 0 WHEN 'sent' THEN 1 WHEN 'delivered' THEN 2 WHEN 'read' THEN 3 ELSE 4 END`

export function createMessagingRepository(pool: Pick<Pool, 'query'>): MessagingRepository {
  return {
    async recordAccepted({ userId, purpose, providerMessageId }) {
      await pool.query(
        `INSERT INTO outbound_messages (channel, purpose, user_id, provider_message_id)
         VALUES ('whatsapp', $1, $2, $3)
         ON CONFLICT (provider_message_id) DO NOTHING`,
        [purpose, userId, providerMessageId],
      )
    },

    async applyStatus({ providerMessageId, status, at, errorCode }) {
      const result = await pool.query<{ user_id: string | null; purpose: MessagePurpose }>(
        `UPDATE outbound_messages
            SET status = $2,
                error_code = COALESCE($3, error_code),
                status_at = $4,
                updated_at = now()
          WHERE provider_message_id = $1
            AND ${RANK.replace('%s', 'status')} < ${RANK.replace('%s', '$2::text')}
          RETURNING user_id, purpose`,
        [providerMessageId, status, errorCode, at],
      )
      return result.rows[0] ?? null
    },

    async insertAudit({ action, targetId, metadata }) {
      await pool.query(
        `INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata)
         VALUES (NULL, $1, 'user', $2, $3)`,
        [action, targetId, JSON.stringify(metadata)],
      )
    },

    async purgeOlderThan(days) {
      const result = await pool.query(
        `DELETE FROM outbound_messages WHERE created_at < now() - make_interval(days => $1)`,
        [days],
      )
      return result.rowCount ?? 0
    },
  }
}
