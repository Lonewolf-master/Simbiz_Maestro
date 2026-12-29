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
}
const SETTINGS = {
  accessToken: WHATSAPP_ENV.WHATSAPP_ACCESS_TOKEN,
  phoneNumberId: WHATSAPP_ENV.WHATSAPP_PHONE_NUMBER_ID,
  appSecret: WHATSAPP_ENV.WHATSAPP_APP_SECRET,
  verifyToken: WHATSAPP_ENV.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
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

function fakeClient({ fail = false } = {}) {
  const sent = []
  return {
    sent,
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

/* ---------- Configuration ---------- */

test('WhatsApp stays off without settings and refuses a partial setup', () => {
  const base = { DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test' }
  assert.equal(loadConfig(base).whatsapp, undefined)
  assert.deepEqual(loadConfig({ ...base, ...WHATSAPP_ENV }).whatsapp, SETTINGS)
  assert.throws(
    () => loadConfig({ ...base, WHATSAPP_ACCESS_TOKEN: 'x' }),
    /partly configured.*WHATSAPP_PHONE_NUMBER_ID.*WHATSAPP_OTP_TEMPLATE/,
  )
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
  const forgot = await json(baseUrl, 'POST', '/api/v1/auth/forgot-password', { identifier: 'someone@example.test', channel: 'whatsapp' })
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
