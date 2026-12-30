import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import {
  WhatsAppDeliveryError,
  createWhatsAppClient,
  parseWebhookPayload,
  toWhatsAppNumber,
  verifySignature,
  verifySubscription,
} from '../dist/platform/messaging/whatsapp.js'

/**
 * WhatsApp one-time codes and the delivery-status webhook (DEC-0042).
 * The Graph API is never called: tests pass a fake client.
 */

const TEST_JWT_SECRET = 'messaging-test-jwt-secret'
const PASSWORD = 'Str0ngPassw0rd!'
const WHATSAPP_ENV = {
  WHATSAPP_ACCESS_TOKEN: 'test-access-token-not-real',
  WHATSAPP_PHONE_NUMBER_ID: '1234567890123',
  WHATSAPP_APP_SECRET: 'test-app-secret-0123456789abcdef',
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'verify-token-for-tests-only',
  WHATSAPP_OTP_TEMPLATE: 'simbiz_login_code',
  WHATSAPP_CODE_DELIVERY: 'template',
}
/** Reply mode (DEC-0052): no template; the person messages the business number first. */
const REPLY_ENV = Object.fromEntries(Object.entries(WHATSAPP_ENV).filter(([name]) => name !== 'WHATSAPP_OTP_TEMPLATE' && name !== 'WHATSAPP_CODE_DELIVERY'))
const BUSINESS_NUMBER = '237699111222'
const SETTINGS = {
  accessToken: WHATSAPP_ENV.WHATSAPP_ACCESS_TOKEN,
  phoneNumberId: WHATSAPP_ENV.WHATSAPP_PHONE_NUMBER_ID,
  appSecret: WHATSAPP_ENV.WHATSAPP_APP_SECRET,
  verifyToken: WHATSAPP_ENV.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  codeDelivery: 'template',
  otpTemplate: WHATSAPP_ENV.WHATSAPP_OTP_TEMPLATE,
  templateLanguage: 'en',
  graphVersion: 'v23.0',
}

let pool
let seq = 0
const servers = []

before(() => { pool = createDatabasePool(resolveDatabaseUrl()) })
after(async () => {
  for (const server of servers) server.close()
  await pool.end()
})

async function waitFor(check, timeoutMs = 3000) {
  const started = Date.now()
  while (!(await check())) {
    if (Date.now() - started > timeoutMs) throw new Error('timed out waiting for condition')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

function fakeClient({ fail = false, businessNumber = BUSINESS_NUMBER } = {}) {
  const sent = []
  const texts = []
  return {
    sent,
    texts,
    async sendText({ to, body }) {
      if (fail) throw new WhatsAppDeliveryError('WhatsApp refused the message.', 400, '131047')
      seq += 1
      const providerMessageId = `wamid.TEXT${Date.now()}${seq}`
      texts.push({ to, body, providerMessageId })
      return { providerMessageId }
    },
    async fetchBusinessNumber() {
      return businessNumber
    },
    async sendAuthCode({ to, code }) {
      if (fail) throw new WhatsAppDeliveryError('WhatsApp refused the message.', 400, '131026')
      seq += 1
      const providerMessageId = `wamid.TEST${Date.now()}${seq}`
      sent.push({ to, code, providerMessageId })
      return { providerMessageId }
    },
  }
}

const silentEmail = { available: true, mode: 'log', async send() {} }

async function startApp({ env = WHATSAPP_ENV, client = fakeClient() } = {}) {
  const config = loadConfig({ DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test', ...env })
  const app = createApp({ async checkDatabase() {} }, { pool, config, messaging: { email: silentEmail, whatsappClient: client } })
  const server = app.listen(0)
  await once(server, 'listening')
  servers.push(server)
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  return { baseUrl, client }
}

async function json(baseUrl, method, path, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await response.text()
  let parsed = null
  try { parsed = JSON.parse(text) } catch { /* not JSON */ }
  return { status: response.status, body: parsed, text }
}

function sign(raw, secret = SETTINGS.appSecret) {
  return `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`
}

async function postWebhook(baseUrl, payload, { signature, raw } = {}) {
  const body = raw ?? JSON.stringify(payload)
  const response = await fetch(`${baseUrl}/api/v1/webhooks/whatsapp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': signature ?? sign(body) },
    body,
  })
  const text = await response.text()
  let parsed = null
  try { parsed = JSON.parse(text) } catch { /* not JSON */ }
  return { status: response.status, body: parsed }
}

function statusPayload(id, status, { phoneNumberId = SETTINGS.phoneNumberId, errors, timestamp = Math.floor(Date.now() / 1000) } = {}) {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'WABA_ID',
      changes: [{
        field: 'messages',
        value: {
          messaging_product: 'whatsapp',
          metadata: { display_phone_number: '15550000000', phone_number_id: phoneNumberId },
          statuses: [{ id, status, timestamp: String(timestamp), recipient_id: '237600000000', ...(errors ? { errors } : {}) }],
        },
      }],
    }],
  }
}

async function registerWithPhone(baseUrl) {
  seq += 1
  const email = `msg-${Date.now()}-${seq}@example.test`
  const phone = `+2376${String(Date.now()).slice(-6)}${String(seq).padStart(2, '0')}`
  const response = await json(baseUrl, 'POST', '/api/v1/auth/register', { email, password: PASSWORD, display_name: `Msg ${seq}`, locale: 'en', phone })
  assert.equal(response.status, 201, JSON.stringify(response.body))
  return { email, phone, userId: response.body.user.id }
}

function inboundPayload(from, { id = `wamid.IN${Date.now()}${++seq}`, text = 'Hello SiMBBiZ, please send me a code to reset my password.', phoneNumberId = SETTINGS.phoneNumberId } = {}) {
  return {
    object: 'whatsapp_business_account',
    entry: [{
      id: 'WABA_ID',
      changes: [{
        field: 'messages',
        value: {
          messaging_product: 'whatsapp',
          metadata: { display_phone_number: BUSINESS_NUMBER, phone_number_id: phoneNumberId },
          contacts: [{ profile: { name: 'Someone' }, wa_id: from }],
          messages: [{ from, id, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } }],
        },
      }],
    }],
  }
}

/* ---------- Configuration ---------- */

test('WhatsApp stays off without settings and refuses a partial setup', () => {
  const base = { DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test' }
  assert.equal(loadConfig(base).whatsapp, undefined)
  assert.deepEqual(loadConfig({ ...base, ...WHATSAPP_ENV }).whatsapp, SETTINGS)
  assert.throws(
    () => loadConfig({ ...base, WHATSAPP_ACCESS_TOKEN: 'x' }),
    /partly configured.*WHATSAPP_PHONE_NUMBER_ID.*WHATSAPP_WEBHOOK_VERIFY_TOKEN/,
  )
  // Reply mode (the default) needs no template; template mode does.
  const reply = loadConfig({ ...base, ...REPLY_ENV }).whatsapp
  assert.equal(reply.codeDelivery, 'reply')
  assert.equal(reply.otpTemplate, undefined)
  assert.throws(() => loadConfig({ ...base, ...REPLY_ENV, WHATSAPP_CODE_DELIVERY: 'template' }), /partly configured.*WHATSAPP_OTP_TEMPLATE/)
  assert.throws(() => loadConfig({ ...base, ...REPLY_ENV, WHATSAPP_CODE_DELIVERY: 'sms' }), /WHATSAPP_CODE_DELIVERY/)
  assert.equal(loadConfig({ ...base, ...REPLY_ENV, WHATSAPP_BUSINESS_NUMBER: '+237 699 111 222' }).whatsapp.businessNumber, BUSINESS_NUMBER)
  assert.throws(() => loadConfig({ ...base, ...REPLY_ENV, WHATSAPP_BUSINESS_NUMBER: '12' }), /WHATSAPP_BUSINESS_NUMBER/)
  assert.throws(() => loadConfig({ ...base, ...WHATSAPP_ENV, WHATSAPP_PHONE_NUMBER_ID: '+1 555' }), /WHATSAPP_PHONE_NUMBER_ID/)
  assert.throws(() => loadConfig({ ...base, ...WHATSAPP_ENV, WHATSAPP_OTP_TEMPLATE: 'Bad Name' }), /WHATSAPP_OTP_TEMPLATE/)
  assert.throws(() => loadConfig({ ...base, ...WHATSAPP_ENV, WHATSAPP_WEBHOOK_VERIFY_TOKEN: 'short' }), /VERIFY_TOKEN/)
  assert.throws(() => loadConfig({ ...base, ...WHATSAPP_ENV, WHATSAPP_GRAPH_VERSION: 'latest' }), /GRAPH_VERSION/)
  // Secrets never appear in configuration errors.
  try {
    loadConfig({ ...base, ...WHATSAPP_ENV, WHATSAPP_OTP_TEMPLATE: 'Bad Name' })
  } catch (error) {
    assert.ok(!String(error.message).includes(WHATSAPP_ENV.WHATSAPP_ACCESS_TOKEN))
    assert.ok(!String(error.message).includes(WHATSAPP_ENV.WHATSAPP_APP_SECRET))
  }
})

/* ---------- Graph API client ---------- */

test('the client sends the authentication template with the code in the body and the copy-code button', async () => {
  const calls = []
  const client = createWhatsAppClient(SETTINGS, async (url, init) => {
    calls.push({ url, init })
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.OK1' }] }), { status: 200 })
  })
  const result = await client.sendAuthCode({ to: '+237 6 00 11 22 33', code: '12345678' })
  assert.deepEqual(result, { providerMessageId: 'wamid.OK1' })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'https://graph.facebook.com/v23.0/1234567890123/messages')
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${SETTINGS.accessToken}`)
  assert.equal(calls[0].init.redirect, 'error')
  const body = JSON.parse(calls[0].init.body)
  assert.equal(body.to, '237600112233')
  assert.equal(body.type, 'template')
  assert.equal(body.template.name, 'simbiz_login_code')
  assert.deepEqual(body.template.language, { code: 'en' })
  assert.deepEqual(body.template.components, [
    { type: 'body', parameters: [{ type: 'text', text: '12345678' }] },
    { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: '12345678' }] },
  ])
})

test('client errors carry no code, token or number', async () => {
  const refusing = createWhatsAppClient(SETTINGS, async () =>
    new Response(JSON.stringify({ error: { code: 131026, message: 'Receiver is incapable' } }), { status: 400 }))
  await assert.rejects(refusing.sendAuthCode({ to: '+237600112233', code: '87654321' }), (error) => {
    assert.ok(error instanceof WhatsAppDeliveryError)
    assert.equal(error.status, 400)
    assert.equal(error.providerCode, '131026')
    for (const secret of ['87654321', SETTINGS.accessToken, '237600112233']) assert.ok(!error.message.includes(secret))
    return true
  })

  const unreachable = createWhatsAppClient(SETTINGS, async () => { throw new TypeError('fetch failed') })
  await assert.rejects(unreachable.sendAuthCode({ to: '+237600112233', code: '87654321' }), (error) => error instanceof WhatsAppDeliveryError && error.status === 0)

  let called = false
  const guarded = createWhatsAppClient(SETTINGS, async () => { called = true; return new Response('{}') })
  await assert.rejects(guarded.sendAuthCode({ to: 'not a phone', code: '87654321' }), WhatsAppDeliveryError)
  assert.equal(called, false)

  const noId = createWhatsAppClient(SETTINGS, async () => new Response(JSON.stringify({ messages: [] }), { status: 200 }))
  await assert.rejects(noId.sendAuthCode({ to: '+237600112233', code: '87654321' }), WhatsAppDeliveryError)
})

test('phone numbers are reduced to WhatsApp form', () => {
  assert.equal(toWhatsAppNumber('+237 600-11-22-33'), '237600112233')
  assert.equal(toWhatsAppNumber('(+1) 555 0100 222'), null)
  assert.equal(toWhatsAppNumber('+0123456789'), null)
  assert.equal(toWhatsAppNumber('+12'), null)
})

/* ---------- Webhook helpers ---------- */

test('handshake and signature checks', () => {
  const query = { 'hub.mode': 'subscribe', 'hub.verify_token': SETTINGS.verifyToken, 'hub.challenge': '1158201444' }
  assert.equal(verifySubscription(query, SETTINGS.verifyToken), '1158201444')
  assert.equal(verifySubscription({ ...query, 'hub.verify_token': 'wrong-token-of-any-length' }, SETTINGS.verifyToken), null)
  assert.equal(verifySubscription({ ...query, 'hub.mode': 'unsubscribe' }, SETTINGS.verifyToken), null)
  assert.equal(verifySubscription({ ...query, 'hub.challenge': '<script>alert(1)</script>' }, SETTINGS.verifyToken), null)
  assert.equal(verifySubscription({ ...query, 'hub.verify_token': [SETTINGS.verifyToken] }, SETTINGS.verifyToken), null)

  const raw = Buffer.from('{"object":"whatsapp_business_account"}')
  assert.equal(verifySignature(raw, sign(raw), SETTINGS.appSecret), true)
  assert.equal(verifySignature(raw, sign(raw).toUpperCase().replace('SHA256=', 'sha256='), SETTINGS.appSecret), true)
  assert.equal(verifySignature(raw, sign(raw, 'another-secret-value'), SETTINGS.appSecret), false)
  assert.equal(verifySignature(Buffer.from(`${raw} `), sign(raw), SETTINGS.appSecret), false)
  assert.equal(verifySignature(raw, undefined, SETTINGS.appSecret), false)
  assert.equal(verifySignature(raw, 'sha1=abc', SETTINGS.appSecret), false)
})

test('payload parsing keeps only our statuses and drops message content', () => {
  const payload = statusPayload('wamid.A', 'delivered')
  payload.entry[0].changes[0].value.messages = [{ from: '237600000000', type: 'text', text: { body: 'private words' } }]
  payload.entry.push(statusPayload('wamid.OTHER', 'read', { phoneNumberId: '999999999' }).entry[0])
  const { statuses, inboundMessages } = parseWebhookPayload(payload, SETTINGS.phoneNumberId)
  assert.equal(inboundMessages, 1)
  assert.equal(statuses.length, 1)
  assert.equal(statuses[0].providerMessageId, 'wamid.A')
  assert.equal(statuses[0].status, 'delivered')
  assert.ok(!JSON.stringify(statuses).includes('private words'))
  assert.deepEqual(parseWebhookPayload({ object: 'page' }, SETTINGS.phoneNumberId).statuses, [])
  assert.deepEqual(parseWebhookPayload(null, SETTINGS.phoneNumberId).statuses, [])
  assert.equal(parseWebhookPayload(statusPayload('wamid.B', 'deleted'), SETTINGS.phoneNumberId).statuses.length, 0)
})

/* ---------- End to end ---------- */

test('without WhatsApp settings the channel is off and no webhook exists', async () => {
  const { baseUrl } = await startApp({ env: {} })
  const options = await json(baseUrl, 'GET', '/api/v1/auth/recovery-options')
  assert.equal(options.status, 200)
  assert.equal(options.body.channels.whatsapp, false)
  const hook = await json(baseUrl, 'GET', '/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1')
  assert.equal(hook.status, 404)
  const forgot = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: '+237 600 000 001', channel: 'whatsapp' })
  assert.equal(forgot.status, 503)
})

test('the webhook answers Meta\'s handshake only with the right token', async () => {
  const { baseUrl } = await startApp()
  const ok = await fetch(`${baseUrl}/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${SETTINGS.verifyToken}&hub.challenge=987654321`)
  assert.equal(ok.status, 200)
  assert.match(ok.headers.get('content-type') ?? '', /^text\/plain/)
  assert.equal(await ok.text(), '987654321')
  const wrong = await fetch(`${baseUrl}/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=nope-nope-nope-nope&hub.challenge=1`)
  assert.equal(wrong.status, 403)
})

test('a reset code goes out on WhatsApp, is tracked, and delivery callbacks move it forward only', async () => {
  const { baseUrl, client } = await startApp()
  const { phone, userId } = await registerWithPhone(baseUrl)

  const options = await json(baseUrl, 'GET', '/api/v1/auth/recovery-options')
  assert.equal(options.body.channels.whatsapp, true)

  const forgot = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: phone, channel: 'whatsapp' })
  assert.equal(forgot.status, 200)
  assert.equal(forgot.body.channel, 'whatsapp')
  await waitFor(() => client.sent.length === 1)
  const { code, providerMessageId, to } = client.sent[0]
  assert.equal(to, phone)
  assert.match(code, /^\d{8}$/)

  const row = async () => (await pool.query('SELECT * FROM outbound_messages WHERE provider_message_id = $1', [providerMessageId])).rows[0]
  await waitFor(async () => (await row()) !== undefined)
  const stored = await row()
  assert.equal(stored.user_id, userId)
  assert.equal(stored.purpose, 'password_reset')
  assert.equal(stored.status, 'accepted')
  // Nothing personal is stored with the message.
  assert.ok(!JSON.stringify(stored).includes(code))
  assert.ok(!JSON.stringify(stored).includes(phone.replace('+', '')))

  // The code works.
  const verify = await json(baseUrl, 'POST', '/api/v1/auth/reset-password/verify', { identifier: phone, code })
  assert.equal(verify.status, 200, JSON.stringify(verify.body))

  // delivered → stored; replaying it or an older "sent" changes nothing.
  const delivered = await postWebhook(baseUrl, statusPayload(providerMessageId, 'delivered'))
  assert.equal(delivered.status, 200)
  assert.equal(delivered.body.changed, 1)
  assert.equal((await row()).status, 'delivered')
  assert.equal((await postWebhook(baseUrl, statusPayload(providerMessageId, 'delivered'))).body.changed, 0)
  assert.equal((await postWebhook(baseUrl, statusPayload(providerMessageId, 'sent'))).body.changed, 0)
  assert.equal((await row()).status, 'delivered')
  assert.equal((await postWebhook(baseUrl, statusPayload(providerMessageId, 'read'))).body.changed, 1)
  assert.equal((await row()).status, 'read')

  // Unknown message ids are accepted and ignored.
  const unknown = await postWebhook(baseUrl, statusPayload('wamid.UNKNOWN', 'delivered'))
  assert.equal(unknown.status, 200)
  assert.equal(unknown.body.changed, 0)
})

test('a failed delivery is recorded and audited without personal data', async () => {
  const { baseUrl, client } = await startApp()
  const { phone, userId } = await registerWithPhone(baseUrl)
  await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: phone, channel: 'whatsapp' })
  await waitFor(() => client.sent.length === 1)
  const { providerMessageId } = client.sent[0]
  await waitFor(async () => (await pool.query('SELECT 1 FROM outbound_messages WHERE provider_message_id = $1', [providerMessageId])).rowCount === 1)

  const failed = await postWebhook(baseUrl, statusPayload(providerMessageId, 'failed', { errors: [{ code: 131026, title: 'Message undeliverable' }] }))
  assert.equal(failed.body.changed, 1)
  const stored = (await pool.query('SELECT status, error_code FROM outbound_messages WHERE provider_message_id = $1', [providerMessageId])).rows[0]
  assert.deepEqual(stored, { status: 'failed', error_code: '131026' })
  // Failed is final.
  assert.equal((await postWebhook(baseUrl, statusPayload(providerMessageId, 'read'))).body.changed, 0)

  const audit = await pool.query(
    `SELECT metadata FROM audit_log WHERE action = 'messaging.whatsapp_delivery_failed' AND target_id = $1`,
    [userId],
  )
  assert.equal(audit.rowCount, 1)
  assert.deepEqual(audit.rows[0].metadata, { purpose: 'password_reset', error_code: '131026' })
})

test('callbacks without a valid signature or with a bad body change nothing', async () => {
  const { baseUrl, client } = await startApp()
  const { phone } = await registerWithPhone(baseUrl)
  await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: phone, channel: 'whatsapp' })
  await waitFor(() => client.sent.length === 1)
  const { providerMessageId } = client.sent[0]
  await waitFor(async () => (await pool.query('SELECT 1 FROM outbound_messages WHERE provider_message_id = $1', [providerMessageId])).rowCount === 1)

  const payload = statusPayload(providerMessageId, 'read')
  const raw = JSON.stringify(payload)
  assert.equal((await postWebhook(baseUrl, payload, { signature: sign(raw, 'attacker-guess-secret') })).status, 401)
  assert.equal((await postWebhook(baseUrl, payload, { signature: 'sha256=' })).status, 401)
  // Signed bytes must be the bytes received: re-serialised JSON fails.
  assert.equal((await postWebhook(baseUrl, payload, { raw: JSON.stringify(payload, null, 2), signature: sign(raw) })).status, 401)
  assert.equal((await postWebhook(baseUrl, null, { raw: '{not json' })).status, 400)
  // Another business number's callbacks are ignored even when signed.
  assert.equal((await postWebhook(baseUrl, statusPayload(providerMessageId, 'read', { phoneNumberId: '5550001' }))).body.changed, 0)

  const status = (await pool.query('SELECT status FROM outbound_messages WHERE provider_message_id = $1', [providerMessageId])).rows[0].status
  assert.equal(status, 'accepted')
})

test('a WhatsApp reset takes the confirmed number in any spacing and never an email', async () => {
  const { baseUrl, client } = await startApp()
  const { phone, email } = await registerWithPhone(baseUrl)
  // "+2376AAAAAABB" typed as "+237 6AA AAA ABB".
  const spaced = `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7, 10)} ${phone.slice(10)}`

  const byEmail = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: email, channel: 'whatsapp' })
  assert.equal(byEmail.status, 400)
  assert.equal(byEmail.body.error.code, 'VALIDATION_ERROR')
  assert.equal((await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { channel: 'whatsapp' })).status, 400)
  assert.equal((await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: 'not a number', channel: 'whatsapp' })).status, 400)

  const forgot = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: spaced, channel: 'whatsapp' })
  const unknown = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: '+237 699 999 990', channel: 'whatsapp' })
  assert.equal(forgot.status, 200)
  assert.deepEqual(unknown.body, forgot.body, 'the reply must not reveal whether the number is on an account')
  await waitFor(() => client.sent.length === 1)
  // The code goes to the stored number, which is the number the person confirmed.
  assert.equal(client.sent[0].to, phone)

  // The code verifies with the number written another way.
  const verify = await json(baseUrl, 'POST', '/api/v1/auth/reset-password/verify', { identifier: phone.slice(1).replace(/^(\d{3})(\d{3})/, '$1-$2-'), code: client.sent[0].code })
  assert.equal(verify.status, 200, JSON.stringify(verify.body))
})

test('a WhatsApp reset is not sent when two accounts share the same digits', async () => {
  const { baseUrl, client } = await startApp()
  const first = await registerWithPhone(baseUrl)
  const second = await registerWithPhone(baseUrl)
  // Stored formats differ, digits match: the number does not single out one account.
  await pool.query('UPDATE users SET phone = $1 WHERE id = $2', [first.phone.replace('+237', '+237 '), second.userId])
  const forgot = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: first.phone, channel: 'whatsapp' })
  assert.equal(forgot.status, 200)
  await new Promise((resolve) => setTimeout(resolve, 300))
  assert.equal(client.sent.length, 0)
  assert.equal((await pool.query(
    `SELECT 1 FROM one_time_codes WHERE user_id = ANY($1::uuid[]) AND purpose = 'password_reset'`, [[first.userId, second.userId]],
  )).rowCount, 0)
})

test('when WhatsApp refuses the message the code is withdrawn', async () => {
  const { baseUrl } = await startApp({ client: fakeClient({ fail: true }) })
  const { phone, userId } = await registerWithPhone(baseUrl)
  const forgot = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: phone, channel: 'whatsapp' })
  // Same answer as success: the form never reveals what happened.
  assert.equal(forgot.status, 200)
  await waitFor(async () => (await pool.query(
    `SELECT 1 FROM one_time_codes WHERE user_id = $1 AND purpose = 'password_reset'`, [userId],
  )).rowCount === 1)
  await waitFor(async () => (await pool.query(
    `SELECT 1 FROM one_time_codes WHERE user_id = $1 AND purpose = 'password_reset' AND consumed_at IS NULL AND superseded_at IS NULL`, [userId],
  )).rowCount === 0)
  assert.equal((await pool.query('SELECT 1 FROM outbound_messages WHERE user_id = $1', [userId])).rowCount, 0)
})

/* ---------- Codes by reply (DEC-0052) ---------- */

function spacedPhone(phone) {
  return `${phone.slice(0, 4)} ${phone.slice(4, 7)} ${phone.slice(7, 10)} ${phone.slice(10)}`
}

async function watch(baseUrl, requestId, token) {
  const response = await fetch(`${baseUrl}/api/v1/auth/whatsapp-requests/${requestId}`, { headers: { 'x-request-token': token } })
  return { status: response.status, body: await response.json().catch(() => null) }
}

test('reply mode: the person messages us first, then the code arrives as a text reply', async () => {
  const { baseUrl, client } = await startApp({ env: REPLY_ENV })
  const { phone, userId } = await registerWithPhone(baseUrl)
  const digits = phone.replace('+', '')

  const options = await json(baseUrl, 'GET', '/api/v1/auth/recovery-options')
  assert.equal(options.body.whatsapp_delivery, 'reply')

  const started = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: spacedPhone(phone), channel: 'whatsapp' })
  assert.equal(started.status, 202, JSON.stringify(started.body))
  assert.equal(started.body.delivery, 'reply')
  assert.equal(started.body.business_number, `+${BUSINESS_NUMBER}`)
  assert.equal(started.body.whatsapp_url, `https://wa.me/${BUSINESS_NUMBER}?text=${encodeURIComponent(started.body.prefilled_text)}`)
  assert.equal(client.sent.length + client.texts.length, 0, 'nothing is sent before the person writes to us')

  // Same shape for a number no account uses.
  const unknown = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: '+237 699 999 991', channel: 'whatsapp' })
  assert.equal(unknown.status, 202)
  assert.deepEqual(Object.keys(unknown.body).sort(), Object.keys(started.body).sort())

  const { request_id: requestId, request_token: token } = started.body
  assert.equal((await watch(baseUrl, requestId, token)).body.status, 'waiting')
  assert.equal((await watch(baseUrl, requestId, 'x'.repeat(43))).status, 404, 'the token is required')

  const payload = inboundPayload(digits)
  const hook = await postWebhook(baseUrl, payload)
  assert.equal(hook.status, 200)
  await waitFor(() => client.texts.length === 1)
  assert.equal(client.texts[0].to, phone, 'the code goes to the number stored on the account')
  const code = client.texts[0].body.match(/\b(\d{8})\b/)?.[1]
  assert.match(code ?? '', /^\d{8}$/)
  await waitFor(async () => (await watch(baseUrl, requestId, token)).body.status === 'answered')

  // Meta repeats callbacks: the same message does not send a second code.
  await postWebhook(baseUrl, payload)
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.equal(client.texts.length, 1)

  // The reply is tracked like any code message, without personal data.
  const row = (await pool.query('SELECT purpose, status FROM outbound_messages WHERE provider_message_id = $1', [client.texts[0].providerMessageId])).rows[0]
  assert.deepEqual(row, { purpose: 'password_reset', status: 'accepted' })
  const stored = (await pool.query('SELECT * FROM whatsapp_code_requests WHERE id = $1', [requestId])).rows[0]
  assert.equal(stored.outcome, 'code_sent')
  assert.ok(!JSON.stringify(stored).includes(digits), 'the number is stored only as a digest')

  const verify = await json(baseUrl, 'POST', '/api/v1/auth/reset-password/verify', { identifier: phone, code })
  assert.equal(verify.status, 200, JSON.stringify(verify.body))
  const audit = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'auth.password_reset_requested' AND target_id = $1`, [userId])
  assert.deepEqual(audit.rows.at(-1).metadata, { channel: 'whatsapp', delivery: 'reply', outcome: 'sent' })
})

test('reply mode: another number cannot answer a request, and strangers get one help message', async () => {
  const { baseUrl, client } = await startApp({ env: REPLY_ENV })
  const { phone } = await registerWithPhone(baseUrl)
  const started = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: phone, channel: 'whatsapp' })
  const { request_id: requestId, request_token: token } = started.body

  const stranger = `2376${String(Date.now()).slice(-8)}`
  await postWebhook(baseUrl, inboundPayload(stranger))
  await waitFor(() => client.texts.length === 1)
  assert.equal(client.texts[0].to, stranger)
  assert.doesNotMatch(client.texts[0].body, /\d{8}/, 'no code for a number without a request')
  assert.equal((await watch(baseUrl, requestId, token)).body.status, 'waiting', 'the request still waits for its own number')

  // A second message soon after gets no second help text.
  await postWebhook(baseUrl, inboundPayload(stranger))
  await new Promise((resolve) => setTimeout(resolve, 200))
  assert.equal(client.texts.length, 1)
})

test('reply mode: a number with no account is told so on WhatsApp only', async () => {
  const { baseUrl, client } = await startApp({ env: REPLY_ENV })
  const digits = `2376${String(Date.now()).slice(-6)}77`
  const started = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: `+${digits}`, channel: 'whatsapp' })
  assert.equal(started.status, 202)
  await postWebhook(baseUrl, inboundPayload(digits))
  await waitFor(() => client.texts.length === 1)
  assert.match(client.texts[0].body, /could not find an active SiMBBiZ account/)
  await waitFor(async () => (await watch(baseUrl, started.body.request_id, started.body.request_token)).body.status === 'answered')
})

test('reply mode: an expired or replaced request is not answered', async () => {
  const { baseUrl, client } = await startApp({ env: REPLY_ENV })
  const { phone } = await registerWithPhone(baseUrl)
  const first = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: phone, channel: 'whatsapp' })
  const second = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: phone, channel: 'whatsapp' })
  assert.equal((await watch(baseUrl, first.body.request_id, first.body.request_token)).body.status, 'replaced')

  await pool.query(`UPDATE whatsapp_code_requests SET expires_at = now() - interval '1 second' WHERE id = $1`, [second.body.request_id])
  assert.equal((await watch(baseUrl, second.body.request_id, second.body.request_token)).body.status, 'expired')
  await postWebhook(baseUrl, inboundPayload(phone.replace('+', '')))
  await waitFor(() => client.texts.length === 1)
  assert.doesNotMatch(client.texts[0].body, /\d{8}/, 'an expired request sends the help text, not a code')
})

test('reply mode: without a known business number WhatsApp is not offered', async () => {
  const { baseUrl } = await startApp({ env: REPLY_ENV, client: fakeClient({ businessNumber: null }) })
  const started = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: '+237 699 000 555', channel: 'whatsapp' })
  assert.equal(started.status, 503)
  assert.equal(started.body.error.code, 'CHANNEL_UNAVAILABLE')
})

test('the client sends plain text replies and reads the business number', async () => {
  const calls = []
  const client = createWhatsAppClient({ ...SETTINGS, codeDelivery: 'reply' }, async (url, init) => {
    calls.push({ url, init })
    if (String(url).includes('fields=display_phone_number')) return new Response(JSON.stringify({ display_phone_number: '+237 699-111-222', id: '1' }), { status: 200 })
    return new Response(JSON.stringify({ messages: [{ id: 'wamid.T1' }] }), { status: 200 })
  })
  assert.deepEqual(await client.sendText({ to: '+237 6 00 11 22 33', body: 'Hi' }), { providerMessageId: 'wamid.T1' })
  const sent = JSON.parse(calls[0].init.body)
  assert.deepEqual(sent, { messaging_product: 'whatsapp', recipient_type: 'individual', to: '237600112233', type: 'text', text: { preview_url: false, body: 'Hi' } })
  assert.equal(await client.fetchBusinessNumber(), BUSINESS_NUMBER)
  assert.equal(calls[1].url, 'https://graph.facebook.com/v23.0/1234567890123?fields=display_phone_number')
})
