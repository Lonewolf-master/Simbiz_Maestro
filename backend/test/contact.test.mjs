import assert from 'node:assert/strict'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test, { after, before } from 'node:test'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FALLBACK_DATABASE_URL = 'postgresql://simbiz_dev:local-development-only@127.0.0.1:5433/simbiz_maestro_dev'
const TEST_JWT_SECRET = 'contact-test-jwt-secret'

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
let categoryId

function uniqueEmail() {
  seq += 1
  return `t8c-user-${Date.now()}-${seq}@example.test`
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

async function registerAndLogin(overrides = {}) {
  const email = uniqueEmail()
  const registered = await api('POST', '/api/v1/auth/register', {
    body: {
      email,
      password: 'Str0ngPassw0rd!',
      display_name: `T8C User ${seq}`,
      locale: 'en',
      ...overrides,
    },
  })
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  return { user: registered.body.user, tokens: registered.body.tokens }
}

async function setVendorStatus(vendorId, status) {
  await pool.query('UPDATE vendors SET status = $2 WHERE id = $1', [vendorId, status])
}

/** Active vendor + active store (no whatsapp yet) + published product. */
async function seedStore({ withWhatsapp = true } = {}) {
  const { user: vendorUser, tokens: vendorTokens } = await registerAndLogin()
  const created = await api('POST', '/api/v1/vendor/onboarding', {
    token: vendorTokens.access_token,
    body: {
      business_name: `T8C Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      consents: { terms_accepted: true },
      ...(withWhatsapp ? { contact: { whatsapp_e164: '+237600000099' } } : {}),
    },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  await setVendorStatus(created.body.vendor.id, 'active')
  const storeId = created.body.main_store.id
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])
  if (!withWhatsapp) {
    await pool.query(`UPDATE stores SET whatsapp_e164 = NULL WHERE id = $1`, [storeId])
  }
  const product = await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, price_minor_units, currency, status, published_at)
     VALUES ($1, $2, $3, $4, 7000, 'XAF', 'published', now())
     RETURNING id`,
    [storeId, categoryId, `T8C Product ${seq}`, `t8c-product-${Date.now()}-${seq}`],
  )
  return {
    vendorUser,
    vendorTokens,
    vendorId: created.body.vendor.id,
    storeId,
    storeSlug: created.body.main_store.slug,
    productId: product.rows[0].id,
  }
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

  const cat = await pool.query(
    `SELECT id FROM categories
     WHERE is_active AND is_physical_goods AND NOT allows_services
     ORDER BY slug LIMIT 1`,
  )
  assert.ok(cat.rows[0] !== undefined, 'seeded physical category missing — run migrations')
  categoryId = cat.rows[0].id
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't8c-user-%@example.test' AND deleted_at IS NULL`,
    )
    await pool.end()
  }
})

function dbTest(name, fn) {
  test(name, async (t) => {
    if (baseUrl === undefined) {
      t.skip('development database is not reachable')
      return
    }
    await fn(t)
  })
}

dbTest('vendor contact config: validation, ownership, E.164', async () => {
  const seed = await seedStore()
  // A second vendor (has store.manage) acts as the foreign owner.
  const other = await seedStore()
  const stranger = { access_token: other.vendorTokens.access_token }

  // Auth required + ownership (foreign store -> 404).
  assert.equal((await api('PUT', '/api/v1/vendor/contact', { body: { store_id: seed.storeId, phone: '+237699' } })).status, 401)
  const foreign = await api('PUT', '/api/v1/vendor/contact', {
    token: stranger.access_token,
    body: { store_id: seed.storeId, phone: '+237699' },
  })
  assert.equal(foreign.status, 404)

  // Invalid E.164 rejected.
  const bad = await api('PUT', '/api/v1/vendor/contact', {
    token: seed.vendorTokens.access_token,
    body: { store_id: seed.storeId, whatsapp_e164: 'not-e164' },
  })
  assert.equal(bad.status, 400)

  // Valid update persists.
  const ok = await api('PUT', '/api/v1/vendor/contact', {
    token: seed.vendorTokens.access_token,
    body: {
      store_id: seed.storeId,
      whatsapp_e164: '+237677777777',
      website: 'https://example.test/shop',
      email: 'shop@example.test',
    },
  })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal(ok.body.contact.whatsapp_e164, '+237677777777')
  assert.equal(ok.body.contact.website, 'https://example.test/shop')

  const row = await pool.query('SELECT whatsapp_e164 FROM stores WHERE id = $1', [seed.storeId])
  assert.equal(row.rows[0].whatsapp_e164, '+237677777777')
})

dbTest('contact click: records click only, wa.me link, dedupe, visibility', async () => {
  const seed = await seedStore()
  const { user: clickUser, tokens: user } = await registerAndLogin()

  // Anonymous requires session id.
  const noSession = await api('POST', '/api/v1/contact/click', {
    body: { target_type: 'store', target_id: seed.storeId },
  })
  assert.equal(noSession.status, 400)
  assert.equal(noSession.body.error.code, 'ANONYMOUS_SESSION_REQUIRED')

  // Anonymous with session id works and returns wa.me link.
  const anon = await api('POST', '/api/v1/contact/click', {
    body: {
      target_type: 'store',
      target_id: seed.storeId,
      anonymous_session_id: `sess-${Date.now()}`,
      client_event_id: `evt-${Date.now()}-a`,
    },
  })
  assert.equal(anon.status, 201, JSON.stringify(anon.body))
  assert.equal(anon.body.deduplicated, false)
  assert.ok(anon.body.contact_url.startsWith('https://wa.me/237600000099?text='))
  assert.ok(anon.body.click_id !== null)

  // Dedupe: same client_event_id -> deduplicated, no second row.
  const fixed = `evt-fixed-${Date.now()}`
  await api('POST', '/api/v1/contact/click', {
    body: { target_type: 'store', target_id: seed.storeId, anonymous_session_id: 's1', client_event_id: fixed },
  })
  const dedup2 = await api('POST', '/api/v1/contact/click', {
    body: { target_type: 'store', target_id: seed.storeId, anonymous_session_id: 's2', client_event_id: fixed },
  })
  assert.equal(dedup2.status, 200)
  assert.equal(dedup2.body.deduplicated, true)
  assert.ok(dedup2.body.contact_url.startsWith('https://wa.me/'))

  // Authenticated click records user_id.
  const authClick = await api('POST', '/api/v1/contact/click', {
    token: user.access_token,
    body: { target_type: 'product', target_id: seed.productId },
  })
  assert.equal(authClick.status, 201, JSON.stringify(authClick.body))
  assert.ok(authClick.body.contact_url.includes('wa.me/237600000099'))

  // Click resolves product -> owning store.
  const clickRow = await pool.query(
    `SELECT store_id, user_id, target_type, target_id FROM contact_clicks
     WHERE target_type = 'product' AND target_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [seed.productId],
  )
  assert.equal(clickRow.rows[0].store_id, seed.storeId)
  assert.equal(clickRow.rows[0].user_id, clickUser.id)

  // HARD RULE: a click never creates an inquiry.
  const inquiries = await pool.query(
    `SELECT count(*)::int AS c FROM inquiries WHERE store_id = $1`,
    [seed.storeId],
  )
  assert.equal(inquiries.rows[0].c, 0)

  // Non-public target -> 404; store without whatsapp -> 409.
  const missing = await api('POST', '/api/v1/contact/click', {
    body: { target_type: 'store', target_id: '00000000-0000-0000-0000-000000000000', anonymous_session_id: 'sx' },
  })
  assert.equal(missing.status, 404)

  const noWa = await seedStore({ withWhatsapp: false })
  const noWaClick = await api('POST', '/api/v1/contact/click', {
    body: { target_type: 'store', target_id: noWa.storeId, anonymous_session_id: 'sy' },
  })
  assert.equal(noWaClick.status, 409)
  assert.equal(noWaClick.body.error.code, 'CONTACT_NOT_CONFIGURED')
})

dbTest('inquiries: CRUD, transitions, ownership, analytics', async () => {
  const seed = await seedStore()
  const other = await seedStore()
  const stranger = { access_token: other.vendorTokens.access_token }
  const { user: customerUser, tokens: customer } = await registerAndLogin()

  // Create a click to link as source.
  const click = await api('POST', '/api/v1/contact/click', {
    token: customer.access_token,
    body: { target_type: 'product', target_id: seed.productId },
  })
  assert.equal(click.status, 201)
  const clickId = click.body.click_id

  // Auth required.
  assert.equal((await api('GET', '/api/v1/vendor/inquiries')).status, 401)
  assert.equal((await api('POST', '/api/v1/vendor/inquiries', { body: {} })).status, 401)

  // Ownership: stranger cannot see or create for this store.
  const foreignList = await api('GET', `/api/v1/vendor/inquiries?store_id=${seed.storeId}`, { token: stranger.access_token })
  assert.equal(foreignList.status, 404)
  const foreignCreate = await api('POST', '/api/v1/vendor/inquiries', {
    token: stranger.access_token,
    body: { store_id: seed.storeId },
  })
  assert.equal(foreignCreate.status, 404)

  // Create inquiry linked to the click (still manual — click did not create it).
  const created = await api('POST', '/api/v1/vendor/inquiries', {
    token: seed.vendorTokens.access_token,
    body: {
      store_id: seed.storeId,
      product_id: seed.productId,
      customer_user_id: customerUser.id,
      source_contact_click_id: clickId,
      notes: 'Asked about delivery',
    },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  assert.equal(created.body.status, 'new')
  assert.equal(created.body.source_contact_click_id, clickId)
  const inquiryId = created.body.id

  // Status machine: new -> confirmed_sale is illegal.
  const illegal = await api('PATCH', `/api/v1/vendor/inquiries/${inquiryId}`, {
    token: seed.vendorTokens.access_token,
    body: { status: 'confirmed_sale' },
  })
  assert.equal(illegal.status, 409)
  assert.equal(illegal.body.error.code, 'INVALID_STATUS_TRANSITION')

  // new -> in_discussion -> confirmed_sale.
  const step1 = await api('PATCH', `/api/v1/vendor/inquiries/${inquiryId}`, {
    token: seed.vendorTokens.access_token,
    body: { status: 'in_discussion' },
  })
  assert.equal(step1.status, 200)
  assert.equal(step1.body.status, 'in_discussion')

  const step2 = await api('PATCH', `/api/v1/vendor/inquiries/${inquiryId}`, {
    token: seed.vendorTokens.access_token,
    body: { status: 'confirmed_sale' },
  })
  assert.equal(step2.status, 200)
  assert.equal(step2.body.status, 'confirmed_sale')

  // Terminal: confirmed_sale cannot transition further.
  const terminal = await api('PATCH', `/api/v1/vendor/inquiries/${inquiryId}`, {
    token: seed.vendorTokens.access_token,
    body: { status: 'not_sold' },
  })
  assert.equal(terminal.status, 409)

  // Foreign vendor cannot patch.
  assert.equal((await api('PATCH', `/api/v1/vendor/inquiries/${inquiryId}`, {
    token: stranger.access_token,
    body: { status: 'unknown' },
  })).status, 404)

  // List + filter.
  const list = await api('GET', `/api/v1/vendor/inquiries?store_id=${seed.storeId}&status=confirmed_sale`, {
    token: seed.vendorTokens.access_token,
  })
  assert.equal(list.status, 200)
  assert.equal(list.body.items.length, 1)
  assert.equal(list.body.items[0].id, inquiryId)

  // Analytics aggregates: clicks + inquiries by status.
  const analytics = await api('GET', `/api/v1/vendor/analytics/contact?store_id=${seed.storeId}`, {
    token: seed.vendorTokens.access_token,
  })
  assert.equal(analytics.status, 200, JSON.stringify(analytics.body))
  const row = analytics.body.items.find((i) => i.store_id === seed.storeId)
  assert.ok(row !== undefined)
  assert.ok(row.clicks_total >= 1)
  assert.equal(row.inquiries_total, 1)
  assert.equal(row.inquiries_by_status.confirmed_sale, 1)

  // Stranger analytics never includes the other vendor's store.
  const strangerAnalytics = await api('GET', `/api/v1/vendor/analytics/contact`, { token: stranger.access_token })
  assert.equal(strangerAnalytics.status, 200)
  assert.equal(strangerAnalytics.body.items.some((i) => i.store_id === seed.storeId), false)

  // Audit rows exist for inquiry lifecycle.
  const audit = await pool.query(
    `SELECT action FROM audit_log
     WHERE target_type = 'inquiry' AND target_id = $1 ORDER BY created_at`,
    [inquiryId],
  )
  assert.ok(audit.rows.some((r) => r.action === 'inquiry.created'))
  assert.ok(audit.rows.some((r) => r.action === 'inquiry.updated'))
})
