import { randomUUID } from 'node:crypto'
import type { Request } from 'express'
import type { Pool } from 'pg'
import type { AuthzService } from './authz/authz.ts'

/**
 * Platform analytics event helper (T9 / Wave J, SRS §13, DEC-0011).
 *
 * This is the single writer for the `events` table. Modules cannot import each
 * other, so every module emits through `createEventEmitter(pool)` and never
 * touches the table directly. The public ingest endpoint
 * (`modules/analytics`) validates the same envelope through `insertEvent`.
 *
 * Privacy rules (SRS §13.3, DEC-0011):
 * - `properties` is a constrained object. Keys that could carry PII or free
 *   text (email, phone, message, body, query, password, token, secret, ip,
 *   address) are REJECTED — see PII_PROPERTY_KEYS. Query text and message
 *   bodies must never reach this table.
 * - Anonymous browsing uses `anonymous_session_id`, kept strictly separate
 *   from `actor_user_id` (verified identity). When neither is available the
 *   helper generates a random per-event id so the row satisfies the
 *   actor-or-session CHECK without creating linkable identity.
 * - `store_id`/`vendor_id` are resolved server-side from `target_type` +
 *   `target_id` for product/store targets; client-supplied values for those
 *   targets are ignored so vendors cannot attribute fabricated events to
 *   other tenants.
 */

export interface AnalyticsEventInput {
  event_name: string
  event_version?: number | undefined
  occurred_at?: Date | string | undefined
  actor_user_id?: string | null | undefined
  anonymous_session_id?: string | null | undefined
  target_type?: string | null | undefined
  target_id?: string | null | undefined
  vendor_id?: string | null | undefined
  store_id?: string | null | undefined
  source_surface?: string | null | undefined
  properties?: Record<string, unknown> | undefined
}

export interface EventRegistryEntry {
  /** Current schema version written when the caller omits event_version. */
  version: number
  /** One-line meaning (SRS §13.2 / module docs). */
  description: string
  /** Whether any module currently emits this event. */
  emitted: boolean
}

/**
 * Canonical event registry (SRS §13.2 examples + instrumented events).
 * Ingest rejects names not listed here; emitters must use these names.
 * Events marked emitted:false are registered for forward compatibility —
 * accepted by ingest but not yet produced by a module.
 */
export const EVENT_REGISTRY: Readonly<Record<string, EventRegistryEntry>> = {
  USER_VIEWED_PRODUCT: { version: 1, description: 'Customer or visitor viewed a public product.', emitted: true },
  USER_VIEWED_STORE: { version: 1, description: 'Customer or visitor viewed a public store.', emitted: true },
  USER_SEARCHED_PRODUCT: { version: 1, description: 'Search submitted; query text is never stored (privacy policy).', emitted: true },
  SEARCH_RETURNED_NO_RESULTS: { version: 1, description: 'Search produced no results; query trends may be aggregated.', emitted: true },
  USER_FOLLOWED_STORE: { version: 1, description: 'Authenticated user followed a store.', emitted: true },
  USER_LIKED_PRODUCT: { version: 1, description: 'Authenticated user liked a product.', emitted: true },
  USER_LIKED_POST: { version: 1, description: 'Authenticated user liked a post.', emitted: true },
  USER_COMMENTED: { version: 1, description: 'User submitted an eligible comment.', emitted: true },
  USER_SAVED_PRODUCT: { version: 1, description: 'User saved a product.', emitted: true },
  USER_SAVED_POST: { version: 1, description: 'User saved a post.', emitted: true },
  USER_SUBMITTED_REVIEW: { version: 1, description: 'User submitted a store/product review.', emitted: true },
  USER_CLICKED_WHATSAPP: { version: 1, description: 'User clicked a WhatsApp contact link; not a confirmed inquiry or sale.', emitted: true },
  VENDOR_CREATED_PRODUCT: { version: 1, description: 'Vendor created a product record.', emitted: true },
  VENDOR_PUBLISHED_PRODUCT: { version: 1, description: 'Product became publicly available.', emitted: true },
  VENDOR_UPDATED_AVAILABILITY: { version: 1, description: 'Vendor changed product availability.', emitted: true },
  VENDOR_COMPLETED_TRAINING: { version: 1, description: 'Vendor completed a course/assessment.', emitted: false },
  VENDOR_CONFIRMED_SALE: { version: 1, description: 'Vendor manually confirmed an inquiry outcome (vendor-attested, not verified).', emitted: true },
  VENDOR_PURCHASED_SUBSCRIPTION: { version: 1, description: 'Vendor paid for a platform subscription or plan.', emitted: false },
  AI_GENERATION_REQUESTED: { version: 1, description: 'Vendor requested AI content generation.', emitted: false },
  AI_GENERATION_COMPLETED: { version: 1, description: 'AI generation job completed.', emitted: false },
  MODERATION_ACTION_TAKEN: { version: 1, description: 'Moderator took an action.', emitted: false },
  SOCIAL_ABUSE_SIGNAL: { version: 1, description: 'Anti-abuse heuristic fired (e.g. review reciprocity, BR-0019); a flag for moderation review, not a confirmed violation.', emitted: true },
} as const

export const EVENT_NAMES: readonly string[] = Object.keys(EVENT_REGISTRY)

/**
 * Property keys that must never appear in event properties (case-insensitive,
 * matched on the full key and on `.`-separated segments). Covers PII, secrets,
 * free-text content, and search/message text per SRS §13.3.
 */
export const PII_PROPERTY_KEYS: readonly string[] = [
  'email',
  'phone',
  'mobile',
  'whatsapp',
  'message',
  'body',
  'content',
  'query',
  'q',
  'search_text',
  'password',
  'token',
  'secret',
  'api_key',
  'authorization',
  'ip',
  'ip_address',
  'address',
  'notes',
]

const ANONYMOUS_SESSION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_NAME_LENGTH = 100
const MAX_SURFACE_LENGTH = 100
const MAX_PROPERTIES_JSON_LENGTH = 4096
const MAX_PROPERTIES_DEPTH = 4

export type SanitizeResult =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; key: string }

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isForbiddenKey(key: string): boolean {
  const normalized = key.toLowerCase()
  if ((PII_PROPERTY_KEYS as readonly string[]).includes(normalized)) return true
  // Match segments of dotted/nested keys, e.g. "contact.email".
  return normalized.split(/[._-]/).some((segment) => (PII_PROPERTY_KEYS as readonly string[]).includes(segment))
}

/**
 * Validates and returns a safe properties object. Returns ok:false with the
 * offending key when a forbidden property name is present. Depth and serialized
 * size are bounded; values must be JSON-serializable primitives/arrays/objects.
 */
export function sanitizeEventProperties(input: unknown): SanitizeResult {
  if (input === undefined || input === null) return { ok: true, value: {} }
  if (!isPlainObject(input)) return { ok: false, key: '<root>' }

  function walk(value: unknown, path: string, depth: number): string | null {
    if (depth > MAX_PROPERTIES_DEPTH) return path
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        const bad = walk(value[index], `${path}[${index}]`, depth + 1)
        if (bad !== null) return bad
      }
      return null
    }
    if (isPlainObject(value)) {
      for (const [key, child] of Object.entries(value)) {
        const childPath = path === '' ? key : `${path}.${key}`
        if (isForbiddenKey(key)) return childPath
        const bad = walk(child, childPath, depth + 1)
        if (bad !== null) return bad
      }
      return null
    }
    if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
      return path
    }
    return null
  }

  const badKey = walk(input, '', 0)
  if (badKey !== null) return { ok: false, key: badKey }

  let serialized: string
  try {
    serialized = JSON.stringify(input)
  } catch {
    return { ok: false, key: '<root>' }
  }
  if (serialized.length > MAX_PROPERTIES_JSON_LENGTH) return { ok: false, key: '<size>' }
  return { ok: true, value: input }
}

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

export function isValidAnonymousSessionId(value: unknown): value is string {
  return typeof value === 'string' && ANONYMOUS_SESSION_ID_PATTERN.test(value)
}

/** Reads the optional client-supplied anonymous session id from a request. */
export function anonymousSessionIdFrom(request: Request): string | null {
  const raw = request.get('x-anonymous-session-id')
  if (raw === undefined) return null
  const trimmed = raw.trim()
  return isValidAnonymousSessionId(trimmed) ? trimmed : null
}

/** Opportunistic actor resolution: valid Bearer token -> user id, else null. */
export async function resolveActorUserId(
  authz: AuthzService | undefined,
  request: Request,
): Promise<string | null> {
  if (authz === undefined) return null
  const auth = await authz.authenticate(request.get('authorization'))
  return auth?.userId ?? null
}

interface ResolvedTarget {
  store_id: string | null
  vendor_id: string | null
}

/**
 * Server-side tenant attribution: for product/store targets the owning
 * store/vendor are read from the database, so callers cannot attribute events
 * to stores they do not own. Returns nulls when the target is unknown or
 * deleted (client-supplied ids are then dropped, never trusted).
 */
async function resolveTargetTenant(
  pool: Pick<Pool, 'query'>,
  targetType: string | null,
  targetId: string | null,
): Promise<ResolvedTarget | null> {
  if (targetType === null || targetId === null || !isValidUuid(targetId)) return null
  if (targetType === 'product') {
    const result = await pool.query<{ store_id: string; vendor_id: string }>(
      `SELECT s.id AS store_id, v.id AS vendor_id
       FROM products p
       JOIN stores s ON s.id = p.store_id AND s.deleted_at IS NULL
       JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
       WHERE p.id = $1 AND p.deleted_at IS NULL
       LIMIT 1`,
      [targetId],
    )
    const row = result.rows[0]
    return row === undefined ? { store_id: null, vendor_id: null } : { store_id: row.store_id, vendor_id: row.vendor_id }
  }
  if (targetType === 'store') {
    const result = await pool.query<{ store_id: string; vendor_id: string }>(
      `SELECT s.id AS store_id, v.id AS vendor_id
       FROM stores s
       JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
       WHERE s.id = $1 AND s.deleted_at IS NULL
       LIMIT 1`,
      [targetId],
    )
    const row = result.rows[0]
    return row === undefined ? { store_id: null, vendor_id: null } : { store_id: row.store_id, vendor_id: row.vendor_id }
  }
  if (targetType === 'post') {
    const result = await pool.query<{ store_id: string; vendor_id: string }>(
      `SELECT s.id AS store_id, v.id AS vendor_id
       FROM posts p
       JOIN stores s ON s.id = p.store_id AND s.deleted_at IS NULL
       JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
       WHERE p.id = $1 AND p.deleted_at IS NULL
       LIMIT 1`,
      [targetId],
    )
    const row = result.rows[0]
    return row === undefined ? { store_id: null, vendor_id: null } : { store_id: row.store_id, vendor_id: row.vendor_id }
  }
  return null
}

export class EventValidationError extends Error {
  readonly code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'EventValidationError'
    this.code = code
  }
}

/**
 * Validates an envelope and inserts one row into `events`. Throws
 * EventValidationError on contract violations; database errors propagate.
 * Returns the inserted row id.
 */
export async function insertEvent(
  pool: Pick<Pool, 'query'>,
  input: AnalyticsEventInput,
): Promise<string> {
  const eventName = typeof input.event_name === 'string' ? input.event_name.trim() : ''
  const registryEntry = EVENT_REGISTRY[eventName]
  if (eventName === '' || eventName.length > MAX_NAME_LENGTH || registryEntry === undefined) {
    throw new EventValidationError('UNKNOWN_EVENT', 'event_name is not in the analytics event registry.')
  }

  let eventVersion = registryEntry.version
  if (input.event_version !== undefined && input.event_version !== null) {
    if (!Number.isInteger(input.event_version) || (input.event_version as number) < 1) {
      throw new EventValidationError('INVALID_VERSION', 'event_version must be a positive integer.')
    }
    eventVersion = input.event_version as number
  }

  let occurredAt: Date
  if (input.occurred_at === undefined || input.occurred_at === null || input.occurred_at === '') {
    occurredAt = new Date()
  } else {
    const parsed = input.occurred_at instanceof Date ? input.occurred_at : new Date(input.occurred_at)
    if (Number.isNaN(parsed.getTime())) {
      throw new EventValidationError('INVALID_OCCURRED_AT', 'occurred_at must be a valid ISO 8601 timestamp.')
    }
    occurredAt = parsed
  }

  const actorUserId = input.actor_user_id !== undefined && input.actor_user_id !== null && input.actor_user_id !== ''
    ? input.actor_user_id
    : null
  if (actorUserId !== null && !isValidUuid(actorUserId)) {
    throw new EventValidationError('INVALID_ACTOR', 'actor_user_id must be a UUID.')
  }

  const anonymousSessionId = input.anonymous_session_id !== undefined && input.anonymous_session_id !== null && input.anonymous_session_id !== ''
    ? input.anonymous_session_id
    : null
  if (anonymousSessionId !== null && !isValidAnonymousSessionId(anonymousSessionId)) {
    throw new EventValidationError('INVALID_SESSION', 'anonymous_session_id is invalid.')
  }

  const targetType = input.target_type !== undefined && input.target_type !== null && input.target_type !== ''
    ? String(input.target_type).slice(0, MAX_NAME_LENGTH)
    : null
  const targetId = input.target_id !== undefined && input.target_id !== null && input.target_id !== ''
    ? input.target_id
    : null
  if (targetId !== null && !isValidUuid(targetId)) {
    throw new EventValidationError('INVALID_TARGET', 'target_id must be a UUID.')
  }

  const sanitized = sanitizeEventProperties(input.properties)
  if (!sanitized.ok) {
    throw new EventValidationError(
      'PII_PROPERTY_REJECTED',
      `properties must not contain sensitive keys (rejected at "${sanitized.key}").`,
    )
  }

  const sourceSurface = input.source_surface !== undefined && input.source_surface !== null && input.source_surface !== ''
    ? String(input.source_surface).slice(0, MAX_SURFACE_LENGTH)
    : 'api'

  // Server-side tenant resolution for product/store targets.
  let storeId = isValidUuid(input.store_id) ? input.store_id : null
  let vendorId = isValidUuid(input.vendor_id) ? input.vendor_id : null
  const resolved = await resolveTargetTenant(pool, targetType, targetId !== null && isValidUuid(targetId) ? targetId : null)
  if (resolved !== null) {
    storeId = resolved.store_id
    vendorId = resolved.vendor_id
  } else if (targetType === 'product' || targetType === 'store' || targetType === 'post') {
    // Target supplied but unresolvable/deleted: do not trust client tenant ids.
    storeId = null
    vendorId = null
  }

  // The events CHECK requires actor_user_id OR anonymous_session_id. When a
  // caller supplies neither (pure anonymous hit with no session id), a random
  // per-event id is generated: it is not linkable across events and satisfies
  // the invariant without inventing identity.
  const effectiveSessionId = anonymousSessionId ?? (actorUserId === null ? `evt-${randomUUID()}` : null)

  const result = await pool.query<{ id: string }>(
    `INSERT INTO events
       (event_name, event_version, occurred_at, actor_user_id, anonymous_session_id,
        target_type, target_id, vendor_id, store_id, source_surface, properties)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb)
     RETURNING id`,
    [
      eventName,
      eventVersion,
      occurredAt,
      actorUserId,
      effectiveSessionId,
      targetType,
      targetId,
      vendorId,
      storeId,
      sourceSurface,
      JSON.stringify(sanitized.value),
    ],
  )
  const id = result.rows[0]?.id
  if (id === undefined) throw new Error('event insert returned no id')
  return id
}

export interface EventEmitter {
  /** Fire-and-forget: validation/DB failures are logged, never thrown. */
  emit(input: AnalyticsEventInput): void
}

/**
 * Creates the emitter modules use for instrumentation. Emits are best-effort:
 * an invalid event (programmer error) or DB failure is logged as a structured
 * warning and swallowed so analytics can never break a user-facing request.
 */
export function createEventEmitter(pool: Pick<Pool, 'query'>): EventEmitter {
  return {
    emit(input) {
      void insertEvent(pool, input).catch((error: unknown) => {
        console.warn(JSON.stringify({
          event: 'analytics_emit_failed',
          eventName: typeof input.event_name === 'string' ? input.event_name : 'unknown',
          errorType: error instanceof Error ? error.name : 'UnknownError',
        }))
      })
    },
  }
}
