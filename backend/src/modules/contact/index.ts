import type { Pool } from 'pg'
import { createAuthzService } from '../../platform/authz/authz.ts'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { resolveJwtSecret } from '../../platform/authz/jwt.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import { createEventEmitter } from '../../platform/events.ts'
import { createContactController } from './contact.controller.ts'
import { createContactRepository } from './contact.repository.ts'
import { createContactRouter } from './contact.routes.ts'

export type { ContactRepository, InquiryStatus } from './contact.repository.ts'
export { createContactRepository } from './contact.repository.ts'
export type { ContactController } from './contact.controller.ts'

export interface ContactModuleDeps {
  pool: Pick<Pool, 'query' | 'connect'>
  config: AppConfig
}

/**
 * Public surface of the contact module (T8: WhatsApp click-to-chat +
 * vendor inquiries + contact analytics).
 *
 * Cross-module notes:
 * - Owns writes to `contact_clicks`, `inquiries`, `audit_log` (append-only).
 * - Read-only SQL over `stores`/`vendors`/`products`/`categories`/`users`/
 *   `platform_config` mirrors the discovery public-visibility invariant.
 * - A click is analytics-only: it never creates an inquiry, never implies a
 *   WhatsApp conversation, and is never evidence of a sale (DEC-0005).
 * - Inquiries are vendor-recorded outcomes; `confirmed_sale` is a
 *   vendor-attested label, not platform-verified.
 * - Verified-purchase claims are impossible by design: no field carries
 *   such a flag and no WhatsApp content is accessible.
 */
export function createContactModule(deps: ContactModuleDeps) {
  const jwtSecret = resolveJwtSecret(deps.config)
  const authz: AuthzService = createAuthzService(deps.pool, jwtSecret)
  const repository = createContactRepository(deps.pool)
  const controller = createContactController({
    repository,
    authz,
    events: createEventEmitter(deps.pool),
  })
  const router = createContactRouter({ controller, authz })
  return { router, authz, repository }
}
