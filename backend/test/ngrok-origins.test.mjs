import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import { createApp } from '../dist/app.js'
import { loadConfig } from '../dist/platform/config/config.js'
import { createNgrokOrigins } from '../dist/platform/http/ngrok-origins.js'

const DATABASE_URL = 'postgresql://simbiz_dev:local-development-only@127.0.0.1:5433/simbiz_maestro_dev'

function agentFetch(state) {
  return async (url) => {
    state.calls += 1
    assert.equal(String(url), 'http://127.0.0.1:4040/api/tunnels')
    if (state.down) throw new Error('connect ECONNREFUSED')
    return new Response(JSON.stringify({ tunnels: state.urls.map((public_url) => ({ public_url })) }))
  }
}

test('allows the live tunnel and picks up a new URL after ngrok restarts', async () => {
  let clock = 0
  const state = { calls: 0, urls: ['https://first-1.ngrok-free.app'] }
  const origins = createNgrokOrigins({ apiUrls: ['http://127.0.0.1:4040'], fetch: agentFetch(state), now: () => clock })

  assert.equal(await origins.allows('https://first-1.ngrok-free.app'), true)
  assert.equal(await origins.allows('https://first-1.ngrok-free.app'), true)
  assert.equal(state.calls, 1, 'a known, fresh tunnel does not ask the agent again')

  // ngrok restarts with a new URL.
  state.urls = ['https://second-2.ngrok-free.app']
  clock += 5_000
  assert.equal(await origins.allows('https://second-2.ngrok-free.app'), true)
  assert.equal(await origins.allows('https://first-1.ngrok-free.app'), false, 'the old URL is no longer allowed')
})

test('refuses other ngrok sites and non-ngrok origins without flooding the agent', async () => {
  let clock = 0
  const state = { calls: 0, urls: ['https://mine.ngrok-free.app'] }
  const origins = createNgrokOrigins({ apiUrls: ['http://127.0.0.1:4040'], fetch: agentFetch(state), now: () => clock })

  assert.equal(await origins.allows('https://example.com'), false)
  assert.equal(await origins.allows('http://mine.ngrok-free.app'), false, 'tunnels are https')
  assert.equal(await origins.allows('https://mine.ngrok-free.app/path'), false)
  assert.equal(state.calls, 0, 'origins that are not ngrok never reach the agent')

  assert.equal(await origins.allows('https://someone-else.ngrok-free.app'), false)
  assert.equal(await origins.allows('https://another.ngrok.app'), false)
  assert.equal(await origins.allows('https://third.ngrok-free.dev'), false)
  assert.equal(state.calls, 1, 'unknown ngrok origins ask the agent at most once every few seconds')
})

test('allows nothing when the ngrok agent is not running', async () => {
  const errors = []
  const state = { calls: 0, urls: [], down: true }
  const origins = createNgrokOrigins({ apiUrls: ['http://127.0.0.1:4040'], fetch: agentFetch(state), onError: (error) => errors.push(error) })
  assert.equal(await origins.allows('https://mine.ngrok-free.app'), false)
  assert.equal(errors.length, 1)
})

test('reads every local agent: the web app and admin portal tunnels are both allowed', async () => {
  const errors = []
  const agents = {
    'http://127.0.0.1:4040/api/tunnels': [{ public_url: 'https://web-1.ngrok-free.app', config: { addr: 'http://localhost:5173' } }],
    'http://127.0.0.1:4041/api/tunnels': [{ public_url: 'https://admin-2.ngrok-free.app', config: { addr: 'http://localhost:5174' } }],
  }
  const fetchAgents = async (url) => {
    const tunnels = agents[String(url)]
    if (tunnels === undefined) throw new Error('connect ECONNREFUSED')
    return new Response(JSON.stringify({ tunnels }))
  }
  const origins = createNgrokOrigins({
    apiUrls: ['http://127.0.0.1:4040', 'http://127.0.0.1:4041', 'http://127.0.0.1:4042'],
    fetch: fetchAgents,
    onError: (error) => errors.push(error),
  })
  assert.equal(await origins.allows('https://web-1.ngrok-free.app'), true)
  assert.equal(await origins.allows('https://admin-2.ngrok-free.app'), true)
  assert.equal(errors.length, 0, 'an unused agent port is not an error while another agent answers')
})

test('CORS_ALLOW_NGROK allows the tunnel the local agent reports, end to end', async () => {
  let tunnelUrl = 'https://abc-1.ngrok-free.app'
  const agent = createServer((request, response) => {
    response.setHeader('Content-Type', 'application/json')
    response.end(JSON.stringify(request.url === '/api/tunnels' ? { tunnels: [{ public_url: tunnelUrl }] } : {}))
  })
  agent.listen(0, '127.0.0.1')
  await once(agent, 'listening')

  const config = loadConfig({
    DATABASE_URL,
    CORS_ALLOW_NGROK: 'true',
    NGROK_API_URL: `http://127.0.0.1:${agent.address().port}`,
  })
  const app = createApp({ async checkDatabase() {} }, { pool: { query: async () => ({ rows: [] }), connect: async () => ({}) }, config })
  const server = app.listen(0)
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  const allowOrigin = (origin) =>
    fetch(`${base}/api/v1/live`, { headers: { Origin: origin } }).then((response) => response.headers.get('access-control-allow-origin'))

  try {
    assert.equal(await allowOrigin(tunnelUrl), tunnelUrl)
    assert.equal(await allowOrigin('https://stranger.ngrok-free.app'), null)

    const preflight = await fetch(`${base}/api/v1/auth/login`, {
      method: 'OPTIONS',
      headers: { Origin: tunnelUrl, 'Access-Control-Request-Method': 'POST' },
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.headers.get('access-control-allow-origin'), tunnelUrl)
  } finally {
    server.close()
    agent.close()
    await Promise.all([once(server, 'close'), once(agent, 'close')])
  }
})
