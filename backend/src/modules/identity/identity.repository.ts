import type { Pool, PoolClient } from 'pg'
import type { Locale } from './validators.ts'

/**
 * Data access for the identity module. All queries target identity-owned
 * tables (users, user_profiles, auth_credentials, refresh_sessions,
 * password_reset_tokens, audit_log) plus one documented read-only existence
 * check against `vendors` for the /auth/me vendor summary — the vendors table
 * is owned by the future vendor module; until a shared interface exists the
 * identity module performs this narrow read directly (monolith, documented
 * deviation; see module README).
 */

export interface SessionSummary {
  id: string
  family_id: string | null
  user_agent: string | null
  created_at: Date
  expires_at: Date
}

export interface UserRecord {
  id: string
  email: string
  phone: string | null
  display_name: string
  avatar_media_id: string | null
  status: string
  locale: string
  email_verified: boolean
  phone_verified: boolean
  created_at: Date
  last_login_at: Date | null
  auth_epoch: number
}

export interface ProfileRecord {
  user_id: string
  bio: string | null
  preferred_currency: string
  privacy: Record<string, unknown>
}

export interface CredentialRecord {
  user_id: string
  /** NULL for pending staff accounts and Google-only accounts. */
  password_hash: string | null
  failed_login_attempts: number
  locked_until: Date | null
  email_verified: boolean
  phone_verified: boolean
  /** New email-and-password accounts must confirm their email first (DEC-0057). */
  email_verification_required: boolean
}

export interface RefreshSessionRecord {
  id: string
  user_id: string
  family_id: string | null
  expires_at: Date
  revoked_at: Date | null
  replaced_by: string | null
  /** 'web' (public app) or 'admin' (admin portal); never interchangeable. */
  surface: 'web' | 'admin'
}

export interface PasswordResetTokenRecord {
  id: string
  user_id: string
  expires_at: Date
  used_at: Date | null
}

export interface PublicProfileRecord {
  id: string
  display_name: string
  avatar_url: string | null
  locale: string
  privacy: Record<string, unknown>
  is_vendor: boolean
}

export interface VendorSummary {
  is_vendor: boolean
  vendor_status: string | null
}

export interface CreateAccountInput {
  email: string
  phone?: string
  displayName: string
  locale: Locale
  passwordHash: string
  /** Ask for email verification before the first sign-in (DEC-0057). */
  requireEmailVerification?: boolean
}

const USER_COLUMNS = `
  u.id, u.email, u.phone, u.display_name, u.avatar_media_id, u.status, u.locale,
  u.created_at, u.last_login_at, u.auth_epoch,
  c.email_verified, c.phone_verified
`

const USER_FROM = `
  FROM users u
  JOIN auth_credentials c ON c.user_id = u.id
`

export interface IdentityRepository {
  findUserByIdentifier(identifier: string): Promise<UserRecord | null>
  /**
   * The one account whose stored phone has these digits (spacing and
   * punctuation ignored). Null when none, or when more than one matches, so a
   * code is never sent for an account the number does not single out.
   */
  findUserByPhoneDigits(digits: string): Promise<UserRecord | null>
  findUserById(userId: string): Promise<UserRecord | null>
  findCredential(userId: string): Promise<CredentialRecord | null>
  findProfile(userId: string): Promise<ProfileRecord | null>
  createAccount(input: CreateAccountInput): Promise<string>
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>
  incrementAuthEpoch(userId: string): Promise<void>
  recordFailedLogin(userId: string): Promise<void>
  resetLoginFailures(userId: string): Promise<void>
  updateLastLogin(userId: string): Promise<void>
  createRefreshSession(input: {
    userId: string
    tokenHash: string
    familyId: string
    expiresAt: Date
    userAgent?: string | undefined
    ip?: string | undefined
  }): Promise<string>
  findRefreshSessionByTokenHash(tokenHash: string): Promise<RefreshSessionRecord | null>
  replaceRefreshSession(oldSessionId: string, newSessionId: string): Promise<void>
  revokeRefreshSession(sessionId: string): Promise<void>
  revokeSessionFamily(familyId: string): Promise<void>
  revokeAllUserSessions(userId: string): Promise<void>
  createPasswordResetToken(input: {
    userId: string
    tokenHash: string
    expiresAt: Date
    ip?: string | undefined
    userAgent?: string | undefined
  }): Promise<void>
  findPasswordResetTokenByHash(tokenHash: string): Promise<PasswordResetTokenRecord | null>
  markPasswordResetTokenUsed(tokenId: string): Promise<void>
  updateProfile(userId: string, fields: {
    displayName?: string
    locale?: Locale
    preferredCurrency?: string
    privacy?: Record<string, unknown>
    avatarMediaId?: string | null
  }): Promise<void>
  /** Status of an image media asset owned by the user, or null. */
  findOwnedImageStatus(userId: string, mediaId: string): Promise<string | null>
  /** Approved avatar URL for a media id, or null. */
  findAvatarUrl(mediaId: string | null): Promise<string | null>
  /** Active refresh-session families (latest token per family). */
  listActiveSessions(userId: string): Promise<SessionSummary[]>
  /** Revokes every active session family of the user except `keepFamilyId`. */
  revokeOtherSessions(userId: string, keepFamilyId: string | null): Promise<number>
  /** Revokes the family of a session owned by the user; false when not found. */
  revokeOwnedSession(userId: string, sessionId: string): Promise<boolean>
  setUserStatus(userId: string, status: 'active' | 'suspended' | 'deactivated' | 'deleted'): Promise<void>
  findPublicProfile(userId: string): Promise<PublicProfileRecord | null>
  findVendorSummary(userId: string): Promise<VendorSummary>
  insertAudit(input: {
    actorUserId: string | null
    action: string
    targetType: string
    targetId?: string | null
    metadata?: Record<string, unknown>
  }): Promise<void>
}

function mapUserRow(row: Record<string, unknown>): UserRecord {
  return {
    id: row.id as string,
    email: row.email as string,
    phone: (row.phone as string | null) ?? null,
    display_name: row.display_name as string,
    avatar_media_id: (row.avatar_media_id as string | null) ?? null,
    status: row.status as string,
    locale: row.locale as string,
    email_verified: Boolean(row.email_verified),
    phone_verified: Boolean(row.phone_verified),
    created_at: row.created_at as Date,
    last_login_at: (row.last_login_at as Date | null) ?? null,
    auth_epoch: Number(row.auth_epoch ?? 0),
  }
}

export function createIdentityRepository(pool: Pick<Pool, 'query' | 'connect'>): IdentityRepository {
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
    async findUserByIdentifier(identifier) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${USER_COLUMNS} ${USER_FROM}
         WHERE u.deleted_at IS NULL
           AND (lower(u.email) = lower($1) OR u.phone = $1)
         LIMIT 1`,
        [identifier],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapUserRow(row)
    },

    async findUserByPhoneDigits(digits) {
      if (!/^\d{5,20}$/.test(digits)) return null
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${USER_COLUMNS} ${USER_FROM}
         WHERE u.deleted_at IS NULL
           AND u.phone IS NOT NULL
           AND regexp_replace(u.phone, '[^0-9]', '', 'g') = $1
         LIMIT 2`,
        [digits],
      )
      const row = result.rows.length === 1 ? result.rows[0] : undefined
      return row === undefined ? null : mapUserRow(row)
    },

    async findUserById(userId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${USER_COLUMNS} ${USER_FROM}
         WHERE u.id = $1 AND u.deleted_at IS NULL
         LIMIT 1`,
        [userId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapUserRow(row)
    },

    async findCredential(userId) {
      const result = await pool.query<{
        user_id: string
        password_hash: string | null
        failed_login_attempts: number
        locked_until: Date | null
        email_verified: boolean
        phone_verified: boolean
        email_verification_required: boolean
      }>(
        `SELECT user_id, password_hash, failed_login_attempts, locked_until,
                email_verified, phone_verified, email_verification_required
         FROM auth_credentials WHERE user_id = $1`,
        [userId],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        user_id: row.user_id,
        password_hash: row.password_hash,
        failed_login_attempts: row.failed_login_attempts,
        locked_until: row.locked_until,
        email_verified: row.email_verified,
        phone_verified: row.phone_verified,
        email_verification_required: row.email_verification_required,
      }
    },

    async findProfile(userId) {
      const result = await pool.query<{
        user_id: string
        bio: string | null
        preferred_currency: string
        privacy: Record<string, unknown>
      }>(
        'SELECT user_id, bio, preferred_currency, privacy FROM user_profiles WHERE user_id = $1',
        [userId],
      )
      return result.rows[0] ?? null
    },

    async createAccount(input) {
      return withTransaction(async (client) => {
        const userResult = await client.query<{ id: string }>(
          `INSERT INTO users (email, phone, display_name, locale)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [input.email, input.phone ?? null, input.displayName, input.locale],
        )
        const userId = userResult.rows[0]?.id
        if (userId === undefined) throw new Error('user insert returned no id')

        await client.query('INSERT INTO user_profiles (user_id) VALUES ($1)', [userId])
        await client.query(
          'INSERT INTO auth_credentials (user_id, password_hash, email_verification_required) VALUES ($1, $2, $3)',
          [userId, input.passwordHash, input.requireEmailVerification === true],
        )
        await client.query(
          `INSERT INTO user_roles (user_id, role_key, granted_by)
           VALUES ($1, 'user', $1)`,
          [userId],
        )
        return userId
      })
    },

    async updatePasswordHash(userId, passwordHash) {
      await pool.query(
        `UPDATE auth_credentials
         SET password_hash = $2, failed_login_attempts = 0, locked_until = NULL
         WHERE user_id = $1`,
        [userId, passwordHash],
      )
    },

    async incrementAuthEpoch(userId) {
      await pool.query('UPDATE users SET auth_epoch = auth_epoch + 1 WHERE id = $1', [userId])
    },

    async recordFailedLogin(userId) {
      // Increment attempts; lock the account for 15 minutes after 5 failures.
      await pool.query(
        `UPDATE auth_credentials
         SET failed_login_attempts = failed_login_attempts + 1,
             locked_until = CASE
               WHEN failed_login_attempts + 1 >= 5 THEN now() + interval '15 minutes'
               ELSE locked_until
             END
         WHERE user_id = $1`,
        [userId],
      )
    },

    async resetLoginFailures(userId) {
      await pool.query(
        `UPDATE auth_credentials
         SET failed_login_attempts = 0, locked_until = NULL
         WHERE user_id = $1`,
        [userId],
      )
    },

    async updateLastLogin(userId) {
      await pool.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId])
    },

    async createRefreshSession(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO refresh_sessions (user_id, token_hash, family_id, expires_at, user_agent, ip)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id`,
        [
          input.userId,
          input.tokenHash,
          input.familyId,
          input.expiresAt,
          input.userAgent ?? null,
          input.ip ?? null,
        ],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('refresh session insert returned no id')
      return id
    },

    async findRefreshSessionByTokenHash(tokenHash) {
      const result = await pool.query<{
        id: string
        user_id: string
        family_id: string | null
        expires_at: Date
        revoked_at: Date | null
        replaced_by: string | null
        surface: 'web' | 'admin'
      }>(
        `SELECT id, user_id, family_id, expires_at, revoked_at, replaced_by, surface
         FROM refresh_sessions WHERE token_hash = $1`,
        [tokenHash],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        id: row.id,
        user_id: row.user_id,
        family_id: row.family_id,
        expires_at: row.expires_at,
        revoked_at: row.revoked_at,
        replaced_by: row.replaced_by,
        surface: row.surface,
      }
    },

    async replaceRefreshSession(oldSessionId, newSessionId) {
      await pool.query(
        `UPDATE refresh_sessions
         SET revoked_at = now(), replaced_by = $2
         WHERE id = $1 AND revoked_at IS NULL`,
        [oldSessionId, newSessionId],
      )
    },

    async revokeRefreshSession(sessionId) {
      await pool.query(
        'UPDATE refresh_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL',
        [sessionId],
      )
    },

    async revokeSessionFamily(familyId) {
      await pool.query(
        'UPDATE refresh_sessions SET revoked_at = now() WHERE family_id = $1 AND revoked_at IS NULL',
        [familyId],
      )
    },

    async revokeAllUserSessions(userId) {
      await pool.query(
        'UPDATE refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL',
        [userId],
      )
    },

    async createPasswordResetToken(input) {
      await pool.query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, ip, user_agent)
         VALUES ($1, $2, $3, $4, $5)`,
        [input.userId, input.tokenHash, input.expiresAt, input.ip ?? null, input.userAgent ?? null],
      )
    },

    async findPasswordResetTokenByHash(tokenHash) {
      const result = await pool.query<{
        id: string
        user_id: string
        expires_at: Date
        used_at: Date | null
      }>(
        `SELECT id, user_id, expires_at, used_at
         FROM password_reset_tokens WHERE token_hash = $1`,
        [tokenHash],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return { id: row.id, user_id: row.user_id, expires_at: row.expires_at, used_at: row.used_at }
    },

    async markPasswordResetTokenUsed(tokenId) {
      await pool.query(
        'UPDATE password_reset_tokens SET used_at = now() WHERE id = $1 AND used_at IS NULL',
        [tokenId],
      )
    },

    async updateProfile(userId, fields) {
      await withTransaction(async (client) => {
        if (fields.avatarMediaId !== undefined) {
          await client.query('UPDATE users SET avatar_media_id = $2 WHERE id = $1', [userId, fields.avatarMediaId])
        }
        if (fields.displayName !== undefined || fields.locale !== undefined) {
          await client.query(
            `UPDATE users SET
               display_name = COALESCE($2, display_name),
               locale = COALESCE($3, locale)
             WHERE id = $1`,
            [userId, fields.displayName ?? null, fields.locale ?? null],
          )
        }
        if (
          fields.preferredCurrency !== undefined ||
          fields.privacy !== undefined
        ) {
          // Shallow-merge privacy keys so partial updates do not wipe siblings.
          await client.query(
            `INSERT INTO user_profiles (user_id, preferred_currency, privacy)
             VALUES ($1, COALESCE($2, 'XAF'), COALESCE($3, '{}'::jsonb))
             ON CONFLICT (user_id) DO UPDATE SET
               preferred_currency = COALESCE($2, user_profiles.preferred_currency),
               privacy = CASE
                 WHEN $3::jsonb IS NULL THEN user_profiles.privacy
                 ELSE user_profiles.privacy || $3::jsonb
               END`,
            [
              userId,
              fields.preferredCurrency ?? null,
              fields.privacy === undefined ? null : JSON.stringify(fields.privacy),
            ],
          )
        }
      })
    },

    async findOwnedImageStatus(userId, mediaId) {
      const result = await pool.query<{ status: string }>(
        `SELECT status FROM media_assets
         WHERE id = $1 AND owner_user_id = $2 AND kind = 'image' AND deleted_at IS NULL
         LIMIT 1`,
        [mediaId, userId],
      )
      return result.rows[0]?.status ?? null
    },

    async findAvatarUrl(mediaId) {
      if (mediaId === null) return null
      const result = await pool.query<{ secure_url: string }>(
        `SELECT secure_url FROM media_assets
         WHERE id = $1 AND status = 'approved' AND deleted_at IS NULL
         LIMIT 1`,
        [mediaId],
      )
      return result.rows[0]?.secure_url ?? null
    },

    async listActiveSessions(userId) {
      const result = await pool.query<SessionSummary>(
        `SELECT DISTINCT ON (COALESCE(family_id, id)) id, family_id, user_agent, created_at, expires_at
         FROM refresh_sessions
         WHERE user_id = $1 AND surface = 'web' AND revoked_at IS NULL AND replaced_by IS NULL AND expires_at > now()
         ORDER BY COALESCE(family_id, id), created_at DESC`,
        [userId],
      )
      return result.rows.sort((a, b) => b.created_at.getTime() - a.created_at.getTime())
    },

    async revokeOtherSessions(userId, keepFamilyId) {
      const result = await pool.query(
        `UPDATE refresh_sessions SET revoked_at = now()
         WHERE user_id = $1 AND revoked_at IS NULL
           AND ($2::uuid IS NULL OR family_id IS DISTINCT FROM $2::uuid)`,
        [userId, keepFamilyId],
      )
      return result.rowCount ?? 0
    },

    async revokeOwnedSession(userId, sessionId) {
      const found = await pool.query<{ family_id: string | null }>(
        `SELECT family_id FROM refresh_sessions WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [sessionId, userId],
      )
      const row = found.rows[0]
      if (row === undefined) return false
      if (row.family_id === null) {
        await pool.query('UPDATE refresh_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [sessionId])
      } else {
        await pool.query(
          'UPDATE refresh_sessions SET revoked_at = now() WHERE family_id = $1 AND user_id = $2 AND revoked_at IS NULL',
          [row.family_id, userId],
        )
      }
      return true
    },

    async setUserStatus(userId, status) {
      await pool.query(
        `UPDATE users SET
           status = $2,
           suspended_at = CASE WHEN $2 = 'suspended' THEN now() ELSE suspended_at END,
           deactivated_at = CASE WHEN $2 = 'deactivated' THEN now() ELSE deactivated_at END,
           deleted_at = CASE WHEN $2 = 'deleted' THEN now() ELSE deleted_at END
         WHERE id = $1`,
        [userId, status],
      )
    },

    async findPublicProfile(userId) {
      const result = await pool.query<{
        id: string
        display_name: string
        avatar_url: string | null
        locale: string
        privacy: Record<string, unknown>
        is_vendor: boolean
      }>(
        `SELECT u.id, u.display_name, u.locale,
                COALESCE(p.privacy, '{}'::jsonb) AS privacy,
                m.secure_url AS avatar_url,
                EXISTS (
                  SELECT 1 FROM vendors v
                  WHERE v.user_id = u.id AND v.deleted_at IS NULL
                ) AS is_vendor
         FROM users u
         LEFT JOIN user_profiles p ON p.user_id = u.id
         LEFT JOIN media_assets m ON m.id = u.avatar_media_id
         WHERE u.id = $1 AND u.deleted_at IS NULL AND u.status = 'active'
         LIMIT 1`,
        [userId],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        id: row.id,
        display_name: row.display_name,
        avatar_url: row.avatar_url,
        locale: row.locale,
        privacy: row.privacy ?? {},
        is_vendor: Boolean(row.is_vendor),
      }
    },

    async findVendorSummary(userId) {
      const result = await pool.query<{ status: string }>(
        `SELECT status FROM vendors
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId],
      )
      const row = result.rows[0]
      return {
        is_vendor: row !== undefined,
        vendor_status: row?.status ?? null,
      }
    },

    async insertAudit(input) {
      await pool.query(
        `INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          input.actorUserId,
          input.action,
          input.targetType,
          input.targetId ?? null,
          JSON.stringify(input.metadata ?? {}),
        ],
      )
    },
  }
}
