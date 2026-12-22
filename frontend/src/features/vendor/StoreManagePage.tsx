/**
 * Store management (TP-0402 frontend): edit the store profile (name, slug,
 * description, category, contact details, location, opening hours) and drive
 * the vendor-initiated status transitions (draft→active/closed,
 * active→suspended/closed, suspended→active/closed; closed is terminal).
 *
 * All writes go through PATCH /vendor/stores/:id; the API enforces ownership
 * (foreign stores 404), transition legality, the `store.publish` permission
 * for →active, and the active-vendor requirement.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Card } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Input, Select, Textarea } from '../../components/FormControls.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { SectionHeader } from '../../components/Navigation.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { getVendorStore, listCategories, updateVendorStore, type VendorStorePatch } from '../api.ts'
import { flattenCategories } from './categoryUtils.ts'
import { STORE_STATUS_LABELS, type CategoryNode, type StoreStatus, type VendorStore } from '../types.ts'

const COPY = {
  title: 'Manage store',
  back: 'Back to studio',
  profileSection: 'Store profile',
  name: 'Store name',
  slug: 'Public slug',
  slugHint: 'Lowercase letters, digits and dashes. Changing it changes the public URL.',
  description: 'Description',
  category: 'Store category',
  categoryNone: 'No category',
  contactSection: 'Contact & location',
  whatsapp: 'WhatsApp number (E.164)',
  phone: 'Phone',
  email: 'Email',
  website: 'Website',
  country: 'Country',
  city: 'City',
  area: 'Area / neighbourhood',
  openingHours: 'Opening hours',
  statusSection: 'Status',
  statusLabel: 'Store status',
  statusHint: 'Activating a store publishes its public page. Suspended stores stay editable but hidden.',
  save: 'Save changes',
  saving: 'Saving…',
  saved: 'Store updated.',
  loadError: 'Could not load this store.',
  notFound: 'Store not found or not owned by your vendor account.',
  retry: 'Retry',
  productsCta: 'Manage products',
  genericError: 'Something went wrong. Please try again.',
  mainBadge: 'Main store',
} as const

/** Vendor-initiated transitions (mirrors vendor.controller ALLOWED_TRANSITIONS). */
const TRANSITIONS: Record<StoreStatus, StoreStatus[]> = {
  draft: ['active', 'closed'],
  active: ['suspended', 'closed'],
  suspended: ['active', 'closed'],
  closed: [],
}

export function StoreManagePage() {
  const { storeId = '' } = useParams()
  const { toast } = useToast()

  const [store, setStore] = useState<VendorStore | null>(null)
  const [categories, setCategories] = useState<{ id: string; slug: string; label: string; depth: number }[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  // Form state
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [website, setWebsite] = useState('')
  const [country, setCountry] = useState('')
  const [city, setCity] = useState('')
  const [area, setArea] = useState('')
  const [openingHours, setOpeningHours] = useState('')
  const [statusTarget, setStatusTarget] = useState<StoreStatus | ''>('')

  const load = useCallback(() => {
    Promise.all([getVendorStore(storeId), listCategories().catch(() => ({ items: [] as CategoryNode[] }))])
      .then(([s, cats]) => {
        setStore(s)
        setName(s.name)
        setSlug(s.slug)
        setDescription(s.description ?? '')
        setCategoryId(s.category_id ?? '')
        setWhatsapp(s.whatsapp_e164 ?? '')
        setPhone(s.phone ?? '')
        setEmail(s.email ?? '')
        setWebsite(s.website ?? '')
        setCountry(s.country ?? '')
        setCity(s.city ?? '')
        setArea(s.area ?? '')
        setOpeningHours(s.opening_hours ?? '')
        setStatusTarget('')
        setCategories(flattenCategories(cats.items))
      })
      .catch((err) => setLoadError(err instanceof ApiError && err.status === 404 ? COPY.notFound : COPY.loadError))
      .finally(() => setLoading(false))
  }, [storeId])

  useEffect(() => { load() }, [load])

  const retry = () => {
    setLoading(true)
    setLoadError(null)
    load()
  }

  const allowedTargets = useMemo(() => (store ? TRANSITIONS[store.status] : []), [store])

  if (loading) return <div className="page"><LoadingBlock label="Loading store…" /></div>
  if (loadError !== null || store === null) {
    return (
      <div className="page">
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <p role="alert" className="field__error">{loadError ?? COPY.loadError}</p>
            <Button variant="secondary" onClick={retry}>{COPY.retry}</Button>
          </div>
        </Card>
      </div>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const patch: VendorStorePatch = {
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim() === '' ? null : description.trim(),
        category_id: categoryId === '' ? null : categoryId,
        whatsapp_e164: whatsapp.trim() === '' ? null : whatsapp.trim(),
        phone: phone.trim() === '' ? null : phone.trim(),
        email: email.trim() === '' ? null : email.trim(),
        website: website.trim() === '' ? null : website.trim(),
        country: country.trim() === '' ? null : country.trim(),
        city: city.trim() === '' ? null : city.trim(),
        area: area.trim() === '' ? null : area.trim(),
        opening_hours: openingHours.trim() === '' ? null : openingHours.trim(),
      }
      if (statusTarget !== '' && statusTarget !== store.status) patch.status = statusTarget
      const updated = await updateVendorStore(store.id, patch)
      setStore(updated)
      setStatusTarget('')
      toast(COPY.saved, 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.genericError, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header className="row row--between row--wrap" style={{ gap: '0.75rem' }}>
        <div>
          <h1>{COPY.title}</h1>
          <p className="muted small" style={{ marginTop: '0.25rem' }}>
            {store.name} · /{store.slug}
          </p>
        </div>
        <div className="row" style={{ gap: '0.5rem' }}>
          {store.is_main ? <Badge variant="primary">{COPY.mainBadge}</Badge> : null}
          <Badge variant={store.status === 'active' ? 'primary' : 'neutral'}>{STORE_STATUS_LABELS[store.status]}</Badge>
          <Link to={`/vendor/stores/${store.id}/products`} className="btn btn--secondary btn--sm">{COPY.productsCta}</Link>
          <Link to="/vendor" className="btn btn--ghost btn--sm">{COPY.back}</Link>
        </div>
      </header>

      <form onSubmit={submit} className="stack" style={{ gap: '1.5rem' }}>
        <section aria-label={COPY.profileSection}>
          <SectionHeader title={COPY.profileSection} />
          <div className="card">
            <div className="card__body stack" style={{ gap: '1rem' }}>
              <div className="row row--wrap" style={{ gap: '1rem' }}>
                <div style={{ flex: '2 1 16rem' }}>
                  <Input label={COPY.name} required value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div style={{ flex: '1 1 12rem' }}>
                  <Input label={COPY.slug} value={slug} onChange={(e) => setSlug(e.target.value)} hint={COPY.slugHint} />
                </div>
              </div>
              <Textarea label={COPY.description} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
              <div style={{ maxWidth: '24rem' }}>
                <Select label={COPY.category} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                  <option value="">{COPY.categoryNone}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{'— '.repeat(c.depth)}{c.label}</option>
                  ))}
                </Select>
              </div>
            </div>
          </div>
        </section>

        <section aria-label={COPY.contactSection}>
          <SectionHeader title={COPY.contactSection} />
          <div className="card">
            <div className="card__body stack" style={{ gap: '1rem' }}>
              <div className="row row--wrap" style={{ gap: '1rem' }}>
                <div style={{ flex: '1 1 14rem' }}>
                  <Input label={COPY.whatsapp} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+237600000000" />
                </div>
                <div style={{ flex: '1 1 14rem' }}>
                  <Input label={COPY.phone} value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div style={{ flex: '1 1 14rem' }}>
                  <Input label={COPY.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
              </div>
              <Input label={COPY.website} type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
              <div className="row row--wrap" style={{ gap: '1rem' }}>
                <div style={{ flex: '1 1 10rem' }}>
                  <Input label={COPY.country} value={country} onChange={(e) => setCountry(e.target.value)} />
                </div>
                <div style={{ flex: '1 1 10rem' }}>
                  <Input label={COPY.city} value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div style={{ flex: '1 1 10rem' }}>
                  <Input label={COPY.area} value={area} onChange={(e) => setArea(e.target.value)} />
                </div>
              </div>
              <Input label={COPY.openingHours} value={openingHours} onChange={(e) => setOpeningHours(e.target.value)} placeholder="Mon–Sat 8:00–18:00" />
            </div>
          </div>
        </section>

        <section aria-label={COPY.statusSection}>
          <SectionHeader title={COPY.statusSection} />
          <div className="card">
            <div className="card__body stack" style={{ gap: '1rem' }}>
              {allowedTargets.length > 0 ? (
                <div style={{ maxWidth: '20rem' }}>
                  <Select
                    label={COPY.statusLabel}
                    value={statusTarget}
                    onChange={(e) => setStatusTarget(e.target.value as StoreStatus | '')}
                    hint={COPY.statusHint}
                  >
                    <option value="">{STORE_STATUS_LABELS[store.status]} (unchanged)</option>
                    {allowedTargets.map((target) => (
                      <option key={target} value={target}>{STORE_STATUS_LABELS[target]}</option>
                    ))}
                  </Select>
                </div>
              ) : (
                <p className="muted small">{COPY.statusHint} Closed stores cannot be reopened from the vendor portal.</p>
              )}
            </div>
          </div>
        </section>

        <div className="row" style={{ gap: '0.75rem' }}>
          <Button type="submit" loading={saving} disabled={name.trim() === ''}>
            {saving ? COPY.saving : COPY.save}
          </Button>
        </div>
      </form>
    </div>
  )
}
