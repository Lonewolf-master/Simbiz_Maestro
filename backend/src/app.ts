import express from 'express'
import { createApp } from './application.ts'
import { createPostgresReadinessRepository } from './modules/health/health.repository.ts'
import { loadConfig } from './platform/config/config.ts'
import { createDatabasePool } from './platform/database/pool.ts'

export { createApp }

type ConfiguredApplication = ReturnType<typeof createApp>
let configuredApplication: ConfiguredApplication | undefined

function getConfiguredApplication(): ConfiguredApplication {
  if (configuredApplication !== undefined) return configuredApplication

  const config = loadConfig()
  const pool = createDatabasePool(config.databaseUrl)
  configuredApplication = createApp(createPostgresReadinessRepository(pool), { pool, config })
  return configuredApplication
}

const app = express()
app.use((request, response, next) => getConfiguredApplication()(request, response, next))

export default app
