/**
 * Form-state helpers for category attribute inputs (DEC-0013).
 *
 * The UI keeps every attribute as a raw string (or 'true'/'false' for
 * booleans) so partially-filled forms stay editable; conversion to the typed
 * JSON payload happens at submit time, mirroring the backend validator in
 * `backend/src/modules/catalogue/attributes.ts`:
 * - empty input → key omitted (backend treats absent and null identically)
 * - integer/decimal → JSON number (numeric strings also accepted upstream)
 * - boolean → true/false via a three-state select (unset/true/false)
 * - enum → cast back to the allowed_values primitive type when unambiguous
 * - list → comma-separated input coerced by validation.item_type
 */

import type { AttributeDefinition } from '../types.ts'

export type AttributeInputs = Record<string, string>

const ITEM_TYPES = new Set(['string', 'integer', 'decimal', 'boolean'])

function itemTypeOf(def: AttributeDefinition): string {
  const raw = def.validation?.item_type
  return typeof raw === 'string' && ITEM_TYPES.has(raw) ? raw : 'string'
}

function coerceScalar(def: AttributeDefinition, raw: string): unknown {
  switch (def.type) {
    case 'integer':
    case 'decimal': {
      const n = Number(raw)
      return Number.isFinite(n) ? n : raw
    }
    case 'boolean':
      return raw === 'true'
    case 'enum': {
      const allowed = Array.isArray(def.allowed_values) ? def.allowed_values : []
      const match = allowed.find((v) => String(v) === raw)
      return match === undefined ? raw : match
    }
    default:
      return raw
  }
}

function coerceListItem(def: AttributeDefinition, raw: string): unknown {
  switch (itemTypeOf(def)) {
    case 'integer': {
      const n = Number(raw)
      return Number.isInteger(n) ? n : raw
    }
    case 'decimal': {
      const n = Number(raw)
      return Number.isFinite(n) ? n : raw
    }
    case 'boolean':
      return raw === 'true' || raw.toLowerCase() === 'true'
    default:
      return raw
  }
}

/** Converts raw form inputs to the typed `attributes` payload. */
export function inputsToAttributes(definitions: AttributeDefinition[], inputs: AttributeInputs): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  for (const def of definitions) {
    const raw = inputs[def.key]
    if (raw === undefined || raw.trim() === '') continue
    if (def.type === 'list') {
      const items = raw.split(',').map((s) => s.trim()).filter((s) => s !== '').map((s) => coerceListItem(def, s))
      payload[def.key] = items
    } else {
      payload[def.key] = coerceScalar(def, raw.trim())
    }
  }
  return payload
}

function inputString(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map((v) => String(v)).join(', ')
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  return String(value)
}

/** Prefills raw form inputs from a stored attributes payload. */
export function attributesToInputs(payload: Record<string, unknown> | null | undefined): AttributeInputs {
  const inputs: AttributeInputs = {}
  if (payload === null || payload === undefined) return inputs
  for (const [key, value] of Object.entries(payload)) {
    inputs[key] = inputString(value)
  }
  return inputs
}
