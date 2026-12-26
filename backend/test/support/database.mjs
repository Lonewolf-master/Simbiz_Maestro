// Integration tests run against their own database, never the development one,
// so test fixtures cannot pile up in the data the app shows (DEC-0033).
//
// Resolution order:
//   1. TEST_DATABASE_URL, when set (CI or a custom local setup).
//   2. The development DATABASE_URL (environment, then backend/.env) with the
//      database name switched to <name>_test, e.g. simbiz_maestro_dev -> simbiz_maestro_test.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const FALLBACK_DATABASE_URL = 'postgresql://simbiz_dev:local-development-only@127.0.0.1:5433/simbiz_maestro_dev'

function resolveDevelopmentDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  try {
    const content = readFileSync(path.join(backendRoot, '.env'), 'utf8')
    const match = /^DATABASE_URL=(.+)$/m.exec(content)
    if (match?.[1] !== undefined) return match[1].trim()
  } catch {
    // Fall through to the documented local development default.
  }
  return FALLBACK_DATABASE_URL
}

/** Name of the database a connection URL points at. */
export function databaseNameOf(url) {
  return decodeURIComponent(new URL(url).pathname.replace(/^\//, ''))
}

export function resolveTestDatabaseUrl() {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL
  const url = new URL(resolveDevelopmentDatabaseUrl())
  const name = databaseNameOf(url.toString()) || 'simbiz_maestro'
  const testName = name.endsWith('_test') ? name : `${name.replace(/_dev$/, '')}_test`
  url.pathname = `/${testName}`
  return url.toString()
}
