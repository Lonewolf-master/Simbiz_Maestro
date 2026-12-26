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
const TEST_JWT_SECRET = 'posts-test-jwt-secret'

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

function uniqueEmail() {
  seq += 1
  return `t16-user-${Date.now()}-${seq}@example.test`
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
      display_name: `T16 User ${seq}`,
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
      business_name: `T16 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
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
  const created = await onboard(tokens.access_token, { business_name: `T16 Store ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}` })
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
      `t16-${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      `https://res.cloudinary.com/test/image/upload/t16-${seq}.${kind === 'video' ? 'mp4' : 'jpg'}`,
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
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't16-user-%@example.test' AND deleted_at IS NULL`,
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

dbTest('public feed: published-only, store/media filters, reels endpoint', async () => {
  const { user, token, storeId } = await seedActiveStore()
  const imageId = await insertMediaAsset({ storeId, kind: 'image' })
  const videoId = await insertMediaAsset({ storeId, kind: 'video' })

  const imagePost = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: `T16 image post ${seq}`, media_ids: [imageId] },
  })
  assert.equal(imagePost.status, 201, JSON.stringify(imagePost.body))
  const videoPost = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: `T16 video post ${seq}`, media_ids: [videoId] },
  })
  assert.equal(videoPost.status, 201, JSON.stringify(videoPost.body))

  const feed = await api('GET', `/api/v1/posts?store_id=${storeId}`)
  assert.equal(feed.status, 200)
  const ids = feed.body.items.map((item) => item.id)
  assert.ok(ids.includes(imagePost.body.post.id))
  assert.ok(ids.includes(videoPost.body.post.id))

  const imagesOnly = await api('GET', `/api/v1/posts?store_id=${storeId}&media=image`)
  assert.ok(imagesOnly.body.items.every((item) => item.media.every((m) => m.kind === 'image')))
  assert.ok(imagesOnly.body.items.some((item) => item.id === imagePost.body.post.id))
  assert.ok(!imagesOnly.body.items.some((item) => item.id === videoPost.body.post.id))

  const reels = await api('GET', '/api/v1/posts/reels')
  assert.equal(reels.status, 200)
  assert.ok(reels.body.items.some((item) => item.id === videoPost.body.post.id))
  // Reels hold photo and video posts placed in reels (PO decision D4);
  // a video post without explicit placements defaults into reels.
  assert.ok(reels.body.items.every((item) => item.placements.includes('reels')))
  assert.ok(reels.body.items.every((item) => item.media.some((m) => m.kind === 'video' || m.kind === 'image')))
  assert.ok(!reels.body.items.some((item) => item.id === imagePost.body.post.id))

  // Hide the video post — it must vanish from feed and reels.
  const hidden = await api('POST', `/api/v1/vendor/stores/${storeId}/posts/${videoPost.body.post.id}/status`, {
    token,
    body: { status: 'hidden' },
  })
  assert.equal(hidden.status, 200)
  const feedAfter = await api('GET', `/api/v1/posts?store_id=${storeId}`)
  assert.ok(!feedAfter.body.items.some((item) => item.id === videoPost.body.post.id))
  const detail = await api('GET', `/api/v1/posts/${videoPost.body.post.id}`)
  assert.equal(detail.status, 404)

  // Invalid params.
  const badStore = await api('GET', '/api/v1/posts?store_id=not-a-uuid')
  assert.equal(badStore.status, 400)
  const badMedia = await api('GET', '/api/v1/posts?media=audio')
  assert.equal(badMedia.status, 400)

  void user
})

dbTest('vendor CRUD: auth, permission, ownership, validation', async () => {
  const { token, storeId } = await seedActiveStore()
  const other = await seedActiveStore()
  const imageId = await insertMediaAsset({ storeId, kind: 'image' })
  const pendingId = await insertMediaAsset({ storeId, status: 'pending', kind: 'image' })

  // Anonymous cannot create.
  const anon = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, { body: { body: 'anon' } })
  assert.equal(anon.status, 401)

  // Regular user without vendor role cannot create.
  const plain = await registerAndLogin()
  const forbidden = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token: plain.tokens.access_token,
    body: { body: 'nope' },
  })
  assert.equal(forbidden.status, 403)

  // Empty body rejected; pending media rejected.
  const empty = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, { token, body: { body: '   ' } })
  assert.equal(empty.status, 400)
  const pending = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: 'pending media', media_ids: [pendingId] },
  })
  assert.equal(pending.status, 400)
  assert.equal(pending.body.error.code, 'MEDIA_NOT_ATTACHABLE')

  // Foreign store is a 404, not a leak.
  const foreign = await api('POST', `/api/v1/vendor/stores/${other.storeId}/posts`, {
    token,
    body: { body: 'foreign store' },
  })
  assert.equal(foreign.status, 404)

  // Create + update + delete round-trip.
  const created = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: `T16 crud ${seq}`, media_ids: [imageId] },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  const postId = created.body.post.id
  assert.equal(created.body.post.media.length, 1)
  assert.equal(created.body.post.media[0].id, imageId)

  const vendorList = await api('GET', `/api/v1/vendor/stores/${storeId}/posts`, { token })
  assert.ok(vendorList.body.items.some((item) => item.id === postId))

  const updated = await api('PATCH', `/api/v1/vendor/stores/${storeId}/posts/${postId}`, {
    token,
    body: { body: `T16 crud updated ${seq}` },
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.post.body, `T16 crud updated ${seq}`)

  // Status endpoint rejects moderation-reserved values.
  const badStatus = await api('POST', `/api/v1/vendor/stores/${storeId}/posts/${postId}/status`, {
    token,
    body: { status: 'removed' },
  })
  assert.equal(badStatus.status, 400)

  const deleted = await api('DELETE', `/api/v1/vendor/stores/${storeId}/posts/${postId}`, { token })
  assert.equal(deleted.status, 200)
  const gone = await api('GET', `/api/v1/posts/${postId}`)
  assert.equal(gone.status, 404)
})

dbTest('post comments: auth required, create, vendor-owner notification', async () => {
  const { user: commenter } = await registerAndLogin()
  const { token: vendorToken, storeId, user: vendorUser } = await seedActiveStore()
  const imageId = await insertMediaAsset({ storeId, kind: 'image' })
  const created = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token: vendorToken,
    body: { body: `T16 comments ${seq}`, media_ids: [imageId] },
  })
  assert.equal(created.status, 201)
  const postId = created.body.post.id

  // Anonymous comment → 401.
  const anon = await api('POST', `/api/v1/posts/${postId}/comments`, { body: { body: 'hi' } })
  assert.equal(anon.status, 401)

  // Vendor commenting on own post → allowed but no self-notification.
  const own = await api('POST', `/api/v1/posts/${postId}/comments`, {
    token: vendorToken,
    body: { body: 'vendor self comment' },
  })
  assert.equal(own.status, 201)

  // Regular user comment → 201 + notification to vendor owner.
  const { tokens: commenterTokens } = await registerAndLogin()
  void commenter
  const commented = await api('POST', `/api/v1/posts/${postId}/comments`, {
    token: commenterTokens.access_token,
    body: { body: 'nice post' },
  })
  assert.equal(commented.status, 201, JSON.stringify(commented.body))

  const list = await api('GET', `/api/v1/posts/${postId}/comments`)
  assert.ok(list.body.items.some((item) => item.body === 'nice post'))

  const notif = await pool.query(
    `SELECT count(*)::int AS c FROM notifications
     WHERE user_id = $1 AND type = 'post_comment'`,
    [vendorUser.id],
  )
  assert.ok(notif.rows[0].c >= 1, 'expected post_comment notification for vendor owner')
})

dbTest('comment replies: one-level threads on posts, notifications, cascade delete', async () => {
  const { token: vendorToken, storeId } = await seedActiveStore()
  const imageId = await insertMediaAsset({ storeId, kind: 'image' })
  const created = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token: vendorToken,
    body: { body: `T16 replies ${seq}`, media_ids: [imageId] },
  })
  assert.equal(created.status, 201)
  const postId = created.body.post.id
  const { user: authorUser, tokens: author } = await registerAndLogin()
  const { tokens: replier } = await registerAndLogin()

  const root = await api('POST', `/api/v1/posts/${postId}/comments`, {
    token: author.access_token,
    body: { body: 'Does it come in blue?' },
  })
  assert.equal(root.status, 201, JSON.stringify(root.body))
  const rootId = root.body.comment.id

  // Replying needs an account.
  assert.equal((await api('POST', `/api/v1/comments/${rootId}/replies`, { body: { body: 'hi' } })).status, 401)

  const reply = await api('POST', `/api/v1/comments/${rootId}/replies`, {
    token: replier.access_token,
    body: { body: 'Yes, I bought the blue one.' },
  })
  assert.equal(reply.status, 201, JSON.stringify(reply.body))
  assert.equal(reply.body.parent_id, rootId)
  assert.equal(reply.body.target_type, 'post')

  // A reply to a reply joins the same top-level thread.
  const nested = await api('POST', `/api/v1/comments/${reply.body.id}/replies`, {
    token: author.access_token,
    body: { body: 'Thanks!' },
  })
  assert.equal(nested.status, 201, JSON.stringify(nested.body))
  assert.equal(nested.body.parent_id, rootId)

  // Validation and unknown parents.
  assert.equal((await api('POST', `/api/v1/comments/${rootId}/replies`, {
    token: replier.access_token,
    body: { body: '  ' },
  })).status, 400)
  assert.equal((await api('POST', '/api/v1/comments/00000000-0000-4000-8000-000000000000/replies', {
    token: replier.access_token,
    body: { body: 'hello' },
  })).status, 404)

  // The post list holds top-level comments only, with a reply count.
  const list = await api('GET', `/api/v1/posts/${postId}/comments`)
  assert.equal(list.body.items.length, 1)
  assert.equal(list.body.items[0].reply_count, 2)

  const replies = await api('GET', `/api/v1/comments/${rootId}/replies`)
  assert.equal(replies.status, 200)
  assert.deepEqual(replies.body.items.map((item) => item.body), ['Yes, I bought the blue one.', 'Thanks!'])
  assert.equal(replies.body.pagination.total, 2)

  // The thread starter is told about the reply.
  const notif = await pool.query(
    `SELECT count(*)::int AS c FROM notifications WHERE user_id = $1 AND type = 'comment.reply_created'`,
    [authorUser.id],
  )
  assert.ok(notif.rows[0].c >= 1, 'expected comment.reply_created notification')

  // Deleting the top-level comment removes its thread.
  assert.equal((await api('DELETE', `/api/v1/comments/${rootId}`, { token: author.access_token })).status, 200)
  assert.equal((await api('GET', `/api/v1/comments/${rootId}/replies`)).status, 404)
  assert.equal((await api('GET', `/api/v1/posts/${postId}/comments`)).body.items.length, 0)
})

dbTest('post engagement: like/save target_type=post via social endpoints', async () => {
  const { token, storeId } = await seedActiveStore()
  const { tokens: fanTokens } = await registerAndLogin()
  const imageId = await insertMediaAsset({ storeId, kind: 'image' })
  const created = await api('POST', `/api/v1/vendor/stores/${storeId}/posts`, {
    token,
    body: { body: `T16 engage ${seq}`, media_ids: [imageId] },
  })
  const postId = created.body.post.id

  const like = await api('POST', '/api/v1/likes', {
    token: fanTokens.access_token,
    body: { target_type: 'post', target_id: postId },
  })
  assert.equal(like.status, 201, JSON.stringify(like.body))
  assert.equal(like.body.liked, true)

  const detail = await api('GET', `/api/v1/posts/${postId}`)
  assert.equal(detail.status, 200)
  assert.ok(detail.body.post.engagement.like_count >= 1)

  const unlike = await api('DELETE', '/api/v1/likes', {
    token: fanTokens.access_token,
    body: { target_type: 'post', target_id: postId },
  })
  assert.equal(unlike.status, 200)
})


