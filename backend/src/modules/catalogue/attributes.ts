/**
 * Category attribute engine (DEC-0013, FR-CAT-004/005, CON-0007 app-layer half).
 *
 * Pure functions — no I/O. The repository loads
 * `category_attribute_definitions` rows for a category and this module
 * validates a product/variant `attributes` JSONB payload against them.
 *
 * Semantics (documented in modules/catalogue/README.md):
 * - Only keys declared in the category definitions are accepted; unknown keys
 *   are rejected (`UNKNOWN_ATTRIBUTE`) so typos cannot silently persist.
 * - `required` definitions must be present with a non-null value.
 * - Explicit `null` is treated as "absent": it satisfies nothing and is
 *   dropped from the normalized payload.
 * - `enum` values must match an entry of `allowed_values` (JSON primitives,
 *   compared after type normalization).
 * - `list` values must be arrays; `validation.item_type` ('string' |
 *   'integer' | 'decimal' | 'boolean') checks each element, `min_items` /
 *   `max_items` bound the length, and `min` / `max` bound numeric elements.
 * - Scalar bounds live in the definition's `validation` jsonb:
 *   string -> `min_length`, `max_length`; integer/decimal -> `min`, `max`
 *   (inclusive). Unknown `validation` keys are ignored.
 * - integer/decimal accept JSON numbers or decimal strings and normalize to
 *   numbers; string/boolean/list keep their JSON types.
 *
 * `options.partial` disables required-field enforcement (used for variant
 * attribute payloads, which legitimately carry only a subset of the product's
 * category attributes).
 */

export type AttributeType = 'string' | 'integer' | 'decimal' | 'boolean' | 'enum' | 'list'
export type AttributeItemType = 'string' | 'integer' | 'decimal' | 'boolean'

export interface AttributeDefinition {
  key: string
  type: AttributeType
  required: boolean
  allowed_values: unknown[] | null
  unit: string | null
  validation: Record<string, unknown>
}

export interface AttributeError {
  key: string
  code:
    | 'REQUIRED_ATTRIBUTE_MISSING'
    | 'UNKNOWN_ATTRIBUTE'
    | 'INVALID_TYPE'
    | 'INVALID_VALUE'
    | 'VALUE_TOO_SHORT'
    | 'VALUE_TOO_LONG'
    | 'VALUE_TOO_SMALL'
    | 'VALUE_TOO_LARGE'
    | 'TOO_FEW_ITEMS'
    | 'TOO_MANY_ITEMS'
  message: string
}

export type AttributeValidationResult =
  | { ok: true; value: Record<string, unknown> }
  | { ok: false; errors: AttributeError[] }

export interface ValidateAttributesOptions {
  /** When true, `required` definitions are not enforced (variant payloads). */
  partial?: boolean
}

const ITEM_TYPES: readonly AttributeItemType[] = ['string', 'integer', 'decimal', 'boolean']

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNumericString(value: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(value.trim())
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && isNumericString(value)) {
    const parsed = Number(value.trim())
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

function validationNumber(rules: Record<string, unknown>, key: string): number | null {
  const raw = rules[key]
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw === 'string' && isNumericString(raw)) {
    const parsed = Number(raw)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function validationInt(rules: Record<string, unknown>, key: string): number | null {
  const value = validationNumber(rules, key)
  return value !== null && Number.isInteger(value) ? value : null
}

function err(key: string, code: AttributeError['code'], message: string): AttributeError {
  return { key, code, message }
}

/** Validates one scalar value against its definition (non-list types). */
function validateScalar(
  def: AttributeDefinition,
  value: unknown,
): { ok: true; value: unknown } | { ok: false; error: AttributeError } {
  const rules = def.validation

  switch (def.type) {
    case 'string': {
      if (typeof value !== 'string') {
        return { ok: false, error: err(def.key, 'INVALID_TYPE', `${def.key} must be a string.`) }
      }
      const minLength = validationInt(rules, 'min_length')
      const maxLength = validationInt(rules, 'max_length')
      if (minLength !== null && value.length < minLength) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_SHORT', `${def.key} must be at least ${minLength} characters.`) }
      }
      if (maxLength !== null && value.length > maxLength) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_LONG', `${def.key} must be at most ${maxLength} characters.`) }
      }
      return { ok: true, value }
    }
    case 'integer': {
      const numeric = toNumber(value)
      if (numeric === null || !Number.isInteger(numeric)) {
        return { ok: false, error: err(def.key, 'INVALID_TYPE', `${def.key} must be an integer.`) }
      }
      const min = validationNumber(rules, 'min')
      const max = validationNumber(rules, 'max')
      if (min !== null && numeric < min) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_SMALL', `${def.key} must be at least ${min}.`) }
      }
      if (max !== null && numeric > max) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_LARGE', `${def.key} must be at most ${max}.`) }
      }
      return { ok: true, value: numeric }
    }
    case 'decimal': {
      const numeric = toNumber(value)
      if (numeric === null) {
        return { ok: false, error: err(def.key, 'INVALID_TYPE', `${def.key} must be a number.`) }
      }
      const min = validationNumber(rules, 'min')
      const max = validationNumber(rules, 'max')
      if (min !== null && numeric < min) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_SMALL', `${def.key} must be at least ${min}.`) }
      }
      if (max !== null && numeric > max) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_LARGE', `${def.key} must be at most ${max}.`) }
      }
      return { ok: true, value: numeric }
    }
    case 'boolean': {
      if (typeof value !== 'boolean') {
        return { ok: false, error: err(def.key, 'INVALID_TYPE', `${def.key} must be a boolean.`) }
      }
      return { ok: true, value }
    }
    case 'enum': {
      const allowed = Array.isArray(def.allowed_values) ? def.allowed_values : []
      const normalized = typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean'
        ? value
        : null
      const match = normalized !== null && allowed.some((candidate) => candidate === normalized)
      if (!match) {
        return {
          ok: false,
          error: err(def.key, 'INVALID_VALUE', `${def.key} must be one of the allowed values.`),
        }
      }
      return { ok: true, value: normalized }
    }
    default:
      return { ok: false, error: err(def.key, 'INVALID_TYPE', `${def.key} has an unsupported attribute type.`) }
  }
}

function validateListItem(
  def: AttributeDefinition,
  itemType: AttributeItemType,
  item: unknown,
  index: number,
): { ok: true; value: unknown } | { ok: false; error: AttributeError } {
  const rules = def.validation
  const label = `${def.key}[${index}]`

  switch (itemType) {
    case 'string': {
      if (typeof item !== 'string') {
        return { ok: false, error: err(def.key, 'INVALID_TYPE', `${label} must be a string.`) }
      }
      const minLength = validationInt(rules, 'min_length')
      const maxLength = validationInt(rules, 'max_length')
      if (minLength !== null && item.length < minLength) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_SHORT', `${label} must be at least ${minLength} characters.`) }
      }
      if (maxLength !== null && item.length > maxLength) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_LONG', `${label} must be at most ${maxLength} characters.`) }
      }
      return { ok: true, value: item }
    }
    case 'integer':
    case 'decimal': {
      const numeric = toNumber(item)
      const isInteger = itemType === 'integer'
      if (numeric === null || (isInteger && !Number.isInteger(numeric))) {
        return { ok: false, error: err(def.key, 'INVALID_TYPE', `${label} must be ${isInteger ? 'an integer' : 'a number'}.`) }
      }
      const min = validationNumber(rules, 'min')
      const max = validationNumber(rules, 'max')
      if (min !== null && numeric < min) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_SMALL', `${label} must be at least ${min}.`) }
      }
      if (max !== null && numeric > max) {
        return { ok: false, error: err(def.key, 'VALUE_TOO_LARGE', `${label} must be at most ${max}.`) }
      }
      return { ok: true, value: numeric }
    }
    case 'boolean': {
      if (typeof item !== 'boolean') {
        return { ok: false, error: err(def.key, 'INVALID_TYPE', `${label} must be a boolean.`) }
      }
      return { ok: true, value: item }
    }
    default:
      return { ok: false, error: err(def.key, 'INVALID_TYPE', `${def.key} has an unsupported list item type.`) }
  }
}

/**
 * Validates `payload` (a JSON object) against the category's attribute
 * definitions. Returns a normalized attributes object containing only
 * declared keys, or a list of actionable field-level errors.
 */
export function validateAttributes(
  definitions: readonly AttributeDefinition[],
  payload: unknown,
  options: ValidateAttributesOptions = {},
): AttributeValidationResult {
  const errors: AttributeError[] = []
  const normalized: Record<string, unknown> = {}

  if (payload === undefined || payload === null) {
    payload = {}
  }
  if (!isPlainObject(payload)) {
    return {
      ok: false,
      errors: [err('', 'INVALID_TYPE', 'attributes must be a JSON object.')],
    }
  }

  const byKey = new Map<string, AttributeDefinition>()
  for (const def of definitions) byKey.set(def.key, def)

  // Unknown keys are rejected outright (DEC-0013: schema-driven, no free-form
  // attributes that would bypass filtering and moderation).
  for (const key of Object.keys(payload)) {
    if (!byKey.has(key)) {
      errors.push(err(key, 'UNKNOWN_ATTRIBUTE', `${key} is not a defined attribute for this category.`))
    }
  }

  for (const def of definitions) {
    const raw = payload[def.key]
    const present = raw !== undefined && raw !== null

    if (!present) {
      if (def.required && options.partial !== true) {
        errors.push(err(def.key, 'REQUIRED_ATTRIBUTE_MISSING', `${def.key} is required.`))
      }
      continue
    }

    if (def.type === 'list') {
      if (!Array.isArray(raw)) {
        errors.push(err(def.key, 'INVALID_TYPE', `${def.key} must be a list.`))
        continue
      }
      const rules = def.validation
      const minItems = validationInt(rules, 'min_items')
      const maxItems = validationInt(rules, 'max_items')
      if (minItems !== null && raw.length < minItems) {
        errors.push(err(def.key, 'TOO_FEW_ITEMS', `${def.key} must contain at least ${minItems} item(s).`))
        continue
      }
      if (maxItems !== null && raw.length > maxItems) {
        errors.push(err(def.key, 'TOO_MANY_ITEMS', `${def.key} must contain at most ${maxItems} item(s).`))
        continue
      }
      const itemTypeRaw = rules.item_type
      const itemType: AttributeItemType =
        typeof itemTypeRaw === 'string' && (ITEM_TYPES as readonly string[]).includes(itemTypeRaw)
          ? (itemTypeRaw as AttributeItemType)
          : 'string'
      const items: unknown[] = []
      let itemFailed = false
      for (let index = 0; index < raw.length; index += 1) {
        const result = validateListItem(def, itemType, raw[index], index)
        if (!result.ok) {
          errors.push(result.error)
          itemFailed = true
          break
        }
        items.push(result.value)
      }
      if (!itemFailed) normalized[def.key] = items
      continue
    }

    const result = validateScalar(def, raw)
    if (!result.ok) {
      errors.push(result.error)
      continue
    }
    normalized[def.key] = result.value
  }

  if (errors.length > 0) return { ok: false, errors }
  return { ok: true, value: normalized }
}
