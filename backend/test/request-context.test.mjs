import assert from 'node:assert/strict'
import { once } from 'node:events'
import test from 'node:test'
import { createApp } from '../dist/app.js'

const readinessRepository = {
  async checkDatabase() {},
}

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

function captureRequestLogs(run) {
  const lines = []
  const originalLog = console.log
  console.log = (...args) => {
    lines.push(args.join(' '))
  }
  return Promise.resolve()
    .then(run)
    // Allow the server-side 'finish' event to flush before restoring console.log.
    .then(() => new Promise((resolve) => setTimeout(resolve, 25)))
    .finally(() => {
      console.log = originalLog
    })
    .then(() => lines
      .map((line) => {
        try {
          return JSON.parse(line)
        } catch {
          return undefined
        }
      })
      .filter((entry) => entry?.event === 'http_request'))
}

test('honors a safe inbound X-Request-Id and echoes it on the response', async () => {
  const app = createApp(readinessRepository)

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/live`, {
      headers: { 'X-Request-Id': 'client-trace-123' },
    })

    assert.equal(response.status, 200)
    assert.equal(response.headers.get('x-request-id'), 'client-trace-123')
  })
})

test('generates a request id when the inbound header is missing or unsafe', async () => {
  const app = createApp(readinessRepository)

  await withServer(app, async (baseUrl) => {
    const missing = await fetch(`${baseUrl}/api/v1/live`)
    const generated = missing.headers.get('x-request-id')
    assert.match(generated ?? '', /^[0-9a-f-]{36}$/)

    const unsafe = await fetch(`${baseUrl}/api/v1/live`, {
      headers: { 'X-Request-Id': 'bad id with spaces!' },
    })
    const regenerated = unsafe.headers.get('x-request-id')
    assert.match(regenerated ?? '', /^[0-9a-f-]{36}$/)
    assert.notEqual(regenerated, 'bad id with spaces!')
  })
})

test('error envelope includes the request id', async () => {
  const app = createApp(readinessRepository)

  await withServer(app, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/v1/does-not-exist`, {
      headers: { 'X-Request-Id': 'not-found-trace' },
    })
    const body = await response.json()

    assert.equal(response.status, 404)
    assert.equal(response.headers.get('x-request-id'), 'not-found-trace')
    assert.equal(body.error.code, 'NOT_FOUND')
    assert.equal(body.error.requestId, 'not-found-trace')
  })
})

test('request logger emits one structured JSON line per request', async () => {
  const app = createApp(readinessRepository)

  await withServer(app, async (baseUrl) => {
    const entries = await captureRequestLogs(async () => {
      const response = await fetch(`${baseUrl}/api/v1/live`, {
        headers: { 'X-Request-Id': 'log-trace-1' },
      })
      assert.equal(response.status, 200)
      await response.text()
    })

    const entry = entries.find((item) => item.requestId === 'log-trace-1')
    assert.ok(entry, 'expected an http_request log entry')
    assert.equal(entry.method, 'GET')
    assert.equal(entry.route, '/api/v1/live')
    assert.equal(entry.status, 200)
    assert.equal(typeof entry.durationMs, 'number')
  })
})

test('request logger uses a safe label for unmatched routes', async () => {
  const app = createApp(readinessRepository)

  await withServer(app, async (baseUrl) => {
    const entries = await captureRequestLogs(async () => {
      const response = await fetch(`${baseUrl}/api/v1/users/12345/orders`, {
        headers: { 'X-Request-Id': 'unmatched-trace' },
      })
      assert.equal(response.status, 404)
      await response.text()
    })

    const entry = entries.find((item) => item.requestId === 'unmatched-trace')
    assert.ok(entry, 'expected an http_request log entry')
    assert.equal(entry.route, 'unmatched')
    assert.equal(entry.status, 404)
    assert.ok(!JSON.stringify(entry).includes('12345'), 'log must not contain raw path identifiers')
  })
})
