import assert from 'node:assert/strict'
import test from 'node:test'
import { loadConfig } from '../dist/platform/config/config.js'

const VALID_DATABASE_URL = 'postgresql://simbiz_dev:local-development-only@127.0.0.1:5433/simbiz_maestro_dev'

test('loadConfig returns defaults for a minimal valid environment', () => {
  const config = loadConfig({ DATABASE_URL: VALID_DATABASE_URL })

  assert.equal(config.nodeEnv, 'development')
  assert.equal(config.port, 4001)
  assert.equal(config.databaseUrl, VALID_DATABASE_URL)
  assert.equal(config.jwtSecret, undefined)
})

test('loadConfig parses a full valid environment', () => {
  const config = loadConfig({
    NODE_ENV: 'production',
    PORT: '8080',
    DATABASE_URL: VALID_DATABASE_URL,
    JWT_SECRET: 'secret',
    ACCESS_TOKEN_TTL: '900',
    REFRESH_TOKEN_TTL: '2592000',
    CLOUDINARY_CLOUD_NAME: 'demo',
  })

  assert.equal(config.nodeEnv, 'production')
  assert.equal(config.port, 8080)
  assert.equal(config.jwtSecret, 'secret')
  assert.equal(config.accessTokenTtlSeconds, 900)
  assert.equal(config.refreshTokenTtlSeconds, 2592000)
  assert.equal(config.cloudinaryCloudName, 'demo')
})

test('loadConfig fails fast when DATABASE_URL is missing', () => {
  assert.throws(() => loadConfig({ PORT: '4001' }), /DATABASE_URL is required/)
})

test('loadConfig fails fast when DATABASE_URL is not a postgres URL', () => {
  assert.throws(() => loadConfig({ DATABASE_URL: 'https://example.com/db' }), /postgres/)
  assert.throws(() => loadConfig({ DATABASE_URL: 'not a url' }), /valid connection URL/)
})

test('loadConfig rejects invalid PORT values', () => {
  for (const port of ['abc', '0', '65536', '12.5', '-1']) {
    assert.throws(
      () => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, PORT: port }),
      /PORT must be an integer between 1 and 65535/,
      `expected PORT=${port} to fail`,
    )
  }
})

test('loadConfig rejects invalid NODE_ENV and TTL values', () => {
  assert.throws(
    () => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, NODE_ENV: 'staging' }),
    /NODE_ENV must be one of/,
  )
  assert.throws(
    () => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, ACCESS_TOKEN_TTL: 'soon' }),
    /ACCESS_TOKEN_TTL/,
  )
})
