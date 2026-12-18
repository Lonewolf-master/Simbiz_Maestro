import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Pool, PoolClient } from 'pg'
import { loadConfig } from '../../config/config.ts'
import { createDatabasePool } from '../pool.ts'

export interface MigrationFile {
  filename: string
  upSql: string
  downSql: string | undefined
}

export interface MigrationStatus {
  applied: string[]
  pending: string[]
}

const MIGRATION_FILENAME = /^(\d+_[A-Za-z0-9_-]+)\.(up|down)\.sql$/
const THIS_DIRECTORY = path.dirname(fileURLToPath(import.meta.url))

export function defaultMigrationsDirectory(): string {
  // src/platform/database/migrations -> backend/db/migrations (same depth in dist/).
  return path.resolve(THIS_DIRECTORY, '../../../../db/migrations')
}

export async function listMigrations(migrationsDirectory: string): Promise<MigrationFile[]> {
  const entries = await readdir(migrationsDirectory, { withFileTypes: true })
  const byName = new Map<string, { up?: string; down?: string }>()

  for (const entry of entries) {
    if (!entry.isFile()) continue
    const match = MIGRATION_FILENAME.exec(entry.name)
    if (match === null) continue

    const key = match[1]
    const direction = match[2]
    if (key === undefined || direction === undefined) continue

    const record = byName.get(key) ?? {}
    if (direction === 'up') record.up = entry.name
    else record.down = entry.name
    byName.set(key, record)
  }

  const migrations: MigrationFile[] = []
  for (const [, record] of [...byName.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    if (record.up === undefined) continue
    migrations.push({
      filename: record.up,
      upSql: await readFile(path.join(migrationsDirectory, record.up), 'utf8'),
      downSql: record.down === undefined
        ? undefined
        : await readFile(path.join(migrationsDirectory, record.down), 'utf8'),
    })
  }

  return migrations
}

async function ensureMigrationsTable(client: Pick<PoolClient, 'query'>): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `)
}

export async function getMigrationStatus(
  pool: Pick<Pool, 'query'>,
  migrationsDirectory: string,
): Promise<MigrationStatus> {
  await ensureMigrationsTable(pool)
  const migrations = await listMigrations(migrationsDirectory)
  const result = await pool.query<{ filename: string }>('SELECT filename FROM schema_migrations')
  const applied = new Set(result.rows.map((row) => row.filename))

  const status: MigrationStatus = { applied: [], pending: [] }
  for (const migration of migrations) {
    if (applied.has(migration.filename)) status.applied.push(migration.filename)
    else status.pending.push(migration.filename)
  }

  return status
}

async function applyOne(
  client: PoolClient,
  filename: string,
  sql: string,
  recordStatement: string,
): Promise<void> {
  await client.query('BEGIN')
  try {
    await client.query(sql)
    await client.query(recordStatement, [filename])
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  }
}

export async function runMigrations(
  pool: Pool,
  options: { migrationsDirectory?: string; direction?: 'up' | 'down' } = {},
): Promise<MigrationStatus> {
  const migrationsDirectory = options.migrationsDirectory ?? defaultMigrationsDirectory()
  const direction = options.direction ?? 'up'

  await ensureMigrationsTable(pool)
  const migrations = await listMigrations(migrationsDirectory)
  const appliedResult = await pool.query<{ filename: string }>(
    'SELECT filename FROM schema_migrations ORDER BY filename',
  )
  const applied = new Set(appliedResult.rows.map((row) => row.filename))

  const status: MigrationStatus = { applied: [], pending: [] }
  for (const migration of migrations) {
    if (applied.has(migration.filename)) status.applied.push(migration.filename)
    else status.pending.push(migration.filename)
  }

  const client = await pool.connect()
  try {
    if (direction === 'up') {
      for (const migration of migrations) {
        if (applied.has(migration.filename)) continue
        await applyOne(
          client,
          migration.filename,
          migration.upSql,
          'INSERT INTO schema_migrations (filename) VALUES ($1)',
        )
        applied.add(migration.filename)
        status.applied.push(migration.filename)
        status.pending = status.pending.filter((name) => name !== migration.filename)
        console.log(JSON.stringify({ event: 'migration_applied', filename: migration.filename }))
      }
    } else {
      const appliedMigrations = migrations.filter((migration) => applied.has(migration.filename))
      const last = appliedMigrations[appliedMigrations.length - 1]
      if (last !== undefined) {
        if (last.downSql === undefined) {
          throw new Error(`No down migration exists for ${last.filename}.`)
        }
        await applyOne(
          client,
          last.filename,
          last.downSql,
          'DELETE FROM schema_migrations WHERE filename = $1',
        )
        applied.delete(last.filename)
        status.applied = status.applied.filter((name) => name !== last.filename)
        status.pending.push(last.filename)
        console.log(JSON.stringify({ event: 'migration_reverted', filename: last.filename }))
      }
    }
  } finally {
    client.release()
  }

  return status
}

export function parseMigrationCommand(argv: string[]): 'up' | 'down' | 'status' {
  const command = argv[2] ?? 'up'
  if (command === 'up' || command === 'down' || command === 'status') return command
  throw new Error(`Unknown migration command "${command}". Expected up, down, or status.`)
}

async function main(): Promise<void> {
  const command = parseMigrationCommand(process.argv)
  const config = loadConfig()
  const pool = createDatabasePool(config.databaseUrl)

  try {
    if (command === 'status') {
      const status = await getMigrationStatus(pool, defaultMigrationsDirectory())
      console.log(JSON.stringify({
        event: 'migrations_status',
        applied: status.applied,
        pending: status.pending,
      }))
      return
    }

    const before = await getMigrationStatus(pool, defaultMigrationsDirectory())
    const status = await runMigrations(pool, { direction: command })
    console.log(JSON.stringify({
      event: command === 'up' ? 'migrations_complete' : 'migration_down_complete',
      applied: status.applied.length,
      pending: status.pending.length,
      previouslyApplied: before.applied.length,
    }))
  } finally {
    await pool.end()
  }
}

const invokedAsScript = process.argv[1] !== undefined
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href

if (invokedAsScript) {
  main().catch((error: unknown) => {
    console.error(JSON.stringify({
      event: 'migration_failed',
      errorType: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : 'Unknown error.',
    }))
    process.exitCode = 1
  })
}
