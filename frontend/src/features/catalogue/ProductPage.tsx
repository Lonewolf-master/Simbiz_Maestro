/**
 * Product detail page (T11 + Maestro redesign): `/product/:slug`.
 * Mockup-faithful layout — hero image with back/save overlays, store row,
 * pricing, rating, accordions (description/details/options), WhatsApp
 * contact CTA, reviews & comments.
 *
 * HARD SCOPE RULE: this page has NO cart, checkout, order, payment, or
 * delivery UI. Transactions happen directly between buyer and vendor
 * (WhatsApp); the disclaimer below says so explicitly.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Select, Textarea } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { EmptyState, LoadingBlock } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { RatingStars } from '../../components/RatingStars.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { getProduct, getProductEngagement, listProducts, recordContactClick, reportProduct, saveProduct, unsaveProduct } from '../api.ts'
import type { Availability, EngagementSummary, ProductDetail, ProductListItem, ProductVariant, RenderedAttribute } from '../types.ts'
import { AVAILABILITY_LABELS, formatPrice, localizedName } from '../types.ts'
import { CommentsSection, LikeButton, ReviewsSection } from '../social/SocialSections.tsx'
import { ErrorBlock, TrustBadges } from './components.tsx'
import { StoreAvatar } from '../discovery/maestro.tsx'

const COPY = {
  backToExplore: 'Explore',
  notFoundTitle: 'Product not found',
  notFoundDescription: 'This product may have been removed or is not publicly listed.',
  browseAll: 'Browse all products',
  contactVendor: 'Contact vendor',
  contacting: 'Opening WhatsApp…',
  contactUnavailable: 'This vendor has not configured WhatsApp yet.',
  contactFailed: 'Could not start the chat. Please try again.',
  save: 'Save',
  saved: 'Saved',
  share: 'Share',
  shareCopied: 'Link copied to clipboard.',
  report: 'Report',
  reportTitle: 'Report this product',
  reportReasonLabel: 'Reason',
  reportReasonPlaceholder: 'e.g. misleading photos, prohibited item…',
  reportDetailsLabel: 'Details (optional)',
  reportSubmit: 'Submit report',
  reportDone: 'Thanks — our team will review this report.',
  cancel: 'Cancel',
  attributesTitle: 'Details',
  descriptionTitle: 'Description',
  descriptionEmpty: 'No description provided.',
  optionsTitle: 'Options',
  price: 'Price',
  availability: 'Availability',
  disclaimer:
    'Transactions happen directly between you and the vendor on WhatsApp. Simbiz Maestro does not process payments, hold orders, or arrange delivery.',
  loading: 'Loading product…',
  updatedAt: 'Listing updated',
  ratingLabel: 'Average rating',
  photos: 'photos',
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
  return variant.sku ?? COPY.optionsTitle
}

function Accordion({ title, hint, children, defaultOpen = false }: { title: string; hint?: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="detail-accordion">
      <button type="button" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span>
          {title}
          {hint ? <small style={{ display: 'block', color: '#8f89a0', fontSize: 10, fontWeight: 500 }}>{hint}</small> : null}
        </span>
        <Icon name="chevron-down" size={16} className={open ? 'turned' : ''} />
      </button>
      {open ? <div className="detail-accordion__body">{children}</div> : null}
    </div>
  )
}

export function ProductPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const { toast } = useToast()
  const { status } = useAuth()

  // Tagged-state pattern: the fetch result carries the slug+reloadKey it
  // belongs to, so stale data is derived-away instead of reset synchronously
  // inside the effect (react-hooks/set-state-in-effect).
  const [reloadKey, setReloadKey] = useState(0)
  const stateKey = `${slug}#${reloadKey}`
  const [productState, setProductState] = useState<{
    key: string
    data?: ProductDetail
    error?: unknown
    notFound?: boolean
  } | null>(null)

  const [activeMediaPick, setActiveMediaPick] = useState<{ productId: string; index: number } | null>(null)
  const [variantPick, setVariantPick] = useState<{ productId: string; variantId: string } | null>(null)
  const [contacting, setContacting] = useState(false)
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('')
  const [reportDetails, setReportDetails] = useState('')
  const [reporting, setReporting] = useState(false)
  const [engagementState, setEngagementState] = useState<{ id: string; data: EngagementSummary | null } | null>(null)
  const [engagementKey, setEngagementKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    getProduct(slug)
      .then((data) => { if (!cancelled) setProductState({ key: stateKey, data }) })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 404) setProductState({ key: stateKey, notFound: true })
        else setProductState({ key: stateKey, error: err })
      })
    return () => { cancelled = true }
  }, [slug, stateKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  const current = productState !== null && productState.key === stateKey ? productState : null
  const product = current?.data ?? null
  const loading = current === null
  const error = current !== null && 'error' in current ? current.error : null
  const notFound = current?.notFound === true

  useEffect(() => {
    const id = product?.id
    if (id === undefined) return
    let cancelled = false
    getProductEngagement(id)
      .then((data) => { if (!cancelled) setEngagementState({ id, data }) })
      .catch(() => { if (!cancelled) setEngagementState({ id, data: null }) })
    return () => { cancelled = true }
  }, [product?.id, engagementKey])

  const engagement = engagementState !== null && engagementState.id === product?.id ? engagementState.data : null
  const refreshEngagement = useCallback(() => setEngagementKey((k) => k + 1), [])

  // Related finds: same-category products, excluding the current one.
  const [relatedState, setRelatedState] = useState<{ id: string; items: ProductListItem[] } | null>(null)
  const categorySlug = product?.category?.slug
  useEffect(() => {
    const id = product?.id
    if (id === undefined || categorySlug === undefined) return
    let cancelled = false
    listProducts({ category: categorySlug, include_subcategories: true, limit: 5 })
      .then((page) => {
        if (!cancelled) setRelatedState({ id, items: page.items.filter((item) => item.id !== id).slice(0, 4) })
      })
      .catch(() => { if (!cancelled) setRelatedState({ id, items: [] }) })
    return () => { cancelled = true }
  }, [product?.id, categorySlug])
  const related = relatedState !== null && relatedState.id === product?.id ? relatedState.items : []

  const media = useMemo(() => {
    if (!product) return []
    const list = [...product.media]
    list.sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order)
    return list
  }, [product])

  // Variant/media picks are keyed to the product they were made on, so a
  // stale selection can never leak across products (previously these were
  // reset synchronously in the load effect).
  const defaultVariant = product === null
    ? null
    : product.variants.find((v) => v.availability === 'available') ?? product.variants[0] ?? null
  const selectedVariant: ProductVariant | null = product === null
    ? null
    : variantPick !== null && variantPick.productId === product.id
      ? product.variants.find((v) => v.id === variantPick.variantId) ?? defaultVariant
      : defaultVariant
  const activeMedia = activeMediaPick !== null && product !== null && activeMediaPick.productId === product.id
    ? activeMediaPick.index
    : 0

  const effectivePrice = selectedVariant?.price ?? product?.price ?? null
  const effectiveAvailability: Availability = selectedVariant?.availability ?? product?.availability ?? 'available'
  const currentMedia = media[activeMedia] ?? null
  const heroSrc = currentMedia?.url ?? product?.image_url ?? null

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
      <div className="page--bare">
        <LoadingBlock label={COPY.loading} />
      </div>
    )
  }

  if (notFound || (!error && !product)) {
    return (
      <div className="page--bare">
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
      <div className="page--bare">
        <ErrorBlock error={error} onRetry={retry} />
      </div>
    )
  }

  const categoryName = product.category ? localizedName(product.category.names) : null
  const storeLocation = product.store
    ? [product.store.location.city, product.store.location.area].filter(Boolean).join(', ') || null
    : null

  return (
    <div className="detail-page">
      {/* Hero image */}
      <div className="detail-image">
        {heroSrc ? (
          <img src={heroSrc} alt={product.name} />
        ) : (
          <div style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', color: '#4a4557' }}>
            <Icon name="package" size={64} strokeWidth={1.2} />
          </div>
        )}
        <button type="button" className="detail-back" onClick={() => navigate(-1)} aria-label={COPY.backToExplore}>
          <Icon name="arrow-left" size={20} />
        </button>
        <button
          type="button"
          className={`detail-save${saveState === 'saved' ? ' is-saved' : ''}`}
          onClick={toggleSave}
          disabled={saveState === 'saving'}
          aria-pressed={saveState === 'saved'}
        >
          <Icon name="bookmark" size={15} fill={saveState === 'saved' ? 'currentColor' : 'none'} />
          {saveState === 'saved' ? COPY.saved : COPY.save}
        </button>
        {media.length > 1 ? (
          <span className="image-count">
            <Icon name="image" size={15} /> {activeMedia + 1}/{media.length} {COPY.photos}
          </span>
        ) : null}
      </div>

      {media.length > 1 ? (
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', padding: '10px 18px 0', scrollbarWidth: 'none' }}>
          {media.map((m, i) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setActiveMediaPick({ productId: product.id, index: i })}
              aria-label={`Photo ${i + 1}`}
              style={{
                flex: '0 0 64px', width: 64, height: 64, borderRadius: 12, overflow: 'hidden',
                border: i === activeMedia ? '2px solid #a51aff' : '1px solid #2a2934',
                padding: 0, cursor: 'pointer', background: '#24212a',
              }}
            >
              <img src={m.url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </button>
          ))}
        </div>
      ) : null}

      <div className="detail-content">
        {product.store ? (
          <div className="detail-store">
            <StoreAvatar name={product.store.name} logoUrl={product.store.logo_url} big />
            <div>
              <strong>
                {product.store.name}
                {storeLocation ? <span style={{ display: 'block', color: '#8e8799', fontSize: 10, fontWeight: 500 }}>{storeLocation}</span> : null}
              </strong>
              <TrustBadges trust={product.store.trust} />
            </div>
            <Link to={`/store/${product.store.slug}`} className="visit-store">
              Visit store
            </Link>
          </div>
        ) : null}

        <h1>{product.name}</h1>

        <div className="detail-pricing">
          <strong>{formatPrice(effectivePrice)}</strong>
          <span style={{ borderRadius: 999, padding: '5px 8px', color: '#ead8ff', background: '#351050', fontSize: 10, fontWeight: 700 }}>
            {AVAILABILITY_LABELS[effectiveAvailability] ?? effectiveAvailability}
          </span>
          {categoryName ? <span style={{ color: '#8e8799', fontSize: 10 }}>{categoryName}</span> : null}
        </div>

        {engagement?.rating_visible && (engagement.review_count ?? 0) > 0 ? (
          <p className="rating-line">
            <RatingStars value={engagement.review_average ?? 0} size={14} label={COPY.ratingLabel} />
            <small>{`${(engagement.review_average ?? 0).toFixed(1)} · ${engagement.review_count} ${engagement.review_count === 1 ? 'review' : 'reviews'}`}</small>
          </p>
        ) : null}

        <div className="detail-accordions">
          <Accordion title="About this product" defaultOpen>
            <p style={{ margin: 0, color: '#b5afc4', fontSize: 11, lineHeight: 1.6, whiteSpace: 'pre-line' }}>
              {product.description ?? product.description_excerpt ?? COPY.descriptionEmpty}
            </p>
          </Accordion>
          {product.attributes.length > 0 ? (
            <Accordion title="Specifications">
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
            </Accordion>
          ) : null}
          {product.variants.length > 0 ? (
            <Accordion title={COPY.optionsTitle} hint="Tap to view">
              <div className="row row--wrap" style={{ gap: '0.5rem' }} role="radiogroup" aria-label={COPY.optionsTitle}>
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedVariant?.id === v.id}
                    className={`category-chip${selectedVariant?.id === v.id ? ' selected' : ''}`}
                    onClick={() => setVariantPick({ productId: product.id, variantId: v.id })}
                    style={{ fontSize: 11 }}
                  >
                    {variantLabel(v)}
                    {v.price ? ` — ${formatPrice(v.price)}` : ''}
                  </button>
                ))}
              </div>
            </Accordion>
          ) : null}
          <Accordion title="Shipping & Availability">
            <p style={{ margin: 0 }}>
              {storeLocation ? `Available around ${storeLocation}. ` : ''}
              Contact the vendor for delivery options and lead times.
            </p>
          </Accordion>
          {product.store ? (
            <Accordion title="Store information">
              <p style={{ margin: 0 }}>
                {product.store.name} is a local goods store on Simbiz Maestro.
                {categoryName ? ` Listed under ${categoryName}.` : ''}
              </p>
            </Accordion>
          ) : null}
        </div>

        <div className="detail-actions">
          <button type="button" className="contact-button" onClick={contactVendor} disabled={contacting || !product.store?.whatsapp_e164}>
            <Icon name="chat" size={18} />
            {contacting ? COPY.contacting : COPY.contactVendor}
          </button>
          {product.store?.slug ? (
            <>
              <Link to={`/store/${product.store.slug}`} className="outline-action" style={{ textDecoration: 'none' }}>
                <Icon name="store" size={17} /> Visit store
              </Link>
              <button type="button" className="detail-share-action" onClick={share}>
                <Icon name="share" size={16} /> {COPY.share}
              </button>
            </>
          ) : (
            <button type="button" className="outline-action" onClick={share}>
              <Icon name="share" size={15} /> {COPY.share}
            </button>
          )}
        </div>
        {!product.store?.whatsapp_e164 ? (
          <p className="small muted center" style={{ marginTop: '0.5rem' }}>{COPY.contactUnavailable}</p>
        ) : null}
        <p className="small muted" style={{ lineHeight: 1.6, marginTop: '0.75rem' }}>{COPY.disclaimer}</p>

        <div className="row row--wrap" style={{ gap: '0.5rem', marginTop: '0.75rem' }}>
          <LikeButton productId={product.id} likeCount={engagement?.like_count ?? null} onChanged={refreshEngagement} />
          <CommentsSection
            productId={product.id}
            commentCount={engagement?.comment_count ?? null}
            initialOpen={(location.state as { openComments?: boolean } | null)?.openComments === true}
          />
          <ReviewsSection target="product" targetId={product.id} />
        </div>

        {related.length > 0 ? (
          <div className="detail-related">
            <div className="section-heading">
              <h2>Related finds</h2>
              <Link to="/explore" className="text-link">See all <Icon name="arrow-right" size={15} /></Link>
            </div>
            <div className="related-list">
              {related.map((item) => (
                <Link key={item.id} to={item.share_url !== '' ? item.share_url : `/product/${item.slug}`} className="related-card" style={{ textDecoration: 'none' }}>
                  {item.image_url ? <img src={item.image_url} alt={item.name} loading="lazy" /> : <span />}
                  <strong>{item.name}</strong>
                  <span>{formatPrice(item.price)}</span>
                </Link>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      <div className="detail-content" style={{ paddingTop: 0 }}>
        {product.freshness.updated_at ? (
          <p className="small faint">
            {COPY.updatedAt}: {new Date(product.freshness.updated_at).toLocaleDateString()}
          </p>
        ) : null}
        <button type="button" className="detail-report-link" onClick={() => setReportOpen(true)}>
          {COPY.report}
        </button>
      </div>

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
