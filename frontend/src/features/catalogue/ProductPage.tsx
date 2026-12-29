/**
 * Product detail page: `/product/:slug`.
 * Phones: gallery, then details. Tablet/desktop: gallery and thumbnails on
 * the left, a sticky buy-box on the right (price, availability, options,
 * contact the store, save/share), then description, specifications,
 * availability & pickup, reviews, comments and related products.
 *
 * HARD SCOPE RULE: this page has NO cart, checkout, order, payment, or
 * delivery UI. Transactions happen directly between buyer and vendor
 * (WhatsApp); the disclaimer below says so explicitly.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Select, Textarea } from '../../components/FormControls.tsx'
import { MediaLightbox } from '../../components/MediaLightbox.tsx'
import { Modal } from '../../components/Modal.tsx'
import { EmptyState } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { RatingStars } from '../../components/RatingStars.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useIsOwnStore } from '../../app/ownership.ts'
import { getProduct, getProductEngagement, listProducts, recordContactClick, reportProduct } from '../api.ts'
import type { Availability, EngagementSummary, ProductDetail, ProductListItem, ProductVariant, RenderedAttribute } from '../types.ts'
import { AVAILABILITY_LABELS, formatPrice, localizedName } from '../types.ts'
import { CommentsSection, LikeButton, ReviewsSection } from '../social/SocialSections.tsx'
import { ErrorBlock, TrustBadges } from './components.tsx'
import { Avatar } from '../../components/ui.tsx'
import { ProductGrid } from '../discovery/ProductCard.tsx'
import { recordRecentlyViewed } from '../discovery/recent.ts'
import { useEngagementState, useEngagementToggle } from '../social/engagement.ts'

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
    'You arrange purchase, payment and pickup directly with the store. SiMBBiZ does not process payments, hold orders or arrange delivery.',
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
    <div className={`pd-acc${open ? ' open' : ''}`}>
      <button type="button" className="pd-acc__head" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
        <span>
          {title}
          {hint ? <small>{hint}</small> : null}
        </span>
        <Icon name="chevron-down" size={18} />
      </button>
      {open ? <div className="pd-acc__body">{children}</div> : null}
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
  const [fullView, setFullView] = useState(false)
  const [brokenHero, setBrokenHero] = useState<string | null>(null)
  const [variantPick, setVariantPick] = useState<{ productId: string; variantId: string } | null>(null)
  const [contacting, setContacting] = useState(false)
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
  // The owner manages the product instead of contacting, saving, reviewing or reporting it.
  const isOwner = useIsOwnStore(product?.store ?? null)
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
  const viewer = useEngagementState({ products: product ? [product.id] : [] })
  const toggle = useEngagementToggle()
  const saved = product !== null && viewer.savedProduct(product.id)

  // On-device "recently viewed" for Home.
  useEffect(() => {
    if (product !== null) recordRecentlyViewed(product)
  }, [product])
  const refreshEngagement = useCallback(() => setEngagementKey((k) => k + 1), [])

  // Related finds: same-category products, excluding the current one.
  const [relatedState, setRelatedState] = useState<{ id: string; items: ProductListItem[] } | null>(null)
  const categorySlug = product?.category?.slug
  useEffect(() => {
    const id = product?.id
    if (id === undefined || categorySlug === undefined) return
    let cancelled = false
    listProducts({ category: categorySlug, include_subcategories: true, limit: 9 })
      .then((page) => {
        if (!cancelled) setRelatedState({ id, items: page.items.filter((item) => item.id !== id).slice(0, 8) })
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
  // Full view: every product photo, or the single cover image when the
  // product has no media rows. Photos that failed to load are left out.
  const lightboxItems = useMemo(
    () => (media.length > 0
      ? media.map((m) => ({ kind: 'image' as const, url: m.url, alt: product?.name }))
      : heroSrc !== null ? [{ kind: 'image' as const, url: heroSrc, alt: product?.name }] : []),
    [media, heroSrc, product?.name],
  )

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

  const toggleSave = () => {
    if (!product) return
    if (status !== 'authenticated') {
      navigate('/auth/sign-in', { state: { from: `/product/${product.slug}` } })
      return
    }
    toggle.mutate({ kind: 'save-product', id: product.id, on: !saved }, {
      onSuccess: () => toast(saved ? 'Removed from saved items.' : 'Saved to your list.', 'success'),
      onError: () => toast('Could not update saved items.', 'error'),
    })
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
      <div className="pd pd--loading" aria-busy="true">
        <div className="pd-gallery"><div className="pd-hero shimmer" /></div>
        <div className="pd-info">
          <div className="shimmer" style={{ height: 14, width: '40%' }} />
          <div className="shimmer" style={{ height: 28, width: '85%', marginTop: 12 }} />
          <div className="shimmer" style={{ height: 24, width: '30%', marginTop: 16 }} />
          <span className="sr-only">{COPY.loading}</span>
        </div>
      </div>
    )
  }

  if (notFound || (!error && !product)) {
    return (
      <div className="section">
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
      <div className="section">
        <ErrorBlock error={error} onRetry={retry} />
      </div>
    )
  }

  const categoryName = product.category ? localizedName(product.category.names) : null
  const storeLocation = product.store
    ? [product.store.location.area, product.store.location.city].filter(Boolean).join(', ') || null
    : null
  const canContact = Boolean(product.store?.whatsapp_e164)

  return (
    <article className="pd">
      <nav className="pd-crumbs" aria-label="Breadcrumb">
        <button type="button" className="top-icon" onClick={() => navigate(-1)} aria-label="Back"><Icon name="arrow-left" size={20} /></button>
        <Link to="/explore">Explore</Link>
        {product.category ? (<><Icon name="chevron-right" size={14} /><Link to={`/category/${product.category.slug}`}>{categoryName}</Link></>) : null}
      </nav>

      <div className="pd-layout">
        <div className="pd-gallery">
          <div className="pd-hero">
            {heroSrc && heroSrc !== brokenHero ? (
              <button type="button" className="pd-hero__view" onClick={() => setFullView(true)} aria-label="View full photo">
                <img src={heroSrc} alt={product.name} onError={() => setBrokenHero(heroSrc)} />
                <span className="pd-hero__expand" aria-hidden="true"><Icon name="expand" size={16} /></span>
              </button>
            ) : (
              <span className="pcard__placeholder"><Icon name="image" size={48} /></span>
            )}
            {media.length > 1 ? (
              <>
                <button type="button" className="post-media__nav post-media__nav--prev" aria-label="Previous photo" disabled={activeMedia === 0} onClick={() => setActiveMediaPick({ productId: product.id, index: Math.max(0, activeMedia - 1) })}>
                  <Icon name="chevron-left" size={18} />
                </button>
                <button type="button" className="post-media__nav post-media__nav--next" aria-label="Next photo" disabled={activeMedia >= media.length - 1} onClick={() => setActiveMediaPick({ productId: product.id, index: Math.min(media.length - 1, activeMedia + 1) })}>
                  <Icon name="chevron-right" size={18} />
                </button>
                <span className="pd-hero__count nums">{activeMedia + 1} / {media.length}</span>
              </>
            ) : null}
          </div>
          {media.length > 1 ? (
            <div className="pd-thumbs" role="tablist" aria-label="Photos">
              {media.map((m, i) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={i === activeMedia}
                  className={`pd-thumb${i === activeMedia ? ' active' : ''}`}
                  onClick={() => setActiveMediaPick({ productId: product.id, index: i })}
                  aria-label={`Photo ${i + 1}`}
                >
                  <img src={m.url} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.visibility = 'hidden' }} />
                </button>
              ))}
            </div>
          ) : null}
          <MediaLightbox
            open={fullView}
            items={lightboxItems}
            index={media.length > 0 ? activeMedia : 0}
            onIndexChange={(index) => setActiveMediaPick({ productId: product.id, index })}
            onClose={() => setFullView(false)}
            label={product.name}
          />
        </div>

        <div className="pd-info">
          {categoryName ? <p className="eyebrow">{categoryName}</p> : null}
          <h1 className="pd-title">{product.name}</h1>

          {engagement?.rating_visible && (engagement.review_count ?? 0) > 0 ? (
            <p className="pd-rating">
              <RatingStars value={engagement.review_average ?? 0} size={15} label={COPY.ratingLabel} />
              <span className="nums">{(engagement.review_average ?? 0).toFixed(1)}</span>
              <span className="text-muted">· {engagement.review_count} {engagement.review_count === 1 ? 'review' : 'reviews'}</span>
            </p>
          ) : null}

          <div className="pd-price">
            <strong className="nums">{formatPrice(effectivePrice)}</strong>
            <span className="pcard__avail" data-state={effectiveAvailability}>{AVAILABILITY_LABELS[effectiveAvailability] ?? effectiveAvailability}</span>
          </div>

          {product.variants.length > 0 ? (
            <div className="pd-options">
              <span className="field__label">{COPY.optionsTitle}</span>
              <div className="pill-row pill-row--wrap" role="radiogroup" aria-label={COPY.optionsTitle}>
                {product.variants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={selectedVariant?.id === v.id}
                    aria-pressed={selectedVariant?.id === v.id}
                    className="pill"
                    onClick={() => setVariantPick({ productId: product.id, variantId: v.id })}
                  >
                    {variantLabel(v)}{v.price ? ` · ${formatPrice(v.price)}` : ''}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {isOwner ? (
            <div className="pd-actions">
              <p className="owner-note"><Icon name="store" size={15} /> This is your product. Shoppers see the contact, save and review buttons here.</p>
              <div className="pd-actions__row">
                <Link to={`/vendor/products/${product.id}`} className="btn btn--primary btn--md"><Icon name="edit" size={16} /> Edit product</Link>
                <button type="button" className="btn btn--secondary btn--md" onClick={share}>
                  <Icon name="share" size={16} /> {COPY.share}
                </button>
              </div>
            </div>
          ) : (
            <div className="pd-actions">
              <button type="button" className="btn btn--primary btn--lg pd-contact" onClick={contactVendor} disabled={contacting || !canContact}>
                <Icon name="message" size={18} /> {contacting ? COPY.contacting : 'Contact store on WhatsApp'}
              </button>
              <div className="pd-actions__row">
                <button type="button" className="btn btn--secondary btn--md" onClick={toggleSave} aria-pressed={saved} disabled={toggle.isPending}>
                  <Icon name="bookmark" size={16} filled={saved} /> {saved ? COPY.saved : COPY.save}
                </button>
                <button type="button" className="btn btn--secondary btn--md" onClick={share}>
                  <Icon name="share" size={16} /> {COPY.share}
                </button>
              </div>
              {!canContact ? <p className="form-note"><Icon name="info" size={14} /> {COPY.contactUnavailable}</p> : null}
            </div>
          )}

          <div className="pd-social">
            <LikeButton productId={product.id} likeCount={engagement?.like_count ?? null} onChanged={refreshEngagement} />
            <CommentsSection
              productId={product.id}
              commentCount={engagement?.comment_count ?? null}
              onChanged={refreshEngagement}
              initialOpen={(location.state as { openComments?: boolean } | null)?.openComments === true}
            />
            <ReviewsSection target="product" targetId={product.id} canWrite={!isOwner} />
          </div>

          {product.store ? (
            <Link to={`/store/${product.store.slug}`} className="pd-store">
              <Avatar name={product.store.name} src={product.store.logo_url} size={48} />
              <span className="pd-store__text">
                <strong>{product.store.name}</strong>
                <small>{storeLocation ?? 'Local store'}</small>
                <TrustBadges trust={product.store.trust} />
              </span>
              <span className="btn btn--secondary btn--sm">Visit store</span>
            </Link>
          ) : null}

          <div className="pd-accs">
            <Accordion title="About this product" defaultOpen>
              <p className="pd-text">{product.description ?? product.description_excerpt ?? COPY.descriptionEmpty}</p>
            </Accordion>
            {product.attributes.length > 0 ? (
              <Accordion title="Specifications">
                <dl className="pd-specs">
                  {product.attributes.map((attr) => (
                    <div key={attr.key}>
                      <dt>{localizedName(attr.label, attr.key)}</dt>
                      <dd>{attributeDisplayValue(attr)}</dd>
                    </div>
                  ))}
                </dl>
              </Accordion>
            ) : null}
            <Accordion title="Availability & pickup">
              <p className="pd-text">
                {AVAILABILITY_LABELS[effectiveAvailability] ?? effectiveAvailability}.
                {storeLocation ? ` The store is based in ${storeLocation}.` : ''} Message the store to confirm stock and agree on pickup or delivery between you.
              </p>
            </Accordion>
          </div>

          <p className="pd-disclaimer"><Icon name="shield" size={14} /> {COPY.disclaimer}</p>
          <div className="pd-meta">
            {product.freshness.updated_at ? <span>{COPY.updatedAt} {new Date(product.freshness.updated_at).toLocaleDateString()}</span> : <span />}
            {isOwner ? null : <button type="button" className="text-btn" onClick={() => setReportOpen(true)}><Icon name="flag" size={13} /> {COPY.report}</button>}
          </div>
        </div>
      </div>

      {related.length > 0 ? (
        <section className="section" aria-labelledby="related-title">
          <div className="section-head">
            <h2 id="related-title">More like this</h2>
            {product.category ? <Link to={`/category/${product.category.slug}`} className="section-link">See all <Icon name="chevron-right" size={16} /></Link> : null}
          </div>
          <ProductGrid items={related} layout="rail" />
        </section>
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
          <Select label={COPY.reportReasonLabel} required value={reportReason} onChange={(e) => setReportReason(e.target.value)}>
            <option value="">{COPY.reportReasonPlaceholder}</option>
            {REPORT_REASONS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
          <Textarea label={COPY.reportDetailsLabel} rows={3} value={reportDetails} onChange={(e) => setReportDetails(e.target.value)} />
        </div>
      </Modal>
    </article>
  )
}
