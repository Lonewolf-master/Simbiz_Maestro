import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'

const DATABASE_URL = 'postgresql://simbiz_dev:local-development-only@127.0.0.1:5433/simbiz_maestro_dev'
const TUNNEL = 'https://demo-tunnel.ngrok-free.app'

const fakePool = {
  async query() {
    throw new Error('no database in this test')
  },
  async connect() {
    throw new Error('no database in this test')
  },
}

async function withApp(environment, run) {
  const config = loadConfig({ DATABASE_URL, ...environment })
  const app = createApp({ async checkDatabase() {} }, { pool: fakePool, config })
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

test('an allowed origin gets CORS headers on API responses', async () => {
  await withApp({ CORS_ALLOWED_ORIGINS: `${TUNNEL}/` }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/live`, { headers: { Origin: TUNNEL } })

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('access-control-allow-origin'), TUNNEL)
    assert.match(response.headers.get('access-control-expose-headers') ?? '', /X-Request-Id/)
    assert.match(response.headers.get('vary') ?? '', /Origin/)
    assert.equal(response.headers.get('access-control-allow-credentials'), null)
  })
})

test('a preflight from an allowed origin is answered with 204 and the allowed headers', async () => {
  await withApp({ CORS_ALLOWED_ORIGINS: TUNNEL }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'OPTIONS',
      headers: {
        Origin: TUNNEL,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type,ngrok-skip-browser-warning',
      },
    })

    assert.equal(response.status, 204)
    assert.equal(response.headers.get('access-control-allow-origin'), TUNNEL)
    assert.match(response.headers.get('access-control-allow-methods') ?? '', /POST/)
    const allowedHeaders = (response.headers.get('access-control-allow-headers') ?? '').toLowerCase()
    for (const header of ['authorization', 'content-type', 'x-session-token', 'ngrok-skip-browser-warning']) {
      assert.ok(allowedHeaders.includes(header), `${header} is allowed`)
    }
  })
})

test('an origin that is not on the list gets no CORS headers', async () => {
  await withApp({ CORS_ALLOWED_ORIGINS: TUNNEL }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/live`, { headers: { Origin: 'https://other.ngrok-free.app' } })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('access-control-allow-origin'), null)

    const preflight = await fetch(`${baseUrl}/api/v1/live`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://other.ngrok-free.app', 'Access-Control-Request-Method': 'GET' },
    })
    assert.equal(preflight.headers.get('access-control-allow-origin'), null)
  })
})

test('without an allowlist no CORS headers are sent', async () => {
  await withApp({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/live`, { headers: { Origin: TUNNEL } })
    assert.equal(response.headers.get('access-control-allow-origin'), null)
  })
})

test('TRUST_PROXY=loopback rate-limits each forwarded visitor separately', async () => {
  // The search limiter allows 30 requests a minute per client address.
  const search = (baseUrl, ip) =>
    fetch(`${baseUrl}/api/v1/search?q=x`, { headers: { 'X-Forwarded-For': ip } }).then((response) => response.status)

  await withApp({ TRUST_PROXY: 'loopback' }, async (baseUrl) => {
    for (let i = 0; i < 30; i += 1) await search(baseUrl, '203.0.113.7')
    assert.equal(await search(baseUrl, '203.0.113.7'), 429)
    assert.notEqual(await search(baseUrl, '203.0.113.8'), 429)
  })

  await withApp({}, async (baseUrl) => {
    for (let i = 0; i < 30; i += 1) await search(baseUrl, '203.0.113.7')
    assert.equal(await search(baseUrl, '203.0.113.8'), 429, 'without trust, every visitor shares one address')
  })
})
