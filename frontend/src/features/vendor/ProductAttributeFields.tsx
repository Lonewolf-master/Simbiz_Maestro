/**
 * Dynamic attribute inputs rendered from a category's effective attribute
 * definitions (TP-0501/0502 frontend). Field type per definition:
 * string/integer/decimal → text/number input, boolean → three-state select,
 * enum → select over allowed_values, list → comma-separated input.
 */

import { localizedName, type AttributeDefinition } from '../types.ts'
import type { AttributeInputs } from './attributeForm.ts'
import { FormField, Input, Select } from '../../components/FormControls.tsx'

function attributeLabel(def: AttributeDefinition): string {
  return localizedName(def.label, def.key)
}

export function AttributeFields({
  definitions,
  values,
  onChange,
  disabled = false,
}: {
  definitions: AttributeDefinition[]
  values: AttributeInputs
  onChange: (key: string, value: string) => void
  disabled?: boolean
}) {
  if (definitions.length === 0) return null
  return (
    <div className="stack" style={{ gap: '1rem' }}>
      {definitions.map((def) => {
        const label = attributeLabel(def)
        const value = values[def.key] ?? ''
        const optional = !def.required
        const unitSuffix = def.unit !== null && def.unit !== '' ? ` (${def.unit})` : ''

        if (def.type === 'boolean') {
          return (
            <Select
              key={def.key}
              label={`${label}${unitSuffix}`}
              optional={optional}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(def.key, e.target.value)}
            >
              <option value="">Not specified</option>
              <option value="true">Yes</option>
              <option value="false">No</option>
            </Select>
          )
        }

        if (def.type === 'enum') {
          const allowed = Array.isArray(def.allowed_values) ? def.allowed_values : []
          return (
            <Select
              key={def.key}
              label={`${label}${unitSuffix}`}
              required={def.required}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(def.key, e.target.value)}
            >
              <option value="">{def.required ? 'Select…' : 'Not specified'}</option>
              {allowed.map((v) => {
                const s = String(v)
                return <option key={s} value={s}>{s}</option>
              })}
            </Select>
          )
        }

        if (def.type === 'list') {
          return (
            <Input
              key={def.key}
              label={`${label}${unitSuffix}`}
              optional={optional}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(def.key, e.target.value)}
              placeholder="Comma-separated values"
              hint={def.validation?.max_items !== undefined ? `Up to ${String(def.validation.max_items)} items.` : undefined}
            />
          )
        }

        const numeric = def.type === 'integer' || def.type === 'decimal'
        return (
          <FormField key={def.key} label={`${label}${unitSuffix}`} optional={optional}>
            <input
              className="field__control"
              type={numeric ? 'number' : 'text'}
              step={def.type === 'integer' ? '1' : 'any'}
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(def.key, e.target.value)}
            />
          </FormField>
        )
      })}
    </div>
  )
}
