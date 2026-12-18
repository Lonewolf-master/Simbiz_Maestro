import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../dist/app.js'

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
