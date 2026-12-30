import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import { formatPrice, parsePreviewPath, previewImageUrl, productPreview, storePreview } from '../dist/modules/discovery/link-preview.js'

const TEST_JWT_SECRET = 'discovery-test-jwt-secret'

let pool
let server
let baseUrl
let seq = 0
let plainCategoryId
let plainCategorySlug
let childCategoryId
let attrCategoryId

function uniqueEmail() {
  seq += 1
  return `t7-user-${Date.now()}-${seq}@example.test`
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
      display_name: `T7 User ${seq}`,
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
      business_name: `T7 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      business_description: 'Discovery test vendor',
      consents: { terms_accepted: true },
      ...overrides,
    },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  return created.body
}

/** Activates vendor + main store directly (bypasses the publish permission
 * flow — visibility rules under test are the public read gate). */
async function activateVendorStore(vendorId, storeId) {
  await pool.query(`UPDATE vendors SET status = 'active' WHERE id = $1`, [vendorId])
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])
}

async function createProduct(token, storeId, overrides = {}) {
  return api('POST', `/api/v1/vendor/stores/${storeId}/products`, {
    token,
    body: {
      name: `T7 Product ${seq}`,
      description: 'A test physical product',
      price_minor_units: 5000,
      category_id: plainCategoryId,
      attributes: {},
      ...overrides,
    },
  })
}

async function publishViaSql(productId, publishedAtSql = 'now()') {
  await pool.query(
    `UPDATE products SET status = 'published', published_at = ${publishedAtSql} WHERE id = $1`,
    [productId],
  )
}

async function insertMediaAsset({ storeId = null, status = 'approved', kind = 'image' } = {}) {
  const result = await pool.query(
    `INSERT INTO media_assets (provider, provider_public_id, secure_url, store_id, kind, status)
     VALUES ('cloudinary', $1, $2, $3, $4, $5)
     RETURNING id`,
    [
      `t7-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      `https://res.cloudinary.com/test/image/upload/t7-${seq}.jpg`,
      storeId,
      kind,
      status,
    ],
  )
  return result.rows[0].id
}

async function linkMedia(productId, mediaId, { sortOrder = 0, isPrimary = false } = {}) {
  await pool.query(
    `INSERT INTO product_media (product_id, media_id, sort_order, is_primary)
     VALUES ($1, $2, $3, $4)`,
    [productId, mediaId, sortOrder, isPrimary],
  )
}

/** Waits for the fire-and-forget metrics write to land. */
async function metricRow(categoryId) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const result = await pool.query(
      `SELECT requests, no_result FROM daily_discovery_metrics
       WHERE metric_date = CURRENT_DATE
         AND category_id IS NOT DISTINCT FROM $1`,
      [categoryId],
    )
    if (result.rows.length > 0) return result.rows[0]
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  return null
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
  const plain = await pool.query(
    `INSERT INTO categories (slug, names, is_physical_goods, allows_services)
     VALUES ($1, $2, true, false) RETURNING id`,
    [`t7-plain-${stamp}`, JSON.stringify({ en: 'T7 Plain', fr: 'Simple T7' })],
  )
  plainCategoryId = plain.rows[0].id
  plainCategorySlug = `t7-plain-${stamp}`

  const child = await pool.query(
    `INSERT INTO categories (slug, names, parent_id, is_physical_goods, allows_services)
     VALUES ($1, $2, $3, true, false) RETURNING id`,
    [`t7-child-${stamp}`, JSON.stringify({ en: 'T7 Child', fr: 'Enfant T7' }), plainCategoryId],
  )
  childCategoryId = child.rows[0].id

  const attr = await pool.query(
    `INSERT INTO categories (slug, names, is_physical_goods, allows_services)
     VALUES ($1, $2, true, false) RETURNING id`,
    [`t7-attr-${stamp}`, JSON.stringify({ en: 'T7 Attr', fr: 'Attribut T7' })],
  )
  attrCategoryId = attr.rows[0].id
  await pool.query(
    `INSERT INTO category_attribute_definitions
       (category_id, key, label, type, required, allowed_values, unit, sort_order, is_filterable, validation)
     VALUES
       ($1, 'material', '{"en":"Material","fr":"Matériau"}', 'enum', false, '["bamboo","ceramic","wood"]'::jsonb, NULL, 10, true, '{}'),
       ($1, 'weight',   '{"en":"Weight","fr":"Poids"}',     'decimal', false, NULL, 'kg', 20, false, '{"min":0,"max":100}')`,
    [attrCategoryId],
  )
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't7-user-%@example.test' AND deleted_at IS NULL`,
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
// Fixture: one active vendor/store with a spread of published products.
// ---------------------------------------------------------------------------

let fixture

async function ensureFixture() {
  if (fixture !== undefined) return fixture
  const { tokens } = await registerAndLogin()
  const onboarded = await onboardVendor(tokens.access_token, {
    business_name: `T7 Fixture ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
    contact: { whatsapp_e164: '+237699000001' },
  })
  const vendorId = onboarded.vendor.id
  const storeId = onboarded.main_store.id
  const storeSlug = onboarded.main_store.slug
  await activateVendorStore(vendorId, storeId)

  const products = {}
  const make = async (key, overrides) => {
    const created = await createProduct(tokens.access_token, storeId, overrides)
    assert.equal(created.status, 201, JSON.stringify(created.body))
    products[key] = created.body
    return created.body
  }

  products.board = await make('board', {
    name: 'T7 Bamboo Cutting Board',
    description: 'Handcrafted bamboo chopping board for kitchen use',
    price_minor_units: 4500,
    category_id: plainCategoryId,
    attributes: {},
  })
  await publishViaSql(products.board.id, `now() - interval '1 day'`)

  products.knife = await make('knife', {
    name: 'T7 Ceramic Knife Set',
    description: 'Three-piece ceramic kitchen knife set',
    price_minor_units: 12500,
    availability: 'out_of_stock',
    category_id: plainCategoryId,
    attributes: {},
  })
  await publishViaSql(products.knife.id, `now()`)

  products.childItem = await make('childItem', {
    name: 'T7 Child Category Item',
    description: 'Lives in the child category',
    price_minor_units: 8000,
    category_id: childCategoryId,
    attributes: {},
  })
  await publishViaSql(products.childItem.id, `now() - interval '2 days'`)

  products.usd = await make('usd', {
    name: 'T7 Imported Gadget',
    description: 'Priced in USD for currency filter tests',
    price_minor_units: 1999,
    currency: 'USD',
    category_id: plainCategoryId,
    attributes: {},
  })
  await publishViaSql(products.usd.id, `now() - interval '3 days'`)

  products.draft = await make('draft', {
    name: 'T7 Secret Draft Product',
    description: 'Must never appear publicly',
    price_minor_units: 100,
    category_id: plainCategoryId,
    attributes: {},
  })
  // stays draft

  fixture = { tokens, vendorId, storeId, storeSlug, products }
  return fixture
}

dbTest('public product list: visibility, filters, sort, pagination', async () => {
  const { storeSlug, products } = await ensureFixture()

  const all = await api('GET', `/api/v1/products?category=${plainCategorySlug}&limit=50`)
  assert.equal(all.status, 200, JSON.stringify(all.body))
  // Direct children only + default platform currency (XAF): board + knife.
  // childItem lives in a subcategory; usd is USD.
  assert.equal(all.body.total, 2)
  const slugs = all.body.items.map((i) => i.slug)
  assert.ok(slugs.includes(products.board.slug))
  assert.ok(!slugs.includes(products.draft.slug), 'draft must not appear')
  const item = all.body.items.find((i) => i.slug === products.board.slug)
  assert.equal(item.price.amount_minor, 4500)
  assert.equal(item.price.currency, 'XAF')
  assert.equal(item.sponsored, false)
  assert.equal(item.share_url, `/product/${products.board.slug}`)
  assert.equal(item.rating.average, null)
  assert.equal(item.rating.review_count, 0)
  assert.ok(item.store.slug === storeSlug)
  assert.ok(item.category.slug === plainCategorySlug)

  // include_subcategories pulls in the child-category product.
  const withSubs = await api('GET', `/api/v1/products?category=${plainCategorySlug}&include_subcategories=true&limit=50`)
  // board + knife + childItem are XAF; usd is still excluded by default currency.
  assert.equal(withSubs.body.total, 3)

  // Without subcategories and with XAF default: board, knife only (childItem is child cat, usd is USD).
  const xafOnly = await api('GET', `/api/v1/products?category=${plainCategorySlug}&limit=50`)
  assert.equal(xafOnly.body.total, 2)

  // Explicit currency override surfaces the USD product.
  const usd = await api('GET', `/api/v1/products?category=${plainCategorySlug}&currency=USD&limit=50`)
  assert.equal(usd.body.total, 1)
  assert.equal(usd.body.items[0].slug, products.usd.slug)

  // Price range (minor units).
  const cheap = await api('GET', `/api/v1/products?category=${plainCategorySlug}&currency=USD&min_price=1000&max_price=5000`)
  assert.equal(cheap.body.total, 1)
  const none = await api('GET', `/api/v1/products?category=${plainCategorySlug}&currency=USD&min_price=5000`)
  assert.equal(none.body.total, 0)
  assert.deepEqual(none.body.items, [])

  // Availability filter.
  const oos = await api('GET', `/api/v1/products?availability=out_of_stock&limit=50`)
  assert.ok(oos.body.items.every((i) => i.availability === 'out_of_stock'))
  assert.ok(oos.body.items.some((i) => i.slug === products.knife.slug))

  // Sort: price_asc puts the cheapest first within the fixture slice.
  const asc = await api('GET', `/api/v1/products?category=${plainCategorySlug}&include_subcategories=true&currency=XAF&sort=price_asc&limit=50`)
  assert.equal(asc.status, 200)
  const prices = asc.body.items.map((i) => i.price.amount_minor)
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b))

  const desc = await api('GET', `/api/v1/products?category=${plainCategorySlug}&include_subcategories=true&currency=XAF&sort=price_desc&limit=50`)
  const pricesDesc = desc.body.items.map((i) => i.price.amount_minor)
  assert.deepEqual(pricesDesc, [...pricesDesc].sort((a, b) => b - a))

  // newest: most recently published first (knife published_at = now()).
  const newest = await api('GET', `/api/v1/products?category=${plainCategorySlug}&include_subcategories=true&currency=XAF&sort=newest&limit=50`)
  assert.equal(newest.body.items[0].slug, products.knife.slug)

  // Invalid sort / limit rejected.
  const badSort = await api('GET', '/api/v1/products?sort=price_desc;DROP')
  assert.equal(badSort.status, 400)
  const badLimit = await api('GET', '/api/v1/products?limit=51')
  assert.equal(badLimit.status, 400)
  const badAvail = await api('GET', '/api/v1/products?availability=maybe')
  assert.equal(badAvail.status, 400)
  const badMinMax = await api('GET', '/api/v1/products?min_price=100&max_price=50')
  assert.equal(badMinMax.status, 400)

  // Pagination bounds: page 2 of limit 2.
  const page2 = await api('GET', `/api/v1/products?category=${plainCategorySlug}&include_subcategories=true&currency=XAF&limit=2&page=2`)
  assert.equal(page2.status, 200)
  assert.equal(page2.body.page, 2)
  assert.equal(page2.body.limit, 2)
  assert.equal(page2.body.items.length, 1) // 3 XAF items total in subtree
  assert.equal(page2.body.has_next, false)

  // Unknown category slug -> clean empty page.
  const unknownCat = await api('GET', '/api/v1/products?category=no-such-category-t7')
  assert.equal(unknownCat.status, 200)
  assert.equal(unknownCat.body.total, 0)
  assert.deepEqual(unknownCat.body.items, [])
})

dbTest('attribute filters: filterable-only keys, equality matching, OR values', async () => {
  const { tokens, storeId } = await ensureFixture()
  const slugRow = await pool.query('SELECT slug FROM categories WHERE id = $1', [attrCategoryId])
  const attrSlug = slugRow.rows[0].slug

  const make = async (name, attributes) => {
    const created = await createProduct(tokens.access_token, storeId, {
      name,
      description: 'Attribute filter fixture',
      price_minor_units: 3000,
      category_id: attrCategoryId,
      attributes,
    })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    await publishViaSql(created.body.id)
    return created.body
  }
  const bamboo = await make('T7 AttrFilter Bamboo', { material: 'bamboo', weight: '2' })
  const ceramic = await make('T7 AttrFilter Ceramic', { material: 'ceramic', weight: '0.5' })
  const noAttr = await make('T7 AttrFilter Bare', {})

  // Category-scoped equality filter.
  const bambooOnly = await api('GET', `/api/v1/products?category=${attrSlug}&attr%5Bmaterial%5D=bamboo&limit=50`)
  assert.equal(bambooOnly.status, 200, JSON.stringify(bambooOnly.body))
  const bambooSlugs = bambooOnly.body.items.map((i) => i.slug)
  assert.ok(bambooSlugs.includes(bamboo.slug))
  assert.ok(!bambooSlugs.includes(ceramic.slug))
  assert.ok(!bambooSlugs.includes(noAttr.slug), 'products without the attribute must not match')

  // Repeated param = OR within the key.
  const either = await api('GET', `/api/v1/products?category=${attrSlug}&attr%5Bmaterial%5D=bamboo&attr%5Bmaterial%5D=ceramic&limit=50`)
  assert.equal(either.status, 200)
  const eitherSlugs = either.body.items.map((i) => i.slug)
  assert.ok(eitherSlugs.includes(bamboo.slug))
  assert.ok(eitherSlugs.includes(ceramic.slug))
  assert.ok(!eitherSlugs.includes(noAttr.slug))

  // Non-filterable definition key rejected.
  const weightFilter = await api('GET', `/api/v1/products?category=${attrSlug}&attr%5Bweight%5D=2`)
  assert.equal(weightFilter.status, 400)

  // Category scope also validates values against the schema: 'plastic' is not
  // an allowed enum value for `material`.
  const badEnum = await api('GET', `/api/v1/products?category=${attrSlug}&attr%5Bmaterial%5D=plastic`)
  assert.equal(badEnum.status, 400)

  // Unknown key rejected (category scope and global scope).
  const bogusCat = await api('GET', `/api/v1/products?category=${attrSlug}&attr%5Bbogus%5D=x`)
  assert.equal(bogusCat.status, 400)
  const bogusGlobal = await api('GET', '/api/v1/products?attr%5Bbogus%5D=x')
  assert.equal(bogusGlobal.status, 400)

  // Global scope (no category): filterable keys validated taxonomy-wide.
  const global = await api('GET', '/api/v1/products?attr%5Bmaterial%5D=ceramic&limit=50')
  assert.equal(global.status, 200)
  assert.ok(global.body.items.every((i) => i.slug !== noAttr.slug))
  assert.ok(global.body.items.some((i) => i.slug === ceramic.slug))

  // Malformed attr param name ignored (not an attr[...] filter).
  const malformed = await api('GET', '/api/v1/products?attr=material')
  assert.equal(malformed.status, 200)
})

dbTest('public product detail: projection, attributes, variants, media, 404 rules', async () => {
  const { tokens, storeId, products } = await ensureFixture()

  // Attribute-bearing product in the attr category.
  const attrProduct = await createProduct(tokens.access_token, storeId, {
    name: 'T7 Attribute Showcase',
    description: 'Renders category attribute definitions',
    price_minor_units: 9900,
    category_id: attrCategoryId,
    attributes: { material: 'bamboo', weight: '1.5' },
  })
  assert.equal(attrProduct.status, 201, JSON.stringify(attrProduct.body))
  await publishViaSql(attrProduct.body.id)

  // Variant + approved media.
  const variantSku = `T7-VAR-${Date.now()}-${seq}`
  await pool.query(
    `INSERT INTO product_variants (product_id, sku, option_values, price_minor_units, currency, availability, sort_order)
     VALUES ($1, $2, '{"size":"L"}'::jsonb, 10500, 'XAF', 'available', 1)`,
    [attrProduct.body.id, variantSku],
  )
  const mediaA = await insertMediaAsset({ storeId })
  const mediaB = await insertMediaAsset({ storeId })
  const pendingMedia = await insertMediaAsset({ storeId, status: 'pending' })
  await linkMedia(attrProduct.body.id, mediaB, { sortOrder: 2, isPrimary: false })
  await linkMedia(attrProduct.body.id, mediaA, { sortOrder: 1, isPrimary: true })
  await linkMedia(attrProduct.body.id, pendingMedia, { sortOrder: 0, isPrimary: false })

  const detail = await api('GET', `/api/v1/products/${attrProduct.body.slug}`)
  assert.equal(detail.status, 200, JSON.stringify(detail.body))
  assert.equal(detail.body.slug, attrProduct.body.slug)
  assert.equal(detail.body.description, 'Renders category attribute definitions')
  assert.equal(detail.body.share_url, `/product/${attrProduct.body.slug}`)
  assert.equal(detail.body.rating.average, null)
  assert.equal(detail.body.rating.review_count, 0)
  assert.ok(detail.body.freshness.published_at !== null)
  assert.ok(detail.body.freshness.updated_at !== null)

  // Attributes rendered against defs: labels + enum allowed_values + unit.
  const attrs = Object.fromEntries(detail.body.attributes.map((a) => [a.key, a]))
  assert.equal(attrs.material.label.en, 'Material')
  assert.equal(attrs.material.value, 'bamboo')
  assert.equal(attrs.weight.unit, 'kg')
  assert.equal(attrs.weight.value, 1.5)

  // Variants: public fields only.
  assert.equal(detail.body.variants.length, 1)
  assert.equal(detail.body.variants[0].sku, variantSku)
  assert.equal(detail.body.variants[0].price.amount_minor, 10500)

  // Media: approved only, primary first.
  assert.equal(detail.body.media.length, 2)
  assert.equal(detail.body.media[0].is_primary, true)
  assert.equal(detail.body.media[0].media_id, mediaA)
  assert.ok(!detail.body.media.some((m) => m.media_id === pendingMedia))

  // Store summary includes public WhatsApp contact + share path.
  assert.equal(detail.body.store.whatsapp_e164, '+237699000001')
  assert.equal(detail.body.store.share_url, `/store/${detail.body.store.slug}`)
  // DEC-0007 / TP-0804: trust statuses stay separate on the product page too.
  assert.deepEqual(detail.body.store.trust, {
    verification_status: 'unverified',
    certification_status: 'none',
  })

  // Lookup by UUID works too.
  const byId = await api('GET', `/api/v1/products/${attrProduct.body.id}`)
  assert.equal(byId.status, 200)
  assert.equal(byId.body.id, attrProduct.body.id)

  // Draft -> 404; suspended store -> 404; unknown -> 404.
  const draftDetail = await api('GET', `/api/v1/products/${products.draft.slug}`)
  assert.equal(draftDetail.status, 404)
  const missing = await api('GET', '/api/v1/products/does-not-exist-t7')
  assert.equal(missing.status, 404)
})

dbTest('suspended store hides its published products everywhere', async () => {
  const { tokens: tokens2 } = await registerAndLogin()
  const onboarded2 = await onboardVendor(tokens2.access_token, { business_name: `T7 Suspended ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}` })
  await activateVendorStore(onboarded2.vendor.id, onboarded2.main_store.id)
  const created = await createProduct(tokens2.access_token, onboarded2.main_store.id, {
    name: 'T7 Suspended Store Product',
    description: 'Visible only while store is active',
    price_minor_units: 7000,
    category_id: plainCategoryId,
    attributes: {},
  })
  assert.equal(created.status, 201)
  await publishViaSql(created.body.id)

  const visible = await api('GET', `/api/v1/products/${created.body.slug}`)
  assert.equal(visible.status, 200)

  await pool.query(`UPDATE stores SET status = 'suspended' WHERE id = $1`, [onboarded2.main_store.id])
  try {
    const hidden = await api('GET', `/api/v1/products/${created.body.slug}`)
    assert.equal(hidden.status, 404)
    const list = await api('GET', `/api/v1/products?q=${encodeURIComponent('Suspended Store Product')}`)
    assert.ok(!list.body.items.some((i) => i.slug === created.body.slug))
    const storeProducts = await api('GET', `/api/v1/stores/${onboarded2.main_store.slug}/products`)
    assert.equal(storeProducts.status, 404)
  } finally {
    await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [onboarded2.main_store.id])
  }
})

dbTest('search: product/store relevance, types, no-result, rate limit', async () => {
  const { storeSlug } = await ensureFixture()

  const productsOnly = await api('GET', '/api/v1/search?q=bamboo&type=products')
  assert.equal(productsOnly.status, 200, JSON.stringify(productsOnly.body))
  assert.ok(productsOnly.body.items.length >= 1)
  assert.ok(productsOnly.body.items.every((i) => i.slug !== undefined))

  const storesOnly = await api('GET', `/api/v1/search?q=${encodeURIComponent('T7 Fixture')}&type=stores`)
  assert.equal(storesOnly.status, 200)
  assert.ok(storesOnly.body.items.some((i) => i.slug === storeSlug))
  assert.equal(storesOnly.body.items[0].kind, 'store')
  assert.equal(storesOnly.body.items[0].share_url, `/store/${storeSlug}`)

  const all = await api('GET', '/api/v1/search?q=bamboo&type=all')
  assert.equal(all.status, 200)
  assert.ok(all.body.products.items.length >= 1)
  assert.ok(Array.isArray(all.body.stores.items))

  const none = await api('GET', '/api/v1/search?q=zzzz-no-such-thing-t7&type=all')
  assert.equal(none.status, 200)
  assert.equal(none.body.products.total, 0)
  assert.deepEqual(none.body.products.items, [])

  const missingQ = await api('GET', '/api/v1/search?type=products')
  assert.equal(missingQ.status, 400)
  const badType = await api('GET', '/api/v1/search?q=test&type=everything')
  assert.equal(badType.status, 400)

  // Rate limit: 30/min per IP on /search.
  let lastStatus = 0
  for (let i = 0; i < 31; i += 1) {
    const res = await api('GET', `/api/v1/search?q=ratelimit-probe-${i}&type=products`)
    lastStatus = res.status
  }
  assert.equal(lastStatus, 429)
})

dbTest('store products endpoint + collections + metrics', async () => {
  const { storeSlug, products } = await ensureFixture()

  const storeProducts = await api('GET', `/api/v1/stores/${storeSlug}/products?limit=50`)
  assert.equal(storeProducts.status, 200, JSON.stringify(storeProducts.body))
  const slugs = storeProducts.body.items.map((i) => i.slug)
  assert.ok(slugs.includes(products.board.slug))
  assert.ok(slugs.includes(products.knife.slug))
  assert.ok(!slugs.includes(products.draft.slug))
  // USD product excluded by default platform currency (XAF).
  assert.ok(!slugs.includes(products.usd.slug))

  const usdOnly = await api('GET', `/api/v1/stores/${storeSlug}/products?currency=USD`)
  assert.equal(usdOnly.body.total, 1)

  // Draft store -> 404 (create a fresh draft vendor).
  const { tokens: tokens3 } = await registerAndLogin()
  const draftVendor = await onboardVendor(tokens3.access_token, { business_name: `T7 Draft ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}` })
  const draftStoreSlug = draftVendor.main_store.slug
  const draftStoreProducts = await api('GET', `/api/v1/stores/${draftStoreSlug}/products`)
  assert.equal(draftStoreProducts.status, 404)

  // Collections.
  const fresh = await api('GET', '/api/v1/collections/new?limit=50')
  assert.equal(fresh.status, 200)
  assert.equal(fresh.body.collection, 'new')
  assert.equal(fresh.body.rule, 'published_at_desc')
  assert.ok(fresh.body.items.every((i) => i.sponsored === false))
  assert.ok(fresh.body.items.some((i) => i.slug === products.knife.slug))

  const trending = await api('GET', '/api/v1/collections/trending?limit=50')
  assert.equal(trending.status, 200)
  assert.equal(trending.body.collection, 'trending')
  // Trending ranks by 14-day engagement decayed by age, then recency.
  assert.equal(trending.body.rule, 'engagement_14d_decayed_by_age_then_recency')
  assert.equal(trending.body.sponsored_slots_reserved, true)

  const badCollection = await api('GET', '/api/v1/collections/hot')
  assert.equal(badCollection.status, 404)

  // Metrics: category-scoped counter for the earlier category-filtered list
  // call, and the NULL-category counter for search no-results.
  const catMetric = await metricRow(plainCategoryId)
  assert.ok(catMetric !== null, 'expected a daily_discovery_metrics row for the category')
  assert.ok(Number(catMetric.requests) >= 1)

  const allMetric = await metricRow(null)
  assert.ok(allMetric !== null, 'expected a daily_discovery_metrics row for uncategorized requests')
  assert.ok(Number(allMetric.no_result) >= 1, 'no-result search should increment no_result')
})

// ---------------------------------------------------------------------------
// Link previews for shared links (DEC-0059).
// ---------------------------------------------------------------------------

dbTest('link preview: product photo, store cover fallback, public items only', async () => {
  const { tokens } = await registerAndLogin()
  const onboarded = await onboardVendor(tokens.access_token, {
    business_name: `T7 Preview ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    business_description: 'Handmade kitchenware from Douala',
  })
  const storeId = onboarded.main_store.id
  const storeSlug = onboarded.main_store.slug
  await activateVendorStore(onboarded.vendor.id, storeId)

  const withPhoto = await createProduct(tokens.access_token, storeId, {
    name: 'T7 Preview Woven Basket',
    description: 'A large woven basket for the market & home <b>sturdy</b>',
    price_minor_units: 15000,
  })
  assert.equal(withPhoto.status, 201, JSON.stringify(withPhoto.body))
  await publishViaSql(withPhoto.body.id)
  await linkMedia(withPhoto.body.id, await insertMediaAsset({ storeId }), { isPrimary: true })

  const noPhoto = await createProduct(tokens.access_token, storeId, {
    name: 'T7 Preview Clay Pot', price_minor_units: 4000, availability: 'out_of_stock',
  })
  await publishViaSql(noPhoto.body.id)
  const draft = await createProduct(tokens.access_token, storeId, { name: 'T7 Preview Draft' })

  // Product with its own photo: a 1200 × 630 JPEG card from Cloudinary.
  const product = await api('GET', `/api/v1/link-preview?path=${encodeURIComponent(`/product/${withPhoto.body.slug}`)}`)
  assert.equal(product.status, 200, JSON.stringify(product.body))
  assert.equal(product.body.kind, 'product')
  assert.equal(product.body.path, `/product/${withPhoto.body.slug}`)
  assert.equal(product.body.title, 'T7 Preview Woven Basket')
  assert.match(product.body.description, /^15 000 XAF · /)
  assert.match(product.body.description, /A large woven basket/)
  assert.match(product.body.image.url, /^https:\/\/res\.cloudinary\.com\/test\/image\/upload\/c_fill,g_auto,w_1200,h_630,b_white,q_auto:good,f_jpg\/t7-/)
  assert.equal(product.body.image.width, 1200)
  assert.equal(product.body.image.height, 630)
  assert.match(product.headers.get('cache-control') ?? '', /public/)

  // No store images yet: no image, so the web server uses the SiMBBiZ card.
  const bare = await api('GET', `/api/v1/link-preview?path=/product/${noPhoto.body.slug}`)
  assert.equal(bare.status, 200)
  assert.equal(bare.body.image, null)
  assert.match(bare.body.description, /Out of stock/)

  // With a store cover, a product without a photo shows the cover.
  const banner = await insertMediaAsset({ storeId })
  await pool.query('UPDATE stores SET banner_media_id = $1 WHERE id = $2', [banner, storeId])
  const covered = await api('GET', `/api/v1/link-preview?path=/product/${noPhoto.body.slug}`)
  assert.equal(covered.body.image.width, 1200)

  // The store itself: name, product count, cover.
  const store = await api('GET', `/api/v1/link-preview?path=/store/${storeSlug}/`)
  assert.equal(store.status, 200, JSON.stringify(store.body))
  assert.equal(store.body.kind, 'store')
  assert.equal(store.body.path, `/store/${storeSlug}`)
  assert.match(store.body.description, /^2 products/)
  assert.match(store.body.image.url, /w_1200,h_630/)

  // Not public, unknown, or not a product/store page: 404, nothing revealed.
  for (const path of [`/product/${draft.body.slug}`, '/product/no-such-thing', '/store/no-such-store', '/account', '/product/../admin', '']) {
    const missing = await api('GET', `/api/v1/link-preview?path=${encodeURIComponent(path)}`)
    assert.equal(missing.status, 404, `${path} → ${missing.status}`)
  }
  await pool.query(`UPDATE stores SET visibility = 'draft' WHERE id = $1`, [storeId])
  const hidden = await api('GET', `/api/v1/link-preview?path=/store/${storeSlug}`)
  assert.equal(hidden.status, 404)
})

test('link preview helpers: paths, Cloudinary cards, text length, store wording', () => {
  assert.deepEqual(parsePreviewPath('/product/abc-1'), { kind: 'product', slug: 'abc-1' })
  for (const bad of ['/product/a/b', '/product/%2e%2e', '/product/', '/vendor/x', 42, undefined]) assert.equal(parsePreviewPath(bad), null)
  assert.deepEqual(previewImageUrl('https://example.org/a.jpg', 'wide'), { url: 'https://example.org/a.jpg', width: null, height: null })
  assert.match(previewImageUrl('https://res.cloudinary.com/x/image/upload/v1/f/a.png', 'square').url, /upload\/c_fill,g_auto,w_600,h_600,b_white,q_auto:good,f_jpg\/v1\/f\/a\.png$/)
  assert.equal(formatPrice(1999, 'USD'), '19.99 USD')
  assert.equal(formatPrice(1500000, 'XAF'), '1 500 000 XAF')
  const product = productPreview({
    slug: 's', name: 'N', description: 'word '.repeat(80), price_minor_units: 1000, currency: 'XAF', availability: 'available',
    store_name: 'Shop', store_logo_url: 'https://res.cloudinary.com/x/image/upload/logo.png', image_url: null, image_kind: null,
  }, null)
  assert.ok(product.description.length <= 181, `description is ${product.description.length} characters`)
  assert.ok(product.description.endsWith('…'))
  assert.equal(product.image.width, 600, 'the store logo stands in, as a square')
  const store = storePreview({ slug: 'st', name: 'Ama Shop', description: null, is_main: true, city: 'Douala', area: null, country: 'CM', banner_url: null, logo_url: null, published_product_count: 1 })
  assert.equal(store.description, '1 product · Douala, Cameroon — Browse Ama Shop on SiMBBiZ and contact the store directly.')
  assert.equal(store.image, null)
})
