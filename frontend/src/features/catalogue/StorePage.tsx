/**
 * Store page (T11): `/store/:slug`.
 * Public storefront from `GET /stores/:slug` + `GET /stores/:slug/products`.
 * WhatsApp contact via POST /contact/click. Follow button is a disabled slot —
 * engagement wiring lands in T13; anonymous users get a sign-in prompt.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Card } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Select } from '../../components/FormControls.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Pagination, SectionHeader } from '../../components/Navigation.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth.tsx'
import { getPublicStore, listStoreProducts, recordContactClick } from '../api.ts'
import type { Availability, Page, ProductListItem, PublicStore } from '../types.ts'
import { ErrorBlock, ProductGrid } from './components.tsx'

const COPY = {
  notFoundTitle: 'Store not found',
  notFoundDescription: 'This store may have closed or is not publicly listed.',
  browseAll: 'Browse all products',
  contactStore: 'Contact store on WhatsApp',
  contacting: 'Opening WhatsApp…',
  contactUnavailable: 'This store has not configured WhatsApp yet.',
  contactFailed: 'Could not start the chat. Please try again.',
  productsTitle: 'Products',
  productsSubtitle: (n: number) => `${n} ${n === 1 ? 'product' : 'products'} listed`,
  sortLabel: 'Sort by',
  sortNewest: 'Newest',
  sortPriceAsc: 'Price: low to high',
  sortPriceDesc: 'Price: high to low',
  availabilityLabel: 'Availability',
  anyAvailability: 'Any availability',
  emptyTitle: 'No products listed yet',
  emptyDescription: 'This store has not published any products yet.',
  followSoon: 'Follow — coming soon',
  signInToFollow: 'Sign in to follow stores',
  share: 'Share store',
  shareCopied: 'Link copied to clipboard.',
  locationLabel: 'Location',
  categoryLabel: 'Category',
  descriptionTitle: 'About',
} as const

const SORT_OPTIONS = [
  { value: 'newest', label: COPY.sortNewest },
  { value: 'price_asc', label: COPY.sortPriceAsc },
  { value: 'price_desc', label: COPY.sortPriceDesc },
] as const

const AVAILABILITY_OPTIONS = [
  { value: '', label: COPY.anyAvailability },
  { value: 'available', label: 'Available' },
  { value: 'out_of_stock', label: 'Out of stock' },
  { value: 'temporarily_unavailable', label: 'Temporarily unavailable' },
  { value: 'made_to_order', label: 'Made to order' },
] as const

export function StorePage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const { toast } = useToast()
  const { status } = useAuth()

  const [store, setStore] = useState<PublicStore | null>(null)
  const [storeError, setStoreError] = useState<unknown>(null)
  const [notFound, setNotFound] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const [products, setProducts] = useState<Page<ProductListItem> | null>(null)
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState<unknown>(null)
  const [sort, setSort] = useState('newest')
  const [availability, setAvailability] = useState('')
  const [page, setPage] = useState(1)
  const [contacting, setContacting] = useState(false)

  useEffect(() => {
    let cancelled = false
    setStore(null)
    setStoreError(null)
    setNotFound(false)
    getPublicStore(slug)
      .then((data) => { if (!cancelled) setStore(data) })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 404) setNotFound(true)
        else setStoreError(err)
      })
    return () => { cancelled = true }
  }, [slug, reloadKey])

  useEffect(() => {
    let cancelled = false
    setProductsLoading(true)
    setProductsError(null)
    listStoreProducts(slug, {
      sort: sort as 'newest' | 'price_asc' | 'price_desc',
      availability: (availability || undefined) as Availability | undefined,
      page,
      limit: 24,
    })
      .then((data) => { if (!cancelled) setProducts(data) })
      .catch((err: unknown) => { if (!cancelled) setProductsError(err) })
      .finally(() => { if (!cancelled) setProductsLoading(false) })
    return () => { cancelled = true }
  }, [slug, sort, availability, page, reloadKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  const contactStore = async () => {
    if (!store || contacting) return
    setContacting(true)
    try {
      const result = await recordContactClick({
        target_type: 'store',
        target_id: store.id,
        client_event_id: crypto.randomUUID(),
      })
      window.open(result.contact_url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast(err instanceof ApiError && err.code === 'CONTACT_NOT_CONFIGURED' ? COPY.contactUnavailable : COPY.contactFailed, 'error')
    } finally {
      setContacting(false)
    }
  }

  const share = async () => {
    const url = `${window.location.origin}/store/${slug}`
    const nav = navigator as Navigator & { share?: (data: { title: string; url: string }) => Promise<void> }
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: store?.name ?? 'Store', url })
        return
      } catch { /* fall through */ }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast(COPY.shareCopied, 'success')
    } catch {
      toast(url, 'info')
    }
  }

  if (notFound || (!storeError && !store)) {
    return (
      <div className="page">
        <EmptyState
          icon="store"
          title={COPY.notFoundTitle}
          description={COPY.notFoundDescription}
          action={<Link to="/explore" className="btn btn--primary btn--md">{COPY.browseAll}</Link>}
        />
      </div>
    )
  }

  if (storeError) {
    return (
      <div className="page">
        <ErrorBlock error={storeError} onRetry={retry} />
      </div>
    )
  }

  if (!store) {
    return (
      <div className="page">
        <ProductGridSkeleton count={4} />
      </div>
    )
  }

  const locationText = [store.location.area, store.location.city, store.location.country]
    .filter(Boolean)
    .join(', ') || null
  const categoryName = store.category?.names ? store.category.names.en ?? store.category.names.fr ?? null : null

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      {/* Store header */}
      <Card>
        <div style={{ position: 'relative' }}>
          {store.branding.banner_url ? (
            <div style={{ height: '10rem', overflow: 'hidden', borderRadius: 'var(--radius-lg) var(--radius-lg) 0 0' }}>
              <img src={store.branding.banner_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </div>
          ) : null}
          <div className="card__body row row--wrap row--between" style={{ gap: '1rem' }}>
            <div className="row" style={{ gap: '1rem', minWidth: 0, flex: 1 }}>
              <span
                className="avatar"
                style={{ width: 64, height: 64, fontSize: '1.5rem', flexShrink: 0 }}
                aria-hidden="true"
              >
                {store.branding.logo_url ? (
                  <img src={store.branding.logo_url} alt="" loading="lazy" />
                ) : (
                  store.name.slice(0, 2).toUpperCase()
                )}
              </span>
              <div style={{ minWidth: 0 }}>
                <h1 style={{ fontSize: 'var(--text-2xl)' }}>{store.name}</h1>
                <p className="muted small">
                  {[store.vendor.business_name, locationText].filter(Boolean).join(' · ') || COPY.locationLabel}
                </p>
                <div className="row row--wrap" style={{ gap: '0.375rem', marginTop: '0.375rem' }}>
                  <Badge variant="neutral">{COPY.productsSubtitle(store.published_product_count)}</Badge>
                  {categoryName ? <Badge variant="outline">{categoryName}</Badge> : null}
                </div>
              </div>
            </div>
            <div className="row row--wrap" style={{ gap: '0.5rem' }}>
              <Button size="lg" onClick={contactStore} loading={contacting} disabled={!store.contact.whatsapp_e164}>
                <Icon name="chat" size={18} />
                {contacting ? COPY.contacting : COPY.contactStore}
              </Button>
              <Button variant="secondary" onClick={share}>
                <Icon name="share" size={16} /> {COPY.share}
              </Button>
              {status === 'anonymous' ? (
                <Link to={`/auth/sign-in?from=${encodeURIComponent(`/store/${slug}`)}`} className="btn btn--ghost btn--md">
                  {COPY.signInToFollow}
                </Link>
              ) : (
                <Button variant="ghost" disabled title="Follow arrives with the engagement milestone.">
                  {COPY.followSoon}
                </Button>
              )}
            </div>
          </div>
          {!store.contact.whatsapp_e164 ? (
            <p className="small muted" style={{ padding: '0 1.25rem 1rem' }}>{COPY.contactUnavailable}</p>
          ) : null}
        </div>
      </Card>

      {store.description ? (
        <section aria-label={COPY.descriptionTitle}>
          <h2>{COPY.descriptionTitle}</h2>
          <p style={{ marginTop: '0.5rem', lineHeight: 1.7, whiteSpace: 'pre-line' }}>{store.description}</p>
        </section>
      ) : null}

      {/* Products */}
      <section aria-label={COPY.productsTitle} className="stack" style={{ gap: '1rem' }}>
        <SectionHeader title={COPY.productsTitle} subtitle={products ? COPY.productsSubtitle(products.total) : undefined} />
        <div className="row row--wrap" style={{ gap: '0.75rem' }}>
          <Select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1) }} aria-label={COPY.sortLabel} style={{ width: 'auto' }}>
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
          <Select value={availability} onChange={(e) => { setAvailability(e.target.value); setPage(1) }} aria-label={COPY.availabilityLabel} style={{ width: 'auto' }}>
            {AVAILABILITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </div>

        {productsLoading ? <ProductGridSkeleton count={8} /> : null}
        {!productsLoading && productsError ? <ErrorBlock error={productsError} onRetry={retry} /> : null}
        {!productsLoading && !productsError && products && products.items.length === 0 ? (
          <EmptyState icon="package" title={COPY.emptyTitle} description={COPY.emptyDescription} />
        ) : null}
        {!productsLoading && !productsError && products && products.items.length > 0 ? (
          <ProductGrid items={products.items} />
        ) : null}
        {products && products.total_pages > 1 ? (
          <Pagination page={products.page} totalPages={products.total_pages} onChange={setPage} />
        ) : null}
      </section>
    </div>
  )
}
