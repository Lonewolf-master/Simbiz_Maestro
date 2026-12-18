import type { Pool } from 'pg'

export interface ReadinessRepository {
  checkDatabase(): Promise<void>
}

export function createPostgresReadinessRepository(
  pool: Pick<Pool, 'query'>,
): ReadinessRepository {
  return {
    async checkDatabase() {
      await pool.query('SELECT 1')
    },
  }
}
