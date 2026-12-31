import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'

async function withServer(app, run) {
  const server = app.listen(0)
  await once(server, 'listening')

  try {
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    await run(`http://127.0.0.1:${address.port}`)
  } finally {
    server.close()
    await once(server, 'close')
  }
}

test('liveness does not depend on database availability', async () => {
  const app = createApp({
    async checkDatabase() {
      throw new Error('database connection detail')
    },
  })

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/live`)

    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { status: 'live' })
  })
})

test('readiness reports ready when the database check succeeds', async () => {
  const app = createApp({
    async checkDatabase() {},
  })

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`)

    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { status: 'ready' })
  })
})

test('readiness reports a generic dependency failure without leaking details', async () => {
  const app = createApp({
    async checkDatabase() {
      throw new Error('sensitive database detail')
    },
  })

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/health`)
    const body = await response.text()

    assert.equal(response.status, 503)
    assert.match(body, /DEPENDENCY_UNAVAILABLE/)
    assert.doesNotMatch(body, /sensitive database detail/)
  })
})

test('scheduled maintenance endpoints fail closed unless the cron bearer secret is configured and valid', async () => {
  const pool = {
    async query() {
      throw new Error('scheduled work must not run for an unauthorized request')
    },
    async connect() {
      throw new Error('scheduled work must not run for an unauthorized request')
    },
  }
  const config = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/test',
    CRON_SECRET: 'test-cron-secret-with-at-least-32-characters',
  })
  const app = createApp({ async checkDatabase() {} }, { pool, config })

  await withServer(app, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/api/cron/retention`)
    assert.equal(missing.status, 401)
    assert.equal((await missing.json()).error.code, 'UNAUTHORIZED')

    const wrong = await fetch(`${baseUrl}/api/cron/store-suspensions`, {
      headers: { authorization: 'Bearer wrong-secret' },
    })
    assert.equal(wrong.status, 401)
    assert.equal((await wrong.json()).error.code, 'UNAUTHORIZED')
  })

  const noSecretConfig = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgres://test:test@127.0.0.1:5432/test',
  })
  const noSecretApp = createApp({ async checkDatabase() {} }, { pool, config: noSecretConfig })
  await withServer(noSecretApp, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/cron/retention`)
    assert.equal(response.status, 503)
    assert.equal((await response.json()).error.code, 'CRON_NOT_CONFIGURED')
  })
})
