import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { signAccessToken } from '../dist/platform/authz/jwt.js'

/**
 * Deleting a store or a product ends the activity on it (DEC-0062), so counts
 * across the platform show only activity on items that still exist. In its own
 * file: sign-up is rate limited per app, and the social tests sign up many.
 */
const TEST_JWT_SECRET = 'activity-cleanup-test-jwt-secret'

let pool
let server
let baseUrl
let seq = 0
let categoryId

async function api(method, urlPath, { token, body } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (token !== undefined) headers.authorization = `Bearer ${token}`
  const response = await fetch(`${baseUrl}${urlPath}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await response.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* non-json */ }
  return { status: response.status, body: json }
}

/** An active vendor with an active store and one published product. */
async function seedPublicProduct() {
  seq += 1
  const registered = await api('POST', '/api/v1/auth/register', {
    body: { email: `ac-user-${Date.now()}-${seq}@example.test`, password: 'Str0ngPassw0rd!', display_name: `AC User ${seq}`, locale: 'en' },
  })
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  const vendorTokens = registered.body.tokens
  const created = await api('POST', '/api/v1/vendor/onboarding', {
    token: vendorTokens.access_token,
    body: { business_name: `AC Store ${Date.now()}-${seq}`, business_description: 'Test vendor business', consents: { terms_accepted: true } },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  await pool.query('UPDATE vendors SET status = $2 WHERE id = $1', [created.body.vendor.id, 'active'])
  const storeId = created.body.main_store.id
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])
  const product = await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, price_minor_units, currency, status, published_at)
     VALUES ($1, $2, $3, $4, 5000, 'XAF', 'published', now()) RETURNING id`,
    [storeId, categoryId, `AC Product ${seq}`, `ac-product-${Date.now()}-${seq}`],
  )
  return { vendorTokens, storeId, productId: product.rows[0].id }
}

before(async () => {
  pool = createDatabasePool(resolveDatabaseUrl())
  try {
    await pool.query('SELECT 1')
  } catch {
    await pool.end()
    return
  }
  const config = loadConfig({ DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test' })
  server = createApp({ async checkDatabase() {} }, { pool, config }).listen(0)
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
  const cat = await pool.query(`SELECT id FROM categories WHERE is_active AND is_physical_goods AND NOT allows_services ORDER BY slug LIMIT 1`)
  categoryId = cat.rows[0].id
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await pool.query(`UPDATE users SET status = 'deleted', deleted_at = now() WHERE (email LIKE 'ac-user-%@example.test' OR email LIKE 'fan-%@example.test') AND deleted_at IS NULL`)
    await pool.end()
  }
})

function dbTest(name, fn) {
  test(name, async (t) => {
    if (baseUrl === undefined) {
      t.skip('test database is not reachable')
      return
    }
    await fn(t)
  })
}

dbTest('deleting a store or a product ends the activity on it (DEC-0062)', async () => {
  // One sign-up only (sign-up is rate limited): the vendor. The fan is made in SQL.
  const seed = await seedPublicProduct()
  const fan = (await pool.query('INSERT INTO users (email, display_name) VALUES ($1, $2) RETURNING id, auth_epoch', [`fan-${Date.now()}-${seq}@example.test`, 'Fan'])).rows[0]
  await pool.query("INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, 'user', $1)", [fan.id])
  const token = await signAccessToken(TEST_JWT_SECRET, { userId: fan.id, roles: [], permissions: [], epoch: Number(fan.auth_epoch ?? 0) }, 600)
  const second = (await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, price_minor_units, currency, status, published_at)
     VALUES ($1, $2, $3, $4, 5000, 'XAF', 'published', now()) RETURNING id`,
    [seed.storeId, categoryId, `T8 Second ${seq}`, `t8-second-${Date.now()}-${seq}`],
  )).rows[0].id
  assert.equal((await api('PUT', `/api/v1/stores/${seed.storeId}/follow`, { token })).status, 201)
  for (const productId of [seed.productId, second]) {
    assert.equal((await api('POST', '/api/v1/likes', { token, body: { target_type: 'product', target_id: productId } })).status, 201)
    assert.equal((await api('PUT', '/api/v1/saves', { token, body: { target_type: 'product', target_id: productId } })).status, 201)
    await pool.query(`INSERT INTO comments (user_id, target_type, target_id, body) VALUES ($1, 'product', $2, 'Nice')`, [fan.id, productId])
  }
  const live = async (productId) => (await pool.query(
    `SELECT (SELECT count(*) FROM follows WHERE store_id = $1 AND deleted_at IS NULL)::int AS follows,
            (SELECT count(*) FROM likes WHERE target_id = $2 AND deleted_at IS NULL)::int AS likes,
            (SELECT count(*) FROM saves WHERE target_id = $2 AND deleted_at IS NULL)::int AS saves,
            (SELECT count(*) FROM comments WHERE target_id = $2 AND deleted_at IS NULL)::int AS comments`,
    [seed.storeId, productId],
  )).rows[0]
  assert.deepEqual(await live(seed.productId), { follows: 1, likes: 1, saves: 1, comments: 1 })

  // A product deleted by its vendor: the activity on it ends; the store's follows stay.
  await pool.query("UPDATE products SET status = 'draft' WHERE id = $1", [seed.productId]) // live listings are unpublished before deletion
  assert.equal((await api('DELETE', `/api/v1/vendor/products/${seed.productId}`, { token: seed.vendorTokens.access_token })).status, 200)
  assert.deepEqual(await live(seed.productId), { follows: 1, likes: 0, saves: 0, comments: 0 })
  assert.deepEqual(await live(second), { follows: 1, likes: 1, saves: 1, comments: 1 })

  // The store deleted by its owner: its follows and the activity on its other product end.
  const name = (await pool.query('SELECT name FROM stores WHERE id = $1', [seed.storeId])).rows[0].name
  const removed = await api('DELETE', `/api/v1/vendor/stores/${seed.storeId}`, { token: seed.vendorTokens.access_token, body: { confirm_name: name } })
  assert.equal(removed.status, 200, JSON.stringify(removed.body))
  assert.deepEqual(await live(second), { follows: 0, likes: 0, saves: 0, comments: 0 })
})
