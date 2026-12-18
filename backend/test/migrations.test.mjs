import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { createDatabasePool } from '../dist/platform/database/pool.js'
import {
  getMigrationStatus,
  listMigrations,
  runMigrations,
} from '../dist/platform/database/migrations/migrate.js'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const repositoryMigrationsDirectory = path.join(backendRoot, 'db', 'migrations')
const FALLBACK_DATABASE_URL = 'postgresql://simbiz_dev:local-development-only@127.0.0.1:5433/simbiz_maestro_dev'

function resolveDatabaseUrl() {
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

async function reachablePool(t) {
  const pool = createDatabasePool(resolveDatabaseUrl())
  try {
    await pool.query('SELECT 1')
  } catch {
    await pool.end()
    t.skip('development database is not reachable')
    return undefined
  }
  return pool
}

test('migrations apply in order, record status, and are idempotent on re-run', async (t) => {
  const pool = await reachablePool(t)
  if (pool === undefined) return

  const directory = await mkdtemp(path.join(os.tmpdir(), 'simbiz-migrations-'))
  // Migration filenames must be unique per run: schema_migrations is global and
  // previously recorded filenames would be skipped.
  const runId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
  const firstFile = `0001_create_probe_${runId}.up.sql`
  const secondFile = `0002_add_probe_column_${runId}.up.sql`
  const tableName = `migration_probe_${runId}`

  try {
    await writeFile(
      path.join(directory, firstFile),
      `CREATE TABLE ${tableName} (id integer PRIMARY KEY);\n`,
    )
    await writeFile(
      path.join(directory, `0001_create_probe_${runId}.down.sql`),
      `DROP TABLE ${tableName};\n`,
    )
    await writeFile(
      path.join(directory, secondFile),
      `ALTER TABLE ${tableName} ADD COLUMN note text;\n`,
    )

    const listed = await listMigrations(directory)
    assert.deepEqual(listed.map((migration) => migration.filename), [firstFile, secondFile])

    const first = await runMigrations(pool, { migrationsDirectory: directory })
    assert.deepEqual(first.pending, [])
    assert.deepEqual(first.applied, [firstFile, secondFile])

    const table = await pool.query(
      'SELECT column_name FROM information_schema.columns WHERE table_name = $1 ORDER BY column_name',
      [tableName],
    )
    assert.deepEqual(table.rows.map((row) => row.column_name), ['id', 'note'])

    // Re-running must skip already-applied migrations.
    const second = await runMigrations(pool, { migrationsDirectory: directory })
    assert.deepEqual(second.applied, first.applied)
    assert.deepEqual(second.pending, [])

    const status = await getMigrationStatus(pool, directory)
    assert.equal(status.applied.length, 2)
    assert.equal(status.pending.length, 0)
  } finally {
    await pool.query(`DROP TABLE IF EXISTS ${tableName}`).catch(() => {})
    await pool.query(
      'DELETE FROM schema_migrations WHERE filename LIKE $1',
      [`%_${runId}.%.sql`],
    ).catch(() => {})
    await pool.end()
    await rm(directory, { recursive: true, force: true })
  }
})

test('repository migrations directory applies cleanly and idempotently against the dev database', async (t) => {
  const pool = await reachablePool(t)
  if (pool === undefined) return

  try {
    const status = await runMigrations(pool, { migrationsDirectory: repositoryMigrationsDirectory })
    // Second run proves idempotency on the real database.
    const rerun = await runMigrations(pool, { migrationsDirectory: repositoryMigrationsDirectory })
    assert.deepEqual(rerun.applied, status.applied)
    assert.deepEqual(rerun.pending, [])
  } finally {
    await pool.end()
  }
})
