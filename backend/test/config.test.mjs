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

test('loadConfig parses CORS_ALLOWED_ORIGINS into exact origins', () => {
  const config = loadConfig({
    DATABASE_URL: VALID_DATABASE_URL,
    CORS_ALLOWED_ORIGINS: ' https://demo.ngrok-free.app/ , http://localhost:5173,https://demo.ngrok-free.app ',
  })
  assert.deepEqual(config.corsAllowedOrigins, ['https://demo.ngrok-free.app', 'http://localhost:5173'])
  assert.deepEqual(loadConfig({ DATABASE_URL: VALID_DATABASE_URL }).corsAllowedOrigins, [])
})

test('loadConfig rejects CORS entries that are not origins', () => {
  assert.throws(
    () => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, CORS_ALLOWED_ORIGINS: 'https://demo.ngrok-free.app/api' }),
    /CORS_ALLOWED_ORIGINS/,
  )
  assert.throws(() => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, CORS_ALLOWED_ORIGINS: '*' }), /CORS_ALLOWED_ORIGINS/)
  assert.throws(() => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, CORS_ALLOWED_ORIGINS: 'ftp://x.test' }), /CORS_ALLOWED_ORIGINS/)
})

test('loadConfig accepts TRUST_PROXY=loopback only', () => {
  assert.equal(loadConfig({ DATABASE_URL: VALID_DATABASE_URL, TRUST_PROXY: 'loopback' }).trustProxy, 'loopback')
  assert.equal(loadConfig({ DATABASE_URL: VALID_DATABASE_URL, TRUST_PROXY: 'false' }).trustProxy, undefined)
  assert.throws(() => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, TRUST_PROXY: 'true' }), /TRUST_PROXY/)
})

test('loadConfig rejects a weak CRON_SECRET', () => {
  assert.throws(
    () => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, CRON_SECRET: 'too-short' }),
    /CRON_SECRET must be at least 32 characters/,
  )
})

test('loadConfig reads CORS_ALLOW_NGROK and NGROK_API_URL', () => {
  const defaults = loadConfig({ DATABASE_URL: VALID_DATABASE_URL })
  assert.equal(defaults.corsAllowNgrok, false)
  assert.deepEqual(defaults.ngrokApiUrls, ['http://127.0.0.1:4040', 'http://127.0.0.1:4041', 'http://127.0.0.1:4042', 'http://127.0.0.1:4043', 'http://127.0.0.1:4044'])

  const on = loadConfig({ DATABASE_URL: VALID_DATABASE_URL, CORS_ALLOW_NGROK: 'true', NGROK_API_URL: 'http://localhost:4041/' })
  assert.equal(on.corsAllowNgrok, true)
  assert.deepEqual(on.ngrokApiUrls, ['http://localhost:4041'])
  const two = loadConfig({ DATABASE_URL: VALID_DATABASE_URL, NGROK_API_URL: 'http://127.0.0.1:4040, http://127.0.0.1:4041/' })
  assert.deepEqual(two.ngrokApiUrls, ['http://127.0.0.1:4040', 'http://127.0.0.1:4041'])

  assert.throws(() => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, CORS_ALLOW_NGROK: 'yes' }), /CORS_ALLOW_NGROK/)
  assert.throws(() => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, NGROK_API_URL: 'localhost' }), /NGROK_API_URL/)
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 's', DATABASE_URL: VALID_DATABASE_URL, CORS_ALLOW_NGROK: 'true' }),
    /CORS_ALLOW_NGROK is not allowed/,
  )
})

test('loadConfig reads ADMIN_MFA_REQUIRED (off by default, DEC-0046)', () => {
  assert.equal(loadConfig({ DATABASE_URL: VALID_DATABASE_URL }).adminMfaRequired, false)
  assert.equal(loadConfig({ DATABASE_URL: VALID_DATABASE_URL, ADMIN_MFA_REQUIRED: 'true' }).adminMfaRequired, true)
  assert.equal(loadConfig({ DATABASE_URL: VALID_DATABASE_URL, ADMIN_MFA_REQUIRED: 'false' }).adminMfaRequired, false)
  assert.throws(() => loadConfig({ DATABASE_URL: VALID_DATABASE_URL, ADMIN_MFA_REQUIRED: 'yes' }), /ADMIN_MFA_REQUIRED/)
})
