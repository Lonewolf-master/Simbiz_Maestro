import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { createBrevoClient, BrevoError } from '../dist/platform/messaging/brevo.js'
import { createEmailSender, isReservedAddress } from '../dist/platform/messaging/email.js'
import { emailTone, renderEmail } from '../dist/platform/messaging/email-layout.js'
import { validTimeZone } from '../dist/platform/http/delivery-context.js'

/**
 * Email and SMS through Brevo, the Clarity email layout, email verification
 * by link + number match, SMS reset codes and password notices (DEC-0057).
 * Nothing here reaches Brevo: the client gets a fake fetch, and the app gets
 * capturing email and SMS senders.
 */

const TEST_JWT_SECRET = 'account-messaging-test-jwt-secret'
const PASSWORD = 'Str0ngPassw0rd!'

let pool
let seq = 0
const servers = []

function uniqueEmail(label = 'user') {
  seq += 1
  return `msg-${label}-${Date.now()}-${seq}@example.test`
}

function uniquePhone() {
  seq += 1
  return `+2376${String(Date.now() % 1e6).padStart(6, '0')}${String(seq % 100).padStart(2, '0')}`
}

async function waitFor(check, timeoutMs = 3000) {
  const started = Date.now()
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('timed out waiting for condition')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

function capture(mode = 'log') {
  const sent = []
  return { sent, available: true, mode, async send(message) { sent.push(message) } }
}

async function startApp({ env = {}, email = capture(), sms = capture() } = {}) {
  const config = loadConfig({ DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test', ...env })
  const app = createApp({ async checkDatabase() {} }, { pool, config, messaging: { email, sms } })
  const server = app.listen(0)
  await once(server, 'listening')
  servers.push(server)
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  async function api(method, path, { token, body, headers = {} } = {}) {
    const requestHeaders = { 'content-type': 'application/json', ...headers }
    if (token !== undefined) requestHeaders.authorization = `Bearer ${token}`
    const response = await fetch(`${baseUrl}${path}`, { method, headers: requestHeaders, body: body === undefined ? undefined : JSON.stringify(body) })
    const raw = Buffer.from(await response.arrayBuffer())
    let json = null
    try { json = JSON.parse(raw.toString('utf8')) } catch { /* not JSON */ }
    return { status: response.status, body: json, raw, headers: response.headers }
  }
  return { api, email, sms }
}

function dbTest(name, fn) {
  test(name, async (t) => {
    if (pool === undefined) {
      t.skip('test database is not reachable')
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
// Layout, time zones, Brevo client, configuration
// ---------------------------------------------------------------------------

test('emails are bright by day and dark by night in the reader’s zone', () => {
  // 10:00 UTC is 11:00 in Douala (UTC+1): day. 20:00 UTC is 21:00: night.
  assert.equal(emailTone('Africa/Douala', new Date('2026-12-29T10:00:00Z')), 'light')
  assert.equal(emailTone('Africa/Douala', new Date('2026-12-29T20:00:00Z')), 'dark')
  assert.equal(emailTone('Africa/Douala', new Date('2026-12-29T04:59:00Z')), 'dark')
  assert.equal(emailTone('Africa/Douala', new Date('2026-12-29T05:00:00Z')), 'light')
  // The same moment can be day in one place and night in another.
  assert.equal(emailTone('America/New_York', new Date('2026-12-29T03:00:00Z')), 'dark')
  assert.equal(emailTone('Asia/Tokyo', new Date('2026-12-29T03:00:00Z')), 'light')
  // An unknown zone falls back to UTC instead of failing.
  assert.equal(emailTone('Not/AZone', new Date('2026-12-29T12:00:00Z')), 'light')
  assert.equal(validTimeZone('Africa/Douala'), 'Africa/Douala')
  assert.equal(validTimeZone('Mars/Olympus'), null)
  assert.equal(validTimeZone('<script>'), null)
})

test('the layout escapes text, shows the right logo, code and button, and has a text part', () => {
  const content = {
    subject: 'Hi <b>',
    preheader: 'pre',
    heading: 'Hello <script>alert(1)</script>',
    paragraphs: ['A & B'],
    code: { label: 'Your code', value: '12345678' },
    button: { label: 'Open', url: 'https://app.example.org/auth/verify-email?c=1&t=2' },
    footnotes: ['small'],
  }
  const light = renderEmail(content, { tone: 'light', assetBaseUrl: 'https://cdn.example.org/', appUrl: 'https://app.example.org/' })
  assert.match(light.html, /wordmark-light\.png/)
  assert.match(light.html, /alt="SiMBBiZ"/)
  assert.match(light.html, /#0b57d0/, 'Clarity Light primary')
  assert.match(light.html, /content="light"/)
  assert.match(light.html, /fonts\.googleapis\.com\/css2\?family=Google\+Sans/, 'Google Sans is loaded where the mail app allows it')
  assert.doesNotMatch(light.html, /border:\s*1px solid/, 'no card frame or borders, like the auth screens')
  assert.match(light.html, /<h1 class="heading"[^>]*text-align:center/, 'heading centred')
  assert.doesNotMatch(light.html, /<script>/)
  assert.match(light.html, /Hello &lt;script&gt;/)
  assert.match(light.html, /A &amp; B/)
  assert.match(light.html, /c=1&amp;t=2/)
  assert.match(light.text, /Your code: 12345678/)
  assert.match(light.text, /Open: https:\/\/app\.example\.org\/auth\/verify-email\?c=1&t=2/)

  const dark = renderEmail(content, { tone: 'dark', assetBaseUrl: 'https://cdn.example.org', appUrl: 'https://app.example.org' })
  assert.match(dark.html, /wordmark-dark\.png/)
  assert.match(dark.html, /#131314/, 'Clarity Dark page')
  assert.match(dark.html, /#a8c7fa/, 'Clarity Dark primary')

  const unsafe = renderEmail({ ...content, button: { label: 'x', url: 'javascript:alert(1)' } }, { tone: 'light', assetBaseUrl: 'https://cdn.example.org', appUrl: 'https://app.example.org' })
  assert.doesNotMatch(unsafe.html, /href="javascript:/)
})

test('the Brevo client sends the documented payloads and reports errors without content', async () => {
  const calls = []
  const replies = [
    { status: 201, body: { messageId: '<abc@smtp-relay>' } },
    { status: 201, body: { messageId: 1511882900176220 } },
    { status: 200, body: { senders: [{ id: 1, name: 'Off', email: 'off@example.org', active: false }, { id: 2, name: 'SiMBBiZ', email: 'hello@example.org', active: true }] } },
    { status: 400, body: { code: 'not_enough_credits', message: 'Not enough credits' } },
  ]
  const fakeFetch = async (url, init) => {
    calls.push({ url, init, body: init.body === undefined ? null : JSON.parse(init.body) })
    const reply = replies.shift()
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'content-type': 'application/json' } })
  }
  const client = createBrevoClient({ apiKey: 'test-key', fetch: fakeFetch })

  const sent = await client.sendEmail({ sender: { email: 'hello@example.org', name: 'SiMBBiZ' }, to: { email: 'a@example.org', name: 'Ama' }, subject: 'S', html: '<p>h</p>', text: 't', tags: ['welcome'] })
  assert.equal(sent.messageId, '<abc@smtp-relay>')
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email')
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.headers['api-key'], 'test-key')
  assert.deepEqual(calls[0].body, { sender: { email: 'hello@example.org', name: 'SiMBBiZ' }, to: [{ email: 'a@example.org', name: 'Ama' }], subject: 'S', htmlContent: '<p>h</p>', textContent: 't', tags: ['welcome'] })

  const sms = await client.sendSms({ sender: 'SiMBBiZ', recipient: '+237 671 23 45 67', content: 'code', tag: 'password-reset' })
  assert.equal(sms.messageId, '1511882900176220')
  assert.equal(calls[1].url, 'https://api.brevo.com/v3/transactionalSMS/send')
  assert.deepEqual(calls[1].body, { sender: 'SiMBBiZ', recipient: '237671234567', content: 'code', type: 'transactional', tag: 'password-reset' })

  assert.deepEqual(await client.defaultSender(), { email: 'hello@example.org', name: 'SiMBBiZ' })
  assert.deepEqual(await client.defaultSender(), { email: 'hello@example.org', name: 'SiMBBiZ' }, 'read once, then kept')
  assert.equal(calls[2].url, 'https://api.brevo.com/v3/senders')
  assert.equal(calls.length, 3)

  await assert.rejects(client.sendSms({ sender: 'SiMBBiZ', recipient: '+237600000000', content: 'x' }), (error) => {
    assert.ok(error instanceof BrevoError)
    assert.equal(error.status, 400)
    assert.equal(error.code, 'not_enough_credits')
    assert.doesNotMatch(error.message, /237600000000|x/)
    return true
  })
})

test('Brevo email never goes to reserved test domains; the sender comes from Brevo when not set', async () => {
  assert.equal(isReservedAddress('a@shop.test'), true)
  assert.equal(isReservedAddress('a@example.com'), true)
  assert.equal(isReservedAddress('a@gmail.com'), false)
  const brevo = { sent: [], async sendEmail(email) { this.sent.push(email); return { messageId: 'm' } }, async sendSms() { return { messageId: 's' } }, async defaultSender() { return { email: 'hello@example.org', name: 'Brevo name' } } }
  const sender = createEmailSender({ emailDelivery: 'brevo', nodeEnv: 'test', emailFromName: 'SiMBBiZ' }, { brevo })
  assert.equal(sender.mode, 'brevo')
  await sender.send({ to: 'someone@shop.test', subject: 's', text: 't' })
  assert.equal(brevo.sent.length, 0)
  await sender.send({ to: 'someone@gmail.com', toName: 'Some One', subject: 's', text: 't', html: '<p>t</p>', tags: ['welcome'] })
  assert.equal(brevo.sent.length, 1)
  assert.deepEqual(brevo.sent[0].sender, { email: 'hello@example.org', name: 'SiMBBiZ' })
  assert.deepEqual(brevo.sent[0].to, { email: 'someone@gmail.com', name: 'Some One' })
})

test('configuration: Brevo by default when the key is set (never under test); SMS stays off unless chosen', () => {
  const base = { DATABASE_URL: 'postgres://u:p@localhost:5432/db', JWT_SECRET: 'x' }
  const dev = loadConfig({ ...base, NODE_ENV: 'development', BREVO_API_KEY: 'k' })
  assert.equal(dev.emailDelivery, 'brevo')
  assert.equal(dev.emailVerificationRequired, true)
  assert.equal(dev.smsDelivery, 'disabled')
  assert.equal(dev.smsSender, 'SiMBBiZ')
  assert.equal(dev.defaultTimeZone, 'Africa/Douala')
  const testing = loadConfig({ ...base, NODE_ENV: 'test', BREVO_API_KEY: 'k' })
  assert.equal(testing.emailDelivery, 'log')
  assert.equal(testing.emailVerificationRequired, false)
  assert.equal(loadConfig({ ...base, NODE_ENV: 'development', BREVO_API_KEY: 'k', SMS_DELIVERY: 'brevo' }).smsDelivery, 'brevo')
  assert.equal(loadConfig({ ...base, NODE_ENV: 'development', BREVO_API_KEY: 'k', EMAIL_VERIFICATION: 'off' }).emailVerificationRequired, false)
  assert.throws(() => loadConfig({ ...base, SMS_DELIVERY: 'brevo' }), /SMS_DELIVERY=brevo needs BREVO_API_KEY/)
  assert.throws(() => loadConfig({ ...base, SMS_SENDER: 'Far Too Long Name' }), /SMS_SENDER/)
  assert.throws(() => loadConfig({ ...base, DEFAULT_TIME_ZONE: 'Nowhere/Land' }), /DEFAULT_TIME_ZONE/)
  assert.throws(() => loadConfig({ ...base, WEB_APP_URL: 'not a url' }), /WEB_APP_URL/)
  assert.throws(() => loadConfig({ ...base, NODE_ENV: 'production', AUTH_CODE_PEPPER: 'p'.repeat(32), MFA_ENCRYPTION_KEY: 'a'.repeat(64), SMS_DELIVERY: 'log' }), /SMS_DELIVERY=log/)
})

// ---------------------------------------------------------------------------
// The app
// ---------------------------------------------------------------------------

dbTest('the wordmark images are served for emails and can be embedded anywhere', async () => {
  const { api } = await startApp()
  for (const tone of ['light', 'dark']) {
    const image = await api('GET', `/api/v1/brand/email/wordmark-${tone}.png`)
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/png')
    assert.equal(image.headers.get('cross-origin-resource-policy'), 'cross-origin')
    assert.equal(image.raw.subarray(1, 4).toString('ascii'), 'PNG')
  }
  assert.equal((await api('GET', '/api/v1/brand/email/..%2F..%2Fpackage.json')).status, 404)
  assert.equal((await api('GET', '/api/v1/brand/email/other.png')).status, 404)
})

dbTest('email sign-up: link + number match, one try, then sign-in and a single welcome email', async () => {
  const { api, email } = await startApp({ env: { EMAIL_VERIFICATION: 'required' } })
  const address = uniqueEmail('verify')
  const headers = { origin: 'http://localhost:5199', 'x-time-zone': 'Africa/Douala' }

  const registered = await api('POST', '/api/v1/auth/register', { headers, body: { email: address, password: PASSWORD, display_name: 'Ama Verify', locale: 'en' } })
  assert.equal(registered.status, 202, JSON.stringify(registered.body))
  assert.equal(registered.body.status, 'verification_required')
  assert.equal(registered.body.tokens, undefined, 'no session before the email is confirmed')
  const first = registered.body.verification
  assert.ok(first.number >= 10 && first.number <= 99)
  assert.equal(first.email_sent, true)
  assert.ok(first.email.includes('•'))

  assert.equal(email.sent.length, 1)
  const message = email.sent[0]
  assert.equal(message.to, address)
  assert.match(message.subject, /Confirm your email/)
  const link = new URL(/https?:\/\/\S+\/auth\/verify-email\?\S+/.exec(message.text)[0])
  assert.equal(link.origin, 'http://localhost:5199', 'the link opens the app the person signed up on')
  assert.equal(link.searchParams.get('c'), first.id)
  const linkToken = link.searchParams.get('t')
  assert.match(message.html, /wordmark-(light|dark)\.png/)

  // The sign-up screen watches; the link shows three numbers.
  const watching = await api('GET', `/api/v1/auth/email-verifications/${first.id}`, { headers: { 'x-verification-token': first.token } })
  assert.equal(watching.body.status, 'pending')
  assert.equal((await api('GET', `/api/v1/auth/email-verifications/${first.id}`, { headers: { 'x-verification-token': 'wrong' } })).status, 404)
  assert.equal((await api('POST', `/api/v1/auth/email-verifications/${first.id}/choices`, { body: { token: 'wrong' } })).status, 410)
  const choices = await api('POST', `/api/v1/auth/email-verifications/${first.id}/choices`, { body: { token: linkToken } })
  assert.equal(choices.status, 200)
  assert.equal(choices.body.choices.length, 3)
  assert.ok(choices.body.choices.includes(first.number))
  assert.equal((await api('POST', `/api/v1/auth/email-verifications/${first.id}/complete`, { body: { token: first.token } })).status, 409)

  // A wrong pick stops this check, and signing in does not get past it.
  const wrong = choices.body.choices.find((value) => value !== first.number)
  const denied = await api('POST', `/api/v1/auth/email-verifications/${first.id}/confirm`, { body: { token: linkToken, number: wrong } })
  assert.equal(denied.body.status, 'denied')
  assert.equal((await api('POST', `/api/v1/auth/email-verifications/${first.id}/confirm`, { body: { token: linkToken, number: first.number } })).status, 410, 'one try')
  assert.equal((await api('POST', `/api/v1/auth/email-verifications/${first.id}/complete`, { body: { token: first.token } })).status, 403)

  const again = await api('POST', '/api/v1/auth/login', { headers, body: { identifier: address, password: PASSWORD } })
  assert.equal(again.status, 202)
  const second = again.body.verification
  assert.notEqual(second.id, first.id)
  assert.equal(email.sent.length, 2, 'a new link was emailed')
  const secondLink = new URL(/https?:\/\/\S+\/auth\/verify-email\?\S+/.exec(email.sent[1].text)[0])

  // Signing in again within a minute keeps the same check and sends nothing.
  const soon = await api('POST', '/api/v1/auth/login', { headers, body: { identifier: address, password: PASSWORD } })
  assert.equal(soon.status, 202)
  assert.equal(soon.body.verification.id, second.id)
  assert.equal(soon.body.verification.number, second.number)
  assert.equal(email.sent.length, 2)
  assert.equal((await api('GET', `/api/v1/auth/email-verifications/${second.id}`, { headers: { 'x-verification-token': second.token } })).status, 404, 'the newer screen took over')
  const current = soon.body.verification
  const tooSoon = await api('POST', `/api/v1/auth/email-verifications/${current.id}/resend`, { body: { token: current.token } })
  assert.equal(tooSoon.status, 429)

  // The right number verifies the email; the screen then signs in.
  const approved = await api('POST', `/api/v1/auth/email-verifications/${current.id}/confirm`, { body: { token: secondLink.searchParams.get('t'), number: current.number } })
  assert.equal(approved.body.status, 'approved')
  assert.equal((await api('GET', `/api/v1/auth/email-verifications/${current.id}`, { headers: { 'x-verification-token': current.token } })).body.status, 'approved')
  const done = await api('POST', `/api/v1/auth/email-verifications/${current.id}/complete`, { body: { token: current.token } })
  assert.equal(done.status, 200, JSON.stringify(done.body))
  assert.ok(done.body.tokens.access_token)
  assert.equal(done.body.user.email_verified, true)
  assert.equal((await api('POST', `/api/v1/auth/email-verifications/${current.id}/complete`, { body: { token: current.token } })).status, 410, 'finishes once')

  await waitFor(() => email.sent.some((each) => /Welcome to SiMBBiZ/.test(each.subject)))
  const welcome = email.sent.find((each) => /Welcome to SiMBBiZ/.test(each.subject))
  assert.match(welcome.subject, /Ama/)

  // From now on, a normal sign-in; no second welcome.
  const login = await api('POST', '/api/v1/auth/login', { headers, body: { identifier: address, password: PASSWORD } })
  assert.equal(login.status, 200)
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(email.sent.filter((each) => /Welcome to SiMBBiZ/.test(each.subject)).length, 1)

  const audit = await pool.query(`SELECT action FROM audit_log WHERE target_id = $1 ORDER BY created_at`, [done.body.user.id])
  const actions = audit.rows.map((row) => row.action)
  assert.ok(actions.includes('auth.email_verification_denied'))
  assert.ok(actions.includes('auth.email_verified'))
})

dbTest('links never point to an untrusted site; without verification sign-up signs in and welcomes', async () => {
  const { api, email } = await startApp()
  const address = uniqueEmail('plain')
  const registered = await api('POST', '/api/v1/auth/register', {
    headers: { origin: 'https://evil.example.org', 'x-time-zone': 'Asia/Tokyo' },
    body: { email: address, password: PASSWORD, display_name: 'Kofi Plain', locale: 'en' },
  })
  assert.equal(registered.status, 201, 'verification is off under test unless asked for')
  assert.ok(registered.body.tokens.access_token)
  await waitFor(() => email.sent.length === 1)
  assert.match(email.sent[0].subject, /Welcome to SiMBBiZ, Kofi/)
  assert.doesNotMatch(email.sent[0].text + email.sent[0].html, /evil\.example\.org/)
  assert.match(email.sent[0].text, /http:\/\/localhost:5173\//)
})

dbTest('SMS reset codes: chosen by phone, sent by text, then a password notice by email and SMS', async () => {
  const { api, email, sms } = await startApp({ env: { SMS_DELIVERY: 'log' } })
  const address = uniqueEmail('sms')
  const phone = uniquePhone()
  const registered = await api('POST', '/api/v1/auth/register', { body: { email: address, phone, password: PASSWORD, display_name: 'Sam Sms', locale: 'en' } })
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  await waitFor(() => email.sent.some((each) => /Welcome/.test(each.subject)))

  const options = await api('GET', '/api/v1/auth/recovery-options')
  assert.deepEqual(options.body.channels, { email: true, sms: true, whatsapp: false })
  assert.equal((await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: address, channel: 'sms' } })).status, 400, 'SMS takes a phone number')

  const forgot = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: phone, channel: 'sms' } })
  assert.equal(forgot.status, 200)
  assert.equal(forgot.body.channel, 'sms')
  await waitFor(() => sms.sent.length === 1)
  assert.equal(sms.sent[0].to, phone)
  assert.ok(sms.sent[0].text.length <= 160)
  const code = /\b(\d{8})\b/.exec(sms.sent[0].text)?.[1]
  assert.ok(code)
  const stored = await pool.query(`SELECT channel FROM one_time_codes WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [registered.body.user.id])
  assert.equal(stored.rows[0].channel, 'sms')

  const verified = await api('POST', '/api/v1/auth/reset-password/verify', { body: { identifier: phone, code } })
  assert.equal(verified.status, 200, JSON.stringify(verified.body))
  const before = email.sent.length
  const reset = await api('POST', '/api/v1/auth/reset-password', { body: { token: verified.body.reset_token, password: 'N3wPassword!x' } })
  assert.equal(reset.status, 200)
  await waitFor(() => sms.sent.length === 2 && email.sent.length === before + 1)
  assert.match(email.sent.at(-1).subject, /password was changed/)
  assert.match(sms.sent[1].text, /password was just changed/)

  // Email codes now come as a styled email with the code in plain digits.
  const byEmail = await api('POST', '/api/v1/auth/forgot-password', { body: { identifier: address, channel: 'email' } })
  assert.equal(byEmail.status, 200)
  await new Promise((resolve) => setTimeout(resolve, 1100))
  // The per-account cooldown (60 s) applies across channels, so no second code yet.
  assert.equal(email.sent.filter((each) => /reset code/.test(each.subject)).length, 0)
})

dbTest('email reset codes use the Clarity layout with the code in plain digits', async () => {
  const { api, email } = await startApp()
  const address = uniqueEmail('mailcode')
  assert.equal((await api('POST', '/api/v1/auth/register', { body: { email: address, password: PASSWORD, display_name: 'Efua Mail', locale: 'en' } })).status, 201)
  const forgot = await api('POST', '/api/v1/auth/forgot-password', { headers: { 'x-time-zone': 'Africa/Douala' }, body: { identifier: address, channel: 'email' } })
  assert.equal(forgot.status, 200)
  await waitFor(() => email.sent.some((each) => /reset code/.test(each.subject)))
  const message = email.sent.find((each) => /reset code/.test(each.subject))
  assert.match(message.text, /\b\d{8}\b/)
  assert.match(message.html, /Reset your password/)
  assert.deepEqual(message.tags, ['password-reset'])
})
