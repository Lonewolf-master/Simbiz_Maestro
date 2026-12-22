import { loadConfig } from '../../config/config.ts'
import { hashPassword } from '../../../modules/identity/passwords.ts'
import { isValidEmail, passwordPolicyError } from '../../../modules/identity/validators.ts'
import { createDatabasePool } from '../pool.ts'

const DEFAULT_EMAIL = 'obaseviv@gmail.com'

async function main(): Promise<void> {
  const email = (process.env.SUPER_ADMIN_EMAIL ?? DEFAULT_EMAIL).trim().toLowerCase()
  const password = process.env.SUPER_ADMIN_PASSWORD
  if (!isValidEmail(email)) throw new Error('SUPER_ADMIN_EMAIL must be a valid email address.')
  const passwordError = passwordPolicyError(password)
  if (passwordError !== null || typeof password !== 'string') {
    throw new Error(`SUPER_ADMIN_PASSWORD is invalid: ${passwordError ?? 'missing'}.`)
  }

  const config = loadConfig()
  const pool = createDatabasePool(config.databaseUrl)
  const passwordHash = await hashPassword(password)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const existing = await client.query<{ id: string }>('SELECT id FROM users WHERE lower(email) = lower($1) ORDER BY deleted_at NULLS FIRST LIMIT 1 FOR UPDATE', [email])
    let userId = existing.rows[0]?.id
    if (userId === undefined) {
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO users (email, display_name, locale) VALUES ($1, 'Platform Super Admin', 'en') RETURNING id`, [email],
      )
      userId = inserted.rows[0]?.id
      if (userId === undefined) throw new Error('Super-admin user insert returned no id.')
    } else {
      await client.query(`UPDATE users SET status = 'active', deleted_at = NULL, suspended_at = NULL, suspension_reason = NULL WHERE id = $1`, [userId])
    }
    await client.query('INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId])
    await client.query(
      `INSERT INTO auth_credentials (user_id, password_hash, email_verified, email_verified_at)
       VALUES ($1, $2, true, now())
       ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash, email_verified = true, email_verified_at = COALESCE(auth_credentials.email_verified_at, now()), failed_login_attempts = 0, locked_until = NULL`,
      [userId, passwordHash],
    )
    await client.query(`INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, 'super_admin', $1) ON CONFLICT (user_id, role_key) WHERE revoked_at IS NULL DO NOTHING`, [userId])
    await client.query(`INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata) VALUES ($1, 'system.super_admin_seeded', 'user', $1, '{"role":"super_admin"}'::jsonb)`, [userId])
    await client.query('COMMIT')
    console.log(JSON.stringify({ event: 'super_admin_seeded', userId, role: 'super_admin' }))
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error(JSON.stringify({ event: 'super_admin_seed_failed', message: error instanceof Error ? error.message : 'Unknown error' }))
  process.exitCode = 1
})
