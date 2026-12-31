import { createApp } from './application.ts'
import { createPostgresReadinessRepository } from './modules/health/health.repository.ts'
import { loadConfig } from './platform/config/config.ts'
import { createDatabasePool } from './platform/database/pool.ts'
import { startRetentionJob } from './platform/jobs/retention.ts'
import { startStoreSuspensionJob } from './modules/vendor/index.ts'

let config
try {
  config = loadConfig()
} catch (error) {
  console.error(JSON.stringify({
    event: 'config_invalid',
    message: error instanceof Error ? error.message : 'Unknown configuration error.',
  }))
  process.exit(1)
}

const pool = createDatabasePool(config.databaseUrl)
const app = createApp(createPostgresReadinessRepository(pool), { pool, config })
// Serverless instances are short-lived; scheduled endpoints run these jobs there.
const maintenanceJobs = process.env.VERCEL === '1'
  ? []
  : [startRetentionJob(pool), startStoreSuspensionJob(pool)]
const onListening = () => {
  console.log(JSON.stringify({
    event: 'api_started',
    host: process.env.VERCEL === '1' ? '0.0.0.0' : '127.0.0.1',
    port: config.port,
    nodeEnv: config.nodeEnv,
  }))
}
const server = process.env.VERCEL === '1'
  ? app.listen(config.port, onListening)
  : app.listen(config.port, '127.0.0.1', onListening)

let isShuttingDown = false

function logShutdownError(error: unknown) {
  console.error(JSON.stringify({
    event: 'api_shutdown_failed',
    errorType: error instanceof Error ? error.name : 'UnknownError',
  }))
  process.exitCode = 1
}

function shutdown(signal: NodeJS.Signals) {
  if (isShuttingDown) return
  isShuttingDown = true

  console.log(JSON.stringify({ event: 'api_shutdown_started', signal }))
  for (const job of maintenanceJobs) job.stop()
  const deadline = setTimeout(() => {
    console.error(JSON.stringify({ event: 'api_shutdown_deadline_exceeded' }))
    server.closeAllConnections()
    process.exitCode = 1
  }, 10_000)
  deadline.unref()

  server.close((error) => {
    if (error) logShutdownError(error)
    void pool.end()
      .then(() => clearTimeout(deadline))
      .catch((poolError: unknown) => {
        clearTimeout(deadline)
        logShutdownError(poolError)
      })
  })
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => shutdown(signal))
}
