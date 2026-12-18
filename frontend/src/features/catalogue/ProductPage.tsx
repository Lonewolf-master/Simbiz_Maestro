/**
 * Product detail page (T11): `/product/:slug`.
 * Gallery from approved `media`, price/availability, category attribute table,
 * variant selector, store card with WhatsApp contact (POST /contact/click →
 * wa.me), save/report/share actions.
 *
 * HARD SCOPE RULE: this page has NO cart, checkout, order, payment, or
 * delivery UI. Transactions happen directly between buyer and vendor
 * (WhatsApp); the disclaimer below says so explicitly.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar, Badge, Card } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Select, Textarea } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { EmptyState, LoadingBlock } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth.tsx'
import { getProduct, recordContactClick, reportProduct, saveProduct, unsaveProduct } from '../api.ts'
import type { Availability, ProductDetail, ProductVariant, RenderedAttribute } from '../types.ts'
import { AVAILABILITY_LABELS, formatPrice, localizedName } from '../types.ts'
import { CatalogueImage, ErrorBlock } from './components.tsx'

const COPY = {
  backToExplore: 'Back to explore',
  notFoundTitle: 'Product not found',
  notFoundDescription: 'This product may have been removed or is not publicly listed.',
  browseAll: 'Browse all products',
  contactVendor: 'Contact vendor on WhatsApp',
  contacting: 'Opening WhatsApp…',
  contactUnavailable: 'This vendor has not configured WhatsApp yet.',
  contactFailed: 'Could not start the chat. Please try again.',
  save: 'Save',
  saved: 'Saved',
  saveSignIn: 'Sign in to save products',
  share: 'Share',
  shareCopied: 'Link copied to clipboard.',
  report: 'Report product',
  reportTitle: 'Report this product',
  reportReasonLabel: 'Reason',
  reportReasonPlaceholder: 'e.g. misleading photos, prohibited item…',
  reportDetailsLabel: 'Details (optional)',
  reportSubmit: 'Submit report',
  reportDone: 'Thanks — our team will review this report.',
  cancel: 'Cancel',
  attributesTitle: 'Details',
  descriptionTitle: 'Description',
  storeSection: 'Sold by',
  visitStore: 'Visit store',
  variantsTitle: 'Options',
  price: 'Price',
  availability: 'Availability',
  disclaimer:
    'Transactions happen directly between you and the vendor on WhatsApp. Simbiz Maestro does not process payments, hold orders, or arrange delivery.',
  loading: 'Loading product…',
  updatedAt: 'Listing updated',
  viewStoreProducts: 'View all products',
} as const

const REPORT_REASONS = [
  'Misleading photos or description',
  'Prohibited or restricted item',
  'Spam or scam',
  'Wrong category',
  'Other',
] as const

function attributeDisplayValue(attr: RenderedAttribute): string {
  const raw = attr.value_label ?? attr.value
  if (raw === null || raw === undefined) return '—'
  if (typeof raw === 'object') return JSON.stringify(raw)
  const text = String(raw)
  return attr.unit ? `${text} ${attr.unit}` : text
}

function variantLabel(variant: ProductVariant): string {
  const values = variant.option_values
  if (values && typeof values === 'object') {
    const parts = Object.values(values).filter((v) => v !== null && v !== undefined).map(String)
    if (parts.length > 0) return parts.join(' · ')
  }
  return variant.sku ?? COPY.variantsTitle
}

export function ProductPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status } = useAuth()

  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [notFound, setNotFound] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const [activeMedia, setActiveMedia] = useState(0)
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null)
  const [contacting, setContacting] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('')
  const [reportDetails, setReportDetails] = useState('')
  const [reporting, setReporting] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    setNotFound(false)
    setProduct(null)
    setActiveMedia(0)
    setSelectedVariant(null)
    getProduct(slug)
      .then((data) => {
        if (cancelled) return
        setProduct(data)
        // Default-select the first available variant, if any.
        const first = data.variants.find((v) => v.availability === 'available') ?? data.variants[0] ?? null
        setSelectedVariant(first)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 404) setNotFound(true)
        else setError(err)
      })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [slug, reloadKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  const media = useMemo(() => {
    if (!product) return []
    const list = [...product.media]
    list.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    return list
  }, [product])

  const effectivePrice = selectedVariant?.price ?? product?.price ?? null
  const effectiveAvailability: Availability = selectedVariant?.availability ?? product?.availability ?? 'available'
  const currentMedia = media[activeMedia] ?? null

  const contactVendor = async () => {
    if (!product?.store || contacting) return
    setContacting(true)
    try {
      const result = await recordContactClick({
        target_type: 'product',
        target_id: product.id,
        client_event_id: crypto.randomUUID(),
      })
      window.open(result.contact_url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast(err instanceof ApiError && err.code === 'CONTACT_NOT_CONFIGURED' ? COPY.contactUnavailable : COPY.contactFailed, 'error')
    } finally {
      setContacting(false)
    }
  }

  const toggleSave = async () => {
    if (!product) return
    if (status === 'anonymous') {
      navigate(`/auth/sign-in?from=${encodeURIComponent(`/product/${product.slug}`)}`)
      return
    }
    if (saveState === 'saved') {
      try {
        await unsaveProduct(product.id)
        setSaveState('idle')
        toast('Removed from saved items.', 'info')
      } catch {
        toast(COPY.contactFailed, 'error')
      }
      return
    }
    setSaveState('saving')
    try {
      await saveProduct(product.id)
      setSaveState('saved')
      toast('Saved to your account.', 'success')
    } catch (err) {
      setSaveState('idle')
      toast(err instanceof ApiError ? err.message : COPY.contactFailed, 'error')
    }
  }

  const share = async () => {
    if (!product) return
    const url = `${window.location.origin}${product.share_url || `/product/${product.slug}`}`
    const nav = navigator as Navigator & { share?: (data: { title: string; url: string }) => Promise<void> }
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: product.name, url })
        return
      } catch {
        /* user cancelled or share failed — fall through to clipboard */
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast(COPY.shareCopied, 'success')
    } catch {
      toast(url, 'info')
    }
  }

  const submitReport = async () => {
    if (!product || reportReason.trim() === '') return
    if (status === 'anonymous') {
      setReportOpen(false)
      navigate(`/auth/sign-in?from=${encodeURIComponent(`/product/${product.slug}`)}`)
      return
    }
    setReporting(true)
    try {
      await reportProduct(product.id, reportReason.trim(), reportDetails.trim() || undefined)
      setReportOpen(false)
      toast(COPY.reportDone, 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.contactFailed, 'error')
    } finally {
      setReporting(false)
    }
  }

  if (loading) {
    return (
      <div className="page">
        <LoadingBlock label={COPY.loading} />
      </div>
    )
  }

  if (notFound || (!error && !product)) {
    return (
      <div className="page">
        <EmptyState
          icon="package"
          title={COPY.notFoundTitle}
          description={COPY.notFoundDescription}
          action={<Link to="/explore" className="btn btn--primary btn--md">{COPY.browseAll}</Link>}
        />
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="page">
        <ErrorBlock error={error} onRetry={retry} />
      </div>
    )
  }

  const categoryName = product.category ? localizedName(product.category.names) : null
  const storeLocation = product.store
    ? [product.store.location.city, product.store.location.area].filter(Boolean).join(', ') || null
    : null

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <nav className="small muted" aria-label="Breadcrumb">
        <Link to="/explore">{COPY.backToExplore}</Link>
        {product.category ? (
          <>
            {' / '}
            <Link to={`/category/${product.category.slug}`}>{categoryName}</Link>
          </>
        ) : null}
        {' / '}
        <span>{product.name}</span>
      </nav>

      <div className="detail-grid">
        {/* Gallery */}
        <div className="stack" style={{ gap: '0.75rem' }}>
          <div className="gallery-main">
            {currentMedia ? (
              <CatalogueImage src={currentMedia.url} alt={product.name} icon="package" />
            ) : product.image_url ? (
              <CatalogueImage src={product.image_url} alt={product.name} icon="package" />
            ) : (
              <div style={{ aspectRatio: '4 / 3', display: 'grid', placeItems: 'center' }}>
                <Icon name="package" size={56} strokeWidth={1.2} />
              </div>
            )}
          </div>
          {media.length > 1 ? (
            <div className="gallery-thumbs" role="tablist" aria-label="Product photos">
              {media.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={i === activeMedia}
                  className={`gallery-thumb${i === activeMedia ? ' gallery-thumb--active' : ''}`}
                  onClick={() => setActiveMedia(i)}
                >
                  <img src={m.url} alt="" loading="lazy" />
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Details */}
        <div className="stack" style={{ gap: '1rem' }}>
          <div>
            <div className="row row--wrap" style={{ gap: '0.5rem' }}>
              {categoryName ? <Badge variant="outline">{categoryName}</Badge> : null}
              <Badge variant={effectiveAvailability === 'available' ? 'primary' : 'neutral'}>
                {AVAILABILITY_LABELS[effectiveAvailability] ?? effectiveAvailability}
              </Badge>
              </div>
            <h1 style={{ marginTop: '0.5rem' }}>{product.name}</h1>
            <p style={{ fontSize: 'var(--text-2xl)', fontWeight: 800, marginTop: '0.5rem', color: 'var(--color-primary)' }}>
              {formatPrice(effectivePrice)}
            </p>
            {product.description_excerpt && !product.description ? (
              <p className="muted" style={{ marginTop: '0.5rem' }}>{product.description_excerpt}</p>
            ) : null}
          </div>

          {product.variants.length > 0 ? (
            <div>
              <h2 className="card__title" style={{ fontSize: 'var(--text-base)' }}>{COPY.variantsTitle}</h2>
              <div className="row row--wrap" style={{ gap: '0.5rem', marginTop: '0.5rem' }} role="radiogroup" aria-label={COPY.variantsTitle}>
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedVariant?.id === v.id}
                    className={`chip${selectedVariant?.id === v.id ? ' chip--active' : ''}`}
                    onClick={() => setSelectedVariant(v)}
                  >
                    {variantLabel(v)}
                    {v.price ? ` — ${formatPrice(v.price)}` : ''}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Primary CTA — WhatsApp contact only. No purchase actions. */}
          <div className="stack" style={{ gap: '0.5rem' }}>
            <Button size="lg" block loading={contacting} onClick={contactVendor} disabled={!product.store?.whatsapp_e164}>
              <Icon name="chat" size={18} />
              {contacting ? COPY.contacting : COPY.contactVendor}
            </Button>
            {!product.store?.whatsapp_e164 ? (
              <p className="small muted center">{COPY.contactUnavailable}</p>
            ) : null}
            <p className="small muted" style={{ lineHeight: 1.6 }}>{COPY.disclaimer}</p>
          </div>

          <div className="row row--wrap" style={{ gap: '0.5rem' }}>
            <Button variant="secondary" size="sm" onClick={toggleSave} loading={saveState === 'saving'}>
              <Icon name="bookmark" size={16} />
              {saveState === 'saved' ? COPY.saved : COPY.save}
            </Button>
            <Button variant="secondary" size="sm" onClick={share}>
              <Icon name="share" size={16} /> {COPY.share}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setReportOpen(true)}>
              {COPY.report}
            </Button>
          </div>

          {product.store ? (
            <Card>
              <div className="card__body row" style={{ gap: '0.875rem' }}>
                <Avatar name={product.store.name} src={product.store.logo_url ?? undefined} size={52} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 className="card__title" style={{ marginTop: 0 }}>{product.store.name}</h3>
                  {storeLocation ? <p className="card__subtitle row" style={{ gap: '0.25rem' }}><Icon name="map-pin" size={14} /> {storeLocation}</p> : null}
                  <Link to={`/store/${product.store.slug}`} className="small">
                    {COPY.visitStore}
                  </Link>
                </div>
              </div>
            </Card>
          ) : null}
        </div>
      </div>

      {product.description ? (
        <section aria-label={COPY.descriptionTitle}>
          <h2>{COPY.descriptionTitle}</h2>
          <p style={{ marginTop: '0.5rem', lineHeight: 1.7, whiteSpace: 'pre-line' }}>{product.description}</p>
        </section>
      ) : null}

      {product.attributes.length > 0 ? (
        <section aria-label={COPY.attributesTitle}>
          <h2>{COPY.attributesTitle}</h2>
          <Card>
            <table className="attr-table">
              <tbody>
                {product.attributes.map((attr) => (
                  <tr key={attr.key}>
                    <th scope="row">{localizedName(attr.label, attr.key)}</th>
                    <td>{attributeDisplayValue(attr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </section>
      ) : null}

      {product.freshness.updated_at ? (
        <p className="small faint">
          {COPY.updatedAt}: {new Date(product.freshness.updated_at).toLocaleDateString()}
        </p>
      ) : null}

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={COPY.reportTitle}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReportOpen(false)} disabled={reporting}>{COPY.cancel}</Button>
            <Button onClick={submitReport} loading={reporting} disabled={reportReason.trim() === ''}>
              {COPY.reportSubmit}
            </Button>
          </>
        }
      >
        <div className="stack" style={{ gap: '1rem' }}>
          <Select
            label={COPY.reportReasonLabel}
            required
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
          >
            <option value="">{COPY.reportReasonPlaceholder}</option>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
          <Textarea
            label={COPY.reportDetailsLabel}
            rows={3}
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  )
}
