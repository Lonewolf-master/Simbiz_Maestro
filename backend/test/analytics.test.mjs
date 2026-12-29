import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { adminTokenFor } from './support/admin-session.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { runRetentionJob } from '../dist/platform/jobs/retention.js'

const TEST_JWT_SECRET = 'analytics-test-jwt-secret'

let pool
let server
let baseUrl
let seq = 0
let categoryId

function uniqueEmail() {
  seq += 1
  return `t9-user-${Date.now()}-${seq}@example.test`
}

async function api(method, urlPath, { token, body, headers } = {}) {
  const requestHeaders = { 'content-type': 'application/json', ...(headers ?? {}) }
  if (token !== undefined) requestHeaders.authorization = `Bearer ${token}`
  const response = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers: requestHeaders,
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
      display_name: `T9 User ${seq}`,
      locale: 'en',
      ...overrides,
    },
  })
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  return { user: registered.body.user, tokens: registered.body.tokens }
}

async function onboardVendor(token, overrides = {}) {
  const created = await api('POST', '/api/v1/vendor/onboarding', {
    token,
    body: {
      business_name: `T9 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      business_description: 'Analytics test vendor',
      consents: { terms_accepted: true },
      ...overrides,
    },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  return created.body
}

async function activateVendorStore(vendorId, storeId) {
  await pool.query(`UPDATE vendors SET status = 'active' WHERE id = $1`, [vendorId])
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])
}

/** Active vendor + active main store + one published product (SQL-seeded). */
async function seedVendorWithProduct(label) {
  const { user, tokens } = await registerAndLogin()
  const onboarded = await onboardVendor(tokens.access_token, { business_name: `T9 ${label} ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}` })
  const vendorId = onboarded.vendor.id
  const storeId = onboarded.main_store.id
  await activateVendorStore(vendorId, storeId)
  const product = await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, price_minor_units, currency, status, published_at)
     VALUES ($1, $2, $3, $4, 5000, 'XAF', 'published', now())
     RETURNING id, slug`,
    [storeId, categoryId, `T9 ${label} Product ${seq}`, `t9-${label.toLowerCase()}-${Date.now()}-${seq}`],
  )
  return {
    user,
    tokens,
    vendorId,
    storeId,
    storeSlug: onboarded.main_store.slug,
    productId: product.rows[0].id,
    productSlug: product.rows[0].slug,
  }
}

async function insertEventRow({ eventName, occurredAtSql = 'now()', actorUserId = null, sessionId = null, targetType = null, targetId = null, storeId = null, vendorId = null, properties = {} }) {
  const result = await pool.query(
    `INSERT INTO events
       (event_name, event_version, occurred_at, actor_user_id, anonymous_session_id,
        target_type, target_id, store_id, vendor_id, source_surface, properties)
     VALUES ($1, 1, ${occurredAtSql}, $2, $3, $4, $5, $6, $7, 'test', $8::jsonb)
     RETURNING id`,
    [eventName, actorUserId, sessionId ?? `t9-sid-${seq}-${Math.random().toString(36).slice(2, 8)}`, targetType, targetId, storeId, vendorId, JSON.stringify(properties)],
  )
  return result.rows[0].id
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

  const stamp = `${Date.now()}`
  const category = await pool.query(
    `INSERT INTO categories (slug, names, is_physical_goods, allows_services)
     VALUES ($1, $2, true, false) RETURNING id`,
    [`t9-cat-${stamp}`, JSON.stringify({ en: 'T9 Category', fr: 'Catégorie T9' })],
  )
  categoryId = category.rows[0].id
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't9-user-%@example.test' AND deleted_at IS NULL`,
    ).catch(() => {})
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

// ---------------------------------------------------------------------------
// Event ingestion
// ---------------------------------------------------------------------------

dbTest('ingest: validation — unknown event, bad version/date, PII properties', async () => {
  const badName = await api('POST', '/api/v1/events/ingest', {
    body: { event_name: 'NOT_A_REAL_EVENT', anonymous_session_id: 's1' },
  })
  assert.equal(badName.status, 400)
  assert.equal(badName.body.error.code, 'UNKNOWN_EVENT')

  const badVersion = await api('POST', '/api/v1/events/ingest', {
    body: { event_name: 'USER_VIEWED_PRODUCT', event_version: 0, anonymous_session_id: 's1' },
  })
  assert.equal(badVersion.status, 400)
  assert.equal(badVersion.body.error.code, 'INVALID_VERSION')

  const badDate = await api('POST', '/api/v1/events/ingest', {
    body: { event_name: 'USER_VIEWED_PRODUCT', occurred_at: 'not-a-date', anonymous_session_id: 's1' },
  })
  assert.equal(badDate.status, 400)
  assert.equal(badDate.body.error.code, 'INVALID_OCCURRED_AT')

  // PII / free-text property keys are rejected outright.
  for (const properties of [
    { email: 'someone@example.test' },
    { contact: { phone: '+237600000000' } },
    { query: 'handwoven basket' },
    { message: 'hello there' },
    { password: 'x' },
  ]) {
    const rejected = await api('POST', '/api/v1/events/ingest', {
      body: { event_name: 'USER_SEARCHED_PRODUCT', anonymous_session_id: 's1', properties },
    })
    assert.equal(rejected.status, 400, JSON.stringify(properties))
    assert.equal(rejected.body.error.code, 'PII_PROPERTY_REJECTED')
  }

  // Safe properties are accepted.
  const ok = await api('POST', '/api/v1/events/ingest', {
    body: {
      event_name: 'USER_SEARCHED_PRODUCT',
      anonymous_session_id: 't9-ingest-sid',
      source_surface: 'test',
      properties: { result_count: 3, search_type: 'products' },
    },
  })
  assert.equal(ok.status, 202, JSON.stringify(ok.body))
  assert.equal(ok.body.accepted, true)
})

dbTest('ingest: server-side tenant resolution overrides client store/vendor ids', async () => {
  const vendorA = await seedVendorWithProduct('A')
  const vendorB = await seedVendorWithProduct('B')

  // Client claims vendor B's store for a view of vendor A's product.
  const res = await api('POST', '/api/v1/events/ingest', {
    body: {
      event_name: 'USER_VIEWED_PRODUCT',
      anonymous_session_id: 't9-tenant-sid',
      target_type: 'product',
      target_id: vendorA.productId,
      store_id: vendorB.storeId,
      vendor_id: vendorB.vendorId,
    },
  })
  assert.equal(res.status, 202, JSON.stringify(res.body))

  const row = await pool.query(
    `SELECT store_id, vendor_id FROM events WHERE id = $1`,
    [res.body.event_id],
  )
  assert.equal(row.rows[0].store_id, vendorA.storeId, 'store_id must resolve to the product owner')
  assert.equal(row.rows[0].vendor_id, vendorA.vendorId)

  // Authenticated actor: Bearer token sets actor_user_id.
  const authed = await api('POST', '/api/v1/events/ingest', {
    token: vendorA.tokens.access_token,
    body: {
      event_name: 'USER_VIEWED_STORE',
      target_type: 'store',
      target_id: vendorA.storeId,
    },
  })
  assert.equal(authed.status, 202, JSON.stringify(authed.body))
  const actorRow = await pool.query(
    `SELECT actor_user_id, store_id FROM events WHERE id = $1`,
    [authed.body.event_id],
  )
  assert.equal(actorRow.rows[0].actor_user_id, vendorA.user.id)
  assert.equal(actorRow.rows[0].store_id, vendorA.storeId)
})

// ---------------------------------------------------------------------------
// Vendor analytics — tenant isolation
// ---------------------------------------------------------------------------

dbTest('vendor analytics: overview/products/stores are tenant-scoped', async () => {
  const vendorA = await seedVendorWithProduct('IA')
  const vendorB = await seedVendorWithProduct('IB')

  // Seed vendor A activity: 3 product views, 1 store view, 1 whatsapp click,
  // 2 inquiries (1 confirmed_sale), 1 follower, 1 visible 5-star review.
  await insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', targetType: 'product', targetId: vendorA.productId,
    storeId: vendorA.storeId, vendorId: vendorA.vendorId,
  })
  await insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', targetType: 'product', targetId: vendorA.productId,
    storeId: vendorA.storeId, vendorId: vendorA.vendorId,
  })
  await insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', targetType: 'product', targetId: vendorA.productId,
    storeId: vendorA.storeId, vendorId: vendorA.vendorId,
  })
  await insertEventRow({
    eventName: 'USER_VIEWED_STORE', targetType: 'store', targetId: vendorA.storeId,
    storeId: vendorA.storeId, vendorId: vendorA.vendorId,
  })
  // Vendor B activity that must never leak into A's numbers.
  await insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', targetType: 'product', targetId: vendorB.productId,
    storeId: vendorB.storeId, vendorId: vendorB.vendorId,
  })

  await pool.query(
    `INSERT INTO contact_clicks (anonymous_session_id, target_type, target_id, store_id)
     VALUES ($1, 'product', $2, $3)`,
    [`t9-click-${seq}`, vendorA.productId, vendorA.storeId],
  )
  await pool.query(
    `INSERT INTO inquiries (store_id, product_id, status) VALUES ($1, $2, 'new')`,
    [vendorA.storeId, vendorA.productId],
  )
  await pool.query(
    `INSERT INTO inquiries (store_id, product_id, status) VALUES ($1, $2, 'confirmed_sale')`,
    [vendorA.storeId, vendorA.productId],
  )
  const follower = await registerAndLogin()
  await pool.query(
    `INSERT INTO follows (user_id, store_id) VALUES ($1, $2)`,
    [follower.user.id, vendorA.storeId],
  )
  await pool.query(
    `INSERT INTO product_reviews (user_id, product_id, rating, status)
     VALUES ($1, $2, 5, 'visible')`,
    [follower.user.id, vendorA.productId],
  )

  // Vendor A overview.
  const overviewA = await api('GET', '/api/v1/vendor/analytics/overview?days=30', {
    token: vendorA.tokens.access_token,
  })
  assert.equal(overviewA.status, 200, JSON.stringify(overviewA.body))
  assert.equal(overviewA.body.product_views, 3)
  assert.equal(overviewA.body.store_views, 1)
  assert.equal(overviewA.body.contact_clicks, 1)
  assert.equal(overviewA.body.inquiries.total, 2)
  assert.equal(overviewA.body.inquiries.by_status.confirmed_sale, 1)
  assert.equal(overviewA.body.confirmed_sales, 1)
  assert.equal(overviewA.body.followers, 1)
  assert.equal(overviewA.body.reviews.count, 1)
  assert.equal(overviewA.body.reviews.average, 5)

  // Vendor B overview: sees own scope only (its 1 product view), none of A's.
  const overviewB = await api('GET', '/api/v1/vendor/analytics/overview?days=30', {
    token: vendorB.tokens.access_token,
  })
  assert.equal(overviewB.status, 200, JSON.stringify(overviewB.body))
  assert.equal(overviewB.body.product_views, 1)
  assert.equal(overviewB.body.store_views, 0)
  assert.equal(overviewB.body.contact_clicks, 0)
  assert.equal(overviewB.body.inquiries.total, 0)
  assert.equal(overviewB.body.followers, 0)
  assert.equal(overviewB.body.reviews.count, 0)

  // Product breakdown: A sees own product with counts; B does not list it.
  const productsA = await api('GET', '/api/v1/vendor/analytics/products?days=30', {
    token: vendorA.tokens.access_token,
  })
  assert.equal(productsA.status, 200)
  const rowA = productsA.body.items.find((i) => i.product_id === vendorA.productId)
  assert.ok(rowA !== undefined)
  assert.equal(rowA.views, 3)
  assert.equal(rowA.contact_clicks, 1)
  assert.equal(rowA.inquiries, 2)
  assert.equal(rowA.confirmed_sales, 1)
  assert.equal(rowA.review_count, 1)
  const productsB = await api('GET', '/api/v1/vendor/analytics/products?days=30', {
    token: vendorB.tokens.access_token,
  })
  assert.ok(!productsB.body.items.some((i) => i.product_id === vendorA.productId))

  // Store breakdown.
  const storesA = await api('GET', '/api/v1/vendor/analytics/stores?days=30', {
    token: vendorA.tokens.access_token,
  })
  assert.equal(storesA.status, 200)
  const storeRowA = storesA.body.items.find((i) => i.store_id === vendorA.storeId)
  assert.ok(storeRowA !== undefined)
  assert.equal(storeRowA.product_views, 3)
  assert.equal(storeRowA.store_views, 1)
  assert.equal(storeRowA.followers, 1)
  const storesB = await api('GET', '/api/v1/vendor/analytics/stores?days=30', {
    token: vendorB.tokens.access_token,
  })
  assert.ok(!storesB.body.items.some((i) => i.store_id === vendorA.storeId))

  // A plain user without analytics.own_view is forbidden.
  const plain = await registerAndLogin()
  const forbidden = await api('GET', '/api/v1/vendor/analytics/overview', {
    token: plain.tokens.access_token,
  })
  assert.equal(forbidden.status, 403)

  const unauthenticated = await api('GET', '/api/v1/vendor/analytics/overview')
  assert.equal(unauthenticated.status, 401)
})

// ---------------------------------------------------------------------------
// Admin analytics — aggregates only
// ---------------------------------------------------------------------------

dbTest('vendor insights: daily series, previous window, followers, funnel, ratings, catalogue', async () => {
  const vendorA = await seedVendorWithProduct('SA')
  const vendorB = await seedVendorWithProduct('SB')
  const view = (occurredAtSql) => insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', occurredAtSql, targetType: 'product', targetId: vendorA.productId,
    storeId: vendorA.storeId, vendorId: vendorA.vendorId,
  })
  await view('now()')
  await view(`now() - interval '3 days'`)
  await view(`now() - interval '10 days'`) // previous 7-day window
  await view(`now() - interval '30 days'`) // outside both windows
  await insertEventRow({
    eventName: 'USER_LIKED_PRODUCT', targetType: 'product', targetId: vendorA.productId,
    storeId: vendorA.storeId, vendorId: vendorA.vendorId,
  })
  await pool.query(
    `INSERT INTO contact_clicks (anonymous_session_id, target_type, target_id, store_id)
     VALUES ($1, 'product', $2, $3)`,
    [`t9-insights-click-${seq}`, vendorA.productId, vendorA.storeId],
  )
  await pool.query(`INSERT INTO inquiries (store_id, product_id, status) VALUES ($1, $2, 'confirmed_sale')`, [vendorA.storeId, vendorA.productId])
  const early = await registerAndLogin()
  const recent = await registerAndLogin()
  await pool.query(`INSERT INTO follows (user_id, store_id, created_at) VALUES ($1, $2, now() - interval '20 days')`, [early.user.id, vendorA.storeId])
  await pool.query(`INSERT INTO follows (user_id, store_id) VALUES ($1, $2)`, [recent.user.id, vendorA.storeId])
  await pool.query(`INSERT INTO product_reviews (user_id, product_id, rating, status) VALUES ($1, $2, 4, 'visible')`, [recent.user.id, vendorA.productId])

  const res = await api('GET', '/api/v1/vendor/analytics/insights?days=7', { token: vendorA.tokens.access_token })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  const body = res.body
  assert.equal(body.window_days, 7)
  assert.equal(body.store_id, null)
  assert.equal(body.series.length, 7)
  assert.equal(body.series.at(-1).day, new Date().toISOString().slice(0, 10))
  assert.equal(body.totals.product_views, 2)
  assert.equal(body.previous.product_views, 1)
  assert.equal(body.totals.likes, 1)
  assert.equal(body.totals.contact_clicks, 1)
  assert.equal(body.totals.new_followers, 1)
  assert.equal(body.followers.at_window_start, 1)
  assert.equal(body.followers.total, 2)
  assert.equal(body.series.at(-1).followers, 2)
  assert.deepEqual(body.funnel, { views: 2, contact_clicks: 1, inquiries: 1, confirmed_sales: 1 })
  assert.equal(body.ratings.count, 1)
  assert.equal(body.ratings.average, 4)
  assert.equal(body.ratings.distribution['4'], 1)
  assert.equal(body.catalogue.total, 1)
  assert.equal(body.catalogue.published, 1)

  // One owned store; foreign store ids are not found; window is capped.
  const one = await api('GET', `/api/v1/vendor/analytics/insights?days=7&store_id=${vendorA.storeId}`, { token: vendorA.tokens.access_token })
  assert.equal(one.status, 200)
  assert.equal(one.body.store_id, vendorA.storeId)
  assert.equal(one.body.totals.product_views, 2)
  const foreign = await api('GET', `/api/v1/vendor/analytics/insights?store_id=${vendorB.storeId}`, { token: vendorA.tokens.access_token })
  assert.equal(foreign.status, 404)
  const tooLong = await api('GET', '/api/v1/vendor/analytics/insights?days=181', { token: vendorA.tokens.access_token })
  assert.equal(tooLong.status, 400)

  // Vendor B sees none of A's activity.
  const other = await api('GET', '/api/v1/vendor/analytics/insights?days=7', { token: vendorB.tokens.access_token })
  assert.equal(other.status, 200)
  assert.equal(other.body.totals.product_views, 0)
  assert.equal(other.body.followers.total, 0)
  assert.equal((await api('GET', '/api/v1/vendor/analytics/insights')).status, 401)
})

dbTest('admin analytics: aggregates only, permission-gated', async () => {
  const { user, tokens } = await registerAndLogin()
  await pool.query(
    `INSERT INTO user_roles (user_id, role_key) VALUES ($1, 'admin')`,
    [user.id],
  )

  // Web-app tokens never open admin routes (DEC-0040).
  assert.equal((await api('GET', '/api/v1/admin/analytics/platform', { token: tokens.access_token })).status, 401)
  const adminToken = await adminTokenFor(pool, TEST_JWT_SECRET, user.id)
  const res = await api('GET', '/api/v1/admin/analytics/platform?days=30', {
    token: adminToken,
  })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  assert.ok(res.body.totals !== undefined)
  assert.ok(typeof res.body.totals.users === 'number')
  assert.ok(typeof res.body.totals.products_published === 'number')
  assert.ok(Array.isArray(res.body.daily_events))
  assert.ok(Array.isArray(res.body.top_categories))
  assert.ok(Array.isArray(res.body.search_trend))
  assert.ok(res.body.moderation !== undefined)

  // Aggregate-only contract: no raw event fields or per-user data anywhere.
  const serialized = JSON.stringify(res.body)
  for (const forbidden of ['actor_user_id', 'anonymous_session_id', 'event_id', 'properties', 'user_id', 'email']) {
    assert.ok(!serialized.includes(`"${forbidden}"`), `response must not contain ${forbidden}`)
  }

  // Non-admin vendor token is forbidden.
  const vendor = await seedVendorWithProduct('ADM')
  const denied = await api('GET', '/api/v1/admin/analytics/platform', {
    token: await adminTokenFor(pool, TEST_JWT_SECRET, vendor.user.id),
  })
  assert.equal(denied.status, 403)

  const unauthenticated = await api('GET', '/api/v1/admin/analytics/platform')
  assert.equal(unauthenticated.status, 401)
})

// ---------------------------------------------------------------------------
// Notifications + preferences
// ---------------------------------------------------------------------------

dbTest('notifications: list, read, read-all, preferences roundtrip', async () => {
  const { user, tokens } = await registerAndLogin()

  const inserted = await pool.query(
    `INSERT INTO notifications (user_id, type, title, body, link)
     VALUES ($1, 'test.notice', '{"en":"Hello","fr":"Bonjour"}'::jsonb, '{}'::jsonb, '/x')
     RETURNING id`,
    [user.id],
  )
  const notificationId = inserted.rows[0].id

  const list = await api('GET', '/api/v1/notifications', { token: tokens.access_token })
  assert.equal(list.status, 200, JSON.stringify(list.body))
  assert.ok(list.body.unread_count >= 1)
  const found = list.body.items.find((i) => i.id === notificationId)
  assert.ok(found !== undefined)
  assert.equal(found.read_at, null)

  const marked = await api('POST', `/api/v1/notifications/${notificationId}/read`, {
    token: tokens.access_token,
  })
  assert.equal(marked.status, 200)
  assert.equal(marked.body.read, true)

  // Idempotent re-read stays 200.
  const remarked = await api('POST', `/api/v1/notifications/${notificationId}/read`, {
    token: tokens.access_token,
  })
  assert.equal(remarked.status, 200)

  // Foreign/missing id -> 404.
  const missing = await api('POST', '/api/v1/notifications/00000000-0000-0000-0000-000000000000/read', {
    token: tokens.access_token,
  })
  assert.equal(missing.status, 404)

  // Second unread notification so read-all has work to do.
  await pool.query(
    `INSERT INTO notifications (user_id, type, title, body)
     VALUES ($1, 'test.notice2', '{"en":"Again","fr":"Encore"}'::jsonb, '{}'::jsonb)`,
    [user.id],
  )
  const all = await api('POST', '/api/v1/notifications/read-all', { token: tokens.access_token })
  assert.equal(all.status, 200)
  assert.ok(all.body.updated >= 1)
  const afterAll = await api('GET', '/api/v1/notifications', { token: tokens.access_token })
  assert.equal(afterAll.body.unread_count, 0)

  // Preferences: defaults, valid update, invalid payloads.
  const prefsGet = await api('GET', '/api/v1/users/me/notification-preferences', {
    token: tokens.access_token,
  })
  assert.equal(prefsGet.status, 200)
  assert.equal(prefsGet.body.preferences.in_app, true)
  assert.deepEqual(prefsGet.body.preferences.disabled_types, [])

  const prefsPut = await api('PUT', '/api/v1/users/me/notification-preferences', {
    token: tokens.access_token,
    body: { in_app: true, disabled_types: ['store.followed'] },
  })
  assert.equal(prefsPut.status, 200, JSON.stringify(prefsPut.body))
  assert.deepEqual(prefsPut.body.preferences.disabled_types, ['store.followed'])

  const prefsVerify = await api('GET', '/api/v1/users/me/notification-preferences', {
    token: tokens.access_token,
  })
  assert.deepEqual(prefsVerify.body.preferences.disabled_types, ['store.followed'])

  const badPrefs = await api('PUT', '/api/v1/users/me/notification-preferences', {
    token: tokens.access_token,
    body: { unknown_key: true },
  })
  assert.equal(badPrefs.status, 400)
  const badTypes = await api('PUT', '/api/v1/users/me/notification-preferences', {
    token: tokens.access_token,
    body: { disabled_types: 'store.followed' },
  })
  assert.equal(badTypes.status, 400)
})

dbTest('notification preferences mute producer inserts (store.followed)', async () => {
  // Vendor owner with store.followed muted.
  const owner = await seedVendorWithProduct('MUTE')
  const mute = await api('PUT', '/api/v1/users/me/notification-preferences', {
    token: owner.tokens.access_token,
    body: { in_app: true, disabled_types: ['store.followed'] },
  })
  assert.equal(mute.status, 200)

  const before = await pool.query(
    `SELECT count(*)::text AS c FROM notifications WHERE user_id = $1 AND type = 'store.followed'`,
    [owner.user.id],
  )

  // A different user follows the owner's store.
  const follower = await registerAndLogin()
  const follow = await api('PUT', `/api/v1/stores/${owner.storeId}/follow`, {
    token: follower.tokens.access_token,
  })
  assert.equal(follow.status, 201, JSON.stringify(follow.body))

  // Wait for the (synchronous) notification path, then assert no new row.
  await new Promise((resolve) => setTimeout(resolve, 100))
  const after = await pool.query(
    `SELECT count(*)::text AS c FROM notifications WHERE user_id = $1 AND type = 'store.followed'`,
    [owner.user.id],
  )
  assert.equal(after.rows[0].c, before.rows[0].c, 'muted type must not create a notification')

  // Sanity: a non-muted type still delivers — restore prefs and re-check a
  // review-created path is out of scope here; the follow path above is the
  // covered producer.
})

// ---------------------------------------------------------------------------
// Retention job
// ---------------------------------------------------------------------------

dbTest('retention job: anonymizes then purges only expired rows', async () => {
  const { user } = await registerAndLogin()
  const sid = `t9-retention-${seq}`

  // Event ages: recent (kept), 400d (anonymize window 365 < age < retention 730),
  // 800d (past retention -> purged).
  const recentId = await insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', occurredAtSql: 'now()', actorUserId: user.id, sessionId: sid,
  })
  const anonymizeId = await insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', occurredAtSql: `now() - interval '400 days'`, actorUserId: user.id, sessionId: sid,
  })
  const purgeId = await insertEventRow({
    eventName: 'USER_VIEWED_PRODUCT', occurredAtSql: `now() - interval '800 days'`, actorUserId: user.id, sessionId: sid,
  })

  // contact_clicks: one old (purged), one recent (kept).
  const vendor = await seedVendorWithProduct('RET')
  const oldClick = await pool.query(
    `INSERT INTO contact_clicks (anonymous_session_id, target_type, target_id, store_id, created_at)
     VALUES ($1, 'store', $2, $3, now() - interval '800 days') RETURNING id`,
    [`${sid}-old`, vendor.storeId, vendor.storeId],
  )
  const newClick = await pool.query(
    `INSERT INTO contact_clicks (anonymous_session_id, target_type, target_id, store_id)
     VALUES ($1, 'store', $2, $3) RETURNING id`,
    [`${sid}-new`, vendor.storeId, vendor.storeId],
  )

  // notifications: old+read (purged), old+unread (kept), recent+read (kept).
  const mkNotif = async (readSql) => pool.query(
    `INSERT INTO notifications (user_id, type, title, body, read_at)
     VALUES ($1, 'test.retention', '{"en":"T","fr":"T"}'::jsonb, '{}'::jsonb, ${readSql}) RETURNING id`,
    [user.id],
  )
  const oldRead = await mkNotif(`now() - interval '200 days'`)
  const oldUnread = await mkNotif('NULL')
  // Age the unread row's created_at is irrelevant — purge keys on read_at only.
  const recentRead = await mkNotif('now()')

  const result = await runRetentionJob(pool)
  assert.ok(result.eventsAnonymized >= 1)
  assert.ok(result.eventsPurged >= 1)
  assert.ok(result.contactClicksPurged >= 1)
  assert.ok(result.notificationsPurged >= 1)

  // Recent event untouched.
  const recent = await pool.query(`SELECT actor_user_id, anonymized_at FROM events WHERE id = $1`, [recentId])
  assert.equal(recent.rows[0].actor_user_id, user.id)
  assert.equal(recent.rows[0].anonymized_at, null)

  // 400d event anonymized: identifiers gone, row kept, anonymized_at set.
  const anon = await pool.query(`SELECT actor_user_id, anonymous_session_id, anonymized_at FROM events WHERE id = $1`, [anonymizeId])
  assert.equal(anon.rows.length, 1, 'anonymized event must be retained')
  assert.equal(anon.rows[0].actor_user_id, null)
  assert.equal(anon.rows[0].anonymous_session_id, null)
  assert.ok(anon.rows[0].anonymized_at !== null)

  // 800d event purged.
  const purged = await pool.query(`SELECT id FROM events WHERE id = $1`, [purgeId])
  assert.equal(purged.rows.length, 0)

  // contact_clicks: old gone, new kept.
  const clicks = await pool.query(`SELECT id FROM contact_clicks WHERE id = ANY($1::uuid[])`, [[oldClick.rows[0].id, newClick.rows[0].id]])
  assert.equal(clicks.rows.length, 1)
  assert.equal(clicks.rows[0].id, newClick.rows[0].id)

  // notifications: old+read gone; old+unread and recent+read kept.
  const notifs = await pool.query(
    `SELECT id, read_at FROM notifications WHERE id = ANY($1::uuid[])`,
    [[oldRead.rows[0].id, oldUnread.rows[0].id, recentRead.rows[0].id]],
  )
  const remainingIds = notifs.rows.map((r) => r.id)
  assert.ok(!remainingIds.includes(oldRead.rows[0].id), 'old read notification must be purged')
  assert.ok(remainingIds.includes(oldUnread.rows[0].id), 'unread notification must be kept')
  assert.ok(remainingIds.includes(recentRead.rows[0].id), 'recent read notification must be kept')
})

// ---------------------------------------------------------------------------
// Rate limit (runs last — consumes the events-ingest bucket)
// ---------------------------------------------------------------------------

dbTest('ingest rate limit returns 429 after the burst', async () => {
  let saw429 = false
  for (let i = 0; i < 130; i += 1) {
    const res = await api('POST', '/api/v1/events/ingest', {
      body: { event_name: 'USER_VIEWED_STORE', anonymous_session_id: `t9-rl-${seq}` },
    })
    if (res.status === 429) { saw429 = true; break }
    assert.ok(res.status === 202 || res.status === 400, `unexpected ${res.status}`)
  }
  assert.ok(saw429, 'expected a 429 within the rate-limit burst')
})
