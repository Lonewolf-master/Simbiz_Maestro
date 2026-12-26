import type { Pool } from 'pg'
import { createVendorRepository, type VendorRepository } from './vendor.repository.ts'

/**
 * Store suspensions end on their own (DEC-0034): an administrator suspends a
 * store until suspended_until, after which it is active again. The scheduler
 * below lifts ended suspensions every minute; admin and vendor store reads
 * also lift them on demand, so the state they show is never stale.
 */
export async function liftExpiredStoreSuspensions(repository: VendorRepository): Promise<number> {
  const lifted = await repository.liftExpiredSuspensions()
  for (const store of lifted) {
    await repository.insertAudit({
      actorUserId: null,
      action: 'store.suspension_lifted',
      targetType: 'store',
      targetId: store.id,
      metadata: { reason: 'duration_ended' },
    })
    await repository.notifyOwner({
      userId: store.owner_user_id,
      type: 'store.reactivated',
      title: { en: `${store.name} is active again`, fr: `${store.name} est de nouveau active` },
      body: { en: 'The suspension has ended.', fr: 'La suspension est terminée.' },
      link: '/vendor',
      dedupeSeed: `store_reactivated:${store.id}:${Date.now()}`,
    })
  }
  return lifted.length
}

export interface StoreSuspensionJobHandle {
  stop(): void
}

/** Lifts ended suspensions every `intervalMs` (default 60 s); unref'd, failures logged only. */
export function startStoreSuspensionJob(
  pool: Pick<Pool, 'query' | 'connect'>,
  options: { intervalMs?: number } = {},
): StoreSuspensionJobHandle {
  const repository = createVendorRepository(pool)
  const timer = setInterval(() => {
    liftExpiredStoreSuspensions(repository)
      .then((count) => {
        if (count > 0) console.log(JSON.stringify({ event: 'store_suspensions_lifted', count }))
      })
      .catch((error: unknown) => {
        console.error(JSON.stringify({
          event: 'store_suspension_job_failed',
          errorType: error instanceof Error ? error.name : 'UnknownError',
        }))
      })
  }, options.intervalMs ?? 60_000)
  timer.unref()
  return { stop: () => clearInterval(timer) }
}
