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

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select, Textarea } from '../../components/FormControls.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Avatar } from '../../components/ui.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { getVendorStore, listCategories, updateVendorStore, uploadMediaFile, type VendorStorePatch } from '../api.ts'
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

/** Logo / banner uploader: uploads through the signed flow, then links. */
function BrandingSlot({
  store,
  kind,
  onUpdated,
}: {
  store: VendorStore
  kind: 'logo' | 'banner'
  onUpdated: (store: VendorStore) => void
}) {
  const { toast } = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const current = kind === 'logo' ? store.logo_url : store.banner_url

  const pick = async (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      toast('Use a JPG, PNG or WebP image up to 10 MB.', 'error')
      return
    }
    setBusy(true)
    setPreview(URL.createObjectURL(file))
    try {
      const media = await uploadMediaFile(file, store.id, 'image')
      const updated = await updateVendorStore(store.id, kind === 'logo' ? { logo_media_id: media.id } : { banner_media_id: media.id })
      onUpdated(updated)
      setPending(media.status !== 'approved')
      toast(media.status === 'approved' ? `${kind === 'logo' ? 'Logo' : 'Cover'} updated.` : 'Uploaded — it will show publicly once approved by moderation.', 'success')
    } catch (err) {
      setPreview(null)
      toast(err instanceof ApiError ? err.message : 'Upload failed.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      const updated = await updateVendorStore(store.id, kind === 'logo' ? { logo_media_id: null } : { banner_media_id: null })
      onUpdated(updated)
      setPreview(null)
      setPending(false)
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not remove the image.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const shown = preview ?? current ?? null
  const hasImage = shown !== null || (kind === 'logo' ? store.logo_media_id : store.banner_media_id) !== null
  return (
    <div className={`brand-slot brand-slot--${kind}`}>
      <button type="button" className="brand-slot__frame" onClick={() => input.current?.click()} disabled={busy} aria-label={kind === 'logo' ? 'Upload store logo' : 'Upload cover image'}>
        {shown ? <img src={shown} alt="" /> : kind === 'logo' ? <Avatar name={store.name} size={88} /> : <span className="brand-slot__empty"><Icon name="image" size={24} /> Cover image · 3:1</span>}
        <span className="brand-slot__overlay">{busy ? <span className="spinner spinner--sm" /> : <Icon name="upload" size={18} />}</span>
      </button>
      <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = '' }} />
      <div className="brand-slot__meta">
        <strong>{kind === 'logo' ? 'Logo' : 'Cover image'}</strong>
        <small>{kind === 'logo' ? 'Square, at least 400 × 400 px.' : 'Wide, at least 1500 × 500 px.'}</small>
        {pending ? <small className="brand-slot__pending"><Icon name="clock" size={12} /> Awaiting moderation</small> : null}
        <div className="brand-slot__actions">
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => input.current?.click()} disabled={busy}>{hasImage ? 'Replace' : 'Upload'}</button>
          {hasImage ? <button type="button" className="btn btn--ghost btn--sm" onClick={() => void remove()} disabled={busy}>Remove</button> : null}
        </div>
      </div>
    </div>
  )
}

export function StoreManagePage() {
  const { storeId = '' } = useParams()
  const { toast } = useToast()
  const vendor = useVendor()
  const { ownedStore, setActiveStoreId, activeStore } = vendor
  useEffect(() => {
    if (ownedStore(storeId) && activeStore?.id !== storeId) setActiveStoreId(storeId)
  }, [storeId, ownedStore, setActiveStoreId, activeStore])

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

  if (loading) return <div className="studio-page"><LoadingBlock label="Loading store…" /></div>
  if (loadError !== null || store === null) {
    return (
      <div className="studio-page">
        <div className="empty" role="alert">
          <h3>{loadError ?? COPY.loadError}</h3>
          <Button variant="secondary" size="sm" onClick={retry}>{COPY.retry}</Button>
        </div>
      </div>
    )
  }

  const onBrandingUpdated = (updated: VendorStore) => {
    setStore(updated)
    void vendor.refresh()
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
      void vendor.refresh()
      toast(COPY.saved, 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.genericError, 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="studio-page">
      <header className="studio-head">
        <div>
          <Link to="/vendor/stores" className="studio-back"><Icon name="arrow-left" size={16} /> Stores</Link>
          <h1>{store.name}</h1>
          <p>
            <span className={`status-dot status-dot--${store.status}`} aria-hidden="true" /> {STORE_STATUS_LABELS[store.status]}
            {store.is_main ? ` · ${COPY.mainBadge}` : ''} · <span className="text-faint">/{store.slug}</span>
          </p>
        </div>
        <div className="studio-head__actions">
          {store.status === 'active' ? <Link to={`/store/${store.slug}`} className="btn btn--secondary btn--md"><Icon name="external" size={16} /> Storefront</Link> : null}
          <Link to={`/vendor/stores/${store.id}/products`} className="btn btn--secondary btn--md"><Icon name="package" size={16} /> {COPY.productsCta}</Link>
        </div>
      </header>

      <section className="studio-card" aria-labelledby="branding-title">
        <div className="studio-card__head">
          <div>
            <h2 id="branding-title">Branding</h2>
            <p className="text-muted text-sm">Your logo appears on products, posts and status; the cover heads your storefront.</p>
          </div>
        </div>
        <div className="brand-slots">
          <BrandingSlot store={store} kind="logo" onUpdated={onBrandingUpdated} />
          <BrandingSlot store={store} kind="banner" onUpdated={onBrandingUpdated} />
        </div>
      </section>

      <form onSubmit={submit} className="studio-form studio-form--single">
        <div className="studio-form__main">
          <section className="studio-card" aria-labelledby="profile-title">
            <div className="studio-card__head"><h2 id="profile-title">{COPY.profileSection}</h2></div>
            <div className="studio-fields">
              <div className="studio-fields__row">
                <Input label={COPY.name} required value={name} onChange={(e) => setName(e.target.value)} />
                <Input label={COPY.slug} value={slug} onChange={(e) => setSlug(e.target.value)} hint={COPY.slugHint} />
              </div>
              <Textarea label={COPY.description} value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="What you sell, what makes your store special…" />
              <Select label={COPY.category} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">{COPY.categoryNone}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{'— '.repeat(c.depth)}{c.label}</option>
                ))}
              </Select>
            </div>
          </section>

          <section className="studio-card" aria-labelledby="contact-title">
            <div className="studio-card__head">
              <div>
                <h2 id="contact-title">{COPY.contactSection}</h2>
                <p className="text-muted text-sm">Shoppers contact you directly through these channels — Simbiz never handles payments or delivery.</p>
              </div>
            </div>
            <div className="studio-fields">
              <div className="studio-fields__row studio-fields__row--3">
                <Input label={COPY.whatsapp} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+237600000000" />
                <Input label={COPY.phone} value={phone} onChange={(e) => setPhone(e.target.value)} />
                <Input label={COPY.email} type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Input label={COPY.website} type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
              <div className="studio-fields__row studio-fields__row--3">
                <Input label={COPY.country} value={country} onChange={(e) => setCountry(e.target.value)} />
                <Input label={COPY.city} value={city} onChange={(e) => setCity(e.target.value)} />
                <Input label={COPY.area} value={area} onChange={(e) => setArea(e.target.value)} />
              </div>
              <Input label={COPY.openingHours} value={openingHours} onChange={(e) => setOpeningHours(e.target.value)} placeholder="Mon–Sat 8:00–18:00" />
            </div>
          </section>

          <section className="studio-card" aria-labelledby="status-title">
            <div className="studio-card__head"><h2 id="status-title">{COPY.statusSection}</h2></div>
            {allowedTargets.length > 0 ? (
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
            ) : (
              <p className="text-muted text-sm">{COPY.statusHint} Closed stores cannot be reopened from the vendor portal.</p>
            )}
          </section>

          <div className="studio-form__submit studio-form__submit--always">
            <Button type="submit" loading={saving} disabled={name.trim() === ''}>
              {saving ? COPY.saving : COPY.save}
            </Button>
          </div>
        </div>
      </form>
    </div>
  )
}
