/**
 * Product variants section (TP-0505 frontend): list, create, edit and remove
 * variants via /vendor/products/:id/variants*. Variants carry SKU, option
 * values (free-form key/value pairs, e.g. size=XL), optional price/currency
 * overrides, attribute overrides are not exposed in this UI (partial schema
 * validation remains available via the API), availability and sort order.
 * No warehouse/order/fulfilment semantics — availability is display state only.
 */

import { useState, type FormEvent } from 'react'
import { Badge } from '../../components/Cards.tsx'
import { Button, IconButton } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import {
  createVendorVariant,
  deleteVendorVariant,
  updateVendorVariant,
  type VendorVariantInput,
} from '../api.ts'
import {
  AVAILABILITY_LABELS,
  formatPrice,
  minorUnitsToPriceInput,
  priceToMinorUnits,
  type Availability,
  type VendorProduct,
  type VendorVariant,
} from '../types.ts'

const COPY = {
  title: 'Variants',
  hint: 'Optional option sets (e.g. size, colour) with per-variant price and availability overrides.',
  add: 'Add variant',
  edit: 'Edit',
  remove: 'Remove',
  empty: 'No variants — the product sells as a single item.',
  save: 'Save variant',
  saving: 'Saving…',
  cancel: 'Cancel',
  deleteTitle: 'Remove this variant?',
  deleteBody: 'The variant will be hidden from shoppers. This cannot be undone from the vendor portal.',
  deleteConfirm: 'Remove variant',
  sku: 'SKU',
  skuHint: 'Optional stock-keeping unit; must be unique across the platform.',
  optionValues: 'Options',
  optionKey: 'Option',
  optionValue: 'Value',
  addOption: 'Add option',
  priceOverride: 'Price override',
  priceOverrideHint: 'Leave empty to use the product price.',
  currency: 'Currency override',
  currencyNone: 'Same as product',
  availability: 'Availability',
  sortOrder: 'Sort order',
  errorGeneric: 'Something went wrong. Please try again.',
} as const

interface OptionPair {
  key: string
  value: string
}

function pairsToOptionValues(pairs: OptionPair[]): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const pair of pairs) {
    const k = pair.key.trim()
    const v = pair.value.trim()
    if (k !== '' && v !== '') out[k] = v
  }
  return out
}

function optionValuesToPairs(values: Record<string, unknown> | null): OptionPair[] {
  if (values === null) return []
  return Object.entries(values).map(([key, value]) => ({ key, value: String(value) }))
}

function VariantForm({
  product,
  variant,
  onClose,
  onSaved,
}: {
  product: VendorProduct
  variant: VendorVariant | null
  onClose: () => void
  onSaved: () => void
}) {
  const { toast } = useToast()
  const [sku, setSku] = useState(variant?.sku ?? '')
  const [pairs, setPairs] = useState<OptionPair[]>(() => optionValuesToPairs(variant?.option_values ?? null))
  const [price, setPrice] = useState(variant?.price_minor_units != null ? minorUnitsToPriceInput(variant.price_minor_units, variant.currency ?? product.currency) : '')
  const [currency, setCurrency] = useState(variant?.currency ?? '')
  const [availability, setAvailability] = useState<Availability>(variant?.availability ?? 'available')
  const [sortOrder, setSortOrder] = useState(String(variant?.sort_order ?? 0))
  const [saving, setSaving] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const effectiveCurrency = currency.trim() === '' ? product.currency : currency.trim().toUpperCase()
      const minor = price.trim() === '' ? null : priceToMinorUnits(price, effectiveCurrency)
      if (price.trim() !== '' && minor === null) {
        toast('Price override must be a non-negative number.', 'error')
        setSaving(false)
        return
      }
      const input: VendorVariantInput = {
        sku: sku.trim() === '' ? null : sku.trim(),
        option_values: pairsToOptionValues(pairs),
        price_minor_units: minor,
        currency: currency.trim() === '' ? null : effectiveCurrency,
        availability,
        sort_order: Number.isInteger(Number(sortOrder)) && Number(sortOrder) >= 0 ? Number(sortOrder) : 0,
      }
      if (variant === null) {
        await createVendorVariant(product.id, input)
      } else {
        await updateVendorVariant(product.id, variant.id, input)
      }
      toast('Variant saved.', 'success')
      onSaved()
      onClose()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.errorGeneric, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="stack" style={{ gap: '1rem' }}>
      <Input label={COPY.sku} optional value={sku} onChange={(e) => setSku(e.target.value)} hint={COPY.skuHint} />

      <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
        <legend className="field__label">{COPY.optionValues}</legend>
        <div className="stack" style={{ gap: '0.5rem' }}>
          {pairs.map((pair, index) => (
            <div key={index} className="row" style={{ gap: '0.5rem' }}>
              <input
                className="field__control"
                placeholder={COPY.optionKey}
                aria-label={`${COPY.optionKey} ${index + 1}`}
                value={pair.key}
                onChange={(e) => setPairs((p) => p.map((x, i) => (i === index ? { ...x, key: e.target.value } : x)))}
              />
              <input
                className="field__control"
                placeholder={COPY.optionValue}
                aria-label={`${COPY.optionValue} ${index + 1}`}
                value={pair.value}
                onChange={(e) => setPairs((p) => p.map((x, i) => (i === index ? { ...x, value: e.target.value } : x)))}
              />
              <IconButton
                icon={<Icon name="x" size={16} />}
                aria-label="Remove option"
                onClick={() => setPairs((p) => p.filter((_, i) => i !== index))}
              />
            </div>
          ))}
          <div>
            <Button variant="ghost" size="sm" onClick={() => setPairs((p) => [...p, { key: '', value: '' }])}>
              <Icon name="plus" size={16} /> {COPY.addOption}
            </Button>
          </div>
        </div>
      </fieldset>

      <div className="row row--wrap" style={{ gap: '1rem' }}>
        <div style={{ flex: '1 1 10rem' }}>
          <Input
            label={COPY.priceOverride}
            optional
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            hint={COPY.priceOverrideHint}
          />
        </div>
        <div style={{ flex: '1 1 8rem' }}>
          <Input label={COPY.currency} optional value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} placeholder={product.currency} maxLength={3} />
        </div>
        <div style={{ flex: '1 1 10rem' }}>
          <Select label={COPY.availability} value={availability} onChange={(e) => setAvailability(e.target.value as Availability)}>
            {(Object.keys(AVAILABILITY_LABELS) as Availability[]).map((a) => (
              <option key={a} value={a}>{AVAILABILITY_LABELS[a]}</option>
            ))}
          </Select>
        </div>
        <div style={{ flex: '0 1 6rem' }}>
          <Input label={COPY.sortOrder} type="number" min={0} step={1} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        </div>
      </div>

      <div className="row" style={{ gap: '0.75rem' }}>
        <Button type="submit" loading={saving}>{saving ? COPY.saving : COPY.save}</Button>
        <Button variant="secondary" onClick={onClose} disabled={saving}>{COPY.cancel}</Button>
      </div>
    </form>
  )
}

export function ProductVariantsSection({
  product,
  variants,
  onChanged,
}: {
  product: VendorProduct
  variants: VendorVariant[]
  onChanged: () => void
}) {
  const { toast } = useToast()
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<VendorVariant | null>(null)
  const [deleting, setDeleting] = useState<VendorVariant | null>(null)
  const [busy, setBusy] = useState(false)

  const openCreate = () => { setEditing(null); setFormOpen(true) }
  const openEdit = (v: VendorVariant) => { setEditing(v); setFormOpen(true) }

  const confirmDelete = async () => {
    if (deleting === null) return
    setBusy(true)
    try {
      await deleteVendorVariant(product.id, deleting.id)
      toast('Variant removed.', 'success')
      setDeleting(null)
      onChanged()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.errorGeneric, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label={COPY.title} className="stack" style={{ gap: '0.75rem' }}>
      <div className="row row--between row--wrap" style={{ gap: '0.5rem' }}>
        <div>
          <h2 style={{ fontSize: 'var(--text-lg)' }}>{COPY.title}</h2>
          <p className="muted small" style={{ marginTop: '0.25rem' }}>{COPY.hint}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={openCreate}>
          <Icon name="plus" size={16} /> {COPY.add}
        </Button>
      </div>

      {variants.length === 0 ? (
        <p className="muted small">{COPY.empty}</p>
      ) : (
        <ul className="stack" style={{ gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0 }}>
          {variants.map((v) => {
            const options = v.option_values !== null
              ? Object.entries(v.option_values).map(([k, val]) => `${k}: ${String(val)}`).join(' · ')
              : ''
            return (
              <li key={v.id} className="card">
                <div className="card__body row row--between row--wrap" style={{ gap: '0.75rem' }}>
                  <div style={{ minWidth: 0 }}>
                    <div className="row" style={{ gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      {v.sku !== null ? <Badge variant="neutral">{v.sku}</Badge> : null}
                      <Badge variant="neutral">{AVAILABILITY_LABELS[v.availability]}</Badge>
                    </div>
                    <p className="muted small" style={{ marginTop: '0.25rem' }}>
                      {options !== '' ? options : '—'}
                      {' · '}
                      {v.price_minor_units !== null
                        ? formatPrice({ amount_minor: v.price_minor_units, currency: v.currency ?? product.currency })
                        : 'Product price'}
                    </p>
                  </div>
                  <div className="row" style={{ gap: '0.25rem' }}>
                    <Button variant="ghost" size="sm" onClick={() => openEdit(v)}>{COPY.edit}</Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleting(v)}>{COPY.remove}</Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing === null ? COPY.add : COPY.edit}
      >
        <VariantForm
          product={product}
          variant={editing}
          onClose={() => setFormOpen(false)}
          onSaved={onChanged}
        />
      </Modal>

      <Modal
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        title={COPY.deleteTitle}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={busy}>{COPY.deleteConfirm}</Button>
          </>
        }
      >
        <p className="muted">{COPY.deleteBody}</p>
      </Modal>
    </section>
  )
}
