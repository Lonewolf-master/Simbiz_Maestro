import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { adminTokenFor } from './support/admin-session.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'

const TEST_JWT_SECRET = 'vendor-test-jwt-secret'

let pool
let server
let baseUrl
let seq = 0
let categoryId

function uniqueEmail() {
  seq += 1
  return `t5-user-${Date.now()}-${seq}@example.test`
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
      display_name: `T5 User ${seq}`,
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
      business_name: `T5 Biz ${Date.now()}-${seq}-${Math.random().toString(36).slice(2, 8)}`,
      business_description: 'Test vendor business',
      consents: { terms_accepted: true },
      contact: { whatsapp_e164: '+237600000001' },
      ...overrides,
    },
  })
}

/** Approves a store directly (the admin API is exercised in its own test). */
async function approveStore(storeId) {
  await pool.query(`UPDATE stores SET status = 'active' WHERE id = $1`, [storeId])
}

/** Grants the super_admin role (holder of admin.stores_manage, DEC-0034). */
async function makeSuperAdmin(userId) {
  await pool.query(
    `INSERT INTO user_roles (user_id, role_key) VALUES ($1, 'super_admin')
     ON CONFLICT DO NOTHING`,
    [userId],
  )
}

async function notificationTypes(userId) {
  const result = await pool.query('SELECT type FROM notifications WHERE user_id = $1', [userId])
  return result.rows.map((row) => row.type)
}

async function setSubstoresFlag(enabled) {
  await pool.query(
    `INSERT INTO platform_config (key, value) VALUES ('feature.substores', $1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = $1::jsonb`,
    [enabled ? 'true' : 'false'],
  )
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
    `INSERT INTO categories (slug, names) VALUES ($1, $2) RETURNING id`,
    [`t5-cat-${Date.now()}`, JSON.stringify({ en: 'T5 Category', fr: 'Catégorie T5' })],
  )
  categoryId = cat.rows[0].id
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) {
    await setSubstoresFlag(false).catch(() => {})
    // Hard DELETE is impossible by design (append-only audit_log); soft-delete
    // test users instead. Vendors/stores remain but are keyed to unique users.
    await pool.query(
      `UPDATE users SET status = 'deleted', deleted_at = now()
       WHERE email LIKE 't5-user-%@example.test' AND deleted_at IS NULL`,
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

dbTest('onboarding creates an active vendor and a main store awaiting approval; duplicate rejected', async () => {
  const { user, tokens } = await registerAndLogin()

  const missingConsent = await onboard(tokens.access_token, { consents: {} })
  assert.equal(missingConsent.status, 400)
  assert.equal(missingConsent.body.error.code, 'CONSENT_REQUIRED')

  const created = await onboard(tokens.access_token, { category_id: categoryId })
  assert.equal(created.status, 201, JSON.stringify(created.body))
  assert.equal(created.body.vendor.status, 'active')
  assert.equal(created.body.main_store.is_main, true)
  assert.equal(created.body.main_store.status, 'pending')
  assert.equal(created.body.main_store.visibility, 'published')
  assert.equal(created.body.main_store.is_public, false)
  assert.equal(created.body.main_store.category_id, categoryId)
  assert.ok(created.body.main_store.slug.length > 0)

  // Not public until an administrator approves it.
  assert.equal((await api('GET', `/api/v1/stores/${created.body.main_store.slug}`)).status, 404)
  assert.ok((await notificationTypes(user.id)).includes('store.pending_approval'))

  const status = await api('GET', '/api/v1/vendor/onboarding/status', { token: tokens.access_token })
  assert.equal(status.status, 200)
  assert.equal(status.body.status, 'active')
  assert.equal(status.body.vendor_id, created.body.vendor.id)

  const me = await api('GET', '/api/v1/vendor/me', { token: tokens.access_token })
  assert.equal(me.status, 200)
  assert.equal(me.body.id, created.body.vendor.id)
  assert.equal(me.body.stores.length, 1)

  const duplicate = await onboard(tokens.access_token)
  assert.equal(duplicate.status, 409)
  assert.equal(duplicate.body.error.code, 'VENDOR_ALREADY_EXISTS')
})

dbTest('PATCH /vendor/me updates allowed fields only while not suspended', async () => {
  const { tokens } = await registerAndLogin()
  const created = await onboard(tokens.access_token)
  assert.equal(created.status, 201)

  const patched = await api('PATCH', '/api/v1/vendor/me', {
    token: tokens.access_token,
    body: { business_name: 'Renamed Biz', business_description: 'Updated desc' },
  })
  assert.equal(patched.status, 200)
  assert.equal(patched.body.business_name, 'Renamed Biz')

  const empty = await api('PATCH', '/api/v1/vendor/me', {
    token: tokens.access_token,
    body: {},
  })
  assert.equal(empty.status, 400)
})

dbTest('store rules: main-store uniqueness, sub-store flag, slug, ownership', async () => {
  await setSubstoresFlag(false)
  const { tokens: tokenA } = await registerAndLogin()
  const vendorA = await onboard(tokenA.access_token, { business_name: `Alpha Store ${Date.now()}-${Math.random().toString(36).slice(2, 8)}` })
  assert.equal(vendorA.status, 201)
  const mainA = vendorA.body.main_store

  // Second main store rejected (application-level; DB unique index backs it).
  const secondMain = await api('POST', '/api/v1/vendor/stores', {
    token: tokenA.access_token,
    body: { name: 'Another Main' },
  })
  assert.equal(secondMain.status, 409)
  assert.equal(secondMain.body.error.code, 'MAIN_STORE_EXISTS')

  // Sub-store blocked while feature.substores is disabled (default).
  const blockedSub = await api('POST', '/api/v1/vendor/stores', {
    token: tokenA.access_token,
    body: { name: 'Sub A', parent_id: mainA.id },
  })
  assert.equal(blockedSub.status, 403)
  assert.equal(blockedSub.body.error.code, 'FEATURE_DISABLED')

  await setSubstoresFlag(true)
  try {
    const sub = await api('POST', '/api/v1/vendor/stores', {
      token: tokenA.access_token,
      body: {
        name: 'Alpha Sub',
        parent_id: mainA.id,
        whatsapp_e164: '+237600000002',
        slug: `alpha-sub-${Date.now()}`,
      },
    })
    assert.equal(sub.status, 201, JSON.stringify(sub.body))
    assert.equal(sub.body.is_main, false)
    assert.equal(sub.body.parent_store_id, mainA.id)
    assert.equal(sub.body.status, 'pending')

    // Same-vendor parent enforced; cross-vendor parent rejected with 404.
    const { tokens: tokenB } = await registerAndLogin()
    const vendorB = await onboard(tokenB.access_token, { business_name: `Beta Store ${Date.now()}-${Math.random().toString(36).slice(2, 8)}` })
    assert.equal(vendorB.status, 201)

    const crossVendor = await api('POST', '/api/v1/vendor/stores', {
      token: tokenB.access_token,
      body: { name: 'Sneaky Sub', parent_id: mainA.id },
    })
    assert.equal(crossVendor.status, 404)

    // Slug uniqueness: reuse the sub-store slug.
    const dupSlug = await api('POST', '/api/v1/vendor/stores', {
      token: tokenB.access_token,
      body: { name: 'Beta Sub', parent_id: vendorB.body.main_store.id, slug: sub.body.slug },
    })
    assert.equal(dupSlug.status, 409)
    assert.equal(dupSlug.body.error.code, 'SLUG_TAKEN')

    // PATCH ownership: vendor B cannot touch vendor A's store.
    const foreignPatch = await api('PATCH', `/api/v1/vendor/stores/${mainA.id}`, {
      token: tokenB.access_token,
      body: { name: 'Hijacked' },
    })
    assert.equal(foreignPatch.status, 404)

    const foreignGet = await api('GET', `/api/v1/vendor/stores/${mainA.id}`, {
      token: tokenB.access_token,
    })
    assert.equal(foreignGet.status, 404)

    // Vendor B hierarchy lists only its own stores.
    const listB = await api('GET', '/api/v1/vendor/stores', { token: tokenB.access_token })
    assert.equal(listB.status, 200)
    assert.equal(listB.body.items.length, 1)
    assert.equal(listB.body.items[0].is_main, true)

    // Invalid whatsapp rejected.
    const badWhatsapp = await api('POST', '/api/v1/vendor/stores', {
      token: tokenB.access_token,
      body: { name: 'Bad Contact', parent_id: vendorB.body.main_store.id, whatsapp_e164: 'not-e164' },
    })
    assert.equal(badWhatsapp.status, 400)
  } finally {
    await setSubstoresFlag(false)
  }
})

dbTest('store approval, admin status changes and vendor visibility (DEC-0034)', async () => {
  const { user, tokens } = await registerAndLogin()
  const storeName = `Gamma Goods ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  const created = await onboard(tokens.access_token, { business_name: storeName })
  assert.equal(created.status, 201)
  const main = created.body.main_store
  const vendorToken = tokens.access_token
  const patchStore = (body) => api('PATCH', `/api/v1/vendor/stores/${main.id}`, { token: vendorToken, body })

  // Vendors never set status; they cannot change visibility before approval.
  for (const status of ['active', 'suspended', 'closed']) {
    const attempt = await patchStore({ status })
    assert.equal(attempt.status, 403, JSON.stringify(attempt.body))
    assert.equal(attempt.body.error.code, 'STORE_STATUS_ADMIN_ONLY')
  }
  const earlyHide = await patchStore({ visibility: 'draft' })
  assert.equal(earlyHide.status, 409)
  assert.equal(earlyHide.body.error.code, 'STORE_NOT_ACTIVE')
  // Profile edits stay open while the store awaits approval.
  assert.equal((await patchStore({ city: 'Douala' })).status, 200)

  // Admin store endpoints are for holders of admin.stores_manage only.
  assert.equal((await api('GET', '/api/v1/admin/stores', { token: vendorToken })).status, 401)
  const vendorPortalToken = await adminTokenFor(pool, TEST_JWT_SECRET, user.id)
  assert.equal((await api('GET', '/api/v1/admin/stores', { token: vendorPortalToken })).status, 403)
  assert.equal((await api('PATCH', `/api/v1/admin/stores/${main.id}`, { token: vendorPortalToken, body: { status: 'active' } })).status, 403)
  assert.equal((await api('GET', '/api/v1/admin/stores')).status, 401)

  const { user: adminUser, tokens: adminTokens } = await registerAndLogin()
  await makeSuperAdmin(adminUser.id)
  const adminToken = await adminTokenFor(pool, TEST_JWT_SECRET, adminUser.id)
  assert.ok(adminTokens.access_token)
  const adminPatch = (body) => api('PATCH', `/api/v1/admin/stores/${main.id}`, { token: adminToken, body })

  const pending = await api('GET', `/api/v1/admin/stores?status=pending&q=${encodeURIComponent(storeName)}`, { token: adminToken })
  assert.equal(pending.status, 200, JSON.stringify(pending.body))
  assert.equal(pending.body.total, 1)
  assert.equal(pending.body.items[0].id, main.id)
  assert.equal(pending.body.items[0].owner.id, user.id)
  assert.equal(pending.body.items[0].status, 'pending')
  assert.equal((await api('GET', '/api/v1/admin/stores?status=draft', { token: adminToken })).status, 400)
  assert.equal((await api(`GET`, `/api/v1/admin/stores/${main.id}`, { token: adminToken })).body.id, main.id)
  assert.equal((await api('GET', '/api/v1/admin/stores/00000000-0000-4000-8000-000000000000', { token: adminToken })).status, 404)

  // 'pending' is never a target; unknown statuses rejected.
  assert.equal((await adminPatch({ status: 'pending' })).status, 400)
  // Suspending a pending store is not a valid transition.
  assert.equal((await adminPatch({ status: 'suspended', duration_days: 2 })).status, 409)

  // Approve: the store goes live (visibility defaults to published).
  const approved = await adminPatch({ status: 'active' })
  assert.equal(approved.status, 200, JSON.stringify(approved.body))
  assert.equal(approved.body.status, 'active')
  assert.equal(approved.body.is_public, true)
  assert.ok((await notificationTypes(user.id)).includes('store.approved'))
  assert.equal((await adminPatch({ status: 'active' })).status, 409)

  const publicStore = await api('GET', `/api/v1/stores/${main.slug}`)
  assert.equal(publicStore.status, 200)
  assert.equal(publicStore.body.slug, main.slug)
  assert.equal(publicStore.body.is_main, true)
  assert.equal(publicStore.body.published_product_count, 0)
  assert.equal(publicStore.body.vendor_id, undefined)
  assert.equal(publicStore.body.contact.whatsapp_e164, '+237600000001')
  // DEC-0007 / TP-0804: trust statuses are exposed as two distinct keys.
  assert.deepEqual(publicStore.body.trust, {
    verification_status: 'unverified',
    certification_status: 'none',
  })
  const publicProducts = await api('GET', `/api/v1/stores/${main.slug}/products?page=1&limit=10`)
  assert.equal(publicProducts.status, 200)
  assert.deepEqual(publicProducts.body.items, [])

  // Vendor hides (draft) and shows (published) the active store.
  assert.equal((await patchStore({ visibility: 'hidden' })).status, 400)
  const hidden = await patchStore({ visibility: 'draft' })
  assert.equal(hidden.status, 200)
  assert.equal(hidden.body.visibility, 'draft')
  assert.equal(hidden.body.is_public, false)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 404)
  const directory = await api('GET', '/api/v1/stores?limit=50')
  assert.equal(directory.status, 200)
  assert.ok(!directory.body.items.some((item) => item.slug === main.slug), 'hidden store must not be listed')
  const shown = await patchStore({ visibility: 'published' })
  assert.equal(shown.status, 200)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 200)

  // Suspension needs exactly one duration.
  assert.equal((await adminPatch({ status: 'suspended' })).status, 400)
  assert.equal((await adminPatch({ status: 'suspended', duration_days: 0 })).status, 400)
  assert.equal((await adminPatch({ status: 'suspended', duration_days: 2, suspended_until: new Date(Date.now() + 86_400_000).toISOString() })).status, 400)
  assert.equal((await adminPatch({ status: 'suspended', suspended_until: '2000-01-01T00:00:00Z' })).status, 400)
  const suspended = await adminPatch({ status: 'suspended', duration_days: 3, reason: 'Counterfeit listings reported' })
  assert.equal(suspended.status, 200, JSON.stringify(suspended.body))
  assert.equal(suspended.body.status, 'suspended')
  assert.equal(suspended.body.status_reason, 'Counterfeit listings reported')
  const days = (Date.parse(suspended.body.suspended_until) - Date.now()) / 86_400_000
  assert.ok(days > 2.9 && days <= 3, `suspended_until is ${days} days away`)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 404)
  assert.ok((await notificationTypes(user.id)).includes('store.suspended'))
  // A suspended store's visibility cannot change.
  assert.equal((await patchStore({ visibility: 'draft' })).body.error.code, 'STORE_NOT_ACTIVE')
  // Re-suspending changes the end date.
  const extended = await adminPatch({ status: 'suspended', duration_days: 10 })
  assert.equal(extended.status, 200)
  assert.ok(Date.parse(extended.body.suspended_until) > Date.parse(suspended.body.suspended_until))

  // When the duration ends the store is active again (lifted on read).
  await pool.query(`UPDATE stores SET suspended_until = now() - interval '1 minute' WHERE id = $1`, [main.id])
  const lifted = await api('GET', `/api/v1/vendor/stores/${main.id}`, { token: vendorToken })
  assert.equal(lifted.body.status, 'active')
  assert.equal(lifted.body.suspended_until, null)
  assert.equal(lifted.body.status_reason, null)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 200)
  assert.ok((await notificationTypes(user.id)).includes('store.reactivated'))

  // Close down (not deleted), then reopen.
  const closed = await adminPatch({ status: 'closed', reason: 'Owner request' })
  assert.equal(closed.status, 200)
  assert.equal(closed.body.status, 'closed')
  assert.ok(closed.body.closed_at !== null)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 404)
  assert.equal((await api('GET', `/api/v1/vendor/stores/${main.id}`, { token: vendorToken })).status, 200)
  assert.equal((await adminPatch({ status: 'suspended', duration_days: 1 })).status, 409)
  const reopened = await adminPatch({ status: 'active' })
  assert.equal(reopened.status, 200)
  assert.equal(reopened.body.closed_at, null)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 200)

  const audit = await pool.query(
    `SELECT metadata->>'to' AS to FROM audit_log
     WHERE target_id = $1 AND action = 'store.status_changed' ORDER BY created_at`,
    [main.id],
  )
  assert.deepEqual(audit.rows.map((row) => row.to), ['active', 'suspended', 'suspended', 'closed', 'active'])
})

dbTest('sub-store public URL gated by feature flag; dashboard shape', async () => {
  await setSubstoresFlag(true)
  const { tokens } = await registerAndLogin()
  const created = await onboard(tokens.access_token, { business_name: `Delta Dept ${Date.now()}-${Math.random().toString(36).slice(2, 8)}` })
  assert.equal(created.status, 201)
  const main = created.body.main_store
  await approveStore(main.id)

  const sub = await api('POST', '/api/v1/vendor/stores', {
    token: tokens.access_token,
    body: { name: `Delta Sub ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, parent_id: main.id },
  })
  assert.equal(sub.status, 201, JSON.stringify(sub.body))
  assert.equal(sub.body.status, 'pending')

  // A sub-store awaiting approval is not public regardless of flag.
  assert.equal((await api('GET', `/api/v1/stores/${sub.body.slug}`)).status, 404)

  await approveStore(sub.body.id)
  assert.equal((await api('GET', `/api/v1/stores/${sub.body.slug}`)).status, 200)

  // Flag off -> sub-store public URL disappears, main store unaffected.
  await setSubstoresFlag(false)
  assert.equal((await api('GET', `/api/v1/stores/${sub.body.slug}`)).status, 404)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 200)

  const dashboard = await api('GET', '/api/v1/vendor/dashboard', { token: tokens.access_token })
  assert.equal(dashboard.status, 200)
  assert.equal(dashboard.body.vendor.id, created.body.vendor.id)
  assert.equal(dashboard.body.totals.stores, 2)
  assert.equal(dashboard.body.totals.main_stores, 1)
  assert.equal(dashboard.body.totals.sub_stores, 1)
  assert.equal(dashboard.body.totals.published_products, 0)
  assert.equal(dashboard.body.stores.length, 2)
})

dbTest('store delete needs the typed store name and removes its products', async () => {
  await setSubstoresFlag(true)
  const { tokens } = await registerAndLogin()
  const created = await onboard(tokens.access_token, { business_name: `Epsilon Mart ${Date.now()}-${Math.random().toString(36).slice(2, 8)}` })
  assert.equal(created.status, 201)
  const main = created.body.main_store
  const remove = (store, body) => api('DELETE', `/api/v1/vendor/stores/${store.id}`, { token: tokens.access_token, body })

  const sub = await api('POST', '/api/v1/vendor/stores', {
    token: tokens.access_token,
    body: { name: `Epsilon Sub ${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, parent_id: main.id },
  })
  assert.equal(sub.status, 201)

  // The owner must type the exact store name.
  const noConfirm = await remove(main)
  assert.equal(noConfirm.status, 400)
  assert.equal(noConfirm.body.error.code, 'CONFIRMATION_REQUIRED')
  const wrongName = await remove(main, { confirm_name: `${main.name.toLowerCase()}x` })
  assert.equal(wrongName.status, 400)
  assert.equal(wrongName.body.error.code, 'CONFIRMATION_MISMATCH')

  // Main store with a live sub-store cannot be deleted.
  const deleteMain = await remove(main, { confirm_name: main.name })
  assert.equal(deleteMain.status, 409)
  assert.equal(deleteMain.body.error.code, 'STORE_HAS_CHILDREN')

  // Sub-store deletes cleanly.
  const deleteSub = await remove(sub.body, { confirm_name: sub.body.name })
  assert.equal(deleteSub.status, 200)
  assert.equal(deleteSub.body.deleted, true)

  // A store with published products can be deleted; its products go with it.
  await approveStore(main.id)
  const product = await pool.query(
    `INSERT INTO products (store_id, category_id, name, slug, price_minor_units, currency, status, published_at)
     VALUES ($1, $2, 'Epsilon Kettle', $3, 5000, 'XAF', 'published', now()) RETURNING id`,
    [main.id, categoryId, `epsilon-kettle-${Date.now()}`],
  )
  const deleteMain2 = await remove(main, { confirm_name: ` ${main.name} ` })
  assert.equal(deleteMain2.status, 200, JSON.stringify(deleteMain2.body))
  assert.equal(deleteMain2.body.products_removed, 1)
  const gone = await pool.query('SELECT deleted_at FROM products WHERE id = $1', [product.rows[0].id])
  assert.notEqual(gone.rows[0].deleted_at, null)
  assert.equal((await api('GET', `/api/v1/stores/${main.slug}`)).status, 404)
  assert.equal((await api('GET', `/api/v1/vendor/stores/${main.id}`, { token: tokens.access_token })).status, 404)

  // Unauthenticated vendor routes rejected.
  assert.equal((await api('GET', '/api/v1/vendor/me')).status, 401)
  assert.equal((await api('POST', '/api/v1/vendor/onboarding', { body: {} })).status, 401)
  assert.equal((await api('GET', '/api/v1/vendor/dashboard')).status, 401)
})

dbTest('admin bulk store delete: super admin only, sub-stores first, owner told (DEC-0054)', async () => {
  await setSubstoresFlag(true)
  try {
    const { user, tokens } = await registerAndLogin()
    const created = await onboard(tokens.access_token)
    assert.equal(created.status, 201)
    const main = created.body.main_store
    await approveStore(main.id)
    const sub = await api('POST', '/api/v1/vendor/stores', { token: tokens.access_token, body: { name: `Bulk Sub ${Date.now()}`, parent_id: main.id } })
    assert.equal(sub.status, 201, JSON.stringify(sub.body))

    const { user: adminUser } = await registerAndLogin()
    await pool.query(`INSERT INTO user_roles (user_id, role_key) VALUES ($1, 'admin') ON CONFLICT DO NOTHING`, [adminUser.id])
    const adminToken = await adminTokenFor(pool, TEST_JWT_SECRET, adminUser.id)
    const { user: superUser } = await registerAndLogin()
    await makeSuperAdmin(superUser.id)
    const superToken = await adminTokenFor(pool, TEST_JWT_SECRET, superUser.id)
    const remove = (token, body) => api('POST', '/api/v1/admin/stores/delete', { token, body })

    assert.equal((await remove(adminToken, { ids: [main.id], reason: 'Fake store' })).status, 403)
    assert.equal((await remove(superToken, { ids: [main.id] })).status, 400)

    // A store with a live sub-store is skipped on its own...
    const alone = await remove(superToken, { ids: [main.id], reason: 'Fake store' })
    assert.equal(alone.status, 200, JSON.stringify(alone.body))
    assert.deepEqual(alone.body.deleted, [])
    assert.match(alone.body.skipped[0].reason, /sub-stores/)

    // ...but goes when its sub-stores are chosen with it.
    const both = await remove(superToken, { ids: [main.id, sub.body.id], reason: 'Fake store' })
    assert.deepEqual([...both.body.deleted].sort(), [main.id, sub.body.id].sort())
    const rows = await pool.query('SELECT deleted_at FROM stores WHERE id = ANY($1::uuid[])', [[main.id, sub.body.id]])
    assert.ok(rows.rows.every((row) => row.deleted_at !== null))
    assert.equal((await api('GET', `/api/v1/admin/stores/${main.id}`, { token: superToken })).status, 404)
    assert.ok((await notificationTypes(user.id)).includes('store.deleted'))
    const audit = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'store.deleted' AND target_id = $1`, [main.id])
    assert.equal(audit.rows[0].metadata.by, 'admin')
    assert.equal(audit.rows[0].metadata.reason, 'Fake store')
  } finally {
    await setSubstoresFlag(false)
  }
})

dbTest('select all matching stores: one request deletes every match (DEC-0060)', async () => {
  const tag = `AllStores${Date.now()}`
  const ids = []
  for (let index = 0; index < 2; index++) {
    const { tokens } = await registerAndLogin()
    const created = await onboard(tokens.access_token, { business_name: `${tag} Shop ${index}` })
    assert.equal(created.status, 201, JSON.stringify(created.body))
    ids.push(created.body.main_store.id)
  }
  const { user: superUser } = await registerAndLogin()
  await makeSuperAdmin(superUser.id)
  const superToken = await adminTokenFor(pool, TEST_JWT_SECRET, superUser.id)
  const listed = await api('GET', `/api/v1/admin/stores?q=${tag}`, { token: superToken })
  assert.equal(listed.body.total, 2, JSON.stringify(listed.body))

  const remove = (body) => api('POST', '/api/v1/admin/stores/delete', { token: superToken, body })
  assert.equal((await remove({ all: true, filters: { q: tag, status: 'gone' }, expected: 2, reason: 'Fake stores' })).status, 400)
  assert.equal((await remove({ all: true, filters: { q: tag }, expected: 1, reason: 'Fake stores' })).status, 409)
  const result = await remove({ all: true, filters: { q: tag }, expected: 2, reason: 'Fake stores' })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.deepEqual([...result.body.deleted].sort(), [...ids].sort())
  assert.equal((await api('GET', `/api/v1/admin/stores?q=${tag}`, { token: superToken })).body.total, 0)
})
