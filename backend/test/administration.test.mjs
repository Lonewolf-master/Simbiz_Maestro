import assert from 'node:assert/strict'
import { once } from 'node:events'
import test, { after, before } from 'node:test'
import { resolveTestDatabaseUrl as resolveDatabaseUrl } from './support/database.mjs'
import { adminTokenFor } from './support/admin-session.mjs'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createDatabasePool } from '../dist/platform/database/pool.js'

/** Admin portal API: analytics, users, security monitor, audit, reports, settings. */

const TEST_JWT_SECRET = 'administration-test-jwt-secret'
const PASSWORD = 'Str0ngPassw0rd!'

let pool
let server
let baseUrl
let seq = 0

async function api(method, path, { token, body } = {}) {
  const headers = { 'content-type': 'application/json' }
  if (token !== undefined) headers.authorization = `Bearer ${token}`
  const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await response.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* csv or empty */ }
  return { status: response.status, body: json, text, headers: response.headers }
}

async function register(label = 'u') {
  seq += 1
  const email = `admpt-${label}-${Date.now()}-${seq}@example.test`
  const response = await api('POST', '/api/v1/auth/register', { body: { email, password: PASSWORD, display_name: `=cmd|' /C calc'!A0 ${seq}`, locale: 'en' } })
  assert.equal(response.status, 201, JSON.stringify(response.body))
  return { email, user: response.body.user, tokens: response.body.tokens }
}

async function staffToken(role) {
  const account = await register(role)
  await pool.query(`INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, $2, $1)`, [account.user.id, role])
  return { ...account, token: await adminTokenFor(pool, TEST_JWT_SECRET, account.user.id) }
}

function dbTest(name, fn) {
  test(name, async (t) => {
    if (baseUrl === undefined) {
      t.skip('development database is not reachable')
      return
    }
    await fn(t)
  })
}

before(async () => {
  pool = createDatabasePool(resolveDatabaseUrl())
  try {
    await pool.query('SELECT 1')
  } catch {
    await pool.end()
    pool = undefined
    return
  }
  const config = loadConfig({ DATABASE_URL: resolveDatabaseUrl(), JWT_SECRET: TEST_JWT_SECRET, NODE_ENV: 'test' })
  server = createApp({ async checkDatabase() {} }, { pool, config }).listen(0)
  await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  if (server !== undefined) {
    server.close()
    await once(server, 'close')
  }
  if (pool !== undefined) await pool.end()
})

dbTest('overview and analytics are aggregates behind the admin portal token', async () => {
  const admin = await staffToken('admin')
  const plain = await register('plain')
  assert.equal((await api('GET', '/api/v1/admin/overview', { token: admin.tokens.access_token })).status, 401)
  assert.equal((await api('GET', '/api/v1/admin/overview', { token: await adminTokenFor(pool, TEST_JWT_SECRET, plain.user.id) })).status, 403)

  const overview = await api('GET', '/api/v1/admin/overview', { token: admin.token })
  assert.equal(overview.status, 200, JSON.stringify(overview.body))
  assert.equal(overview.body.trend.buckets.length, 30)
  assert.equal(overview.body.trend.series.signups.length, 30)
  assert.ok(overview.body.totals.users >= 2)
  assert.ok(overview.body.last_30_days.signups >= 2)
  assert.equal(typeof overview.body.queues.open_reports, 'number')

  const weekly = await api('GET', '/api/v1/admin/analytics/timeseries?days=90', { token: admin.token })
  assert.equal(weekly.status, 200)
  assert.equal(weekly.body.range.granularity, 'week')
  assert.equal(weekly.body.range.timezone, 'UTC')
  for (const values of Object.values(weekly.body.series.series)) assert.equal(values.length, weekly.body.series.buckets.length)
  const serialized = JSON.stringify(weekly.body)
  for (const forbidden of ['"email"', '"password_hash"', '"identifier_hash"']) assert.ok(!serialized.includes(forbidden))

  const daily = await api('GET', '/api/v1/admin/analytics/timeseries?from=2026-12-01&to=2026-12-07&granularity=day', { token: admin.token })
  assert.equal(daily.status, 200)
  assert.equal(daily.body.series.buckets.length, 7)
  assert.equal(daily.body.series.buckets[0], '2026-12-01')
  assert.equal((await api('GET', '/api/v1/admin/analytics/timeseries?from=2026-12-09&to=2026-12-01', { token: admin.token })).status, 400)
  assert.equal((await api('GET', '/api/v1/admin/analytics/timeseries?from=2024-01-01&to=2026-12-01', { token: admin.token })).status, 400)
  assert.equal((await api('GET', '/api/v1/admin/analytics/timeseries?from=12/01/2026', { token: admin.token })).status, 400)
})

dbTest('account monitoring: search, details (audited), suspension rules and sign-in blocking', async () => {
  const admin = await staffToken('admin')
  const otherAdmin = await staffToken('admin')
  const superAdmin = await staffToken('super_admin')
  const member = await register('member')

  const list = await api('GET', `/api/v1/admin/users?q=${encodeURIComponent(member.email)}`, { token: admin.token })
  assert.equal(list.status, 200)
  assert.equal(list.body.total, 1)
  assert.equal(list.body.items[0].id, member.user.id)
  assert.equal(list.body.items[0].password_hash, undefined)
  // LIKE wildcards in the search are literal.
  assert.equal((await api('GET', '/api/v1/admin/users?q=%25', { token: admin.token })).body.total, 0)

  const detail = await api('GET', `/api/v1/admin/users/${member.user.id}`, { token: admin.token })
  assert.equal(detail.status, 200)
  assert.equal(detail.body.email, member.email)
  assert.equal(detail.body.has_password, true)
  assert.equal(detail.body.password_hash, undefined)
  const viewed = await pool.query(`SELECT 1 FROM audit_log WHERE action = 'admin.user_viewed' AND actor_user_id = $1 AND target_id = $2`, [admin.user.id, member.user.id])
  assert.equal(viewed.rowCount, 1, 'viewing an account is audited')

  // Guards: no self-actions, admins cannot act on admins, a reason is required.
  assert.equal((await api('POST', `/api/v1/admin/users/${admin.user.id}/suspend`, { token: admin.token, body: { reason: 'Testing self' } })).status, 403)
  assert.equal((await api('POST', `/api/v1/admin/users/${otherAdmin.user.id}/suspend`, { token: admin.token, body: { reason: 'Peer action' } })).status, 403)
  assert.equal((await api('POST', `/api/v1/admin/users/${superAdmin.user.id}/suspend`, { token: admin.token, body: { reason: 'Escalation' } })).status, 403)
  assert.equal((await api('POST', `/api/v1/admin/users/${member.user.id}/suspend`, { token: admin.token, body: {} })).status, 400)
  assert.equal((await api('POST', `/api/v1/admin/users/${member.user.id}/suspend`, { token: admin.token, body: { reason: 'Spam posts', days: 0 } })).status, 400)

  const suspended = await api('POST', `/api/v1/admin/users/${member.user.id}/suspend`, { token: admin.token, body: { reason: 'Spam posts', days: 3 } })
  assert.equal(suspended.status, 200, JSON.stringify(suspended.body))
  assert.ok(suspended.body.suspended_until)
  assert.equal((await api('GET', '/api/v1/auth/me', { token: member.tokens.access_token })).status, 401, 'suspension ends sessions at once')
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: member.email, password: PASSWORD } })).status, 403)

  // An expired temporary suspension lifts itself at the next sign-in.
  await pool.query(`UPDATE users SET suspended_until = now() - interval '1 minute' WHERE id = $1`, [member.user.id])
  const back = await api('POST', '/api/v1/auth/login', { body: { identifier: member.email, password: PASSWORD } })
  assert.equal(back.status, 200, JSON.stringify(back.body))

  const permanent = await api('POST', `/api/v1/admin/users/${member.user.id}/suspend`, { token: admin.token, body: { reason: 'Repeat abuse' } })
  assert.equal(permanent.body.suspended_until, null)
  const reactivated = await api('POST', `/api/v1/admin/users/${member.user.id}/reactivate`, { token: admin.token, body: { reason: 'Appeal accepted' } })
  assert.equal(reactivated.status, 200)
  assert.equal((await api('POST', `/api/v1/admin/users/${member.user.id}/reactivate`, { token: admin.token, body: { reason: 'Again please' } })).status, 409)

  const signIns = await api('GET', `/api/v1/admin/users/${member.user.id}/sign-ins`, { token: admin.token })
  assert.ok(signIns.body.items.some((event) => event.outcome === 'blocked'))
  const activity = await api('GET', `/api/v1/admin/users/${member.user.id}/activity`, { token: admin.token })
  const actions = activity.body.items.map((item) => item.action)
  for (const action of ['user.suspended', 'user.reactivated', 'admin.user_viewed']) assert.ok(actions.includes(action), `missing ${action}`)

  // The Super Admin may act on admins.
  const bySuper = await api('POST', `/api/v1/admin/users/${otherAdmin.user.id}/sessions/revoke`, { token: superAdmin.token, body: { reason: 'Lost laptop' } })
  assert.equal(bySuper.status, 200)

  const security = await api('GET', '/api/v1/admin/security/summary?days=7', { token: admin.token })
  assert.equal(security.status, 200)
  assert.ok(Array.isArray(security.body.daily))
  const events = await api('GET', '/api/v1/admin/security/events?outcome=blocked', { token: admin.token })
  assert.ok(events.body.items.every((event) => event.outcome === 'blocked'))
})

dbTest('audit log search and CSV export are audited and formula-safe', async () => {
  const admin = await staffToken('admin')
  const member = await register('csv')
  await api('POST', `/api/v1/admin/users/${member.user.id}/sessions/revoke`, { token: admin.token, body: { reason: 'Export test' } })

  const listed = await api('GET', `/api/v1/admin/audit?target_id=${member.user.id}&action=user.`, { token: admin.token })
  assert.equal(listed.status, 200)
  assert.ok(listed.body.items.length >= 1)
  assert.ok(listed.body.items.every((item) => item.action.startsWith('user.')))
  assert.equal((await api('GET', '/api/v1/admin/audit?actor_id=nope', { token: admin.token })).status, 400)

  const facets = await api('GET', '/api/v1/admin/audit/facets', { token: admin.token })
  assert.ok(facets.body.actions.some((item) => item.action === 'user.sessions_revoked_by_admin'))

  const exported = await api('GET', `/api/v1/admin/audit/export?actor_id=${member.user.id}`, { token: admin.token })
  assert.equal(exported.status, 200)
  assert.match(exported.headers.get('content-type'), /text\/csv/)
  assert.match(exported.headers.get('content-disposition'), /attachment; filename="simbiz-audit-/)
  // The member's display name starts with "=": it must not reach a spreadsheet as a formula.
  assert.ok(exported.text.includes(`"'=cmd`), 'formula-looking cells are prefixed')
  assert.ok(!/(^|,)"=cmd/m.test(exported.text))
  const exportAudit = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'audit.exported' AND actor_user_id = $1`, [admin.user.id])
  assert.equal(exportAudit.rowCount, 1)
})

dbTest('report queue: hiding content needs a note and resolves the report in one step', async () => {
  const admin = await staffToken('admin')
  const author = await register('author')
  const reporter = await register('reporter')
  const product = await pool.query(`SELECT id FROM products WHERE deleted_at IS NULL LIMIT 1`)
  let productId = product.rows[0]?.id
  if (productId === undefined) {
    // Fall back to any uuid: comments only need a target id for this test.
    productId = '00000000-0000-4000-8000-000000000001'
  }
  const comment = await pool.query(
    `INSERT INTO comments (user_id, target_type, target_id, body) VALUES ($1, 'product', $2, 'Buy cheap pills here') RETURNING id`,
    [author.user.id, productId],
  )
  const report = await pool.query(
    `INSERT INTO reports (reporter_user_id, target_type, target_id, reason) VALUES ($1, 'comment', $2, 'spam') RETURNING id`,
    [reporter.user.id, comment.rows[0].id],
  )
  const reportId = report.rows[0].id

  const queue = await api('GET', '/api/v1/admin/reports?status=open&target_type=comment', { token: admin.token })
  assert.equal(queue.status, 200)
  const item = queue.body.items.find((entry) => entry.id === reportId)
  assert.ok(item, 'the new report is in the open queue')
  assert.equal(item.target_title, 'Buy cheap pills here')
  assert.equal(item.reports_on_target, 1)

  assert.equal((await api('PATCH', `/api/v1/admin/reports/${reportId}`, { token: admin.token, body: { status: 'resolved', action: 'hide' } })).status, 400, 'a note is required')
  assert.equal((await api('PATCH', `/api/v1/admin/reports/${reportId}`, { token: admin.token, body: { status: 'in_review', action: 'remove', note: 'x' } })).status, 400)
  assert.equal((await api('PATCH', `/api/v1/admin/reports/${reportId}`, { token: admin.token, body: { status: 'closed' } })).status, 400)

  const review = await api('PATCH', `/api/v1/admin/reports/${reportId}`, { token: admin.token, body: { status: 'in_review' } })
  assert.equal(review.status, 200)
  const hidden = await api('PATCH', `/api/v1/admin/reports/${reportId}`, { token: admin.token, body: { status: 'resolved', action: 'hide', note: 'Spam link' } })
  assert.equal(hidden.status, 200, JSON.stringify(hidden.body))
  assert.equal(hidden.body.content_updated, true)
  const after = await pool.query('SELECT status FROM comments WHERE id = $1', [comment.rows[0].id])
  assert.equal(after.rows[0].status, 'hidden')
  const cases = await pool.query(`SELECT state, resolution_action, resolution_notes FROM moderation_cases WHERE report_id = $1 ORDER BY created_at`, [reportId])
  assert.deepEqual(cases.rows.map((row) => row.state), ['assigned', 'resolved'])
  assert.equal(cases.rows[1].resolution_action, 'hide')
  const reportRow = await pool.query('SELECT status, resolved_at FROM reports WHERE id = $1', [reportId])
  assert.equal(reportRow.rows[0].status, 'resolved')
  assert.ok(reportRow.rows[0].resolved_at)
})

dbTest('platform settings: super admin only, allow-listed and validated', async () => {
  const admin = await staffToken('admin')
  const superAdmin = await staffToken('super_admin')
  assert.equal((await api('GET', '/api/v1/admin/settings', { token: admin.token })).status, 403)

  const settings = await api('GET', '/api/v1/admin/settings', { token: superAdmin.token })
  assert.equal(settings.status, 200)
  const limit = settings.body.items.find((item) => item.key === 'catalogue.free_listing_limit')
  assert.equal(typeof limit.value, 'number')

  assert.equal((await api('PATCH', '/api/v1/admin/settings/platform.default_currency', { token: superAdmin.token, body: { value: 'USD' } })).status, 404)
  assert.equal((await api('PATCH', '/api/v1/admin/settings/catalogue.free_listing_limit', { token: superAdmin.token, body: { value: 0 } })).status, 400)
  assert.equal((await api('PATCH', '/api/v1/admin/settings/catalogue.free_listing_limit', { token: superAdmin.token, body: { value: '30' } })).status, 400)
  assert.equal((await api('PATCH', '/api/v1/admin/settings/feature.substores', { token: superAdmin.token, body: { value: 'yes' } })).status, 400)
  assert.equal((await api('PATCH', '/api/v1/admin/settings/analytics.events_anonymize_days', { token: superAdmin.token, body: { value: 3000 } })).status, 400, 'anonymise before deleting')

  const original = limit.value
  const changed = await api('PATCH', '/api/v1/admin/settings/catalogue.free_listing_limit', { token: superAdmin.token, body: { value: original + 5 } })
  assert.equal(changed.status, 200)
  const audit = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'config.updated' AND actor_user_id = $1`, [superAdmin.user.id])
  assert.deepEqual(audit.rows[0].metadata, { key: 'catalogue.free_listing_limit', from: original, to: original + 5 })
  await api('PATCH', '/api/v1/admin/settings/catalogue.free_listing_limit', { token: superAdmin.token, body: { value: original } })
})

dbTest('bulk account delete: role rules, vendor stores go too, email freed, audited (DEC-0054)', async () => {
  const admin = await staffToken('admin')
  const superAdmin = await staffToken('super_admin')
  const otherAdmin = await staffToken('admin')
  const plain = await register('gone')
  const seller = await register('seller')
  const onboarded = await api('POST', '/api/v1/vendor/onboarding', {
    token: seller.tokens.access_token,
    body: { business_name: `Bulk Delete Biz ${Date.now()}-${seq}`, business_description: 'Test', consents: { terms_accepted: true }, contact: { whatsapp_e164: '+237600000002' } },
  })
  assert.equal(onboarded.status, 201, JSON.stringify(onboarded.body))
  const storeId = onboarded.body.main_store.id
  const missing = '00000000-0000-4000-8000-000000000000'
  const remove = (token, body) => api('POST', '/api/v1/admin/users/delete', { token, body })

  // Portal token, a list of ids and a reason are required.
  assert.equal((await remove(plain.tokens.access_token, { ids: [plain.user.id], reason: 'Spam account' })).status, 401)
  assert.equal((await remove(admin.token, { ids: [], reason: 'Spam account' })).status, 400)
  assert.equal((await remove(admin.token, { ids: ['not-a-uuid'], reason: 'Spam account' })).status, 400)
  assert.equal((await remove(admin.token, { ids: [plain.user.id], reason: 'no' })).status, 400)

  const result = await remove(admin.token, {
    ids: [plain.user.id, seller.user.id, otherAdmin.user.id, superAdmin.user.id, admin.user.id, missing],
    reason: 'Test clean-up',
  })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.deepEqual([...result.body.deleted].sort(), [plain.user.id, seller.user.id].sort())
  const skipped = Object.fromEntries(result.body.skipped.map((item) => [item.id, item.reason]))
  assert.match(skipped[otherAdmin.user.id], /Only the Super Admin/)
  assert.match(skipped[superAdmin.user.id], /Super Admin accounts cannot be changed/)
  assert.match(skipped[admin.user.id], /your own account/)
  assert.match(skipped[missing], /no longer exists/)
  assert.equal(result.body.stores_removed, 1)

  // Deleted accounts cannot sign in or use old tokens; the email is free again.
  assert.equal((await api('POST', '/api/v1/auth/login', { body: { identifier: plain.email, password: PASSWORD } })).status, 401)
  assert.equal((await api('GET', '/api/v1/auth/me', { token: plain.tokens.access_token })).status, 401)
  const again = await api('POST', '/api/v1/auth/register', { body: { email: plain.email, password: PASSWORD, display_name: 'Back again', locale: 'en' } })
  assert.equal(again.status, 201, JSON.stringify(again.body))

  // The seller's vendor profile and store went with the account.
  const store = await pool.query('SELECT deleted_at FROM stores WHERE id = $1', [storeId])
  assert.notEqual(store.rows[0].deleted_at, null)
  const vendor = await pool.query('SELECT deleted_at FROM vendors WHERE user_id = $1', [seller.user.id])
  assert.notEqual(vendor.rows[0].deleted_at, null)
  const users = await pool.query('SELECT status FROM users WHERE id = ANY($1::uuid[])', [[plain.user.id, seller.user.id]])
  assert.deepEqual(users.rows.map((row) => row.status), ['deleted', 'deleted'])
  const audit = await pool.query(`SELECT target_id, metadata FROM audit_log WHERE action = 'user.deleted_by_admin' AND actor_user_id = $1`, [admin.user.id])
  assert.equal(audit.rowCount, 2)
  assert.equal(audit.rows[0].metadata.reason, 'Test clean-up')

  // Only the Super Admin may delete another admin.
  const bySuper = await remove(superAdmin.token, { ids: [otherAdmin.user.id], reason: 'Left the team' })
  assert.deepEqual(bySuper.body.deleted, [otherAdmin.user.id])
  // Deleted accounts drop out of the account list.
  const listed = await api('GET', `/api/v1/admin/users?q=${encodeURIComponent(plain.email)}`, { token: superAdmin.token })
  assert.ok(listed.body.items.every((item) => item.id !== plain.user.id))
})

/** A staff account made directly in the database (sign-up is rate limited, and this file signs up many). */
async function insertedStaff(role) {
  seq += 1
  const inserted = await pool.query('INSERT INTO users (email, display_name) VALUES ($1, $2) RETURNING id', [`admpt-db-${role}-${Date.now()}-${seq}@example.test`, `Staff ${seq}`])
  const user = { id: inserted.rows[0].id }
  await pool.query('INSERT INTO user_roles (user_id, role_key, granted_by) VALUES ($1, $2, $1)', [user.id, role])
  return { user, token: await adminTokenFor(pool, TEST_JWT_SECRET, user.id) }
}

dbTest('select all matching: deletes every account the filters show, guarded by the count (DEC-0060)', async () => {
  const admin = await insertedStaff('admin')
  const superAdmin = await insertedStaff('super_admin')
  const remove = (token, body) => api('POST', '/api/v1/admin/users/delete', { token, body })
  const tag = `allmode${Date.now()}`
  const made = []
  // Inserted directly: sign-up is rate limited and this file already signs up many.
  for (let index = 0; index < 3; index++) {
    const inserted = await pool.query('INSERT INTO users (email, display_name) VALUES ($1, $2) RETURNING id', [`${tag}-${index}@example.test`, `All Mode ${index}`])
    made.push(inserted.rows[0].id)
  }
  const shown = await api('GET', `/api/v1/admin/users?q=${tag}`, { token: admin.token })
  assert.equal(shown.body.total, 3)

  // Bad requests: both ids and all, no count, an unknown status filter.
  assert.equal((await remove(admin.token, { all: true, ids: [made[0]], filters: { q: tag }, expected: 3, reason: 'Spam wave' })).status, 400)
  assert.equal((await remove(admin.token, { all: true, filters: { q: tag }, reason: 'Spam wave' })).status, 400)
  assert.equal((await remove(admin.token, { all: true, filters: { q: tag, status: 'nope' }, expected: 3, reason: 'Spam wave' })).status, 400)

  // More match than the person was shown: refused, nothing deleted.
  const changed = await remove(admin.token, { all: true, filters: { q: tag }, expected: 2, reason: 'Spam wave' })
  assert.equal(changed.status, 409, JSON.stringify(changed.body))
  assert.equal(changed.body.error.code, 'SELECTION_CHANGED')
  assert.equal((await api('GET', `/api/v1/admin/users?q=${tag}`, { token: admin.token })).body.total, 3)

  // One request deletes every match, page size does not matter.
  const result = await remove(admin.token, { all: true, filters: { q: tag }, expected: 3, reason: 'Spam wave' })
  assert.equal(result.status, 200, JSON.stringify(result.body))
  assert.deepEqual([...result.body.deleted].sort(), [...made].sort())
  assert.equal((await api('GET', `/api/v1/admin/users?q=${tag}`, { token: admin.token })).body.total, 0)

  // The same rules apply: a Super Admin and yourself are skipped, never deleted.
  const staffTag = `allstaff${Date.now()}`
  await pool.query('UPDATE users SET display_name = $1 WHERE id = ANY($2::uuid[])', [`${staffTag} member`, [admin.user.id, superAdmin.user.id]])
  const staff = await remove(admin.token, { all: true, filters: { q: staffTag, scope: 'staff' }, expected: 2, reason: 'Team clean-up' })
  assert.equal(staff.status, 200, JSON.stringify(staff.body))
  assert.deepEqual(staff.body.deleted, [])
  assert.equal(staff.body.skipped.length, 2)
})

dbTest('reports: delete by ids or every report the list shows; a soft delete that keeps the history (DEC-0061)', async () => {
  const staff = await insertedStaff('admin')
  const remove = (body) => api('POST', '/api/v1/admin/reports/delete', { token: staff.token, body })
  const reporter = await pool.query('INSERT INTO users (email, display_name) VALUES ($1, $2) RETURNING id', [`rptdel-${Date.now()}@example.test`, 'Reporter'])
  const reporterId = reporter.rows[0].id
  const fileReport = async (targetType, status = 'open') => (await pool.query(
    `INSERT INTO reports (reporter_user_id, target_type, target_id, reason, status) VALUES ($1, $2, gen_random_uuid(), 'spam', $3) RETURNING id`,
    [reporterId, targetType, status],
  )).rows[0].id

  // By ids: an in-review report leaves the list, keeps its row and closes its case.
  const one = await fileReport('comment')
  assert.equal((await api('PATCH', `/api/v1/admin/reports/${one}`, { token: staff.token, body: { status: 'in_review' } })).status, 200)
  assert.equal((await remove({ ids: [one] })).status, 400, 'a reason is required')
  const done = await remove({ ids: [one], reason: 'Duplicate of an older report' })
  assert.equal(done.status, 200)
  assert.deepEqual(done.body, { deleted: [one], skipped: [] })
  const row = (await pool.query('SELECT deleted_at, deleted_by, delete_reason, status FROM reports WHERE id = $1', [one])).rows[0]
  assert.ok(row.deleted_at !== null)
  assert.equal(row.deleted_by, staff.user.id)
  assert.equal(row.delete_reason, 'Duplicate of an older report')
  assert.equal(row.status, 'in_review', 'the report itself is kept as it was')
  const cases = await pool.query(`SELECT state FROM moderation_cases WHERE report_id = $1`, [one])
  assert.ok(cases.rows.length > 0 && cases.rows.every((item) => item.state === 'resolved'))
  const audited = await pool.query(`SELECT metadata FROM audit_log WHERE action = 'report.deleted' AND target_id = $1`, [one])
  assert.equal(audited.rows[0]?.metadata.reason, 'Duplicate of an older report')
  const inReview = await api('GET', '/api/v1/admin/reports?status=in_review&target_type=comment&limit=100', { token: staff.token })
  assert.ok(inReview.body.items.every((item) => item.id !== one))
  assert.equal((await api('PATCH', `/api/v1/admin/reports/${one}`, { token: staff.token, body: { status: 'dismissed' } })).status, 404)
  const again = await remove({ ids: [one], reason: 'Duplicate of an older report' })
  assert.deepEqual(again.body.skipped, [{ id: one, reason: 'This report no longer exists.' }])

  // Every report the list shows (status and content type), guarded by the count.
  for (let index = 0; index < 3; index++) await fileReport('store_review', 'dismissed')
  const path = '/api/v1/admin/reports?status=dismissed&target_type=store_review'
  const shown = await api('GET', path, { token: staff.token })
  const total = shown.body.total
  assert.ok(total >= 3)
  const filters = { status: 'dismissed', target_type: 'store_review' }
  assert.equal((await remove({ all: true, filters: { status: 'closed' }, expected: total, reason: 'Old dismissed reports' })).status, 400)
  assert.equal((await remove({ all: true, filters: { target_type: 'store' }, expected: total, reason: 'Old dismissed reports' })).status, 400)
  const changed = await remove({ all: true, filters, expected: total - 1, reason: 'Old dismissed reports' })
  assert.equal(changed.status, 409)
  assert.equal(changed.body.error.code, 'SELECTION_CHANGED')
  assert.equal((await api('GET', path, { token: staff.token })).body.total, total, 'nothing was deleted')
  const all = await remove({ all: true, filters, expected: total, reason: 'Old dismissed reports' })
  assert.equal(all.status, 200)
  assert.equal(all.body.deleted.length, total)
  assert.equal((await api('GET', path, { token: staff.token })).body.total, 0)
  const after = await api('GET', '/api/v1/admin/reports?status=dismissed', { token: staff.token })
  assert.ok(!('dismissed' in after.body.counts) || after.body.counts.dismissed === after.body.total, 'counts leave deleted reports out')
})
