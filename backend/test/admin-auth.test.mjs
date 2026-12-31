import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { adminTokenFor } from './support/admin-session.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { generateNumericCode, maskEmail, normalizeNumericCode } from '../dist/platform/security/codes.js'
import { open, seal } from '../dist/platform/security/encryption.js'
import { base32Encode, hotp, totpAt, totpStep, verifyTotp } from '../dist/platform/security/totp.js'

/**
 * Admin portal sign-in, staff accounts and one-time codes (DEC-0040/0041).
 * Each test starts its own app so the per-IP rate limiters never carry over.
 */

const TEST_JWT_SECRET = 'admin-auth-test-jwt-secret'
const PASSWORD = 'Str0ngPassw0rd!'

let pool
let seq = 0
const servers = []

function uniqueEmail(label = 'user') {
  seq += 1
  return `adm-${label}-${Date.now()}-${seq}@example.test`
}

/** The forgot-password reply is sent before the code goes out; wait for it. */
async function waitFor(check, timeoutMs = 3000) {
  const started = Date.now()
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('timed out waiting for condition')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

function captureEmail() {
  const sent = []
  return {
    sent,
    available: true,
    mode: 'log',
    async send(message) { sent.push(message) },
    lastCode() {
      const text = sent.at(-1)?.text ?? ''
      return /\b(\d{8})\b/.exec(text)?.[1]
    },
  }
}

async function startApp({ email = captureEmail(), env = {} } = {}) {
  const config = loadConfig({
    DATABASE_URL: resolveDatabaseUrl(),
    JWT_SECRET: TEST_JWT_SECRET,
    NODE_ENV: 'test',
    // These tests sign in with the authenticator app required at sign-in; the
    // default (optional, DEC-0046) has its own tests below.
    ADMIN_MFA_REQUIRED: 'true',
    ...env,
  })
  const app = createApp({ async checkDatabase() {} }, { pool, config, messaging: { email } })
  const server = app.listen(0)
  await once(server, 'listening')
  servers.push(server)
  const baseUrl = `http://127.0.0.1:${server.address().port}`

  async function api(method, path, { token, body, cookie, headers = {} } = {}) {
    const requestHeaders = { 'content-type': 'application/json', ...headers }
    if (token !== undefined) requestHeaders.authorization = `Bearer ${token}`
    if (cookie !== undefined) requestHeaders.cookie = cookie
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch { /* empty */ }
    return { status: response.status, body: json, headers: response.headers }
  }

  return { api, email }
}

async function register(api, overrides = {}) {
  const email = uniqueEmail()
  const response = await api('POST', '/api/v1/auth/register', {
    body: { email, password: PASSWORD, display_name: `Adm ${seq}`, locale: 'en', ...overrides },
  })
  assert.equal(response.status, 201, JSON.stringify(response.body))
  return { email, user: response.body.user, tokens: response.body.tokens }
}

async function grantRole(userId, role) {
  await pool.query(
    `INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, $2, $1)
     ON CONFLICT (user_id, role_key) WHERE revoked_at IS NULL DO NOTHING`,
    [userId, role],
  )
}

function refreshCookie(response) {
  const header = response.headers.get('set-cookie') ?? ''
  const match = /simbiz_admin_rt=([^;]*)/.exec(header)
  return match === null ? null : `simbiz_admin_rt=${match[1]}`
}

/** Full portal sign-in for a staff account: password → enrol authenticator → session. */
async function signInStaff(api, email) {
  const login = await api('POST', '/api/v1/admin/auth/login', { body: { email, password: PASSWORD } })
  assert.equal(login.status, 200, JSON.stringify(login.body))
  assert.equal(login.body.status, 'mfa_enrollment_required')
  const enroll = await api('POST', '/api/v1/admin/auth/mfa/enroll', { body: { mfa_ticket: login.body.mfa_ticket } })
  assert.equal(enroll.status, 200, JSON.stringify(enroll.body))
  const step = totpStep()
  const activate = await api('POST', '/api/v1/admin/auth/mfa/activate', {
    body: { mfa_ticket: login.body.mfa_ticket, code: totpAt(enroll.body.secret, step) },
  })
  assert.equal(activate.status, 200, JSON.stringify(activate.body))
  return { secret: enroll.body.secret, step, session: activate.body, cookie: refreshCookie(activate) }
}

function dbTest(name, fn) {
  test(name, async (t) => {
    if (pool === undefined) {
      t.skip('development database is not reachable')
      return
    }
    await fn(t)
  })
}

before(async () => {
  const candidate = createDatabasePool(resolveDatabaseUrl())
  try {
    await candidate.query('SELECT 1')
    pool = candidate
  } catch {
    await candidate.end()
  }
})

after(async () => {
  for (const server of servers) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) await pool.end()
})

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

test('TOTP matches the RFC 6238 SHA-1 test vector and refuses replays', () => {
  const secret = base32Encode(Buffer.from('12345678901234567890'))
  assert.equal(secret, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ')
  // RFC 6238 Appendix B: T = 59 s → step 1 → 94287082 (8 digits) → 287082 (6 digits).
  assert.equal(hotp(Buffer.from('12345678901234567890'), 1), '287082')
  assert.equal(totpAt(secret, 1), '287082')
  const nowMs = 59_000
  assert.equal(verifyTotp(secret, '287082', { nowMs }), 1)
  assert.equal(verifyTotp(secret, '287082', { nowMs, lastUsedStep: 1 }), null)
  assert.equal(verifyTotp(secret, '000000', { nowMs }), null)
  assert.equal(verifyTotp(secret, '28708', { nowMs }), null)
  // Two steps away is outside the ±1 drift window.
  assert.equal(verifyTotp(secret, totpAt(secret, 4), { nowMs }), null)
})

test('sealed secrets open only with the same key and binding', () => {
  const key = Buffer.alloc(32, 7)
  const sealed = seal(key, 'JBSWY3DPEHPK3PXP', 'user-1')
  assert.notEqual(sealed.includes('JBSWY3DPEHPK3PXP'), true)
  assert.equal(open(key, sealed, 'user-1'), 'JBSWY3DPEHPK3PXP')
  assert.equal(open(key, sealed, 'user-2'), null)
  assert.equal(open(Buffer.alloc(32, 8), sealed, 'user-1'), null)
  const parts = sealed.split('.')
  parts[3] = Buffer.from('tampered').toString('base64url')
  assert.equal(open(key, parts.join('.'), 'user-1'), null)
})

test('one-time codes are 8 random digits and are normalised from user input', () => {
  const codes = new Set(Array.from({ length: 200 }, () => generateNumericCode(8)))
  for (const code of codes) assert.match(code, /^\d{8}$/)
  assert.ok(codes.size > 190, 'codes should not repeat')
  assert.equal(normalizeNumericCode('1234 5678'), '12345678')
  assert.equal(normalizeNumericCode('1234-5678'), '12345678')
  assert.equal(normalizeNumericCode('1234567'), null)
  assert.equal(normalizeNumericCode('abcd5678'), null)
  assert.equal(maskEmail('obasi@example.com'), 'o•••i@example.com')
})

test('production refuses to start without code and MFA keys, or with logged email', () => {
  const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db', NODE_ENV: 'production', JWT_SECRET: 'x' }
  assert.throws(() => loadConfig({ ...base, EMAIL_DELIVERY: 'log' }), /EMAIL_DELIVERY=log/)
  assert.throws(() => loadConfig({ ...base, MFA_ENCRYPTION_KEY: 'too-short' }), /MFA_ENCRYPTION_KEY/)
  const config = loadConfig(base)
  assert.equal(config.emailDelivery, 'disabled')
  assert.equal(config.adminIdleTimeoutSeconds, 1800)
})

// ---------------------------------------------------------------------------
// Admin portal sign-in
// ---------------------------------------------------------------------------

dbTest('admin sign-in needs portal access, the password and the authenticator app', async () => {
  const { api } = await startApp()
  const staff = await register(api)
  await grantRole(staff.user.id, 'admin')
  const outsider = await register(api)

  const wrong = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: 'Wr0ngPassword!' } })
  assert.equal(wrong.status, 401)
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS')
  const unknown = await api('POST', '/api/v1/admin/auth/login', { body: { email: uniqueEmail('nobody'), password: PASSWORD } })
  assert.equal(unknown.status, 401)
  assert.equal(unknown.body.error.code, 'INVALID_CREDENTIALS')
  const denied = await api('POST', '/api/v1/admin/auth/login', { body: { email: outsider.email, password: PASSWORD } })
  assert.equal(denied.status, 403)
  assert.equal(denied.body.error.code, 'PORTAL_ACCESS_DENIED')
  assert.equal(denied.body.mfa_ticket, undefined)

  const login = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  assert.equal(login.status, 200)
  assert.equal(login.body.status, 'mfa_enrollment_required')
  assert.equal(login.body.access_token, undefined, 'a password alone never yields a session')

  // An enrolment ticket cannot be used as a verification ticket.
  const misuse = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: login.body.mfa_ticket, code: '123456' } })
  assert.equal(misuse.status, 401)
  const forged = await api('POST', '/api/v1/admin/auth/mfa/enroll', { body: { mfa_ticket: 'not-a-ticket' } })
  assert.equal(forged.status, 401)

  const enroll = await api('POST', '/api/v1/admin/auth/mfa/enroll', { body: { mfa_ticket: login.body.mfa_ticket } })
  assert.equal(enroll.status, 200)
  assert.match(enroll.body.secret, /^[A-Z2-7]{32}$/)
  assert.match(enroll.body.otpauth_uri, /^otpauth:\/\/totp\/SiMBBiZ%20Admin%3A/)
  const stored = await pool.query('SELECT secret_ciphertext FROM mfa_totp_factors WHERE user_id = $1', [staff.user.id])
  assert.ok(!stored.rows[0].secret_ciphertext.includes(enroll.body.secret), 'the secret is stored encrypted')

  const step = totpStep()
  const badCode = totpAt(enroll.body.secret, step + 5)
  assert.equal((await api('POST', '/api/v1/admin/auth/mfa/activate', { body: { mfa_ticket: login.body.mfa_ticket, code: badCode } })).status, 400)
  const activate = await api('POST', '/api/v1/admin/auth/mfa/activate', {
    body: { mfa_ticket: login.body.mfa_ticket, code: totpAt(enroll.body.secret, step) },
  })
  assert.equal(activate.status, 200, JSON.stringify(activate.body))
  assert.equal(activate.body.recovery_codes.length, 10)
  assert.equal(activate.body.user.mfa.enabled, true)
  const setCookie = activate.headers.get('set-cookie')
  assert.match(setCookie, /simbiz_admin_rt=/)
  assert.match(setCookie, /HttpOnly/)
  assert.match(setCookie, /SameSite=Strict/)
  assert.match(setCookie, /Path=\/api\/v1\/admin\/auth/)
  assert.equal(activate.headers.get('cache-control'), 'no-store')

  const adminToken = activate.body.access_token
  assert.equal((await api('GET', '/api/v1/admin/auth/me', { token: adminToken })).status, 200)
  // Tokens never cross between the two apps.
  assert.equal((await api('GET', '/api/v1/admin/auth/me', { token: staff.tokens.access_token })).status, 401)
  assert.equal((await api('GET', '/api/v1/auth/me', { token: adminToken })).status, 401)

  // Second sign-in: the code just used is refused (replay); the next one works.
  const again = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  assert.equal(again.body.status, 'mfa_required')
  const replay = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: again.body.mfa_ticket, code: totpAt(enroll.body.secret, step) } })
  assert.equal(replay.status, 400)
  const next = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: again.body.mfa_ticket, code: totpAt(enroll.body.secret, step + 1) } })
  assert.equal(next.status, 200, JSON.stringify(next.body))

  // A recovery code works exactly once.
  const recovery = activate.body.recovery_codes[0]
  const third = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  const withRecovery = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: third.body.mfa_ticket, recovery_code: recovery.toLowerCase() } })
  assert.equal(withRecovery.status, 200, JSON.stringify(withRecovery.body))
  assert.equal(withRecovery.body.user.mfa.recovery_codes_left, 9)
  const reused = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: third.body.mfa_ticket, recovery_code: recovery } })
  assert.equal(reused.status, 400)

  const events = await pool.query(
    `SELECT method, outcome, reason FROM auth_events WHERE user_id = $1 AND surface = 'admin' ORDER BY created_at`,
    [staff.user.id],
  )
  const seen = events.rows.map((row) => `${row.method}:${row.outcome}`)
  for (const expected of ['password:failure', 'password:success', 'totp:failure', 'totp:success', 'recovery_code:success', 'recovery_code:failure']) {
    assert.ok(seen.includes(expected), `missing auth event ${expected}`)
  }
  const unknownEvent = await pool.query(`SELECT identifier_hash FROM auth_events WHERE reason = 'unknown_account' AND surface = 'admin' ORDER BY created_at DESC LIMIT 1`)
  assert.match(unknownEvent.rows[0].identifier_hash, /^[0-9a-f]{64}$/, 'unknown identifiers are stored only as a keyed digest')
})

dbTest('five wrong authenticator codes lock the second step', async () => {
  const { api } = await startApp()
  const staff = await register(api)
  await grantRole(staff.user.id, 'admin')
  const { secret, step } = await signInStaff(api, staff.email)
  const login = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const wrong = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: login.body.mfa_ticket, code: totpAt(secret, step + 9) } })
    assert.equal(wrong.status, 400)
  }
  const locked = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: login.body.mfa_ticket, code: totpAt(secret, step + 1) } })
  assert.equal(locked.status, 429)
  assert.equal(locked.body.error.code, 'MFA_LOCKED')
})

dbTest('admin sessions rotate, detect reuse, time out when idle and need the client header', async () => {
  const { api } = await startApp()
  const staff = await register(api)
  await grantRole(staff.user.id, 'admin')
  const { cookie } = await signInStaff(api, staff.email)
  assert.ok(cookie)

  const noHeader = await api('POST', '/api/v1/admin/auth/refresh', { cookie })
  assert.equal(noHeader.status, 403, 'cookie calls need the portal header (CSRF guard)')

  const refreshed = await api('POST', '/api/v1/admin/auth/refresh', { cookie, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(refreshed.status, 200, JSON.stringify(refreshed.body))
  const rotated = refreshCookie(refreshed)
  assert.ok(rotated !== null && rotated !== cookie)

  // Lost response: the same browser sends the previous cookie again within
  // seconds and the new one was never used. The session carries on.
  const retried = await api('POST', '/api/v1/admin/auth/refresh', { cookie, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(retried.status, 200, JSON.stringify(retried.body))
  const recovered = refreshCookie(retried)
  assert.ok(recovered !== null && recovered !== rotated)

  // The same old cookie a second time is theft (its successor is now spent):
  // the whole session ends, including the cookie just issued.
  const reuse = await api('POST', '/api/v1/admin/auth/refresh', { cookie, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(reuse.status, 401)
  const afterReuse = await api('POST', '/api/v1/admin/auth/refresh', { cookie: recovered, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(afterReuse.status, 401)
  const alarms = await pool.query(
    `SELECT count(*)::int AS n FROM audit_log WHERE action = 'auth.refresh_token_reuse_detected' AND actor_user_id = $1`,
    [staff.user.id],
  )
  // One alarm for the stolen cookie, one for the ended session's cookie coming back.
  assert.equal(alarms.rows[0].n, 2)

  // From another browser, or after the grace window, an old cookie is theft at once.
  const fromElsewhere = await signInStaffAgain(api, staff.email)
  const moved = await api('POST', '/api/v1/admin/auth/refresh', { cookie: fromElsewhere, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(moved.status, 200)
  const stolen = await api('POST', '/api/v1/admin/auth/refresh', { cookie: fromElsewhere, headers: { 'x-simbiz-admin': '1', 'user-agent': 'other-browser/1.0' } })
  assert.equal(stolen.status, 401)
  assert.equal((await api('POST', '/api/v1/admin/auth/refresh', { cookie: refreshCookie(moved), headers: { 'x-simbiz-admin': '1' } })).status, 401)

  const late = await signInStaffAgain(api, staff.email)
  const lateRotation = await api('POST', '/api/v1/admin/auth/refresh', { cookie: late, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(lateRotation.status, 200)
  await pool.query(
    `UPDATE refresh_sessions SET revoked_at = now() - interval '31 seconds'
     WHERE user_id = $1 AND surface = 'admin' AND replaced_by IS NOT NULL AND revoked_at > now() - interval '5 seconds'`,
    [staff.user.id],
  )
  assert.equal((await api('POST', '/api/v1/admin/auth/refresh', { cookie: late, headers: { 'x-simbiz-admin': '1' } })).status, 401)

  // A web-app refresh token is refused by the admin endpoint and vice versa.
  const webRefresh = await api('POST', '/api/v1/admin/auth/refresh', { cookie: `simbiz_admin_rt=${staff.tokens.refresh_token}`, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(webRefresh.status, 401)

  // Idle timeout.
  const second = await signInStaffAgain(api, staff.email)
  await pool.query(
    `UPDATE refresh_sessions SET last_used_at = now() - interval '31 minutes'
     WHERE user_id = $1 AND surface = 'admin' AND revoked_at IS NULL`,
    [staff.user.id],
  )
  const idle = await api('POST', '/api/v1/admin/auth/refresh', { cookie: second, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(idle.status, 401)
  assert.equal(idle.body.error.code, 'SESSION_IDLE_TIMEOUT')

  // Logout ends the session.
  const third = await signInStaffAgain(api, staff.email)
  const logout = await api('POST', '/api/v1/admin/auth/logout', { cookie: third, headers: { 'x-simbiz-admin': '1' } })
  assert.equal(logout.status, 204)
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/)
  assert.equal((await api('POST', '/api/v1/admin/auth/refresh', { cookie: third, headers: { 'x-simbiz-admin': '1' } })).status, 401)
})

/** Signs in a staff member who already has the authenticator set up, using a recovery code. */
async function signInStaffAgain(api, email) {
  const { rows } = await pool.query(
    `SELECT u.id FROM users u WHERE lower(u.email) = lower($1)`,
    [email],
  )
  const userId = rows[0].id
  // Issue a fresh known recovery code through the real activation path is not
  // possible twice, so reset the factor and enrol again.
  await pool.query('DELETE FROM mfa_recovery_codes WHERE user_id = $1', [userId])
  await pool.query('DELETE FROM mfa_totp_factors WHERE user_id = $1', [userId])
  const { cookie } = await signInStaff(api, email)
  return cookie
}

dbTest('by default staff sign in with the password, then turn the authenticator on from the portal', async () => {
  const { api } = await startApp({ env: { ADMIN_MFA_REQUIRED: 'false' } })
  const staff = await register(api)
  await grantRole(staff.user.id, 'admin')

  // No authenticator yet: the password alone gives a session.
  const login = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  assert.equal(login.status, 200, JSON.stringify(login.body))
  assert.equal(login.body.status, 'signed_in')
  assert.equal(login.body.mfa_ticket, undefined)
  assert.equal(login.body.user.mfa.enabled, false)
  assert.match(login.headers.get('set-cookie') ?? '', /simbiz_admin_rt=.*HttpOnly/)
  const token = login.body.access_token
  const audit = await pool.query(`SELECT metadata FROM audit_log WHERE target_id = $1 AND action = 'auth.admin_login' ORDER BY created_at DESC LIMIT 1`, [staff.user.id])
  assert.equal(audit.rows[0].metadata.method, 'password')

  // Outsiders still get nothing.
  const outsider = await register(api)
  const denied = await api('POST', '/api/v1/admin/auth/login', { body: { email: outsider.email, password: PASSWORD } })
  assert.equal(denied.status, 403)
  assert.equal(denied.body.access_token, undefined)

  // Set-up needs a portal session and the current password.
  assert.equal((await api('POST', '/api/v1/admin/auth/mfa/setup', { body: { current_password: PASSWORD } })).status, 401)
  assert.equal((await api('POST', '/api/v1/admin/auth/mfa/setup', { token: staff.tokens.access_token, body: { current_password: PASSWORD } })).status, 401, 'a web app token is not a portal session')
  const noPassword = await api('POST', '/api/v1/admin/auth/mfa/setup', { token, body: {} })
  assert.equal(noPassword.status, 400)
  const wrongPassword = await api('POST', '/api/v1/admin/auth/mfa/setup', { token, body: { current_password: 'Wr0ngPassword!' } })
  assert.equal(wrongPassword.status, 400)
  assert.equal(wrongPassword.body.error.code, 'INVALID_CREDENTIALS')

  const setup = await api('POST', '/api/v1/admin/auth/mfa/setup', { token, body: { current_password: PASSWORD } })
  assert.equal(setup.status, 200, JSON.stringify(setup.body))
  assert.match(setup.body.secret, /^[A-Z2-7]{32}$/)
  assert.equal(setup.headers.get('cache-control'), 'no-store')
  // Still optional until confirmed: a pending set-up does not change sign-in.
  const meanwhile = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  assert.equal(meanwhile.body.status, 'signed_in')

  const step = totpStep()
  const wrongCode = await api('POST', '/api/v1/admin/auth/mfa/setup/confirm', { token, body: { code: totpAt(setup.body.secret, step + 5) } })
  assert.equal(wrongCode.status, 400)
  const confirm = await api('POST', '/api/v1/admin/auth/mfa/setup/confirm', { token, body: { code: totpAt(setup.body.secret, step) } })
  assert.equal(confirm.status, 200, JSON.stringify(confirm.body))
  assert.equal(confirm.body.recovery_codes.length, 10)
  assert.equal(confirm.body.user.mfa.enabled, true)
  assert.equal(confirm.body.access_token, undefined, 'confirming does not mint a new session')
  const enabled = await pool.query(`SELECT 1 FROM audit_log WHERE target_id = $1 AND action = 'auth.mfa_enabled'`, [staff.user.id])
  assert.equal(enabled.rowCount, 1)

  // Once on, it cannot be replaced without the Super Admin, and every sign-in needs a code.
  const again = await api('POST', '/api/v1/admin/auth/mfa/setup', { token, body: { current_password: PASSWORD } })
  assert.equal(again.status, 409)
  const twice = await api('POST', '/api/v1/admin/auth/mfa/setup/confirm', { token, body: { code: totpAt(setup.body.secret, step + 1) } })
  assert.equal(twice.status, 409)
  const next = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  assert.equal(next.body.status, 'mfa_required')
  assert.equal(next.body.access_token, undefined)
  const verified = await api('POST', '/api/v1/admin/auth/mfa/verify', { body: { mfa_ticket: next.body.mfa_ticket, code: totpAt(setup.body.secret, step + 1) } })
  assert.equal(verified.status, 200, JSON.stringify(verified.body))
})

dbTest('the portal set-up locks after five wrong codes', async () => {
  const { api } = await startApp({ env: { ADMIN_MFA_REQUIRED: 'false' } })
  const staff = await register(api)
  await grantRole(staff.user.id, 'admin')
  const login = await api('POST', '/api/v1/admin/auth/login', { body: { email: staff.email, password: PASSWORD } })
  const token = login.body.access_token
  const setup = await api('POST', '/api/v1/admin/auth/mfa/setup', { token, body: { current_password: PASSWORD } })
  const wrong = totpAt(setup.body.secret, totpStep() + 9)
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal((await api('POST', '/api/v1/admin/auth/mfa/setup/confirm', { token, body: { code: wrong } })).status, 400)
  }
  const locked = await api('POST', '/api/v1/admin/auth/mfa/setup/confirm', { token, body: { code: totpAt(setup.body.secret, totpStep()) } })
  assert.equal(locked.status, 429)
  assert.equal(locked.body.error.code, 'MFA_LOCKED')
})

// ---------------------------------------------------------------------------
// Staff accounts
// ---------------------------------------------------------------------------

dbTest('only the Super Admin creates staff; the account activates with the emailed code', async () => {
  const email = captureEmail()
  const { api } = await startApp({ email })
  const superAdmin = await register(api)
  await grantRole(superAdmin.user.id, 'super_admin')
  const superToken = await adminTokenFor(pool, TEST_JWT_SECRET, superAdmin.user.id)
  const admin = await register(api)
  await grantRole(admin.user.id, 'admin')
  const adminToken = await adminTokenFor(pool, TEST_JWT_SECRET, admin.user.id)

  const newEmail = uniqueEmail('ambassador')
  const forbidden = await api('POST', '/api/v1/admin/staff', { token: adminToken, body: { email: newEmail, display_name: 'Amb One', role: 'ambassador' } })
  assert.equal(forbidden.status, 403)
  assert.equal((await api('POST', '/api/v1/admin/staff', { token: superAdmin.tokens.access_token, body: { email: newEmail, display_name: 'Amb One', role: 'ambassador' } })).status, 401)
  const superAdminEmail = uniqueEmail('super-admin')
  assert.equal((await api('POST', '/api/v1/admin/staff', { token: superToken, body: { email: superAdminEmail, display_name: 'Super Admin Two', role: 'super_admin' } })).status, 201)
  assert.equal((await api('POST', '/api/v1/admin/staff', { token: superToken, body: { email: 'not-an-email', display_name: 'Amb One', role: 'ambassador' } })).status, 400)

  const created = await api('POST', '/api/v1/admin/staff', { token: superToken, body: { email: newEmail, display_name: 'Amb One', role: 'ambassador' } })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  assert.equal(created.body.staff.status, 'pending_activation')
  assert.deepEqual(created.body.staff.roles, ['ambassador'])
  assert.equal(created.body.activation.status, 'sent')
  assert.ok(created.body.activation.destination.includes('•••'))
  // Registering the two admins above also sent them welcome emails (DEC-0057).
  const toNew = email.sent.filter((message) => message.to === newEmail)
  assert.equal(toNew.length, 1)
  assert.equal(email.sent.at(-1).to, newEmail)
  assert.match(toNew[0].html, /SiMBBiZ/, 'the activation email has an HTML part')
  const code = email.lastCode()
  assert.match(code, /^\d{8}$/)
  const stored = await pool.query(`SELECT code_hash FROM one_time_codes WHERE user_id = $1`, [created.body.staff.id])
  assert.notEqual(stored.rows[0].code_hash, code, 'only a digest of the code is stored')

  assert.equal((await api('POST', '/api/v1/admin/staff', { token: superToken, body: { email: newEmail.toUpperCase(), display_name: 'Dup', role: 'admin' } })).status, 409)
  // A pending account cannot sign in, and a second code cannot be sent at once.
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: newEmail, password: PASSWORD } })).status, 401)
  const tooSoon = await api('POST', `/api/v1/admin/staff/${created.body.staff.id}/resend-activation`, { token: superToken })
  assert.equal(tooSoon.status, 429)

  const audit = await pool.query(`SELECT action FROM audit_log WHERE target_id = $1 ORDER BY created_at`, [created.body.staff.id])
  assert.deepEqual(audit.rows.map((row) => row.action).slice(0, 2), ['staff.created', 'staff.activation_code_sent'])

  // Activation: password policy is checked before a guess is spent.
  const weak = await api('POST', '/api/v1/auth/activate', { body: { email: newEmail, code, password: 'short' } })
  assert.equal(weak.status, 400)
  assert.equal(weak.body.error.code, 'VALIDATION_ERROR')
  const wrongCode = String((Number(code) + 1) % 100_000_000).padStart(8, '0')
  const wrong = await api('POST', '/api/v1/auth/activate', { body: { email: newEmail, code: wrongCode, password: PASSWORD } })
  assert.equal(wrong.status, 400)
  assert.equal(wrong.body.error.code, 'INVALID_CODE')
  const activated = await api('POST', '/api/v1/auth/activate', { body: { email: newEmail, code, password: PASSWORD } })
  assert.equal(activated.status, 200, JSON.stringify(activated.body))
  const twice = await api('POST', '/api/v1/auth/activate', { body: { email: newEmail, code, password: PASSWORD } })
  assert.equal(twice.status, 400)

  // Ambassadors use the main app with every user feature except vendor onboarding.
  const login = await api('POST', '/api/v1/auth/login', { body: { identifier: newEmail, password: PASSWORD } })
  assert.equal(login.status, 200, JSON.stringify(login.body))
  const me = await api('GET', '/api/v1/auth/me', { token: login.body.tokens.access_token })
  assert.ok(me.body.permissions.includes('social.engage'))
  assert.ok(!me.body.permissions.includes('vendor.onboard'))
  const onboarding = await api('POST', '/api/v1/vendor/onboarding', {
    token: login.body.tokens.access_token,
    body: { business_name: `Amb biz ${Date.now()}`, consents: { terms_accepted: true } },
  })
  assert.equal(onboarding.status, 403)
  const portal = await api('POST', '/api/v1/admin/auth/login', { body: { email: newEmail, password: PASSWORD } })
  assert.equal(portal.status, 403, 'ambassadors have no portal access')

  // Role changes: never on yourself or a Super Admin; revoking ends portal sessions.
  const staffId = created.body.staff.id
  assert.equal((await api('POST', `/api/v1/admin/staff/${superAdmin.user.id}/roles`, { token: superToken, body: { role: 'admin', action: 'grant' } })).status, 403)
  const grant = await api('POST', `/api/v1/admin/staff/${staffId}/roles`, { token: superToken, body: { role: 'admin', action: 'grant' } })
  assert.equal(grant.status, 200)
  assert.ok(grant.body.staff.roles.includes('admin'))
  const staffPortalToken = await adminTokenFor(pool, TEST_JWT_SECRET, staffId)
  assert.equal((await api('GET', '/api/v1/admin/auth/me', { token: staffPortalToken })).status, 200)
  const revoke = await api('POST', `/api/v1/admin/staff/${staffId}/roles`, { token: superToken, body: { role: 'admin', action: 'revoke' } })
  assert.equal(revoke.status, 200)
  assert.equal((await api('GET', '/api/v1/admin/auth/me', { token: staffPortalToken })).status, 401, 'revocation takes effect at once')
  const grantSuperAdmin = await api('POST', `/api/v1/admin/staff/${staffId}/roles`, { token: superToken, body: { role: 'super_admin', action: 'grant' } })
  assert.equal(grantSuperAdmin.status, 200)
  assert.ok(grantSuperAdmin.body.staff.roles.includes('super_admin'))
  assert.ok(!grantSuperAdmin.body.staff.roles.includes('admin'), 'Super Admin promotion removes the redundant Admin role')

  const list = await api('GET', `/api/v1/admin/staff?q=${encodeURIComponent(newEmail)}`, { token: superToken })
  assert.equal(list.status, 200)
  assert.equal(list.body.total, 1)
  assert.equal(list.body.items[0].status, 'active')
})

dbTest('without email delivery no staff account is created', async () => {
  const disabled = { available: false, mode: 'disabled', async send() { throw new Error('off') } }
  const { api } = await startApp({ email: disabled })
  const superAdmin = await register(api)
  await grantRole(superAdmin.user.id, 'super_admin')
  const superToken = await adminTokenFor(pool, TEST_JWT_SECRET, superAdmin.user.id)
  const newEmail = uniqueEmail('nomail')
  const created = await api('POST', '/api/v1/admin/staff', { token: superToken, body: { email: newEmail, display_name: 'No Mail', role: 'admin' } })
  assert.equal(created.status, 503)
  assert.equal(created.body.error.code, 'EMAIL_DELIVERY_UNAVAILABLE')
  const rows = await pool.query('SELECT 1 FROM users WHERE lower(email) = lower($1)', [newEmail])
  assert.equal(rows.rowCount, 0)
})

// ---------------------------------------------------------------------------
// Forgot password
// ---------------------------------------------------------------------------

dbTest('forgot password: 8-digit code, single use, attempt limit, no account disclosure', async () => {
  const email = captureEmail()
  const { api } = await startApp({ email })
  const account = await register(api)
  // The welcome email (DEC-0057) arrives first; start from an empty inbox.
  await waitFor(() => email.sent.length === 1)
  assert.match(email.sent[0].subject, /Welcome to SiMBBiZ/)
  email.sent.length = 0

  const options = await api('GET', '/api/v1/auth/recovery-options')
  assert.deepEqual(options.body.channels, { email: true, sms: false, whatsapp: false })
  const whatsapp = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: '+237 600 000 001', channel: 'whatsapp' } })
  assert.equal(whatsapp.status, 503)
  // WhatsApp resets take a phone number only (DEC-0051).
  const whatsappByEmail = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: account.email, channel: 'whatsapp' } })
  assert.equal(whatsappByEmail.status, 400)

  const unknown = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: uniqueEmail('ghost') } })
  const known = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: account.email } })
  assert.equal(unknown.status, 200)
  assert.deepEqual(unknown.body, known.body, 'the reply must not reveal whether the account exists')
  await waitFor(() => email.sent.length === 1)
  const code = email.lastCode()
  assert.match(code, /^\d{8}$/)

  // A repeat request inside the cooldown sends nothing but answers the same.
  const repeat = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: account.email } })
  assert.deepEqual(repeat.body, known.body)
  await new Promise((resolve) => setTimeout(resolve, 150))
  assert.equal(email.sent.length, 1)

  const ghost = await api('POST', '/api/v1/auth/reset-password/verify', { body: { identifier: uniqueEmail('ghost'), code } })
  const wrongCode = String((Number(code) + 1) % 100_000_000).padStart(8, '0')
  const wrong = await api('POST', '/api/v1/auth/reset-password/verify', { body: { identifier: account.email, code: wrongCode } })
  assert.equal(ghost.status, 400)
  assert.equal(wrong.status, 400)
  assert.equal(ghost.body.error.message, wrong.body.error.message)

  const verified = await api('POST', '/api/v1/auth/reset-password/verify', { body: { identifier: account.email, code: `${code.slice(0, 4)} ${code.slice(4)}` } })
  assert.equal(verified.status, 200, JSON.stringify(verified.body))
  assert.ok(verified.body.reset_token)
  assert.equal((await api('POST', '/api/v1/auth/reset-password/verify', { body: { identifier: account.email, code } })).status, 400, 'codes work once')

  const newPassword = 'N3wPassw0rd!!'
  const reset = await api('POST', '/api/v1/auth/reset-password', { body: { token: verified.body.reset_token, password: newPassword } })
  assert.equal(reset.status, 200, JSON.stringify(reset.body))
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: account.email, password: PASSWORD } })).status, 401)
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: account.email, password: newPassword } })).status, 200)
  assert.equal((await api('GET', '/api/v1/auth/me', { token: account.tokens.access_token })).status, 401, 'reset signs out every device')

  // Five wrong guesses lock the code, even if the right one follows.
  await pool.query(`UPDATE one_time_codes SET created_at = created_at - interval '2 minutes' WHERE user_id = $1`, [account.user.id])
  await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: account.email } })
  await waitFor(() => email.sent.length === 2)
  const second = email.lastCode()
  const wrongSecond = String((Number(second) + 1) % 100_000_000).padStart(8, '0')
  for (let attempt = 0; attempt < 5; attempt += 1) {
    assert.equal((await api('POST', '/api/v1/auth/reset-password/verify', { body: { identifier: account.email, code: wrongSecond } })).status, 400)
  }
  assert.equal((await api('POST', '/api/v1/auth/reset-password/verify', { body: { identifier: account.email, code: second } })).status, 400)
})
