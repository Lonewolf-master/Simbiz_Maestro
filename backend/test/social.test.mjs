import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'

const TEST_JWT_SECRET = 'social-test-jwt-secret'

let pool
let server
let baseUrl
let seq = 0
let categoryId

function uniqueEmail() {
  seq += 1
  return `t8-user-${Date.now()}-${seq}@example.test`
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
      display_name: `T8 User ${seq}`,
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
      business_name: `T8 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      business_description: 'Test vendor business',
      consents: { terms_accepted: true },
      ...overrides,
    },
  })
}

async function setVendorStatus(vendorId, status) {
  await pool.query('UPDATE vendors SET status = $2 WHERE id = $1', [vendorId, status])
}

async function setMinReviews(value) {
  await pool.query(
    `INSERT INTO platform_config (key, value) VALUES ('social.min_reviews_for_rating', $1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = $1::jsonb`,
    [String(value)],
  )
}

/** Creates an active vendor + active store + one published product via SQL. */
async function seedPublicProduct() {
  const { user: vendorUser, tokens: vendorTokens } = await registerAndLogin()
  const created = await onboard(vendorTokens.access_token, { business_name: `T8 Store ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}` })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  await setVendorStatus(created.body.vendor.id, 'active')
  const storeId = created.body.main_store.id
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])

  const product = await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, price_minor_units, currency, status, published_at)
     VALUES ($1, $2, $3, $4, 5000, 'XAF', 'published', now())
     RETURNING id, slug`,
    [storeId, categoryId, `T8 Product ${seq}`, `t8-product-${Date.now()}-${seq}`],
  )
  return {
    vendorUser,
    vendorTokens,
    vendorId: created.body.vendor.id,
    storeId,
    storeSlug: created.body.main_store.slug,
    productId: product.rows[0].id,
    productSlug: product.rows[0].slug,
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

  // Pick an existing seeded physical-goods category (migration 0011).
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
    await setMinReviews(3).catch(() => {})
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't8-user-%@example.test' AND deleted_at IS NULL`,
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

async function eventually(assertion, attempts = 20) {
  let lastError
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      await assertion()
      return
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 25))
    }
  }
  throw lastError
}

dbTest('follow toggle: auth required, uniqueness, public-store gate, notification', async () => {
  const seed = await seedPublicProduct()
  const { tokens } = await registerAndLogin()

  // Anonymous rejected.
  assert.equal((await api('PUT', `/api/v1/stores/${seed.storeId}/follow`)).status, 401)
  assert.equal((await api('DELETE', `/api/v1/stores/${seed.storeId}/follow`)).status, 401)

  const follow = await api('PUT', `/api/v1/stores/${seed.storeId}/follow`, { token: tokens.access_token })
  assert.equal(follow.status, 201, JSON.stringify(follow.body))
  assert.equal(follow.body.following, true)
  assert.equal(follow.body.follower_count, 1)

  // Idempotent re-follow.
  const again = await api('PUT', `/api/v1/stores/${seed.storeId}/follow`, { token: tokens.access_token })
  assert.equal(again.status, 200)
  assert.equal(again.body.follower_count, 1)

  const engagement = await api('GET', `/api/v1/stores/${seed.storeId}/engagement`)
  assert.equal(engagement.status, 200)
  assert.equal(engagement.body.follower_count, 1)

  const unfollow = await api('DELETE', `/api/v1/stores/${seed.storeId}/follow`, { token: tokens.access_token })
  assert.equal(unfollow.status, 200)
  assert.equal(unfollow.body.following, false)

  const again2 = await api('DELETE', `/api/v1/stores/${seed.storeId}/follow`, { token: tokens.access_token })
  assert.equal(again2.status, 404)

  // The owner cannot follow their own store (FR-0179).
  const own = await api('PUT', `/api/v1/stores/${seed.storeId}/follow`, { token: seed.vendorTokens.access_token })
  assert.equal(own.status, 403, JSON.stringify(own.body))
  assert.equal(own.body.error.code, 'FOLLOW_NOT_ALLOWED')
  // Unknown or non-public stores cannot be followed.
  const random = await api('PUT', '/api/v1/stores/00000000-0000-0000-0000-000000000000/follow', { token: tokens.access_token })
  assert.equal(random.status, 404)

  // Following list reflects state.
  const list = await api('GET', '/api/v1/users/me/following', { token: tokens.access_token })
  assert.equal(list.status, 200)
  assert.equal(list.body.items.length, 0)

  // Notification row created for the vendor owner (deduped per day).
  const notif = await pool.query(
    `SELECT type, user_id FROM notifications
     WHERE user_id = $1 AND type = 'store.followed'`,
    [seed.vendorUser.id],
  )
  assert.ok(notif.rows.length >= 1, 'expected store.followed notification')
})

dbTest('like/save toggle + uniqueness + auth; saved list private', async () => {
  const seed = await seedPublicProduct()
  const { tokens: tokenA } = await registerAndLogin()
  const { tokens: tokenB } = await registerAndLogin()

  assert.equal((await api('POST', '/api/v1/likes', { body: { target_type: 'product', target_id: seed.productId } })).status, 401)
  assert.equal((await api('PUT', '/api/v1/saves', { body: { target_type: 'product', target_id: seed.productId } })).status, 401)

  const like = await api('POST', '/api/v1/likes', {
    token: tokenA.access_token,
    body: { target_type: 'product', target_id: seed.productId },
  })
  assert.equal(like.status, 201, JSON.stringify(like.body))
  assert.equal(like.body.like_count, 1)

  const likeDup = await api('POST', '/api/v1/likes', {
    token: tokenA.access_token,
    body: { target_type: 'product', target_id: seed.productId },
  })
  assert.equal(likeDup.status, 200)
  assert.equal(likeDup.body.like_count, 1)

  // 'post' target type is live (posts module); a non-post UUID is a 404.
  const postLike = await api('POST', '/api/v1/likes', {
    token: tokenA.access_token,
    body: { target_type: 'post', target_id: seed.productId },
  })
  assert.equal(postLike.status, 404)

  const save = await api('PUT', '/api/v1/saves', {
    token: tokenA.access_token,
    body: { target_type: 'product', target_id: seed.productId, folder: 'favorites' },
  })
  assert.equal(save.status, 201, JSON.stringify(save.body))
  assert.equal(save.body.folder, 'favorites')

  const saved = await api('GET', '/api/v1/users/me/saved', { token: tokenA.access_token })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.items.length, 1)
  assert.equal(saved.body.items[0].product.slug, seed.productSlug)
  assert.equal(saved.body.items[0].folder, 'favorites')
  // Card fields for the Saved screen (price, availability, primary image).
  assert.equal(typeof saved.body.items[0].product.price_minor_units, 'number')
  assert.equal(typeof saved.body.items[0].product.currency, 'string')
  assert.equal(typeof saved.body.items[0].product.availability, 'string')
  assert.ok('image_url' in saved.body.items[0].product)
  assert.equal(typeof saved.body.items[0].product.listed, 'boolean')

  // Private: user B sees an empty list.
  const savedB = await api('GET', '/api/v1/users/me/saved', { token: tokenB.access_token })
  assert.equal(savedB.body.items.length, 0)

  const unlike = await api('DELETE', '/api/v1/likes', {
    token: tokenA.access_token,
    body: { target_type: 'product', target_id: seed.productId },
  })
  assert.equal(unlike.status, 200)
  assert.equal(unlike.body.liked, false)

  const unsave = await api('DELETE', '/api/v1/saves', {
    token: tokenA.access_token,
    body: { target_type: 'product', target_id: seed.productId },
  })
  assert.equal(unsave.status, 200)
  assert.equal(unsave.body.saved, false)

  // Engagement reflects remaining state (save removed, like removed).
  const engagement = await api('GET', `/api/v1/products/${seed.productId}/engagement`)
  assert.equal(engagement.status, 200)
  assert.equal(engagement.body.like_count, 0)
  assert.equal(engagement.body.save_count, 0)
})

dbTest('comments: CRUD, visibility default, author/moderator rules', async () => {
  const seed = await seedPublicProduct()
  const { tokens: author } = await registerAndLogin()
  const { tokens: other } = await registerAndLogin()

  // Public list starts empty.
  const empty = await api('GET', `/api/v1/products/${seed.productId}/comments`)
  assert.equal(empty.status, 200)
  assert.equal(empty.body.items.length, 0)

  const created = await api('POST', `/api/v1/products/${seed.productId}/comments`, {
    token: author.access_token,
    body: { body: 'Great product!' },
  })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  assert.equal(created.body.status, 'visible')
  const commentId = created.body.id

  const list = await api('GET', `/api/v1/products/${seed.productId}/comments`)
  assert.equal(list.body.items.length, 1)
  assert.equal(list.body.items[0].body, 'Great product!')

  // Replies (0018) join the thread and stay out of the top-level list.
  const reply = await api('POST', `/api/v1/comments/${commentId}/replies`, {
    token: other.access_token,
    body: { body: 'Agreed!' },
  })
  assert.equal(reply.status, 201, JSON.stringify(reply.body))
  assert.equal(reply.body.parent_id, commentId)
  const threaded = await api('GET', `/api/v1/products/${seed.productId}/comments`)
  assert.equal(threaded.body.items.length, 1)
  assert.equal(threaded.body.items[0].reply_count, 1)

  // Author edits body.
  const edited = await api('PATCH', `/api/v1/comments/${commentId}`, {
    token: author.access_token,
    body: { body: 'Even better!' },
  })
  assert.equal(edited.status, 200)
  assert.equal(edited.body.body, 'Even better!')

  // Non-author cannot edit or delete (404 — no existence leak).
  assert.equal((await api('PATCH', `/api/v1/comments/${commentId}`, {
    token: other.access_token,
    body: { body: 'hijack' },
  })).status, 404)
  assert.equal((await api('DELETE', `/api/v1/comments/${commentId}`, { token: other.access_token })).status, 404)

  // Non-author cannot set moderation status (403 path needs author+moderator;
  // a plain user is 404 before reaching it).
  const statusAttempt = await api('PATCH', `/api/v1/comments/${commentId}`, {
    token: other.access_token,
    body: { status: 'hidden' },
  })
  assert.equal(statusAttempt.status, 404)

  // Author cannot set moderation status either (not a moderator).
  const ownStatus = await api('PATCH', `/api/v1/comments/${commentId}`, {
    token: author.access_token,
    body: { status: 'hidden' },
  })
  assert.equal(ownStatus.status, 403)

  // Validation: empty body rejected.
  assert.equal((await api('POST', `/api/v1/products/${seed.productId}/comments`, {
    token: author.access_token,
    body: { body: '   ' },
  })).status, 400)

  const del = await api('DELETE', `/api/v1/comments/${commentId}`, { token: author.access_token })
  assert.equal(del.status, 200)
  assert.equal(del.body.deleted, true)
  const after = await api('GET', `/api/v1/products/${seed.productId}/comments`)
  assert.equal(after.body.items.length, 0)
  // Deleting the comment removed its reply too.
  assert.equal((await api('GET', `/api/v1/comments/${commentId}/replies`)).status, 404)
  assert.equal((await api('GET', `/api/v1/products/${seed.productId}/engagement`)).body.comment_count, 0)

  // Comment notification to vendor owner.
  const notif = await pool.query(
    `SELECT count(*)::int AS c FROM notifications
     WHERE user_id = $1 AND type = 'product.comment_created'`,
    [seed.vendorUser.id],
  )
  assert.ok(notif.rows[0].c >= 1, 'expected product.comment_created notification')
})

dbTest('reviews: product vs store separation, self-review block, threshold aggregate', async () => {
  await setMinReviews(3)
  const seed = await seedPublicProduct()
  const { tokens: reviewerA } = await registerAndLogin()
  const { tokens: reviewerB } = await registerAndLogin()
  const { tokens: reviewerC } = await registerAndLogin()

  // Anonymous rejected.
  assert.equal((await api('POST', `/api/v1/products/${seed.productId}/reviews`, { body: { rating: 5 } })).status, 401)

  // BR-0017: vendor cannot review own product or store.
  const selfProduct = await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: seed.vendorTokens.access_token,
    body: { rating: 5 },
  })
  assert.equal(selfProduct.status, 403)
  assert.equal(selfProduct.body.error.code, 'REVIEW_NOT_ALLOWED')
  const selfStore = await api('POST', `/api/v1/stores/${seed.storeId}/reviews`, {
    token: seed.vendorTokens.access_token,
    body: { rating: 4 },
  })
  assert.equal(selfStore.status, 403)
  assert.equal(selfStore.body.error.code, 'REVIEW_NOT_ALLOWED')

  // Rating validation.
  assert.equal((await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: reviewerA.access_token,
    body: { rating: 9 },
  })).status, 400)
  assert.equal((await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: reviewerA.access_token,
    body: {},
  })).status, 400)

  // Product review created.
  const review = await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: reviewerA.access_token,
    body: { rating: 5, title: 'Great', body: 'Loved it' },
  })
  assert.equal(review.status, 201, JSON.stringify(review.body))
  assert.equal(review.body.rating, 5)
  const reviewId = review.body.id

  // Duplicate review -> 409.
  const dup = await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: reviewerA.access_token,
    body: { rating: 4 },
  })
  assert.equal(dup.status, 409)
  assert.equal(dup.body.error.code, 'REVIEW_EXISTS')

  // Threshold: 1 review < 3 -> count shown, average hidden.
  const agg1 = await api('GET', `/api/v1/products/${seed.productId}/reviews`)
  assert.equal(agg1.status, 200)
  assert.equal(agg1.body.aggregate.review_count, 1)
  assert.equal(agg1.body.aggregate.rating_visible, false)
  assert.equal(agg1.body.aggregate.review_average, null)

  // Product vs store separation (FR-SOC-007): store review must not appear
  // in product reviews or alter its aggregate.
  const storeReview = await api('POST', `/api/v1/stores/${seed.storeId}/reviews`, {
    token: reviewerB.access_token,
    body: { rating: 2, body: 'Store was meh' },
  })
  assert.equal(storeReview.status, 201, JSON.stringify(storeReview.body))

  const productReviews = await api('GET', `/api/v1/products/${seed.productId}/reviews`)
  assert.equal(productReviews.body.items.length, 1)
  assert.equal(productReviews.body.items[0].id, reviewId)
  assert.equal(productReviews.body.aggregate.review_count, 1)

  const storeReviews = await api('GET', `/api/v1/stores/${seed.storeId}/reviews`)
  assert.equal(storeReviews.body.items.length, 1)
  assert.equal(storeReviews.body.items[0].rating, 2)

  // Two more product reviewers -> threshold met.
  await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: reviewerB.access_token,
    body: { rating: 4 },
  })
  await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: reviewerC.access_token,
    body: { rating: 3 },
  })
  const agg3 = await api('GET', `/api/v1/products/${seed.productId}/reviews`)
  assert.equal(agg3.body.aggregate.review_count, 3)
  assert.equal(agg3.body.aggregate.rating_visible, true)
  assert.equal(agg3.body.aggregate.review_average, 4) // (5+4+3)/3 = 4.0

  // min_rating filter.
  const filtered = await api('GET', `/api/v1/products/${seed.productId}/reviews?min_rating=4`)
  assert.equal(filtered.body.items.length, 2)

  // Edit own review (PUT) -> edited_at set; other user gets 404.
  const edited = await api('PUT', `/api/v1/products/${seed.productId}/reviews/${reviewId}`, {
    token: reviewerA.access_token,
    body: { rating: 5, title: 'Great v2', body: 'Updated text' },
  })
  assert.equal(edited.status, 200, JSON.stringify(edited.body))
  assert.equal(edited.body.title, 'Great v2')
  assert.ok(edited.body.edited_at !== null)

  assert.equal((await api('PUT', `/api/v1/products/${seed.productId}/reviews/${reviewId}`, {
    token: reviewerB.access_token,
    body: { rating: 1 },
  })).status, 404)

  // Delete own review -> aggregate drops.
  const del = await api('DELETE', `/api/v1/products/${seed.productId}/reviews/${reviewId}`, {
    token: reviewerA.access_token,
  })
  assert.equal(del.status, 200)
  const aggAfter = await api('GET', `/api/v1/products/${seed.productId}/reviews`)
  assert.equal(aggAfter.body.aggregate.review_count, 2)

  // Review notifications went to the vendor owner.
  const notif = await pool.query(
    `SELECT count(*)::int AS c FROM notifications
     WHERE user_id = $1 AND type IN ('product.review_created', 'store.review_created')`,
    [seed.vendorUser.id],
  )
  assert.ok(notif.rows[0].c >= 2, 'expected review notifications')
})

dbTest('social reports validate targets, audit intake, and rate-limit submissions', async () => {
  const seed = await seedPublicProduct()
  const { tokens: author } = await registerAndLogin()
  const { tokens: reporter } = await registerAndLogin()

  const comment = await api('POST', `/api/v1/products/${seed.productId}/comments`, {
    token: author.access_token,
    body: { body: 'Reportable comment' },
  })
  assert.equal(comment.status, 201, JSON.stringify(comment.body))

  assert.equal((await api('POST', '/api/v1/reports', {
    body: { target_type: 'comment', target_id: comment.body.id, reason: 'spam' },
  })).status, 401)
  assert.equal((await api('POST', '/api/v1/reports', {
    token: reporter.access_token,
    body: { target_type: 'product', target_id: comment.body.id, reason: 'spam' },
  })).status, 400)
  assert.equal((await api('POST', '/api/v1/reports', {
    token: reporter.access_token,
    body: { target_type: 'comment', target_id: '00000000-0000-0000-0000-000000000000', reason: 'spam' },
  })).status, 404)
  assert.equal((await api('POST', '/api/v1/reports', {
    token: author.access_token,
    body: { target_type: 'comment', target_id: comment.body.id, reason: 'spam' },
  })).status, 400)

  const reportedComment = await api('POST', '/api/v1/reports', {
    token: reporter.access_token,
    body: { target_type: 'comment', target_id: comment.body.id, reason: 'spam', details: 'Repeated promotion' },
  })
  assert.equal(reportedComment.status, 201, JSON.stringify(reportedComment.body))
  assert.equal(reportedComment.body.target_type, 'comment')
  const reportRow = await pool.query('SELECT target_type, reason FROM reports WHERE id = $1', [reportedComment.body.id])
  assert.deepEqual(reportRow.rows[0], { target_type: 'comment', reason: 'spam' })
  const auditRow = await pool.query('SELECT action, target_type, target_id FROM audit_log WHERE metadata ->> \'report_id\' = $1', [reportedComment.body.id])
  assert.deepEqual(auditRow.rows[0], { action: 'social_content.reported', target_type: 'comment', target_id: comment.body.id })

  const productReview = await api('POST', `/api/v1/products/${seed.productId}/reviews`, {
    token: author.access_token,
    body: { rating: 4 },
  })
  const storeReview = await api('POST', `/api/v1/stores/${seed.storeId}/reviews`, {
    token: author.access_token,
    body: { rating: 4 },
  })
  assert.equal(productReview.status, 201, JSON.stringify(productReview.body))
  assert.equal(storeReview.status, 201, JSON.stringify(storeReview.body))
  for (const [targetType, targetId] of [
    ['product_review', productReview.body.id],
    ['store_review', storeReview.body.id],
  ]) {
    const result = await api('POST', '/api/v1/reports', {
      token: reporter.access_token,
      body: { target_type: targetType, target_id: targetId, reason: 'misleading' },
    })
    assert.equal(result.status, 201, JSON.stringify(result.body))
  }

  // The limiter permits ten authenticated report attempts per IP/minute.
  for (let index = 0; index < 4; index += 1) {
    const result = await api('POST', '/api/v1/reports', {
      token: reporter.access_token,
      body: { target_type: 'comment', target_id: comment.body.id, reason: 'spam' },
    })
    assert.equal(result.status, 201, JSON.stringify(result.body))
  }
  const limited = await api('POST', '/api/v1/reports', {
    token: reporter.access_token,
    body: { target_type: 'comment', target_id: comment.body.id, reason: 'spam' },
  })
  assert.equal(limited.status, 429)
})

dbTest('reciprocal vendor reviews emit a flag-only social abuse signal', async () => {
  const vendorA = await seedPublicProduct()
  const vendorB = await seedPublicProduct()

  const firstReview = await api('POST', `/api/v1/products/${vendorA.productId}/reviews`, {
    token: vendorB.vendorTokens.access_token,
    body: { rating: 4 },
  })
  assert.equal(firstReview.status, 201, JSON.stringify(firstReview.body))

  const reciprocalReview = await api('POST', `/api/v1/products/${vendorB.productId}/reviews`, {
    token: vendorA.vendorTokens.access_token,
    body: { rating: 5 },
  })
  assert.equal(reciprocalReview.status, 201, JSON.stringify(reciprocalReview.body))
  await eventually(async () => {
    const event = await pool.query(
      `SELECT event_name, actor_user_id, target_type, target_id, properties
       FROM events WHERE event_name = 'SOCIAL_ABUSE_SIGNAL' AND target_id = $1`,
      [reciprocalReview.body.id],
    )
    assert.deepEqual(event.rows[0], {
      event_name: 'SOCIAL_ABUSE_SIGNAL',
      actor_user_id: vendorA.vendorUser.id,
      target_type: 'product_review',
      target_id: reciprocalReview.body.id,
      properties: { signal: 'review_reciprocity' },
    })
  })
})

dbTest('engagement endpoint shape + hidden product 404', async () => {
  const seed = await seedPublicProduct()
  const engagement = await api('GET', `/api/v1/products/${seed.productId}/engagement`)
  assert.equal(engagement.status, 200)
  assert.equal(engagement.body.kind, 'product')
  assert.equal(engagement.body.like_count, 0)
  assert.equal(engagement.body.review_count, 0)
  assert.equal(engagement.body.rating_visible, false)

  const missing = await api('GET', '/api/v1/products/00000000-0000-0000-0000-000000000000/engagement')
  assert.equal(missing.status, 404)
  const badComments = await api('GET', '/api/v1/products/not-a-uuid/comments')
  assert.equal(badComments.status, 404)
})

dbTest('saved and following leave out deleted products and stores, in the list and the total', async () => {
  const seed = await seedPublicProduct()
  const { tokens } = await registerAndLogin()
  const token = tokens.access_token
  assert.equal((await api('PUT', `/api/v1/stores/${seed.storeId}/follow`, { token })).status, 201)
  assert.equal((await api('PUT', '/api/v1/saves', { token, body: { target_type: 'product', target_id: seed.productId } })).status, 201)
  const before = await api('GET', '/api/v1/users/me/saved', { token })
  assert.equal(before.body.pagination.total, 1)

  // A product that still exists but is not listed stays, shown as unavailable.
  await pool.query(`UPDATE products SET status = 'draft' WHERE id = $1`, [seed.productId])
  const unlisted = await api('GET', '/api/v1/users/me/saved', { token })
  assert.equal(unlisted.body.pagination.total, 1)
  assert.equal(unlisted.body.items[0].product.listed, false)

  // Deleted product and store: gone from both lists and both totals.
  await pool.query(`UPDATE products SET deleted_at = now() WHERE id = $1`, [seed.productId])
  await pool.query(`UPDATE stores SET deleted_at = now() WHERE id = $1`, [seed.storeId])
  const saved = await api('GET', '/api/v1/users/me/saved', { token })
  assert.equal(saved.status, 200)
  assert.equal(saved.body.items.length, 0)
  assert.equal(saved.body.pagination.total, 0)
  const following = await api('GET', '/api/v1/users/me/following', { token })
  assert.equal(following.status, 200)
  assert.equal(following.body.items.length, 0)
  assert.equal(following.body.pagination.total, 0)
})
