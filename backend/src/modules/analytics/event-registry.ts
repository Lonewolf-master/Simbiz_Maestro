/**
 * Module-facing re-export of the canonical analytics event registry.
 * The implementation lives in `src/platform/events.ts` because emitters in
 * other modules cannot import this module (cross-module imports are
 * forbidden); this file keeps the registry discoverable from the analytics
 * module surface and documents the ingest contract.
 *
 * Envelope (SRS §13.1, as implemented):
 *   event_name        required, must be a registry key
 *   event_version     optional positive int, defaults to registry version (1)
 *   occurred_at       optional ISO-8601 timestamp, defaults to now()
 *   actor_user_id     set server-side from a valid Bearer token; never trusted
 *                     from the request body
 *   anonymous_session_id  optional client session id (header
 *                     `x-anonymous-session-id` or body field); kept separate
 *                     from verified identity per DEC-0011
 *   target_type/target_id  optional; product/store targets have store_id and
 *                     vendor_id resolved server-side (client values ignored)
 *   vendor_id/store_id     optional UUIDs, honoured only for non-product/store
 *                     targets
 *   source_surface     optional label, default 'api'
 *   properties         optional constrained jsonb; PII/free-text keys rejected
 */
export {
  EVENT_NAMES,
  EVENT_REGISTRY,
  PII_PROPERTY_KEYS,
  EventValidationError,
  insertEvent,
  sanitizeEventProperties,
} from '../../platform/events.ts'
export type { AnalyticsEventInput, EventRegistryEntry } from '../../platform/events.ts'
