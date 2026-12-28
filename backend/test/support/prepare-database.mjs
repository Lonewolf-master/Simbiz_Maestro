// Recreates the integration-test database and applies every migration, so each
// `npm test` run starts from the same clean schema (run after `npm run build`).
//
//   node test/support/prepare-database.mjs          drop, create, migrate
//   node test/support/prepare-database.mjs --keep   create if missing, migrate
//
// If PostgreSQL is unreachable it prints a notice and exits 0: the database
// tests then skip themselves, as before.
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { createDatabasePool } from '../../dist/platform/database/pool.js'
import { runMigrations } from '../../dist/platform/database/migrations/migrate.js'
import { databaseNameOf, resolveTestDatabaseUrl } from './database.mjs'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const keep = process.argv.includes('--keep')
const testUrl = resolveTestDatabaseUrl()
const testName = databaseNameOf(testUrl)

// Only ever drop a database whose name says it is for tests.
if (!/^[a-z0-9_]+_test$/.test(testName)) {
  console.error(`Refusing to prepare "${testName}": test database names must end in _test.`)
  process.exit(1)
}

const adminUrl = new URL(testUrl)
adminUrl.pathname = '/postgres'
const admin = new pg.Client({ connectionString: adminUrl.toString() })
try {
  await admin.connect()
} catch (error) {
  console.warn(`Test database setup skipped: PostgreSQL is not reachable (${error.message}).`)
  process.exit(0)
}

try {
  if (!keep) await admin.query(`DROP DATABASE IF EXISTS "${testName}" WITH (FORCE)`)
  const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [testName])
  if (exists.rowCount === 0) await admin.query(`CREATE DATABASE "${testName}"`)
} finally {
  await admin.end()
}

const pool = createDatabasePool(testUrl)
try {
  const status = await runMigrations(pool, { migrationsDirectory: path.join(backendRoot, 'db', 'migrations') })
  console.log(`Test database "${testName}" ready (${status.applied.length} migrations applied).`)
} finally {
  await pool.end()
}
