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
const TEST_JWT_SECRET = 'experience-test-jwt-secret'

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
  return `t17-user-${Date.now()}-${seq}@example.test`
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
      display_name: `T17 User ${seq}`,
      locale: 'en',
      ...overrides,
    },
  })
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  return { user: registered.body.user, tokens: registered.body.tokens }
}

async function onboard(token, overrides = {}) {
  return api('POST', '/api/v1/vendor/onboarding', {
    token,
    body: {
      business_name: `T17 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      business_description: 'Test vendor business',
      consents: { terms_accepted: true },
      ...overrides,
    },
  })
}

async function setVendorStatus(vendorId, status) {
  await pool.query('UPDATE vendors SET status = $2 WHERE id = $1', [vendorId, status])
}

async function seedActiveStore() {
  const { user, tokens } = await registerAndLogin()
  const created = await onboard(tokens.access_token, { business_name: `T17 Store ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}` })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  await setVendorStatus(created.body.vendor.id, 'active')
  const storeId = created.body.main_store.id
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])
  return { user, token: tokens.access_token, vendorId: created.body.vendor.id, storeId, storeSlug: created.body.main_store.slug }
}

async function insertMediaAsset({ storeId = null, ownerUserId = null, status = 'approved', kind = 'image' } = {}) {
  const result = await pool.query(
    `INSERT INTO media_assets (provider, provider_public_id, secure_url, owner_user_id, store_id, kind, status)
     VALUES ('cloudinary', $1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      `t17-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      `https://res.cloudinary.com/test/image/upload/t17-${seq}.${kind === 'video' ? 'mp4' : 'jpg'}`,
      ownerUserId,
      storeId,
      kind,
      status,
    ],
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
  const cat = await pool.query(
    `SELECT id FROM categories
     WHERE is_active AND is_physical_goods AND NOT allows_services
     ORDER BY slug LIMIT 1`,
  )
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
       WHERE email LIKE 't17-user-%@example.test' AND deleted_at IS NULL`,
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

async function seedProduct(storeId) {
  const product = await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, price_minor_units, currency, status, published_at)
     VALUES ($1, $2, $3, $4, 5000, 'XAF', 'published', now())
     RETURNING id, slug`,
    [storeId, categoryId, `T17 Product ${seq}`, `t17-product-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 6)}`],
  )
  return product.rows[0]
}

dbTest('engagement state reflects the viewer and like notifies the store owner', async () => {
  const vendor = await seedActiveStore()
  const product = await seedProduct(vendor.storeId)
  const viewer = await registerAndLogin()
  const token = viewer.tokens.access_token

  const before = await api('GET', `/api/v1/users/me/engagement-state?products=${product.id}&stores=${vendor.storeId}`, { token })
  assert.equal(before.status, 200)
  assert.deepEqual(before.body.liked_products, [])
  assert.deepEqual(before.body.following_stores, [])

  assert.equal((await api('POST', '/api/v1/likes', { token, body: { target_type: 'product', target_id: product.id } })).status, 201)
  assert.equal((await api('PUT', `/api/v1/stores/${vendor.storeId}/follow`, { token })).status, 201)
  assert.equal((await api('PUT', '/api/v1/saves', { token, body: { target_type: 'product', target_id: product.id } })).status, 201)

  const afterState = await api('GET', `/api/v1/users/me/engagement-state?products=${product.id}&stores=${vendor.storeId}`, { token })
  assert.deepEqual(afterState.body.liked_products, [product.id])
  assert.deepEqual(afterState.body.saved_products, [product.id])
  assert.deepEqual(afterState.body.following_stores, [vendor.storeId])

  const bad = await api('GET', '/api/v1/users/me/engagement-state?products=nope', { token })
  assert.equal(bad.status, 400)
  const anon = await api('GET', `/api/v1/users/me/engagement-state?products=${product.id}`)
  assert.equal(anon.status, 401)

  const ownerNotes = await api('GET', '/api/v1/notifications', { token: vendor.token })
  const types = ownerNotes.body.items.map((n) => n.type)
  assert.ok(types.includes('product.liked'))
  assert.ok(types.includes('store.followed'))
  const followed = ownerNotes.body.items.find((n) => n.type === 'store.followed')
  assert.ok(followed.link.startsWith('/store/'), followed.link)
})

dbTest('publishing a product notifies store followers once per day', async () => {
  const vendor = await seedActiveStore()
  const viewer = await registerAndLogin()
  await api('PUT', `/api/v1/stores/${vendor.storeId}/follow`, { token: viewer.tokens.access_token })
  const mediaId = await insertMediaAsset({ storeId: vendor.storeId, ownerUserId: vendor.user.id })

  const created = await api('POST', `/api/v1/vendor/stores/${vendor.storeId}/products`, {
    token: vendor.token,
    body: { name: `T17 Publish ${seq}`, description: 'A physical test product.', price_minor_units: 1000, currency: 'XAF', category_id: categoryId },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  const productId = created.body.id ?? created.body.product?.id
  await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: vendor.token,
    body: { items: [{ media_id: mediaId, is_primary: true }] },
  })
  // Force the reviewed state so the publish edge runs the follower fan-out.
  await pool.query(`UPDATE products SET status = 'pending_review' WHERE id = $1`, [productId])
  const published = await api('POST', `/api/v1/vendor/products/${productId}/publish`, { token: vendor.token })
  assert.equal(published.status, 200, JSON.stringify(published.body))
  const notes = await api('GET', '/api/v1/notifications', { token: viewer.tokens.access_token })
  const newProduct = notes.body.items.filter((n) => n.type === 'store.new_product')
  assert.equal(newProduct.length, 1)
  assert.ok(newProduct[0].link.startsWith('/product/'))
})

dbTest('change password rotates the session; sessions list and revoke-others', async () => {
  const { user, tokens } = await registerAndLogin()
  const second = await api('POST', '/api/v1/auth/login', { body: { identifier: user.email, password: 'Str0ngPassw0rd!' } })
  assert.equal(second.status, 200)

  const list = await api('GET', '/api/v1/users/me/sessions', { token: tokens.access_token })
  assert.equal(list.status, 200)
  assert.ok(list.body.items.length >= 2)

  const revoke = await api('POST', '/api/v1/users/me/sessions/revoke-others', {
    token: tokens.access_token,
    body: { refresh_token: tokens.refresh_token },
  })
  assert.equal(revoke.status, 200)
  assert.ok(revoke.body.revoked >= 1)
  const refreshOther = await api('POST', '/api/v1/auth/refresh', { body: { refresh_token: second.body.tokens.refresh_token } })
  assert.equal(refreshOther.status, 401)

  const wrong = await api('POST', '/api/v1/users/me/password', {
    token: tokens.access_token,
    body: { current_password: 'WrongPassw0rd!', new_password: 'An0therStr0ng!' },
  })
  assert.equal(wrong.status, 400)
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS')

  const weak = await api('POST', '/api/v1/users/me/password', {
    token: tokens.access_token,
    body: { current_password: 'Str0ngPassw0rd!', new_password: 'short' },
  })
  assert.equal(weak.status, 400)

  const changed = await api('POST', '/api/v1/users/me/password', {
    token: tokens.access_token,
    body: { current_password: 'Str0ngPassw0rd!', new_password: 'An0therStr0ng!' },
  })
  assert.equal(changed.status, 200, JSON.stringify(changed.body))
  assert.ok(typeof changed.body.tokens.access_token === 'string')

  const oldToken = await api('GET', '/api/v1/auth/me', { token: tokens.access_token })
  assert.equal(oldToken.status, 401)
  const newToken = await api('GET', '/api/v1/auth/me', { token: changed.body.tokens.access_token })
  assert.equal(newToken.status, 200)
  const relogin = await api('POST', '/api/v1/auth/login', { body: { identifier: user.email, password: 'An0therStr0ng!' } })
  assert.equal(relogin.status, 200)
})

dbTest('avatar: only own image uploads; approved avatar exposes avatar_url', async () => {
  const { user, tokens } = await registerAndLogin()
  const other = await registerAndLogin()
  const own = await insertMediaAsset({ ownerUserId: user.id, kind: 'image' })
  const foreign = await insertMediaAsset({ ownerUserId: other.user.id, kind: 'image' })

  const rejected = await api('PATCH', '/api/v1/users/me', { token: tokens.access_token, body: { avatar_media_id: foreign } })
  assert.equal(rejected.status, 400)

  const set = await api('PATCH', '/api/v1/users/me', { token: tokens.access_token, body: { avatar_media_id: own } })
  assert.equal(set.status, 200, JSON.stringify(set.body))
  assert.equal(set.body.avatar_media_id, own)
  assert.ok(typeof set.body.avatar_url === 'string')

  const cleared = await api('PATCH', '/api/v1/users/me', { token: tokens.access_token, body: { avatar_media_id: null } })
  assert.equal(cleared.status, 200)
  assert.equal(cleared.body.avatar_url, null)
})

dbTest('store directory and trending collection rule', async () => {
  await seedActiveStore()
  const stores = await api('GET', '/api/v1/stores?sort=popular&limit=5')
  assert.equal(stores.status, 200)
  assert.ok(Array.isArray(stores.body.items))
  assert.ok(stores.body.items.every((item) => typeof item.follower_count === 'number'))
  const badSort = await api('GET', '/api/v1/stores?sort=random')
  assert.equal(badSort.status, 400)

  const trending = await api('GET', '/api/v1/collections/trending?limit=5')
  assert.equal(trending.status, 200)
  assert.equal(trending.body.rule, 'engagement_14d_decayed_by_age_then_recency')
})

async function follow(token, storeId) {
  const res = await api('PUT', `/api/v1/stores/${storeId}/follow`, { token })
  assert.ok(res.status === 201 || res.status === 200, JSON.stringify(res.body))
}

dbTest('placements: photo reels, community-only, validation', async () => {
  const { token, storeId } = await seedActiveStore()
  const imageId = await insertMediaAsset({ storeId, kind: 'image' })

  const photoReel = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: '', media_ids: [imageId], placements: ['reels', 'community'] },
  })
  assert.equal(photoReel.status, 201, JSON.stringify(photoReel.body))
  assert.deepEqual(photoReel.body.post.placements, ['community', 'reels'])

  const reels = await api('GET', '/api/v1/posts/reels?limit=100')
  assert.ok(reels.body.items.some((item) => item.id === photoReel.body.post.id))

  // Reels require visual media; posts require a caption or media.
  const textReel = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: 'just text', placements: ['reels'] },
  })
  assert.equal(textReel.status, 400)
  const nothing = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, { token, body: { body: '' } })
  assert.equal(nothing.status, 400)
  const badPlacement = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: 'x', placements: ['homepage'] },
  })
  assert.equal(badPlacement.status, 400)
  const badBackground = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: 'x', placements: ['status'], background: 'neon' },
  })
  assert.equal(badBackground.status, 400)
})

dbTest('statuses: 24h window, following rail, seen state, aggregate views only', async () => {
  const vendor = await seedActiveStore()
  const viewer = await registerAndLogin()
  const stranger = await registerAndLogin()
  await follow(viewer.tokens.access_token, vendor.storeId)

  const status = await api('POST', `/api/v1/vendor/stores/${vendor.storeId}/posts`, {
    token: vendor.token,
    body: { body: 'New stock today', placements: ['status'], background: 'violet' },
  })
  assert.equal(status.status, 201, JSON.stringify(status.body))
  assert.ok(status.body.post.status_expires_at !== null)
  const expiresIn = Date.parse(status.body.post.status_expires_at) - Date.now()
  assert.ok(expiresIn > 23 * 3600_000 && expiresIn <= 24 * 3600_000 + 5000)

  // Status-only posts never enter the community feed.
  const feed = await api('GET', `/api/v1/posts?store_id=${vendor.storeId}`)
  assert.ok(!feed.body.items.some((item) => item.id === status.body.post.id))

  const publicStatuses = await api('GET', `/api/v1/statuses?store_id=${vendor.storeId}`)
  assert.equal(publicStatuses.status, 200)
  assert.ok(publicStatuses.body.items.some((item) => item.id === status.body.post.id))

  const rail = await api('GET', '/api/v1/users/me/statuses', { token: viewer.tokens.access_token })
  assert.equal(rail.status, 200)
  const group = rail.body.groups.find((g) => g.store.id === vendor.storeId)
  assert.ok(group !== undefined)
  assert.equal(group.has_unseen, true)
  assert.equal(group.items[0].seen, false)

  const strangerRail = await api('GET', '/api/v1/users/me/statuses', { token: stranger.tokens.access_token })
  assert.ok(!strangerRail.body.groups.some((g) => g.store.id === vendor.storeId))

  const anonRail = await api('GET', '/api/v1/users/me/statuses')
  assert.equal(anonRail.status, 401)

  const viewed = await api('POST', `/api/v1/statuses/${status.body.post.id}/view`, { token: viewer.tokens.access_token })
  assert.equal(viewed.status, 200)
  const again = await api('POST', `/api/v1/statuses/${status.body.post.id}/view`, { token: viewer.tokens.access_token })
  assert.equal(again.status, 200)
  const railAfter = await api('GET', '/api/v1/users/me/statuses', { token: viewer.tokens.access_token })
  const groupAfter = railAfter.body.groups.find((g) => g.store.id === vendor.storeId)
  assert.equal(groupAfter.has_unseen, false)

  const mine = await api('GET', `/api/v1/vendor/stores/${vendor.storeId}/posts?placement=status&active=true`, { token: vendor.token })
  assert.equal(mine.status, 200)
  const own = mine.body.items.find((item) => item.id === status.body.post.id)
  assert.equal(own.view_count, 1)
  assert.equal(JSON.stringify(own).includes(viewer.user.id), false)

  // Expired status: gone from the rail, the store list and view tracking.
  await pool.query(`UPDATE posts SET status_expires_at = now() - interval '1 minute' WHERE id = $1`, [status.body.post.id])
  const expiredRail = await api('GET', '/api/v1/users/me/statuses', { token: viewer.tokens.access_token })
  assert.ok(!expiredRail.body.groups.some((g) => g.store.id === vendor.storeId))
  const expiredView = await api('POST', `/api/v1/statuses/${status.body.post.id}/view`, { token: viewer.tokens.access_token })
  assert.equal(expiredView.status, 404)
  const expiredDetail = await api('GET', `/api/v1/posts/${status.body.post.id}`)
  assert.equal(expiredDetail.status, 404)
})

dbTest('following feed + follower notifications for new posts', async () => {
  const vendor = await seedActiveStore()
  const other = await seedActiveStore()
  const viewer = await registerAndLogin()
  await follow(viewer.tokens.access_token, vendor.storeId)

  const post = await api('POST', `/api/v1/vendor/stores/${vendor.storeId}/posts`, {
    token: vendor.token,
    body: { body: 'Fresh arrivals' },
  })
  assert.equal(post.status, 201)
  const otherPost = await api('POST', `/api/v1/vendor/stores/${other.storeId}/posts`, {
    token: other.token,
    body: { body: 'Not followed' },
  })
  assert.equal(otherPost.status, 201)

  const feed = await api('GET', '/api/v1/users/me/feed/posts', { token: viewer.tokens.access_token })
  assert.equal(feed.status, 200)
  assert.ok(feed.body.items.some((item) => item.id === post.body.post.id))
  assert.ok(!feed.body.items.some((item) => item.id === otherPost.body.post.id))
  assert.equal(typeof feed.body.pagination.has_next, 'boolean')

  const second = await api('POST', `/api/v1/vendor/stores/${vendor.storeId}/posts`, {
    token: vendor.token,
    body: { body: 'Second post same day' },
  })
  assert.equal(second.status, 201)
  const notifications = await api('GET', '/api/v1/notifications', { token: viewer.tokens.access_token })
  const newPost = notifications.body.items.filter((n) => n.type === 'store.new_post')
  assert.equal(newPost.length, 1, 'one new-post notice per store per day')

  const products = await api('GET', '/api/v1/users/me/feed/products', { token: viewer.tokens.access_token })
  assert.equal(products.status, 200)
  assert.ok(Array.isArray(products.body.items))
})

dbTest('popular product sort ranks by engagement and lists engagement counts', async () => {
  const vendor = await seedActiveStore()
  const quiet = await seedProduct(vendor.storeId)
  const loved = await seedProduct(vendor.storeId)
  const fan = await registerAndLogin()
  assert.equal((await api('POST', '/api/v1/likes', { token: fan.tokens.access_token, body: { target_type: 'product', target_id: loved.id } })).status, 201)

  const popular = await api('GET', `/api/v1/products?store=${vendor.storeSlug}&sort=popular`)
  assert.equal(popular.status, 200, JSON.stringify(popular.body))
  const ids = popular.body.items.map((item) => item.id)
  assert.ok(ids.indexOf(loved.id) !== -1 && ids.indexOf(quiet.id) !== -1)
  assert.ok(ids.indexOf(loved.id) < ids.indexOf(quiet.id), 'liked product ranks first')
  const lovedItem = popular.body.items.find((item) => item.id === loved.id)
  assert.equal(lovedItem.engagement.like_count, 1)

  const legacy = await api('GET', `/api/v1/products?store=${vendor.storeSlug}&sort=popular_placeholder`)
  assert.equal(legacy.status, 200)
})

dbTest('studio product list carries the primary photo and its moderation state', async () => {
  const vendor = await seedActiveStore()
  const product = await seedProduct(vendor.storeId)
  const mediaId = await insertMediaAsset({ storeId: vendor.storeId, ownerUserId: vendor.user.id, status: 'pending' })
  await pool.query(
    `INSERT INTO product_media (product_id, media_id, sort_order, is_primary) VALUES ($1, $2, 0, true)`,
    [product.id, mediaId],
  )
  const list = await api('GET', `/api/v1/vendor/stores/${vendor.storeId}/products`, { token: vendor.token })
  assert.equal(list.status, 200, JSON.stringify(list.body))
  const row = list.body.items.find((item) => item.id === product.id)
  assert.ok(row.image_url.startsWith('https://'))
  assert.equal(row.image_status, 'pending')
})

dbTest('vendor onboarding and store go-live notify the owner', async () => {
  const { tokens } = await registerAndLogin()
  const created = await onboard(tokens.access_token)
  assert.equal(created.status, 201, JSON.stringify(created.body))
  const inbox = await api('GET', '/api/v1/notifications', { token: tokens.access_token })
  assert.equal(inbox.status, 200)
  assert.ok(
    inbox.body.items.some((n) => n.type === 'vendor.application_received' || n.type === 'vendor.approved'),
    'owner hears about their application',
  )

  await setVendorStatus(created.body.vendor.id, 'active')
  const storeId = created.body.main_store.id
  await pool.query(`UPDATE stores SET status = 'draft' WHERE id = $1`, [storeId])
  const live = await api('PATCH', `/api/v1/vendor/stores/${storeId}`, { token: tokens.access_token, body: { status: 'active' } })
  assert.equal(live.status, 200, JSON.stringify(live.body))
  const after = await api('GET', '/api/v1/notifications', { token: tokens.access_token })
  const liveNotice = after.body.items.find((n) => n.type === 'store.live')
  assert.ok(liveNotice, 'store.live notification exists')
  assert.equal(liveNotice.link, `/store/${created.body.main_store.slug}`)
})
