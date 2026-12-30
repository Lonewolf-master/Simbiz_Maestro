import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { adminTokenFor } from './support/admin-session.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { validateAttributes } from '../dist/modules/catalogue/attributes.js'

const TEST_JWT_SECRET = 'catalogue-test-jwt-secret'

let pool
let server
let baseUrl
let seq = 0
let testCategoryId
let servicesCategoryId
let plainCategoryId

function uniqueEmail() {
  seq += 1
  return `t6-user-${Date.now()}-${seq}@example.test`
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
      display_name: `T6 User ${seq}`,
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
      business_name: `T6 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      business_description: 'Catalogue test vendor',
      consents: { terms_accepted: true },
      ...overrides,
    },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  return created.body
}

/** Approves a store directly, as a platform administrator would (DEC-0034). */
async function approveStore(storeId) {
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])
}

async function makeAdmin(userId) {
  await pool.query(
    `INSERT INTO user_roles (user_id, role_key, granted_by)
     SELECT $1, 'admin', $1
     WHERE NOT EXISTS (
       SELECT 1 FROM user_roles WHERE user_id = $1 AND role_key = 'admin' AND revoked_at IS NULL
     )`,
    [userId],
  )
}

async function insertMediaAsset({ ownerUserId = null, storeId = null, status = 'approved' } = {}) {
  const result = await pool.query(
    `INSERT INTO media_assets (provider, provider_public_id, secure_url, owner_user_id, store_id, kind, status)
     VALUES ('cloudinary', $1, $2, $3, $4, 'image', $5)
     RETURNING id`,
    [
      `t6-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      `https://res.cloudinary.com/test/image/upload/t6-${seq}.jpg`,
      ownerUserId,
      storeId,
      status,
    ],
  )
  return result.rows[0].id
}

async function createProduct(token, storeId, overrides = {}) {
  return api('POST', `/api/v1/vendor/stores/${storeId}/products`, {
    token,
    body: {
      name: `T6 Product ${seq}`,
      description: 'A test physical product',
      price_minor_units: 12500,
      category_id: testCategoryId,
      attributes: { brand: 'tecno', storage: '128gb' },
      ...overrides,
    },
  })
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

  // Dedicated test taxonomy: one attribute-bearing physical category, one
  // services-flagged category, and one plain physical category.
  const stamp = `${Date.now()}`
  const cat = await pool.query(
    `INSERT INTO categories (slug, names, is_physical_goods, allows_services)
     VALUES ($1, $2, true, false) RETURNING id`,
    [`t6-cat-${stamp}`, JSON.stringify({ en: 'T6 Test Category', fr: 'Catégorie test T6' })],
  )
  testCategoryId = cat.rows[0].id
  await pool.query(
    `INSERT INTO category_attribute_definitions
       (category_id, key, label, type, required, allowed_values, unit, sort_order, is_filterable, validation)
     VALUES
       ($1, 'brand',   '{"en":"Brand","fr":"Marque"}',            'enum',    true,  '["tecno","infinix","other"]'::jsonb, NULL, 10, true, '{}'),
       ($1, 'storage', '{"en":"Storage","fr":"Stockage"}',         'enum',    true,  '["64gb","128gb","256gb"]'::jsonb,      NULL, 20, true, '{}'),
       ($1, 'weight',  '{"en":"Weight","fr":"Poids"}',            'decimal', false, NULL,                                 'kg',  30, false, '{"min":0,"max":50}'),
       ($1, 'tags',    '{"en":"Tags","fr":"Étiquettes"}',         'list',    false, NULL,                                 NULL,  40, false, '{"item_type":"string","max_items":5}')`,
    [testCategoryId],
  )

  const svc = await pool.query(
    `INSERT INTO categories (slug, names, is_physical_goods, allows_services)
     VALUES ($1, $2, true, true) RETURNING id`,
    [`t6-svc-${stamp}`, JSON.stringify({ en: 'T6 Services', fr: 'Services T6' })],
  )
  servicesCategoryId = svc.rows[0].id

  const plain = await pool.query(
    `INSERT INTO categories (slug, names, is_physical_goods, allows_services)
     VALUES ($1, $2, true, false) RETURNING id`,
    [`t6-plain-${stamp}`, JSON.stringify({ en: 'T6 Plain', fr: 'Simple T6' })],
  )
  plainCategoryId = plain.rows[0].id
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't6-user-%@example.test' AND deleted_at IS NULL`,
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
// Attribute engine unit tests (no DB required)
// ---------------------------------------------------------------------------

const DEFS = [
  { key: 'brand', type: 'enum', required: true, allowed_values: ['tecno', 'infinix'], unit: null, validation: {} },
  { key: 'storage', type: 'enum', required: true, allowed_values: ['64gb', '128gb'], unit: null, validation: {} },
  { key: 'weight', type: 'decimal', required: false, allowed_values: null, unit: 'kg', validation: { min: 0, max: 50 } },
  { key: 'count', type: 'integer', required: false, allowed_values: null, unit: null, validation: { min: 1, max: 10 } },
  { key: 'tags', type: 'list', required: false, allowed_values: null, unit: null, validation: { item_type: 'string', max_items: 3 } },
  { key: 'fragile', type: 'boolean', required: false, allowed_values: null, unit: null, validation: {} },
]

test('attribute validator: valid payload normalizes and passes', () => {
  const result = validateAttributes(DEFS, {
    brand: 'tecno',
    storage: '128gb',
    weight: '2.5',
    count: 4,
    tags: ['a', 'b'],
    fragile: true,
  })
  assert.equal(result.ok, true)
  assert.equal(result.value.weight, 2.5)
  assert.equal(result.value.count, 4)
})

test('attribute validator: missing required and unknown keys rejected', () => {
  const result = validateAttributes(DEFS, { brand: 'tecno', mystery: 1 })
  assert.equal(result.ok, false)
  const codes = result.errors.map((e) => e.code)
  assert.ok(codes.includes('REQUIRED_ATTRIBUTE_MISSING')) // storage
  assert.ok(codes.includes('UNKNOWN_ATTRIBUTE')) // mystery
})

test('attribute validator: bad enum, type, bounds, list items', () => {
  const badEnum = validateAttributes(DEFS, { brand: 'nokia', storage: '64gb' })
  assert.equal(badEnum.ok, false)
  assert.equal(badEnum.errors[0].key, 'brand')

  const badType = validateAttributes(DEFS, { brand: 'tecno', storage: '64gb', count: 'abc' })
  assert.equal(badType.ok, false)
  assert.equal(badType.errors[0].code, 'INVALID_TYPE')

  const outOfBounds = validateAttributes(DEFS, { brand: 'tecno', storage: '64gb', weight: 500 })
  assert.equal(outOfBounds.ok, false)
  assert.equal(outOfBounds.errors[0].code, 'VALUE_TOO_LARGE')

  const badList = validateAttributes(DEFS, { brand: 'tecno', storage: '64gb', tags: ['ok', 42] })
  assert.equal(badList.ok, false)
  assert.equal(badList.errors[0].code, 'INVALID_TYPE')

  const tooMany = validateAttributes(DEFS, { brand: 'tecno', storage: '64gb', tags: ['a', 'b', 'c', 'd'] })
  assert.equal(tooMany.ok, false)
  assert.equal(tooMany.errors[0].code, 'TOO_MANY_ITEMS')
})

test('attribute validator: partial mode skips required checks', () => {
  const result = validateAttributes(DEFS, { weight: 1 }, { partial: true })
  assert.equal(result.ok, true)
  const full = validateAttributes(DEFS, { weight: 1 })
  assert.equal(full.ok, false)
})

// ---------------------------------------------------------------------------
// Public taxonomy reads
// ---------------------------------------------------------------------------

dbTest('public category endpoints expose tree, detail, and attributes', async () => {
  const list = await api('GET', '/api/v1/categories')
  assert.equal(list.status, 200)
  assert.ok(Array.isArray(list.body.items))

  // The test category was inserted directly; look its slug up.
  const catRow = await pool.query('SELECT slug FROM categories WHERE id = $1', [testCategoryId])
  const categorySlug = catRow.rows[0].slug

  const detail = await api('GET', `/api/v1/categories/${categorySlug}`)
  assert.equal(detail.status, 200)
  assert.equal(detail.body.slug, categorySlug)
  assert.ok(Array.isArray(detail.body.attribute_definitions))
  assert.equal(detail.body.attribute_definitions.length, 4)
  assert.deepEqual(
    detail.body.filterable_attributes.map((a) => a.key).sort(),
    ['brand', 'storage'],
  )

  const attrs = await api('GET', `/api/v1/categories/${categorySlug}/attributes`)
  assert.equal(attrs.status, 200)
  assert.equal(attrs.body.items.length, 4)

  assert.equal((await api('GET', '/api/v1/categories/does-not-exist')).status, 404)
})

// ---------------------------------------------------------------------------
// Admin taxonomy writes
// ---------------------------------------------------------------------------

dbTest('admin category CRUD requires admin.catalogue_manage and validates input', async () => {
  const { user, tokens } = await registerAndLogin()
  await onboardVendor(tokens.access_token)

  // Web-app tokens are refused on admin routes; a portal token without the
  // permission is forbidden.
  assert.equal((await api('GET', '/api/v1/admin/categories', { token: tokens.access_token })).status, 401)
  const adminTok = await adminTokenFor(pool, TEST_JWT_SECRET, user.id)
  const forbidden = await api('POST', '/api/v1/admin/categories', {
    token: adminTok,
    body: { names: { en: 'Nope', fr: 'Non' } },
  })
  assert.equal(forbidden.status, 403)
  const forbiddenRead = await api('GET', '/api/v1/admin/categories', {
    token: adminTok,
  })
  assert.equal(forbiddenRead.status, 403)

  await makeAdmin(user.id)

  const created = await api('POST', '/api/v1/admin/categories', {
    token: adminTok,
    body: {
      names: { en: `T6 Admin Cat ${seq}`, fr: `Cat admin T6 ${seq}` },
      is_physical_goods: true,
      allows_services: false,
    },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  assert.equal(created.body.is_physical_goods, true)
  const adminCatId = created.body.id

  // Missing fr locale rejected.
  const badNames = await api('POST', '/api/v1/admin/categories', {
    token: adminTok,
    body: { names: { en: 'Only English' } },
  })
  assert.equal(badNames.status, 400)

  // Attribute definition create + patch + delete.
  const attr = await api('POST', `/api/v1/admin/categories/${adminCatId}/attributes`, {
    token: adminTok,
    body: {
      key: 'material',
      label: { en: 'Material', fr: 'Matière' },
      type: 'enum',
      required: false,
      allowed_values: ['cotton', 'wood'],
      is_filterable: true,
    },
  })
  assert.equal(attr.status, 201, JSON.stringify(attr.body))
  assert.equal(attr.body.key, 'material')

  const dupAttr = await api('POST', `/api/v1/admin/categories/${adminCatId}/attributes`, {
    token: adminTok,
    body: {
      key: 'material',
      label: { en: 'Material', fr: 'Matière' },
      type: 'string',
    },
  })
  assert.equal(dupAttr.status, 409)

  const patchedAttr = await api('PATCH', `/api/v1/admin/categories/${adminCatId}/attributes/${attr.body.id}`, {
    token: adminTok,
    body: { required: true, sort_order: 5 },
  })
  assert.equal(patchedAttr.status, 200)
  assert.equal(patchedAttr.body.required, true)
  assert.equal(patchedAttr.body.sort_order, 5)

  // Category patch.
  const patchedCat = await api('PATCH', `/api/v1/admin/categories/${adminCatId}`, {
    token: adminTok,
    body: { description: 'Admin-managed test category', sort_order: 42 },
  })
  assert.equal(patchedCat.status, 200)
  assert.equal(patchedCat.body.description, 'Admin-managed test category')

  const deletedAttr = await api('DELETE', `/api/v1/admin/categories/${adminCatId}/attributes/${attr.body.id}`, {
    token: adminTok,
  })
  assert.equal(deletedAttr.status, 200)

  // Admin reads: flat list includes inactive categories; detail carries
  // attribute_definitions (now empty after the delete above).
  const list = await api('GET', '/api/v1/admin/categories', {
    token: adminTok,
  })
  assert.equal(list.status, 200)
  assert.ok(list.body.items.some((c) => c.id === adminCatId))

  const detail = await api('GET', `/api/v1/admin/categories/${adminCatId}`, {
    token: adminTok,
  })
  assert.equal(detail.status, 200)
  assert.equal(detail.body.slug !== undefined, true)
  assert.ok(Array.isArray(detail.body.attribute_definitions))
  assert.equal(detail.body.attribute_definitions.length, 0)

  assert.equal(
    (await api('GET', '/api/v1/admin/categories/not-a-uuid', { token: adminTok })).status,
    404,
  )
})

// ---------------------------------------------------------------------------
// Vendor product CRUD
// ---------------------------------------------------------------------------

dbTest('product create/list/get/patch with validation and ownership', async () => {
  const { tokens: tokenA } = await registerAndLogin()
  const vendorA = await onboardVendor(tokenA.access_token)
  const storeA = vendorA.main_store

  const { tokens: tokenB } = await registerAndLogin()
  const vendorB = await onboardVendor(tokenB.access_token)

  // Happy path: currency defaults to platform config (XAF), status draft.
  const created = await createProduct(tokenA.access_token, storeA.id, { name: `T6 Phone ${seq}` })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  assert.equal(created.body.status, 'draft')
  assert.equal(created.body.currency, 'XAF')
  assert.equal(created.body.price_minor_units, 12500)
  assert.equal(created.body.attributes.brand, 'tecno')
  const productId = created.body.id

  // List own products.
  const list = await api('GET', `/api/v1/vendor/stores/${storeA.id}/products`, { token: tokenA.access_token })
  assert.equal(list.status, 200)
  assert.equal(list.body.total, 1)
  assert.equal(list.body.items[0].id, productId)

  // Detail includes variants + media arrays.
  const detail = await api('GET', `/api/v1/vendor/products/${productId}`, { token: tokenA.access_token })
  assert.equal(detail.status, 200)
  assert.deepEqual(detail.body.variants, [])
  assert.deepEqual(detail.body.media, [])

  // Ownership: vendor B gets 404 on every product route.
  assert.equal((await api('GET', `/api/v1/vendor/products/${productId}`, { token: tokenB.access_token })).status, 404)
  assert.equal((await api('PATCH', `/api/v1/vendor/products/${productId}`, { token: tokenB.access_token, body: { name: 'Hijack' } })).status, 404)
  assert.equal((await api('DELETE', `/api/v1/vendor/products/${productId}`, { token: tokenB.access_token })).status, 404)
  assert.equal((await api('GET', `/api/v1/vendor/stores/${storeA.id}/products`, { token: tokenB.access_token })).status, 404)

  // Validation failures.
  assert.equal((await createProduct(tokenA.access_token, storeA.id, { price_minor_units: -5 })).status, 400)
  assert.equal((await createProduct(tokenA.access_token, storeA.id, { price_minor_units: 1.5 })).status, 400)
  assert.equal((await createProduct(tokenA.access_token, storeA.id, { currency: 'XA' })).status, 400)
  // Lowercase ISO codes are normalized to uppercase.
  const lowerCurrency = await createProduct(tokenA.access_token, storeA.id, { currency: 'usd', name: `T6 USD ${seq}` })
  assert.equal(lowerCurrency.status, 201, JSON.stringify(lowerCurrency.body))
  assert.equal(lowerCurrency.body.currency, 'USD')
  const badCurrency = await createProduct(tokenA.access_token, storeA.id, { currency: 'US' })
  assert.equal(badCurrency.status, 400)
  assert.equal(badCurrency.body.error.code, 'CURRENCY_INVALID')

  // Missing required attribute -> field-level error.
  const missingAttr = await createProduct(tokenA.access_token, storeA.id, { attributes: { brand: 'tecno' } })
  assert.equal(missingAttr.status, 400)
  assert.equal(missingAttr.body.error.code, 'ATTRIBUTE_VALIDATION_FAILED')
  assert.match(missingAttr.body.error.message, /storage/)

  // Unknown attribute key rejected.
  const unknownAttr = await createProduct(tokenA.access_token, storeA.id, { attributes: { brand: 'tecno', storage: '64gb', hack: true } })
  assert.equal(unknownAttr.status, 400)

  // Category policy: services-flagged and non-physical categories rejected.
  const svcCat = await createProduct(tokenA.access_token, storeA.id, { category_id: servicesCategoryId, attributes: {} })
  assert.equal(svcCat.status, 400)
  assert.equal(svcCat.body.error.code, 'CATEGORY_NOT_ALLOWED')

  const badCatId = await createProduct(tokenA.access_token, storeA.id, { category_id: 'not-a-uuid' })
  assert.equal(badCatId.status, 400)

  // Plain category (no attribute defs): any attribute key is unknown.
  const plainWithAttr = await createProduct(tokenA.access_token, storeA.id, {
    category_id: plainCategoryId,
    attributes: { brand: 'tecno' },
  })
  assert.equal(plainWithAttr.status, 400)
  const plainOk = await createProduct(tokenA.access_token, storeA.id, {
    category_id: plainCategoryId,
    attributes: {},
    name: `T6 Plain ${seq}`,
  })
  assert.equal(plainOk.status, 201, JSON.stringify(plainOk.body))

  // Product names are unique per store (DEC-0033), ignoring case and
  // surrounding spaces, on create and on rename.
  const phoneName = created.body.name
  const duplicate = await createProduct(tokenA.access_token, storeA.id, { name: `  ${phoneName.toUpperCase()} ` })
  assert.equal(duplicate.status, 409, JSON.stringify(duplicate.body))
  assert.equal(duplicate.body.error.code, 'DUPLICATE_PRODUCT')
  const renameClash = await api('PATCH', `/api/v1/vendor/products/${plainOk.body.id}`, {
    token: tokenA.access_token,
    body: { name: phoneName.toLowerCase() },
  })
  assert.equal(renameClash.status, 409, JSON.stringify(renameClash.body))
  assert.equal(renameClash.body.error.code, 'DUPLICATE_PRODUCT')
  // Keeping its own name is not a clash, and another store may use the name.
  const sameName = await api('PATCH', `/api/v1/vendor/products/${productId}`, {
    token: tokenA.access_token,
    body: { name: phoneName, price_minor_units: 12000 },
  })
  assert.equal(sameName.status, 200, JSON.stringify(sameName.body))
  const otherStore = await createProduct(tokenB.access_token, vendorB.main_store.id, { name: phoneName })
  assert.equal(otherStore.status, 201, JSON.stringify(otherStore.body))

  // A busy slug never exhausts: with root and root-2 … root-50 taken, the
  // next product gets a random suffix instead of SLUG_EXHAUSTED.
  const slugRoot = `t6-busy-slug-${Date.now()}`
  await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, description, price_minor_units, currency, status, availability, attributes)
     SELECT $1, $2, 'Busy slug filler ' || n, CASE WHEN n = 1 THEN $3 ELSE $3 || '-' || n END,
            'filler', 100, 'XAF', 'draft', 'available', '{}'::jsonb
     FROM generate_series(1, 50) AS n`,
    [vendorB.main_store.id, plainCategoryId, slugRoot],
  )
  const busy = await createProduct(tokenA.access_token, storeA.id, {
    name: slugRoot.replaceAll('-', ' '),
    category_id: plainCategoryId,
    attributes: {},
  })
  assert.equal(busy.status, 201, JSON.stringify(busy.body))
  assert.match(busy.body.slug, new RegExp(`^${slugRoot}-[0-9a-f]{8}$`))

  // Patch happy path + audit.
  const patched = await api('PATCH', `/api/v1/vendor/products/${productId}`, {
    token: tokenA.access_token,
    body: { name: `T6 Phone Renamed ${seq}`, price_minor_units: 9999 },
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.body.name, `T6 Phone Renamed ${seq}`)
  assert.equal(patched.body.price_minor_units, 9999)
})

dbTest('listing limit enforced from platform_config', async () => {
  const { tokens } = await registerAndLogin()
  const vendor = await onboardVendor(tokens.access_token)
  const storeId = vendor.main_store.id

  await pool.query(
    `UPDATE platform_config SET value = '1'::jsonb WHERE key = 'catalogue.free_listing_limit'`,
  )
  try {
    const first = await createProduct(tokens.access_token, storeId, { name: `T6 Limit A ${seq}` })
    assert.equal(first.status, 201, JSON.stringify(first.body))
    const second = await createProduct(tokens.access_token, storeId, { name: `T6 Limit B ${seq}` })
    assert.equal(second.status, 409)
    assert.equal(second.body.error.code, 'LISTING_LIMIT_REACHED')
  } finally {
    await pool.query(
      `UPDATE platform_config SET value = '25'::jsonb WHERE key = 'catalogue.free_listing_limit'`,
    )
  }
})

dbTest('publication state machine, completeness guard, audit, and history', async () => {
  const { user, tokens } = await registerAndLogin()
  const vendor = await onboardVendor(tokens.access_token)
  const storeId = vendor.main_store.id

  const created = await createProduct(tokens.access_token, storeId, { name: `T6 Flow ${seq}` })
  assert.equal(created.status, 201)
  const productId = created.body.id

  const mediaId = await insertMediaAsset({ ownerUserId: user.id })

  // Products of a store awaiting approval cannot be published (DEC-0034).
  const tooEarly = await api('POST', `/api/v1/vendor/products/${productId}/publish`, { token: tokens.access_token })
  assert.equal(tooEarly.status, 409)
  assert.equal(tooEarly.body.error.code, 'STORE_NOT_ACTIVE')
  await approveStore(storeId)

  // draft -> pending_review -> published.
  const submit = await api('POST', `/api/v1/vendor/products/${productId}/publish`, { token: tokens.access_token })
  assert.equal(submit.status, 200, JSON.stringify(submit.body))
  assert.equal(submit.body.status, 'pending_review')

  // pending_review -> published blocked: no media attached yet.
  const premature = await api('POST', `/api/v1/vendor/products/${productId}/publish`, { token: tokens.access_token })
  assert.equal(premature.status, 409)
  assert.equal(premature.body.error.code, 'PRODUCT_INCOMPLETE')

  // Attach approved owned media.
  const mediaPut = await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: tokens.access_token,
    body: { items: [{ media_id: mediaId, is_primary: true }] },
  })
  assert.equal(mediaPut.status, 200, JSON.stringify(mediaPut.body))
  assert.equal(mediaPut.body.items.length, 1)
  assert.equal(mediaPut.body.items[0].is_primary, true)
  assert.equal(mediaPut.body.items[0].media.status, 'approved')

  const published = await api('POST', `/api/v1/vendor/products/${productId}/publish`, { token: tokens.access_token })
  assert.equal(published.status, 200, JSON.stringify(published.body))
  assert.equal(published.body.status, 'published')
  assert.ok(published.body.published_at !== null)

  // Editing a published product returns it to pending_review.
  const editPublished = await api('PATCH', `/api/v1/vendor/products/${productId}`, {
    token: tokens.access_token,
    body: { description: 'Edited while published' },
  })
  assert.equal(editPublished.status, 200)
  assert.equal(editPublished.body.status, 'pending_review')

  // Republish, then unpublish published -> archived; unpublish pending -> draft.
  const republish = await api('POST', `/api/v1/vendor/products/${productId}/publish`, { token: tokens.access_token })
  assert.equal(republish.body.status, 'published')
  const unpublish = await api('POST', `/api/v1/vendor/products/${productId}/unpublish`, { token: tokens.access_token })
  assert.equal(unpublish.body.status, 'archived')

  // archived -> pending_review via publish; pending_review -> draft via unpublish.
  const resubmit = await api('POST', `/api/v1/vendor/products/${productId}/publish`, { token: tokens.access_token })
  assert.equal(resubmit.body.status, 'pending_review')
  const withdraw = await api('POST', `/api/v1/vendor/products/${productId}/unpublish`, { token: tokens.access_token })
  assert.equal(withdraw.body.status, 'draft')

  // Illegal transition: draft cannot be unpublished.
  const badUnpublish = await api('POST', `/api/v1/vendor/products/${productId}/unpublish`, { token: tokens.access_token })
  assert.equal(badUnpublish.status, 409)

  // History exposes audit entries.
  const history = await api('GET', `/api/v1/vendor/products/${productId}/history`, { token: tokens.access_token })
  assert.equal(history.status, 200)
  const actions = history.body.items.map((i) => i.action)
  assert.ok(actions.includes('product.created'))
  assert.ok(actions.includes('product.published'))
  assert.ok(actions.includes('product.unpublished'))
  assert.ok(actions.includes('product.media_replaced'))
})

dbTest('delete rules, availability, and variants', async () => {
  const { tokens } = await registerAndLogin()
  const vendor = await onboardVendor(tokens.access_token)
  const storeId = vendor.main_store.id
  await approveStore(storeId)

  const created = await createProduct(tokens.access_token, storeId, { name: `T6 Var ${seq}` })
  const productId = created.body.id

  // Availability update.
  const avail = await api('POST', `/api/v1/vendor/products/${productId}/availability`, {
    token: tokens.access_token,
    body: { availability: 'out_of_stock' },
  })
  assert.equal(avail.status, 200)
  assert.equal(avail.body.availability, 'out_of_stock')
  assert.equal((await api('POST', `/api/v1/vendor/products/${productId}/availability`, {
    token: tokens.access_token,
    body: { availability: 'bogus' },
  })).status, 400)

  // Variant CRUD.
  const sku = `T6-SKU-${Date.now()}-${seq}`
  const variant = await api('POST', `/api/v1/vendor/products/${productId}/variants`, {
    token: tokens.access_token,
    body: {
      sku,
      option_values: { color: 'blue' },
      price_minor_units: 13000,
      availability: 'available',
      attributes: { weight: 1.5 },
    },
  })
  assert.equal(variant.status, 201, JSON.stringify(variant.body))
  assert.equal(variant.body.sku, sku)
  const variantId = variant.body.id

  // Duplicate SKU rejected.
  const dupSku = await api('POST', `/api/v1/vendor/products/${productId}/variants`, {
    token: tokens.access_token,
    body: { sku },
  })
  assert.equal(dupSku.status, 409)

  // Variant attribute validated against category (partial: required not enforced).
  const badVariantAttr = await api('POST', `/api/v1/vendor/products/${productId}/variants`, {
    token: tokens.access_token,
    body: { attributes: { weight: 999 } },
  })
  assert.equal(badVariantAttr.status, 400)

  const patchedVariant = await api('PATCH', `/api/v1/vendor/products/${productId}/variants/${variantId}`, {
    token: tokens.access_token,
    body: { price_minor_units: 14000, sort_order: 2 },
  })
  assert.equal(patchedVariant.status, 200)
  assert.equal(patchedVariant.body.price_minor_units, 14000)

  const detail = await api('GET', `/api/v1/vendor/products/${productId}`, { token: tokens.access_token })
  assert.equal(detail.body.variants.length, 1)

  // Foreign variant id under own product -> 404.
  const ghost = await api('PATCH', `/api/v1/vendor/products/${productId}/variants/00000000-0000-0000-0000-000000000000`, {
    token: tokens.access_token,
    body: { sort_order: 1 },
  })
  assert.equal(ghost.status, 404)

  // Delete variant then product (draft -> allowed).
  assert.equal((await api('DELETE', `/api/v1/vendor/products/${productId}/variants/${variantId}`, { token: tokens.access_token })).status, 200)
  const deleted = await api('DELETE', `/api/v1/vendor/products/${productId}`, { token: tokens.access_token })
  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.deleted, true)
  assert.equal((await api('GET', `/api/v1/vendor/products/${productId}`, { token: tokens.access_token })).status, 404)

  // Published product cannot be deleted directly (covered in flow test via
  // status guard): create + publish path is exercised above; here verify a
  // pending_review product is also protected.
  const p2 = await createProduct(tokens.access_token, storeId, { name: `T6 Guard ${seq}` })
  await api('POST', `/api/v1/vendor/products/${p2.body.id}/publish`, { token: tokens.access_token })
  const guarded = await api('DELETE', `/api/v1/vendor/products/${p2.body.id}`, { token: tokens.access_token })
  assert.equal(guarded.status, 409)
  assert.equal(guarded.body.error.code, 'INVALID_STATUS_TRANSITION')
})

dbTest('media linking enforces ownership and approved status', async () => {
  const { user, tokens } = await registerAndLogin()
  const { user: otherUser, tokens: otherTokens } = await registerAndLogin()
  const vendor = await onboardVendor(tokens.access_token)
  await onboardVendor(otherTokens.access_token)
  const storeId = vendor.main_store.id

  const created = await createProduct(tokens.access_token, storeId, { name: `T6 Media ${seq}` })
  const productId = created.body.id

  // Unapproved media rejected.
  const pendingMedia = await insertMediaAsset({ ownerUserId: user.id, status: 'pending' })
  const pendingPut = await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: tokens.access_token,
    body: { items: [{ media_id: pendingMedia }] },
  })
  assert.equal(pendingPut.status, 400)
  assert.equal(pendingPut.body.error.code, 'MEDIA_NOT_ELIGIBLE')

  // Foreign-owned approved media rejected.
  const foreignMedia = await insertMediaAsset({ ownerUserId: otherUser.id, status: 'approved' })
  const foreignPut = await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: tokens.access_token,
    body: { items: [{ media_id: foreignMedia }] },
  })
  assert.equal(foreignPut.status, 400)

  // Store-owned approved media accepted.
  const storeMedia = await insertMediaAsset({ storeId, status: 'approved' })
  const okPut = await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: tokens.access_token,
    body: {
      items: [
        { media_id: storeMedia, sort_order: 1 },
        { media_id: await insertMediaAsset({ ownerUserId: user.id }), sort_order: 0, is_primary: true },
      ],
    },
  })
  assert.equal(okPut.status, 200, JSON.stringify(okPut.body))
  assert.equal(okPut.body.items.length, 2)
  const primary = okPut.body.items.find((i) => i.is_primary)
  assert.equal(primary.sort_order, 0)

  // Reorder/replace with empty list clears media.
  const cleared = await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: tokens.access_token,
    body: { items: [] },
  })
  assert.equal(cleared.status, 200)
  assert.equal(cleared.body.items.length, 0)
})

dbTest('product reporting creates reports rows', async () => {
  const { tokens: vendorToken } = await registerAndLogin()
  const vendor = await onboardVendor(vendorToken.access_token)
  const created = await createProduct(vendorToken.access_token, vendor.main_store.id, { name: `T6 Report ${seq}` })
  const productId = created.body.id

  const { tokens: reporterToken } = await registerAndLogin()
  const report = await api('POST', `/api/v1/products/${productId}/report`, {
    token: reporterToken.access_token,
    body: { reason: 'Misleading price', details: 'Price differs in store' },
  })
  assert.equal(report.status, 201, JSON.stringify(report.body))
  assert.equal(report.body.target_type, 'product')
  assert.equal(report.body.target_id, productId)
  assert.equal(report.body.status, 'open')

  const row = await pool.query('SELECT target_type, reason FROM reports WHERE id = $1', [report.body.id])
  assert.equal(row.rows[0].target_type, 'product')
  assert.equal(row.rows[0].reason, 'Misleading price')

  // Missing reason rejected; unknown product 404; anonymous 401.
  assert.equal((await api('POST', `/api/v1/products/${productId}/report`, {
    token: reporterToken.access_token,
    body: {},
  })).status, 400)
  assert.equal((await api('POST', '/api/v1/products/00000000-0000-0000-0000-000000000000/report', {
    token: reporterToken.access_token,
    body: { reason: 'x' },
  })).status, 404)
  assert.equal((await api('POST', `/api/v1/products/${productId}/report`, {
    body: { reason: 'x' },
  })).status, 401)
})

dbTest('admin bulk category delete: subcategories go together, used categories stay (DEC-0055)', async () => {
  const { user, tokens } = await registerAndLogin()
  const storeId = (await onboardVendor(tokens.access_token)).main_store.id
  await approveStore(storeId)
  const adminTok = await adminTokenFor(pool, TEST_JWT_SECRET, user.id)
  const remove = (body) => api('POST', '/api/v1/admin/categories/delete', { token: adminTok, body })
  assert.equal((await remove({ ids: [testCategoryId], reason: 'Not needed' })).status, 403)
  await makeAdmin(user.id)

  const parent = await api('POST', '/api/v1/admin/categories', { token: adminTok, body: { names: { en: `T6 Del Parent ${seq}`, fr: `Parent ${seq}` } } })
  assert.equal(parent.status, 201, JSON.stringify(parent.body))
  const child = await api('POST', '/api/v1/admin/categories', { token: adminTok, body: { names: { en: `T6 Del Child ${seq}`, fr: `Enfant ${seq}` }, parent_id: parent.body.id } })
  assert.equal(child.status, 201, JSON.stringify(child.body))
  const product = await createProduct(tokens.access_token, storeId)
  assert.equal(product.status, 201, JSON.stringify(product.body))

  assert.equal((await remove({ ids: [parent.body.id] })).status, 400)

  // A parent alone is kept (its subcategory stays); a used category is kept.
  const first = await remove({ ids: [parent.body.id, testCategoryId], reason: 'Clean-up test' })
  assert.equal(first.status, 200, JSON.stringify(first.body))
  assert.deepEqual(first.body.deleted, [])
  const why = Object.fromEntries(first.body.skipped.map((item) => [item.id, item.reason]))
  assert.match(why[parent.body.id], /subcategories/)
  assert.match(why[testCategoryId], /product/)

  // Parent and child together: child first, then parent.
  const both = await remove({ ids: [parent.body.id, child.body.id], reason: 'Clean-up test' })
  assert.deepEqual([...both.body.deleted].sort(), [parent.body.id, child.body.id].sort())
  assert.equal((await api('GET', `/api/v1/admin/categories/${parent.body.id}`, { token: adminTok })).status, 404)
  const audit = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'admin.category_deleted' AND target_id = $1`, [parent.body.id])
  assert.equal(audit.rows[0].metadata.reason, 'Clean-up test')
})

dbTest('select all categories: refused when more exist than were shown (DEC-0060)', async () => {
  const { user } = await registerAndLogin()
  await makeAdmin(user.id)
  const adminTok = await adminTokenFor(pool, TEST_JWT_SECRET, user.id)
  const count = Number((await pool.query('SELECT count(*) FROM categories')).rows[0].count)
  const result = await api('POST', '/api/v1/admin/categories/delete', { token: adminTok, body: { all: true, expected: count - 1, reason: 'Start over' } })
  assert.equal(result.status, 409, JSON.stringify(result.body))
  assert.equal(Number((await pool.query('SELECT count(*) FROM categories')).rows[0].count), count)
})
