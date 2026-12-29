import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { GoogleTokenError, createFirebaseGoogleVerifier } from '../dist/platform/firebase/google-verifier.js'

/**
 * Google sign-up and sign-in through the REAL Firebase Admin verifier
 * (DEC-0043), end to end through the API.
 *
 * google-auth.test.mjs swaps the verifier for a fake; this file does not.
 * firebase-admin runs in emulator mode (FIREBASE_AUTH_EMULATOR_HOST), which
 * accepts unsigned tokens, and a small local server stands in for the Auth
 * emulator's account lookup. Everything else (claim checks, revocation and
 * disabled-user checks, error mapping, the API flow, the database) is real.
 * Nothing leaves this machine.
 */

const PROJECT_ID = 'simbiz-test-project'
const TEST_JWT_SECRET = 'google-firebase-test-jwt-secret'

/** uid → account record as the emulator returns it; `fail` answers 500, `drop` cuts the connection. */
const accounts = new Map()
let emulator
let pool
let keyDir
let verifier
let seq = 0
const servers = []

before(async () => {
  emulator = http.createServer((request, response) => {
    let raw = ''
    request.on('data', (chunk) => { raw += chunk })
    request.on('end', () => {
      const body = raw === '' ? {} : JSON.parse(raw)
      if (!request.url.includes('/accounts:lookup')) {
        response.writeHead(404, { 'content-type': 'application/json' }).end('{}')
        return
      }
      const found = (body.localId ?? []).map((id) => accounts.get(id)).filter(Boolean)
      if (found.some((account) => account.drop)) {
        request.socket.destroy() // As if the network or Google went away mid-request.
        return
      }
      if (found.some((account) => account.fail)) {
        response.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { code: 500, message: 'INTERNAL_ERROR' } }))
        return
      }
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(found.length > 0 ? { users: found } : {}))
    })
  })
  emulator.listen(0, '127.0.0.1')
  await once(emulator, 'listening')
  process.env.FIREBASE_AUTH_EMULATOR_HOST = `127.0.0.1:${emulator.address().port}`

  // A throwaway service account: the SDK needs one to start, the emulator never checks it.
  keyDir = mkdtempSync(join(tmpdir(), 'simbiz-firebase-test-'))
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const keyPath = join(keyDir, 'service-account.json')
  writeFileSync(keyPath, JSON.stringify({
    type: 'service_account',
    project_id: PROJECT_ID,
    client_email: `test@${PROJECT_ID}.iam.gserviceaccount.com`,
    private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  }))
  verifier = createFirebaseGoogleVerifier(keyPath)
  pool = createDatabasePool(resolveDatabaseUrl())
})

after(async () => {
  for (const server of servers) server.close()
  emulator?.close()
  await pool?.end()
  if (keyDir !== undefined) rmSync(keyDir, { recursive: true, force: true })
  delete process.env.FIREBASE_AUTH_EMULATOR_HOST
})

function newPerson(overrides = {}) {
  seq += 1
  const stamp = `${Date.now()}${seq}`
  return { uid: `fb-${stamp}`, sub: `11${stamp}`, email: `gf-${stamp}@example.test`, name: `Firebase Person ${seq}`, ...overrides }
}

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')

/**
 * An emulator-style Firebase ID token for `person`, and the matching account
 * record. `provider`, `authAgeSeconds`, `audience`, `disabled`, `revokedAfterSignIn`,
 * `lookupFails` and `connectionDrops` shape the failure cases.
 */
function idTokenFor(person, {
  provider = 'google.com',
  authAgeSeconds = 5,
  audience = PROJECT_ID,
  disabled = false,
  revokedAfterSignIn = false,
  lookupFails = false,
  connectionDrops = false,
} = {}) {
  const now = Math.floor(Date.now() / 1000)
  const authTime = now - authAgeSeconds
  accounts.set(person.uid, {
    localId: person.uid,
    email: person.email,
    emailVerified: true,
    disabled,
    // Tokens issued before validSince count as revoked.
    validSince: String(revokedAfterSignIn ? authTime + 2 : authTime - 3600),
    providerUserInfo: [{ providerId: 'google.com', rawId: person.sub, email: person.email }],
    ...(lookupFails ? { fail: true } : {}),
    ...(connectionDrops ? { drop: true } : {}),
  })
  const identities = provider === 'google.com' ? { 'google.com': [person.sub], email: [person.email] } : { email: [person.email] }
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({
    iss: `https://securetoken.google.com/${audience}`,
    aud: audience,
    auth_time: authTime,
    user_id: person.uid,
    sub: person.uid,
    iat: now - 1,
    exp: now + 3600,
    email: person.email,
    email_verified: true,
    name: person.name,
    firebase: { identities, sign_in_provider: provider },
  })}.`
}

async function rejection(promise) {
  try {
    await promise
  } catch (error) {
    assert.ok(error instanceof GoogleTokenError, `expected GoogleTokenError, got ${error}`)
    return error
  }
  assert.fail('expected the token to be rejected')
}

async function startApp() {
  const config = loadConfig({ DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test' })
  const app = createApp({ async checkDatabase() {} }, {
    pool,
    config,
    googleVerifier: verifier,
    messaging: { email: { available: true, mode: 'log', async send() {} } },
  })
  const server = app.listen(0)
  await once(server, 'listening')
  servers.push(server)
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  return async function api(method, path, { body, headers = {}, token } = {}) {
    const requestHeaders = { 'content-type': 'application/json', 'user-agent': 'firebase-test-device-a', ...headers }
    if (token !== undefined) requestHeaders.authorization = `Bearer ${token}`
    const response = await fetch(`${baseUrl}${path}`, { method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch { /* empty */ }
    return { status: response.status, body: json }
  }
}

/* ---------- The verifier against firebase-admin ---------- */

test('firebase verifier: a fresh Google token gives the Google identity', async () => {
  const person = newPerson({ email: 'Mixed.Case@Example.test' })
  const identity = await verifier.verify(idTokenFor(person))
  assert.equal(identity.uid, person.uid)
  assert.equal(identity.googleSub, person.sub)
  assert.equal(identity.email, 'mixed.case@example.test')
  assert.equal(identity.name, person.name)
  assert.ok(Math.abs(identity.authTime.getTime() - Date.now()) < 60_000)
})

test('firebase verifier: tokens Firebase refuses are invalid or revoked', async () => {
  const wrongProject = await rejection(verifier.verify(idTokenFor(newPerson(), { audience: 'some-other-project' })))
  assert.equal(wrongProject.reason, 'invalid')
  assert.match(wrongProject.detail ?? '', /^auth\//)

  assert.equal((await rejection(verifier.verify(idTokenFor(newPerson(), { disabled: true })))).reason, 'revoked')
  assert.equal((await rejection(verifier.verify(idTokenFor(newPerson(), { revokedAfterSignIn: true })))).reason, 'revoked')

  const unknown = newPerson()
  const token = idTokenFor(unknown)
  accounts.delete(unknown.uid) // Firebase no longer knows the user.
  assert.equal((await rejection(verifier.verify(token))).reason, 'invalid')

  assert.equal((await rejection(verifier.verify('short'))).reason, 'invalid')
})

test('firebase verifier: SiMBBiZ rules apply after Firebase accepts the token', async () => {
  assert.equal((await rejection(verifier.verify(idTokenFor(newPerson(), { provider: 'password' })))).reason, 'wrong_provider')
  assert.equal((await rejection(verifier.verify(idTokenFor(newPerson(), { authAgeSeconds: 10 * 60 })))).reason, 'stale')
})

test('firebase verifier: Firebase faults and a dropped connection are "unavailable"', async () => {
  const internal = await rejection(verifier.verify(idTokenFor(newPerson(), { lookupFails: true })))
  assert.equal(internal.reason, 'unavailable')

  const offline = await rejection(verifier.verify(idTokenFor(newPerson(), { connectionDrops: true })))
  assert.equal(offline.reason, 'unavailable')
  assert.doesNotMatch(offline.detail ?? '', /^auth\//)
})

/* ---------- The API with the real verifier ---------- */

test('Google sign-up then sign-in, end to end through firebase-admin', async () => {
  const api = await startApp()
  const person = newPerson()

  // No account yet: sign-in says so and points to sign-up.
  const missing = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(person), intent: 'sign_in' } })
  assert.equal(missing.status, 404)
  assert.equal(missing.body.error.code, 'ACCOUNT_NOT_FOUND')

  // Sign-up starts the second-device check.
  const start = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(person), intent: 'sign_up', locale: 'fr' } })
  assert.equal(start.status, 202)
  assert.equal(start.body.status, 'confirmation_required')
  const { id, token, number } = start.body.challenge

  const pending = await api('GET', `/api/v1/auth/google/challenges/${id}`, { headers: { 'x-challenge-token': token } })
  assert.equal(pending.status, 200)
  assert.equal(pending.body.status, 'pending')

  // The other device signs in with the same Google account and picks the number.
  const other = { headers: { 'user-agent': 'firebase-test-device-b' } }
  const choices = await api('POST', `/api/v1/auth/google/challenges/${id}/choices`, { body: { id_token: idTokenFor(person) }, ...other })
  assert.equal(choices.status, 200)
  assert.ok(choices.body.choices.includes(number))
  const confirm = await api('POST', `/api/v1/auth/google/challenges/${id}/confirm`, { body: { id_token: idTokenFor(person), number }, ...other })
  assert.equal(confirm.status, 200)
  assert.equal(confirm.body.status, 'approved')

  // The first device finishes and is signed in to a new account.
  const done = await api('POST', `/api/v1/auth/google/challenges/${id}/complete`, { body: { token } })
  assert.equal(done.status, 201, JSON.stringify(done.body))
  assert.equal(done.body.status, 'signed_in')
  assert.equal(done.body.created, true)
  assert.equal(done.body.user.email, person.email)
  assert.equal(done.body.user.display_name, person.name)
  assert.equal(done.body.user.locale, 'fr')
  assert.equal(done.body.user.email_verified, true)
  assert.ok(done.body.tokens.access_token)

  const me = await api('GET', '/api/v1/auth/me', { token: done.body.tokens.access_token })
  assert.equal(me.status, 200)
  assert.equal(me.body.email, person.email)

  // From now on Google signs straight in, with either intent.
  const again = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(person), intent: 'sign_in' } })
  assert.equal(again.status, 200)
  assert.equal(again.body.status, 'signed_in')
  assert.equal(again.body.user.id, done.body.user.id)
  const viaSignUp = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(person), intent: 'sign_up' } })
  assert.equal(viaSignUp.status, 200)
  assert.equal(viaSignUp.body.user.id, done.body.user.id)

  // An old Google sign-in is refused, and the person is told to sign in again.
  const stale = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(person, { authAgeSeconds: 10 * 60 }), intent: 'sign_in' } })
  assert.equal(stale.status, 401)
  assert.equal(stale.body.error.code, 'GOOGLE_SIGN_IN_EXPIRED')
})

test('Google sign-up on one device only, then Google links to an existing password account', async () => {
  const api = await startApp()

  const solo = newPerson()
  const start = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(solo), intent: 'sign_up' } })
  assert.equal(start.status, 202)
  const skipped = await api('POST', `/api/v1/auth/google/challenges/${start.body.challenge.id}/complete`, { body: { token: start.body.challenge.token, skip: true } })
  assert.equal(skipped.status, 201)
  assert.equal(skipped.body.created, true)

  const existing = newPerson()
  const registered = await api('POST', '/api/v1/auth/register', { body: { email: existing.email, password: 'Str0ngPassw0rd!', display_name: 'Password First', locale: 'en' } })
  assert.equal(registered.status, 201)
  const linked = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(existing), intent: 'sign_in' } })
  assert.equal(linked.status, 200)
  assert.equal(linked.body.linked, true)
  assert.equal(linked.body.user.id, registered.body.user.id)
})

test('the API answers 503 when Firebase cannot be reached, and 401 for a token Firebase refuses', async () => {
  const api = await startApp()
  const outage = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(newPerson(), { lookupFails: true }), intent: 'sign_in' } })
  assert.equal(outage.status, 503)
  assert.equal(outage.body.error.code, 'GOOGLE_UNAVAILABLE')

  const refused = await api('POST', '/api/v1/auth/google', { body: { id_token: idTokenFor(newPerson(), { disabled: true }), intent: 'sign_in' } })
  assert.equal(refused.status, 401)
  assert.equal(refused.body.error.code, 'GOOGLE_TOKEN_INVALID')
})
