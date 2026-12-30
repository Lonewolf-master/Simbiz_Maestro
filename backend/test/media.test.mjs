import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { adminTokenFor } from './support/admin-session.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'

const TEST_JWT_SECRET = 'media-test-jwt-secret'

let pool
let server
let baseUrl
let seq = 0
let testCategoryId

function uniqueEmail() {
  seq += 1
  return `t10-user-${Date.now()}-${seq}@example.test`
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

async function registerAndLogin() {
  const email = uniqueEmail()
  const registered = await api('POST', '/api/v1/auth/register', {
    body: {
      email,
      password: 'Str0ngPassw0rd!',
      display_name: `T10 User ${seq}`,
      locale: 'en',
    },
  })
  assert.equal(registered.status, 201, JSON.stringify(registered.body))
  return { user: registered.body.user, tokens: registered.body.tokens }
}

async function onboardVendor(token) {
  const created = await api('POST', '/api/v1/vendor/onboarding', {
    token,
    body: {
      business_name: `T10 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      business_description: 'Media test vendor',
      consents: { terms_accepted: true },
    },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  const me = await api('GET', '/api/v1/vendor/me', { token })
  assert.equal(me.status, 200, JSON.stringify(me.body))
  return { vendor: created.body.vendor, storeId: me.body.stores[0].id }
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

async function createProduct(token, storeId) {
  return api('POST', `/api/v1/vendor/stores/${storeId}/products`, {
    token,
    body: {
      name: `T10 Product ${seq}`,
      description: 'A test physical product',
      price_minor_units: 9900,
      category_id: testCategoryId,
    },
  })
}

async function uploadAndConfirm(token, { storeId, bytes = 2048, contentType = 'image/jpeg', filename = 'photo.jpg' } = {}) {
  const ticket = await api('POST', '/api/v1/media/upload-url', {
    token,
    body: {
      kind: 'image',
      filename,
      content_type: contentType,
      bytes,
      rights_confirmed: true,
    },
  })
  assert.equal(ticket.status, 200, JSON.stringify(ticket.body))
  const confirmed = await api('POST', '/api/v1/media/confirm', {
    token,
    body: { public_id: ticket.body.public_id, ...(storeId !== undefined ? { store_id: storeId } : {}) },
  })
  assert.equal(confirmed.status, 201, JSON.stringify(confirmed.body))
  return { ticket: ticket.body, asset: confirmed.body.media }
}

before(async () => {
  pool = createDatabasePool(resolveDatabaseUrl())
  try {
    await pool.query('SELECT 1')
  } catch {
    await pool.end()
    return
  }
  // No CLOUDINARY_* env → provider resolves to the labelled mock (NODE_ENV=test).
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
    `INSERT INTO categories (slug, names, is_physical_goods, allows_services)
     VALUES ($1, $2, true, false) RETURNING id`,
    [`t10-cat-${Date.now()}`, JSON.stringify({ en: 'T10 Test Category', fr: 'Catégorie test T10' })],
  )
  testCategoryId = cat.rows[0].id
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't10-user-%@example.test' AND deleted_at IS NULL`,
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

dbTest('upload-url requires auth and validates rights/type/size', async () => {
  const anon = await api('POST', '/api/v1/media/upload-url', {
    body: { kind: 'image', filename: 'a.jpg', content_type: 'image/jpeg', bytes: 100, rights_confirmed: true },
  })
  assert.equal(anon.status, 401)

  const { tokens } = await registerAndLogin()
  const base = { kind: 'image', filename: 'a.jpg', content_type: 'image/jpeg', bytes: 100, rights_confirmed: true }

  const noRights = await api('POST', '/api/v1/media/upload-url', {
    token: tokens.access_token,
    body: { ...base, rights_confirmed: false },
  })
  assert.equal(noRights.status, 400)
  assert.equal(noRights.body.error.code, 'RIGHTS_NOT_CONFIRMED')

  const missingRights = await api('POST', '/api/v1/media/upload-url', {
    token: tokens.access_token,
    body: { kind: 'image', filename: 'a.jpg', content_type: 'image/jpeg', bytes: 100 },
  })
  assert.equal(missingRights.status, 400)
  assert.equal(missingRights.body.error.code, 'RIGHTS_NOT_CONFIRMED')

  const badType = await api('POST', '/api/v1/media/upload-url', {
    token: tokens.access_token,
    body: { ...base, content_type: 'image/svg+xml' },
  })
  assert.equal(badType.status, 400)

  const video = await api('POST', '/api/v1/media/upload-url', {
    token: tokens.access_token,
    body: { ...base, kind: 'video' },
  })
  assert.equal(video.status, 400)

  const tooBig = await api('POST', '/api/v1/media/upload-url', {
    token: tokens.access_token,
    body: { ...base, bytes: 11 * 1024 * 1024 },
  })
  assert.equal(tooBig.status, 400)
  assert.equal(tooBig.body.error.code, 'PAYLOAD_TOO_LARGE')

  const ok = await api('POST', '/api/v1/media/upload-url', { token: tokens.access_token, body: base })
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal(ok.body.provider, 'mock')
  assert.equal(ok.body.upload_url, null)
  assert.ok(ok.body.public_id.startsWith('mock/'))
  assert.ok(ok.body.expires_at)
  // Secrets must never appear in the ticket.
  assert.equal(ok.body.params?.api_secret, undefined)
  assert.equal(JSON.stringify(ok.body).includes('api_secret'), false)
})

dbTest('video uploads are limited to 30 seconds and keep their exact length', async () => {
  const { tokens } = await registerAndLogin()
  const { storeId } = await onboardVendor(tokens.access_token)
  const base = { kind: 'video', filename: 'clip.mp4', content_type: 'video/mp4', bytes: 4096, rights_confirmed: true }

  // A length the browser measured over the limit fails before any upload.
  const tooLong = await api('POST', '/api/v1/media/upload-url', { token: tokens.access_token, body: { ...base, duration_sec: 45 } })
  assert.equal(tooLong.status, 400)
  assert.equal(tooLong.body.error.code, 'VIDEO_TOO_LONG')

  const negative = await api('POST', '/api/v1/media/upload-url', { token: tokens.access_token, body: { ...base, duration_sec: -1 } })
  assert.equal(negative.status, 400)
  assert.equal(negative.body.error.code, 'VALIDATION_ERROR')

  // Within the limit: the ticket states the limit, and the fractional length is stored as measured.
  const ticket = await api('POST', '/api/v1/media/upload-url', { token: tokens.access_token, body: { ...base, duration_sec: 12.345 } })
  assert.equal(ticket.status, 200, JSON.stringify(ticket.body))
  assert.equal(ticket.body.max_duration_sec, 30)
  const confirmed = await api('POST', '/api/v1/media/confirm', {
    token: tokens.access_token,
    body: { public_id: ticket.body.public_id, kind: 'video', store_id: storeId },
  })
  assert.equal(confirmed.status, 201, JSON.stringify(confirmed.body))
  const stored = await pool.query('SELECT duration_sec FROM media_assets WHERE id = $1', [confirmed.body.media.id])
  assert.equal(Number(stored.rows[0].duration_sec), 12.345)

  // Only ids from this provider's own folder can be registered.
  const foreign = await api('POST', '/api/v1/media/confirm', { token: tokens.access_token, body: { public_id: 'simbiz/not-from-mock' } })
  assert.equal(foreign.status, 404)
  assert.equal(foreign.body.error.code, 'UPLOAD_NOT_FOUND')
})

dbTest('confirm registers pending asset; moderation gates public + attach', async () => {
  const { tokens } = await registerAndLogin()
  const { storeId } = await onboardVendor(tokens.access_token)

  // Unknown public_id → 404.
  const missing = await api('POST', '/api/v1/media/confirm', {
    token: tokens.access_token,
    body: { public_id: 'mock/does-not-exist' },
  })
  assert.equal(missing.status, 404)
  assert.equal(missing.body.error.code, 'UPLOAD_NOT_FOUND')

  const { ticket, asset } = await uploadAndConfirm(tokens.access_token, { storeId })
  assert.equal(asset.status, 'pending')
  assert.equal(asset.provider, 'mock')
  assert.equal(asset.store_id, storeId)
  assert.equal(asset.rights_attested, true)
  assert.ok(asset.secure_url.startsWith('https://mock-media.invalid/'))

  // Duplicate confirm of the same public_id → 409 (UNIQUE provider+public_id).
  const dup = await api('POST', '/api/v1/media/confirm', {
    token: tokens.access_token,
    body: { public_id: ticket.public_id },
  })
  assert.equal(dup.status, 409)
  assert.equal(dup.body.error.code, 'MEDIA_ALREADY_REGISTERED')

  // Pending asset is not public.
  const pubPending = await api('GET', `/api/v1/media/${asset.id}`)
  assert.equal(pubPending.status, 404)

  // Owner sees it in /mine.
  const mine = await api('GET', '/api/v1/media/mine', { token: tokens.access_token })
  assert.equal(mine.status, 200)
  assert.ok(mine.body.items.some((m) => m.id === asset.id))

  // Unapproved media cannot attach to a product.
  const product = await createProduct(tokens.access_token, storeId)
  assert.equal(product.status, 201, JSON.stringify(product.body))
  const productId = product.body.id
  const attachPending = await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: tokens.access_token,
    body: { items: [{ media_id: asset.id, is_primary: true }] },
  })
  assert.equal(attachPending.status, 400)
  assert.equal(attachPending.body.error.code, 'MEDIA_NOT_ELIGIBLE')

  // Non-moderator cannot approve (admin endpoints require media.moderate).
  const adminTok = await adminTokenFor(pool, TEST_JWT_SECRET, asset.owner_user_id)
  const forbidden = await api('PATCH', `/api/v1/admin/media/${asset.id}`, {
    token: adminTok,
    body: { action: 'approve' },
  })
  assert.equal(forbidden.status, 403)

  // Grant the admin role; permissions are resolved fresh per request, so the
  // existing token picks up media.moderate immediately.
  await makeAdmin(asset.owner_user_id)
  const approve = await api('PATCH', `/api/v1/admin/media/${asset.id}`, {
    token: adminTok,
    body: { action: 'approve' },
  })
  assert.equal(approve.status, 200, JSON.stringify(approve.body))
  assert.equal(approve.body.media.status, 'approved')

  const pubApproved = await api('GET', `/api/v1/media/${asset.id}`)
  assert.equal(pubApproved.status, 200)
  assert.equal(pubApproved.body.media.id, asset.id)
  assert.equal(pubApproved.body.media.owner_user_id, undefined)

  const attachApproved = await api('PUT', `/api/v1/vendor/products/${productId}/media`, {
    token: tokens.access_token,
    body: { items: [{ media_id: asset.id, is_primary: true }] },
  })
  assert.equal(attachApproved.status, 200, JSON.stringify(attachApproved.body))

  // Rejection path requires a reason.
  const { asset: rejectedAsset } = await uploadAndConfirm(tokens.access_token, {})
  const noReason = await api('PATCH', `/api/v1/admin/media/${rejectedAsset.id}`, {
    token: adminTok,
    body: { action: 'reject' },
  })
  assert.equal(noReason.status, 400)
  const reject = await api('PATCH', `/api/v1/admin/media/${rejectedAsset.id}`, {
    token: adminTok,
    body: { action: 'reject', reason: 'Blurry image' },
  })
  assert.equal(reject.status, 200)
  assert.equal(reject.body.media.status, 'rejected')
  assert.equal(reject.body.media.moderation_reason, 'Blurry image')
})

dbTest('store_id must belong to the caller vendor; mine lists own only', async () => {
  const { tokens: tokenA } = await registerAndLogin()
  const { tokens: tokenB } = await registerAndLogin()
  const { storeId: storeA } = await onboardVendor(tokenA.access_token)
  await onboardVendor(tokenB.access_token)

  const foreign = await api('POST', '/api/v1/media/upload-url', {
    token: tokenB.access_token,
    body: { kind: 'image', filename: 'b.jpg', content_type: 'image/png', bytes: 512, rights_confirmed: true },
  })
  assert.equal(foreign.status, 200)
  const foreignConfirm = await api('POST', '/api/v1/media/confirm', {
    token: tokenB.access_token,
    body: { public_id: foreign.body.public_id, store_id: storeA },
  })
  assert.equal(foreignConfirm.status, 404)

  // Own store works.
  const { asset } = await uploadAndConfirm(tokenB.access_token, {})
  const mineA = await api('GET', '/api/v1/media/mine', { token: tokenA.access_token })
  assert.equal(mineA.status, 200)
  assert.ok(!mineA.body.items.some((m) => m.id === asset.id))
})

dbTest('owner delete soft-removes; provider destroy is best-effort', async () => {
  const { tokens } = await registerAndLogin()
  const { asset } = await uploadAndConfirm(tokens.access_token, {})

  // Another user cannot delete it (404, no existence leak).
  const { tokens: otherTokens } = await registerAndLogin()
  const foreignDelete = await api('DELETE', `/api/v1/media/${asset.id}`, { token: otherTokens.access_token })
  assert.equal(foreignDelete.status, 404)

  const del = await api('DELETE', `/api/v1/media/${asset.id}`, { token: tokens.access_token })
  assert.equal(del.status, 200, JSON.stringify(del.body))
  assert.equal(del.body.media.status, 'removed')

  const after = await api('GET', `/api/v1/media/${asset.id}`)
  assert.equal(after.status, 404)

  const mineRemoved = await api('GET', '/api/v1/media/mine?status=removed', { token: tokens.access_token })
  assert.ok(mineRemoved.body.items.some((m) => m.id === asset.id))

  // Re-confirm of the same public_id still conflicts at DB level? The row is
  // soft-deleted; UNIQUE(provider, provider_public_id) still applies → 409.
})

dbTest('admin media list is paged with a total; bulk delete removes files (DEC-0055)', async () => {
  const { user, tokens } = await registerAndLogin()
  assert.ok(tokens.access_token)
  const adminTok = await adminTokenFor(pool, TEST_JWT_SECRET, user.id)
  const insert = async () => (await pool.query(
    `INSERT INTO media_assets (provider, provider_public_id, secure_url, owner_user_id, kind, status)
     VALUES ('cloudinary', $1, $2, $3, 'image', 'pending') RETURNING id`,
    [`bulk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, 'https://res.cloudinary.com/test/image/upload/bulk.jpg', user.id],
  )).rows[0].id
  const first = await insert()
  const second = await insert()
  assert.equal((await api('POST', '/api/v1/admin/media/delete', { token: adminTok, body: { ids: [first], reason: 'Spam upload' } })).status, 403)
  await makeAdmin(user.id)

  const page = await api('GET', '/api/v1/admin/media?status=pending&limit=1', { token: adminTok })
  assert.equal(page.status, 200, JSON.stringify(page.body))
  assert.equal(page.body.items.length, 1)
  assert.ok(page.body.total >= 2)

  const missing = '00000000-0000-4000-8000-000000000000'
  const result = await api('POST', '/api/v1/admin/media/delete', { token: adminTok, body: { ids: [first, second, missing], reason: 'Spam upload' } })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.deepEqual([...result.body.deleted].sort(), [first, second].sort())
  assert.deepEqual(result.body.skipped.map((item) => item.id), [missing])
  const rows = await pool.query('SELECT status, deleted_at FROM media_assets WHERE id = ANY($1::uuid[])', [[first, second]])
  assert.ok(rows.rows.every((row) => row.status === 'removed' && row.deleted_at !== null))
  const audit = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'media.deleted' AND target_id = $1`, [first])
  assert.equal(audit.rows[0].metadata.by, 'admin')
  assert.equal(audit.rows[0].metadata.reason, 'Spam upload')
})

dbTest('media review: select all matching deletes every file with that status (DEC-0060)', async () => {
  const { user } = await registerAndLogin()
  await makeAdmin(user.id)
  const adminTok = await adminTokenFor(pool, TEST_JWT_SECRET, user.id)
  for (let index = 0; index < 3; index++) {
    await pool.query(
      `INSERT INTO media_assets (provider, provider_public_id, secure_url, owner_user_id, kind, status)
       VALUES ('cloudinary', $1, $2, $3, 'image', 'pending')`,
      [`all-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`, 'https://res.cloudinary.com/test/image/upload/all.jpg', user.id],
    )
  }
  const shown = await api('GET', '/api/v1/admin/media?status=pending&limit=10', { token: adminTok })
  const total = shown.body.total
  assert.ok(total >= 3)
  const remove = (body) => api('POST', '/api/v1/admin/media/delete', { token: adminTok, body })
  assert.equal((await remove({ all: true, filters: { status: 'lost' }, expected: total, reason: 'Spam wave' })).status, 400)
  assert.equal((await remove({ all: true, filters: { status: 'pending' }, expected: total - 1, reason: 'Spam wave' })).status, 409)

  const result = await remove({ all: true, filters: { status: 'pending' }, expected: total, reason: 'Spam wave' })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.equal(result.body.deleted.length, total)
  const after = await api('GET', '/api/v1/admin/media?status=pending', { token: adminTok })
  assert.equal(after.body.total, 0)
})
