import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { GoogleTokenError, MAX_GOOGLE_AUTH_AGE_SECONDS, checkGoogleClaims } from '../dist/platform/firebase/google-verifier.js'

/**
 * Google sign-in, linking and the first-sign-up second-device check (DEC-0043).
 * Firebase is never called: a fake verifier maps test tokens to identities.
 */

const TEST_JWT_SECRET = 'google-auth-test-jwt-secret'
const PASSWORD = 'Str0ngPassw0rd!'

let pool
let seq = 0
const servers = []

before(() => { pool = createDatabasePool(resolveDatabaseUrl()) })
after(async () => {
  for (const server of servers) server.close()
  await pool.end()
})

/** Tokens are "tok:<n>" registered with an identity, or "bad:<reason>". */
function fakeVerifier() {
  const identities = new Map()
  return {
    issue(identity) {
      seq += 1
      const token = `tok:${seq}:${'x'.repeat(24)}`
      identities.set(token, { uid: `fb-${identity.googleSub}`, name: null, authTime: new Date(), ...identity })
      return token
    },
    async verify(token) {
      if (token.startsWith('bad:')) throw new GoogleTokenError(token.slice(4))
      const identity = identities.get(token)
      if (identity === undefined) throw new GoogleTokenError('invalid')
      return identity
    },
  }
}

async function startApp({ verifier = fakeVerifier() } = {}) {
  const config = loadConfig({ DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test' })
  const services = { pool, config, messaging: { email: { available: true, mode: 'log', async send() {} } } }
  if (verifier !== null) services.googleVerifier = verifier
  const app = createApp({ async checkDatabase() {} }, services)
  const server = app.listen(0)
  await once(server, 'listening')
  servers.push(server)
  const baseUrl = `http://127.0.0.1:${server.address().port}`

  async function api(method, path, { body, headers = {}, token } = {}) {
    const requestHeaders = { 'content-type': 'application/json', 'user-agent': 'device-a-test', ...headers }
    if (token !== undefined) requestHeaders.authorization = `Bearer ${token}`
    const response = await fetch(`${baseUrl}${path}`, { method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch { /* empty */ }
    return { status: response.status, body: json }
  }
  return { api, verifier }
}

function newGoogleUser() {
  seq += 1
  return { googleSub: `10${Date.now()}${seq}`, email: `gg-${Date.now()}-${seq}@example.test`, name: `Google User ${seq}` }
}

async function registerPassword(api, email) {
  const response = await api('POST', '/api/v1/auth/register', { body: { email, password: PASSWORD, display_name: 'Password Person', locale: 'en' } })
  assert.equal(response.status, 201, JSON.stringify(response.body))
  return response.body
}

/* ---------- Claim rules ---------- */

test('claims must come from Google, carry a verified email and a recent sign-in', () => {
  const now = Date.now()
  const good = {
    uid: 'fb-1', sub: 'fb-1', email: 'Person@Example.test', email_verified: true, name: '  Ada   Lovelace ',
    auth_time: Math.floor(now / 1000) - 30,
    firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['1234567890'], email: ['person@example.test'] } },
  }
  const identity = checkGoogleClaims(good, now)
  assert.equal(identity.googleSub, '1234567890')
  assert.equal(identity.email, 'person@example.test')
  assert.equal(identity.name, 'Ada Lovelace')

  const reason = (claims) => { try { checkGoogleClaims(claims, now); return 'ok' } catch (error) { return error.reason } }
  assert.equal(reason({ ...good, firebase: { ...good.firebase, sign_in_provider: 'password' } }), 'wrong_provider')
  assert.equal(reason({ ...good, email_verified: false }), 'unverified_email')
  assert.equal(reason({ ...good, email: undefined }), 'unverified_email')
  assert.equal(reason({ ...good, auth_time: Math.floor(now / 1000) - MAX_GOOGLE_AUTH_AGE_SECONDS - 5 }), 'stale')
  assert.equal(reason({ ...good, firebase: { sign_in_provider: 'google.com', identities: {} } }), 'invalid')
})

/* ---------- Sign-in ---------- */

test('without a configured verifier Google sign-in answers 503', async () => {
  const { api } = await startApp({ verifier: null })
  const response = await api('POST', '/api/v1/auth/google', { body: { id_token: 'anything-long-enough-here', intent: 'sign_in' } })
  assert.equal(response.status, 503)
  assert.equal(response.body.error.code, 'GOOGLE_UNAVAILABLE')
})

test('bad or stale Google tokens are refused', async () => {
  const { api } = await startApp()
  assert.equal((await api('POST', '/api/v1/auth/google', { body: { intent: 'sign_in' } })).status, 400)
  const invalid = await api('POST', '/api/v1/auth/google', { body: { id_token: 'bad:invalid', intent: 'sign_in' } })
  assert.equal(invalid.status, 401)
  assert.equal(invalid.body.error.code, 'GOOGLE_TOKEN_INVALID')
  const stale = await api('POST', '/api/v1/auth/google', { body: { id_token: 'bad:stale', intent: 'sign_in' } })
  assert.equal(stale.body.error.code, 'GOOGLE_SIGN_IN_EXPIRED')
  const unverified = await api('POST', '/api/v1/auth/google', { body: { id_token: 'bad:unverified_email', intent: 'sign_up' } })
  assert.equal(unverified.status, 403)
})

test('an unknown Google account cannot sign in: it must sign up first', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  const response = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_in' } })
  assert.equal(response.status, 404)
  assert.equal(response.body.error.code, 'ACCOUNT_NOT_FOUND')
  assert.match(response.body.error.message, /No account was found for this Google account in this system/)
  const users = await pool.query('SELECT 1 FROM users WHERE lower(email) = $1', [person.email])
  assert.equal(users.rowCount, 0)
})

/* ---------- Sign-up with the second-device check ---------- */

test('first sign-up: the other device picks the matching number, then the new device finishes', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  const start = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_up', locale: 'fr' } })
  assert.equal(start.status, 202, JSON.stringify(start.body))
  const { id, token, number, confirm_path: confirmPath } = start.body.challenge
  assert.ok(number >= 10 && number <= 99)
  assert.equal(confirmPath, `/auth/google/confirm?c=${id}`)
  // No account exists yet.
  assert.equal((await pool.query('SELECT 1 FROM users WHERE lower(email) = $1', [person.email])).rowCount, 0)

  const poll = await api('GET', `/api/v1/auth/google/challenges/${id}`, { headers: { 'x-challenge-token': token } })
  assert.equal(poll.body.status, 'pending')
  assert.equal((await api('GET', `/api/v1/auth/google/challenges/${id}`, { headers: { 'x-challenge-token': 'wrong' } })).status, 404)
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token } })).status, 409)

  // The other device must use the same Google account.
  const stranger = await api('POST', `/api/v1/auth/google/challenges/${id}/choices`, { body: { id_token: verifier.issue(newGoogleUser()) } })
  assert.equal(stranger.status, 403)
  const other = { headers: { 'user-agent': 'device-b-test' } }
  const choices = await api('POST', `/api/v1/auth/google/challenges/${id}/choices`, { body: { id_token: verifier.issue(person) }, ...other })
  assert.equal(choices.status, 200)
  assert.equal(choices.body.choices.length, 3)
  assert.equal(new Set(choices.body.choices).size, 3)
  assert.ok(choices.body.choices.includes(number))

  const confirm = await api('POST', `/api/v1/auth/google/challenges/${id}/confirm`, { body: { id_token: verifier.issue(person), number }, ...other })
  assert.equal(confirm.body.status, 'approved')
  assert.equal((await api('GET', `/api/v1/auth/google/challenges/${id}`, { headers: { 'x-challenge-token': token } })).body.status, 'approved')

  const done = await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token } })
  assert.equal(done.status, 201, JSON.stringify(done.body))
  assert.equal(done.body.status, 'signed_in')
  assert.equal(done.body.created, true)
  assert.ok(done.body.tokens.access_token)
  // Finishing twice does nothing.
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token } })).status, 409)

  const row = (await pool.query(
    `SELECT u.locale, u.display_name, c.password_hash, c.email_verified, i.provider_subject
       FROM users u JOIN auth_credentials c ON c.user_id = u.id JOIN auth_identities i ON i.user_id = u.id
      WHERE lower(u.email) = $1`,
    [person.email],
  )).rows[0]
  assert.deepEqual(row, { locale: 'fr', display_name: person.name, password_hash: null, email_verified: true, provider_subject: person.googleSub })

  // From now on the Google account signs straight in.
  const again = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_in' } })
  assert.equal(again.status, 200)
  assert.equal(again.body.status, 'signed_in')
  // Password sign-in is not possible for a Google-only account.
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: person.email, password: PASSWORD } })).status, 401)
})

test('a wrong number on the other device stops the sign-up', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  const start = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_up' } })
  const { id, token, number } = start.body.challenge
  const choices = await api('POST', `/api/v1/auth/google/challenges/${id}/choices`, { body: { id_token: verifier.issue(person) } })
  const wrong = choices.body.choices.find((value) => value !== number)
  const confirm = await api('POST', `/api/v1/auth/google/challenges/${id}/confirm`, { body: { id_token: verifier.issue(person), number: wrong } })
  assert.equal(confirm.body.status, 'denied')
  // Only one guess.
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/${id}/confirm`, { body: { id_token: verifier.issue(person), number } })).status, 410)
  const complete = await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token } })
  assert.equal(complete.status, 403)
  assert.equal(complete.body.error.code, 'CHALLENGE_DENIED')
  // Skipping after a denial is not allowed either.
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token, skip: true } })).status, 409)
  assert.equal((await pool.query('SELECT 1 FROM users WHERE lower(email) = $1', [person.email])).rowCount, 0)
})

test('"I only have this device" creates the account at once and is logged', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  const start = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_up' } })
  const { id, token } = start.body.challenge
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token: 'not-the-token', skip: true } })).status, 410)
  const done = await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token, skip: true } })
  assert.equal(done.status, 201, JSON.stringify(done.body))
  const userId = done.body.user.id
  const audit = await pool.query(`SELECT 1 FROM audit_log WHERE action = 'auth.google_signup_second_device_skipped' AND target_id = $1`, [userId])
  assert.equal(audit.rowCount, 1)
  // The other device can no longer act on it.
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/${id}/choices`, { body: { id_token: verifier.issue(person) } })).status, 410)
})

test('expired challenges cannot be finished', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  const start = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_up' } })
  const { id, token } = start.body.challenge
  await pool.query(`UPDATE google_signup_challenges SET created_at = now() - interval '10 minutes', expires_at = now() - interval '1 minute' WHERE id = $1`, [id])
  assert.equal((await api('GET', `/api/v1/auth/google/challenges/${id}`, { headers: { 'x-challenge-token': token } })).body.status, 'expired')
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token, skip: true } })).status, 410)
  assert.equal((await api('POST', `/api/v1/auth/google/challenges/not-a-uuid/complete`, { body: { token } })).status, 404)
})

/* ---------- Linking existing accounts ---------- */

test('a matching account with an unverified email is taken over by its Google owner', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  const registered = await registerPassword(api, person.email)
  const oldRefresh = registered.tokens.refresh_token

  // Even with intent sign_in: the email match counts as an account.
  const response = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_in' } })
  assert.equal(response.status, 200, JSON.stringify(response.body))
  assert.equal(response.body.linked, true)
  assert.equal(response.body.password_removed, true)
  assert.equal(response.body.user.id, registered.user.id)

  // The old password and old sessions no longer work.
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: person.email, password: PASSWORD } })).status, 401)
  assert.equal((await api('POST', '/api/v1/auth/refresh', { body: { refresh_token: oldRefresh } })).status, 401)
  const audit = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'auth.google_linked' AND target_id = $1`, [registered.user.id])
  assert.deepEqual(audit.rows[0].metadata, { password_removed: true })
})

test('a matching account with a verified email keeps its password when linked', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  const registered = await registerPassword(api, person.email)
  await pool.query('UPDATE auth_credentials SET email_verified = true WHERE user_id = $1', [registered.user.id])
  const response = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_up' } })
  assert.equal(response.status, 200)
  assert.equal(response.body.password_removed, false)
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: person.email, password: PASSWORD } })).status, 200)
})

test('an account linked to another Google account, a pending account and a suspended account are refused', async () => {
  const { api, verifier } = await startApp()

  const first = newGoogleUser()
  const registered = await registerPassword(api, first.email)
  assert.equal((await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(first), intent: 'sign_in' } })).status, 200)
  const impostor = { ...newGoogleUser(), email: first.email }
  const conflict = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(impostor), intent: 'sign_in' } })
  assert.equal(conflict.status, 409)
  assert.equal(conflict.body.error.code, 'GOOGLE_ACCOUNT_CONFLICT')

  const pending = newGoogleUser()
  const pendingUser = await registerPassword(api, pending.email)
  await pool.query(`UPDATE users SET status = 'pending_activation' WHERE id = $1`, [pendingUser.user.id])
  const notActivated = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(pending), intent: 'sign_in' } })
  assert.equal(notActivated.status, 403)
  assert.equal(notActivated.body.error.code, 'ACCOUNT_NOT_ACTIVATED')
  assert.equal((await pool.query('SELECT 1 FROM auth_identities WHERE user_id = $1', [pendingUser.user.id])).rowCount, 0)

  await pool.query(`UPDATE users SET status = 'suspended' WHERE id = $1`, [registered.user.id])
  const suspended = await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(first), intent: 'sign_in' } })
  assert.equal(suspended.status, 403)
  assert.equal(suspended.body.error.code, 'ACCOUNT_INACTIVE')
})

test('Google sign-ins are recorded for security monitoring without the email', async () => {
  const { api, verifier } = await startApp()
  const person = newGoogleUser()
  await api('POST', '/api/v1/auth/google', { body: { id_token: verifier.issue(person), intent: 'sign_in' } })
  const events = await pool.query(
    `SELECT reason, identifier_hash FROM auth_events WHERE method = 'google' AND reason = 'unknown_account' ORDER BY created_at DESC LIMIT 1`,
  )
  assert.equal(events.rowCount, 1)
  assert.match(events.rows[0].identifier_hash, /^[0-9a-f]{64}$/)
  assert.ok(!events.rows[0].identifier_hash.includes(person.email))
})
