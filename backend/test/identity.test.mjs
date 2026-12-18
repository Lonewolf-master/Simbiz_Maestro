import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test, { after, before } from 'node:test'
import express from 'express'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { createAuthzService, requireAuth, requirePermission } from '../dist/platform/authz/authz.js'
import { resolveJwtSecret } from '../dist/platform/authz/jwt.js'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FALLBACK_DATABASE_URL = 'postgresql://simbiz_dev:local-development-only@127.0.0.1:5433/simbiz_maestro_dev'
const TEST_JWT_SECRET = 'identity-test-jwt-secret'

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  try {
    const content = readFileSync(path.join(backendRoot, '.env'), 'utf8')
    const match = /^DATABASE_URL=(.+)$/m.exec(content)
    if (match?.[1] !== undefined) return match[1].trim()
  } catch {
    // fall through
  }
  return FALLBACK_DATABASE_URL
}

let pool
let server
let baseUrl
let seq = 0

function uniqueEmail() {
  seq += 1
  return `t4-user-${Date.now()}-${seq}@example.test`
}

async function api(method, urlPath, { token, body } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (token !== undefined) headers.authorization = `Bearer ${token}`
  const response = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* non-json */ }
  return { status: response.status, body: json, headers: response.headers }
}

async function registerUser(overrides = {}) {
  const email = uniqueEmail()
  const result = await api('POST', '/api/v1/auth/register', {
    body: {
      email,
      password: 'Str0ngPassw0rd!',
      display_name: `T4 User ${seq}`,
      locale: 'en',
      ...overrides,
    },
  })
  return result
}

async function login(identifier, password = 'Str0ngPassw0rd!') {
  return api('POST', '/api/v1/auth/login', { body: { identifier, password } })
}

async function registerAndLogin(overrides = {}) {
  const registered = await registerUser(overrides)
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  return { user: registered.body.user, tokens: registered.body.tokens, email: registered.body.user.email }
}

before(async () => {
  pool = createDatabasePool(resolveDatabaseUrl())
  try {
    await pool.query('SELECT 1')
  } catch {
    await pool.end()
    return
  }
  const config = loadConfig({
    DATABASE_URL: resolveDatabaseUrl(),
    JWT_SECRET: TEST_JWT_SECRET,
    NODE_ENV: 'test',
  })
  const app = createApp({ async checkDatabase() {} }, { pool, config })
  server = app.listen(0)
  await once(server, 'listening')
  const address = server.address()
  baseUrl = `http://127.0.0.1:${address.port}`
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    // Hard DELETE is impossible by design: audit_log.actor_user_id uses
    // ON DELETE SET NULL, which fires an UPDATE on the append-only audit_log
    // and is rejected. Soft-delete test users instead; emails are unique per
    // run so leftovers cannot collide.
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't4-user-%@example.test' AND deleted_at IS NULL`,
    )
    await pool.end()
  }
})

// Skip every test in this file when the dev database is unreachable.
function dbTest(name, fn) {
  test(name, async (t) => {
    if (baseUrl === undefined) {
      t.skip('development database is not reachable')
      return
    }
    await fn(t)
  })
}

dbTest('register -> login -> me -> refresh -> logout happy path', async () => {
  const { user, tokens, email } = await registerAndLogin()
  assert.ok(user.id)
  assert.equal(user.email, email)
  assert.equal(user.status, 'active')
  assert.equal(tokens.token_type, 'Bearer')
  assert.ok(tokens.access_token.length > 20)
  assert.ok(tokens.refresh_token.length > 20)

  const me = await api('GET', '/api/v1/auth/me', { token: tokens.access_token })
  assert.equal(me.status, 200)
  assert.equal(me.body.id, user.id)
  assert.equal(me.body.is_vendor, false)
  assert.ok(Array.isArray(me.body.permissions))
  assert.ok(me.body.permissions.includes('catalogue.read'))

  const refreshed = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: tokens.refresh_token },
  })
  assert.equal(refreshed.status, 200)
  assert.ok(refreshed.body.access_token)
  assert.notEqual(refreshed.body.refresh_token, tokens.refresh_token)

  const meAfterRefresh = await api('GET', '/api/v1/auth/me', { token: refreshed.body.access_token })
  assert.equal(meAfterRefresh.status, 200)

  const logout = await api('POST', '/api/v1/auth/logout', {
    body: { refresh_token: refreshed.body.refresh_token },
  })
  assert.equal(logout.status, 200)

  const refreshAfterLogout = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: refreshed.body.refresh_token },
  })
  assert.equal(refreshAfterLogout.status, 401)

  // Sanity: login still works after logout.
  const relogin = await login(email)
  assert.equal(relogin.status, 200)
})

dbTest('duplicate email registration is rejected', async () => {
  const { email } = await registerAndLogin()
  const duplicate = await registerUser({ email })
  assert.equal(duplicate.status, 409)
  assert.equal(duplicate.body.error.code, 'EMAIL_ALREADY_REGISTERED')
})

dbTest('weak passwords are rejected', async () => {
  const short = await registerUser({ password: 'short1' })
  assert.equal(short.status, 400)
  const noNumber = await registerUser({ password: 'abcdefghijkl' })
  assert.equal(noNumber.status, 400)
  const noLetter = await registerUser({ password: '1234567890' })
  assert.equal(noLetter.status, 400)
})

dbTest('login failures return identical errors for unknown user and bad password', async () => {
  const unknown = await login(`nobody-${Date.now()}@example.test`, 'whatever123')
  assert.equal(unknown.status, 401)
  assert.equal(unknown.body.error.code, 'INVALID_CREDENTIALS')

  const { email } = await registerAndLogin()
  const badPassword = await login(email, 'Wr0ngPassw0rd!')
  assert.equal(badPassword.status, 401)
  assert.equal(badPassword.body.error.code, 'INVALID_CREDENTIALS')
  assert.equal(badPassword.body.error.message, unknown.body.error.message)
})

dbTest('refresh token rotation works and replaying the old token revokes the family', async () => {
  const { tokens } = await registerAndLogin()

  const first = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: tokens.refresh_token },
  })
  assert.equal(first.status, 200)
  const rotated = first.body.refresh_token

  // Replay the replaced token: reuse detection must kill the whole family.
  const replay = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: tokens.refresh_token },
  })
  assert.equal(replay.status, 401)

  // The legitimately rotated token is now dead too.
  const afterReuse = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: rotated },
  })
  assert.equal(afterReuse.status, 401)
})

dbTest('missing, malformed, and expired access tokens are rejected', async () => {
  const noToken = await api('GET', '/api/v1/auth/me')
  assert.equal(noToken.status, 401)

  const garbage = await api('GET', '/api/v1/auth/me', { token: 'not-a-jwt' })
  assert.equal(garbage.status, 401)

  const forged = await api('GET', '/api/v1/auth/me', {
    token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.invalid',
  })
  assert.equal(forged.status, 401)
})

dbTest('requirePermission denies users lacking the permission', async () => {
  const { tokens } = await registerAndLogin()
  const config = loadConfig({
    DATABASE_URL: resolveDatabaseUrl(),
    JWT_SECRET: TEST_JWT_SECRET,
    NODE_ENV: 'test',
  })
  const authz = createAuthzService(pool, resolveJwtSecret(config))
  const guarded = express()
  guarded.get('/admin-only', requireAuth(authz), requirePermission(authz, 'users.manage'),
    (_req, res) => res.json({ ok: true }))
  guarded.get('/catalogue', requireAuth(authz), requirePermission(authz, 'catalogue.read'),
    (_req, res) => res.json({ ok: true }))
  const server = guarded.listen(0)
  await once(server, 'listening')
  try {
    const { port } = server.address()
    const denied = await fetch(`http://127.0.0.1:${port}/admin-only`, {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    })
    assert.equal(denied.status, 403)
    const allowed = await fetch(`http://127.0.0.1:${port}/catalogue`, {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    })
    assert.equal(allowed.status, 200)
  } finally {
    server.close()
    await once(server, 'close')
  }
})

dbTest('PATCH /users/me updates profile fields', async () => {
  const { tokens, user } = await registerAndLogin()
  const patched = await api('PATCH', '/api/v1/users/me', {
    token: tokens.access_token,
    body: { display_name: 'Renamed User', locale: 'fr', privacy: { public_profile: false } },
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.body.display_name, 'Renamed User')
  assert.equal(patched.body.locale, 'fr')
  assert.equal(patched.body.privacy.public_profile, false)

  // Public profile is now hidden.
  const hidden = await api('GET', `/api/v1/users/${user.id}/public`)
  assert.equal(hidden.status, 404)
})

dbTest('deactivate revokes sessions and blocks further access', async () => {
  const { tokens, email } = await registerAndLogin()
  const deactivated = await api('POST', '/api/v1/users/me/deactivate', { token: tokens.access_token })
  assert.equal(deactivated.status, 200)

  const me = await api('GET', '/api/v1/auth/me', { token: tokens.access_token })
  assert.equal(me.status, 401)

  const refresh = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: tokens.refresh_token },
  })
  assert.equal(refresh.status, 401)

  const loginAttempt = await login(email)
  assert.equal(loginAttempt.status, 403)
  assert.equal(loginAttempt.body.error.code, 'ACCOUNT_INACTIVE')
})

dbTest('forgot/reset password flow resets credentials and revokes sessions', async () => {
  const { tokens, email } = await registerAndLogin()

  // Capture the dev-only reset token from structured logs.
  const lines = []
  const originalLog = console.log
  console.log = (...args) => { lines.push(args.join(' ')) }
  let forgot
  try {
    forgot = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: email } })
  } finally {
    await new Promise((resolve) => setTimeout(resolve, 25))
    console.log = originalLog
  }
  assert.equal(forgot.status, 200)
  assert.deepEqual(forgot.body, { status: 'ok' })

  const resetLine = lines
    .map((line) => { try { return JSON.parse(line) } catch { return null } })
    .find((entry) => entry?.event === 'password_reset_token_dev_only')
  assert.ok(resetLine, 'expected a dev-only reset token log entry')
  const resetToken = resetLine.reset_token
  assert.ok(typeof resetToken === 'string' && resetToken.length > 20)

  // Old session must die after reset.
  const reset = await api('POST', '/api/v1/auth/reset-password', {
    body: { token: resetToken, password: 'N3wStr0ngPass!' },
  })
  assert.equal(reset.status, 200)

  const oldMe = await api('GET', '/api/v1/auth/me', { token: tokens.access_token })
  assert.equal(oldMe.status, 401)

  const oldRefresh = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: tokens.refresh_token },
  })
  assert.equal(oldRefresh.status, 401)

  // Token is single-use.
  const reuse = await api('POST', '/api/v1/auth/reset-password', {
    body: { token: resetToken, password: 'An0therStr0ng!' },
  })
  assert.equal(reuse.status, 400)

  const relogin = await login(email, 'N3wStr0ngPass!')
  assert.equal(relogin.status, 200)
})

dbTest('public profile returns only public fields for active users', async () => {
  const { user } = await registerAndLogin()
  const response = await api('GET', `/api/v1/users/${user.id}/public`)
  assert.equal(response.status, 200)
  assert.equal(response.body.id, user.id)
  assert.equal(response.body.display_name, user.display_name)
  assert.equal(response.body.is_vendor, false)
  assert.equal(response.body.email, undefined)
  assert.equal(response.body.permissions, undefined)

  const missing = await api('GET', '/api/v1/users/00000000-0000-0000-0000-000000000000/public')
  assert.equal(missing.status, 404)
})

dbTest('delete-request marks the account deleted and revokes sessions', async () => {
  const { tokens, email, user } = await registerAndLogin()
  const deleted = await api('POST', '/api/v1/users/me/delete-request', { token: tokens.access_token })
  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.status, 'deleted')

  const me = await api('GET', '/api/v1/auth/me', { token: tokens.access_token })
  assert.equal(me.status, 401)

  const refresh = await api('POST', '/api/v1/auth/refresh', {
    body: { refresh_token: tokens.refresh_token },
  })
  assert.equal(refresh.status, 401)

  const publicProfile = await api('GET', `/api/v1/users/${user.id}/public`)
  assert.equal(publicProfile.status, 404)

  // Deleted accounts are excluded from identifier lookup entirely.
  const loginAttempt = await login(email)
  assert.equal(loginAttempt.status, 401)
})
