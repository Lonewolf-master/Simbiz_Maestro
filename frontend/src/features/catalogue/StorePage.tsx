/**
 * Store page (T11): `/store/:slug`.
 * Public storefront from `GET /stores/:slug` + `GET /stores/:slug/products`.
 * WhatsApp contact via POST /contact/click. Follow button is a disabled slot —
 * engagement wiring lands in T13; anonymous users get a sign-in prompt.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Select } from '../../components/FormControls.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Pagination } from '../../components/Navigation.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { getPublicStore, getStoreEngagement, listStoreProducts, listPosts as listStorePostsFeed, recordContactClick } from '../api.ts'
import type { Availability, EngagementSummary, Page, ProductListItem, PublicStore } from '../types.ts'
import { FollowButton, ReviewsSection } from '../social/SocialSections.tsx'
import { ErrorBlock, TrustBadges } from './components.tsx'
import { MaestroProductGrid, PostFeedCard, StoreAvatar } from '../discovery/maestro.tsx'
import type { Post } from '../types.ts'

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
  share: 'Share store',
  shareCopied: 'Link copied to clipboard.',
  signInToFollow: 'Sign in to follow stores',
  reviewsTitle: 'Reviews',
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

  // Tagged-state pattern: fetch results carry the query key they belong to,
  // so stale data is derived-away instead of reset synchronously inside the
  // effect (react-hooks/set-state-in-effect).
  const [reloadKey, setReloadKey] = useState(0)
  const storeKey = `${slug}#${reloadKey}`
  const [storeState, setStoreState] = useState<{
    key: string
    data?: PublicStore
    error?: unknown
    notFound?: boolean
  } | null>(null)

  const [sort, setSort] = useState('newest')
  const [availability, setAvailability] = useState('')
  const [page, setPage] = useState(1)
  const productsKey = `${slug}|${sort}|${availability}|${page}#${reloadKey}`
  const [productsState, setProductsState] = useState<{
    key: string
    data?: Page<ProductListItem>
    error?: unknown
  } | null>(null)
  const [contacting, setContacting] = useState(false)
  const [engagementState, setEngagementState] = useState<{ id: string; data: EngagementSummary | null } | null>(null)
  const [engagementKey, setEngagementKey] = useState(0)
  const [storePosts, setStorePosts] = useState<Post[] | null>(null)

  useEffect(() => {
    let cancelled = false
    getPublicStore(slug)
      .then((data) => { if (!cancelled) setStoreState({ key: storeKey, data }) })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 404) setStoreState({ key: storeKey, notFound: true })
        else setStoreState({ key: storeKey, error: err })
      })
    return () => { cancelled = true }
  }, [slug, storeKey])

  useEffect(() => {
    let cancelled = false
    listStoreProducts(slug, {
      sort: sort as 'newest' | 'price_asc' | 'price_desc',
      availability: (availability || undefined) as Availability | undefined,
      page,
      limit: 24,
    })
      .then((data) => { if (!cancelled) setProductsState({ key: productsKey, data }) })
      .catch((err: unknown) => { if (!cancelled) setProductsState({ key: productsKey, error: err }) })
    return () => { cancelled = true }
  }, [slug, sort, availability, page, productsKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  const storeCurrent = storeState !== null && storeState.key === storeKey ? storeState : null
  const store = storeCurrent?.data ?? null
  const storeError = storeCurrent !== null && 'error' in storeCurrent ? storeCurrent.error : null
  const notFound = storeCurrent?.notFound === true

  const productsCurrent = productsState !== null && productsState.key === productsKey ? productsState : null
  const products = productsCurrent?.data ?? null
  const productsLoading = productsCurrent === null
  const productsError = productsCurrent !== null && 'error' in productsCurrent ? productsCurrent.error : null

  useEffect(() => {
    const id = store?.id
    if (id === undefined) return
    let cancelled = false
    getStoreEngagement(id)
      .then((data) => { if (!cancelled) setEngagementState({ id, data }) })
      .catch(() => { if (!cancelled) setEngagementState({ id, data: null }) })
    return () => { cancelled = true }
  }, [store?.id, engagementKey])

  const engagement = engagementState !== null && engagementState.id === store?.id ? engagementState.data : null
  const refreshEngagement = useCallback(() => setEngagementKey((k) => k + 1), [])

  useEffect(() => {
    const id = store?.id
    if (id === undefined) return
    let cancelled = false
    listStorePostsFeed({ store_id: id, limit: 6 })
      .then((data) => { if (!cancelled) setStorePosts(data.items) })
      .catch(() => { if (!cancelled) setStorePosts([]) })
    return () => { cancelled = true }
  }, [store?.id])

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
      <div className="page--bare">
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
      <div className="page--bare">
        <ErrorBlock error={storeError} onRetry={retry} />
      </div>
    )
  }

  if (!store) {
    return (
      <div className="page--bare">
        <ProductGridSkeleton count={4} />
      </div>
    )
  }

  const locationText = [store.location.area, store.location.city, store.location.country]
    .filter(Boolean)
    .join(', ') || null

  return (
    <div>
      {/* Store header — mockup profile-cover style */}
      <div className="profile-cover" style={{ marginBottom: 16 }}>
        <div className="cover-glow" />
        {store.branding.banner_url ? (
          <img
            src={store.branding.banner_url}
            alt=""
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.35 }}
          />
        ) : null}
        <div className="profile-identity" style={{ position: 'relative' }}>
          <span style={{ position: 'relative' }}>
            <StoreAvatar name={store.name} logoUrl={store.branding.logo_url} big />
            <span className="verified-stamp" title="Store"><Icon name="check" size={10} /></span>
          </span>
          <div style={{ minWidth: 0 }}>
            <span className="member-label">{COPY.productsSubtitle(store.published_product_count)}</span>
            <h1 style={{ fontSize: 22 }}>{store.name}</h1>
            <p>{[store.vendor.business_name, locationText].filter(Boolean).join(' · ') || COPY.locationLabel}</p>
          </div>
        </div>
        <TrustBadges trust={store.trust} />
        <div className="profile-stats" style={{ marginTop: 14, marginBottom: 0 }}>
          <div><strong>{store.published_product_count}</strong><span>Products</span></div>
          <i />
          <div><strong>{engagement?.follower_count ?? '—'}</strong><span>Followers</span></div>
          <i />
          <div><strong>{engagement?.like_count ?? '—'}</strong><span>Likes</span></div>
        </div>
        <div className="detail-actions" style={{ marginTop: 14 }}>
          <button type="button" className="contact-button" onClick={contactStore} disabled={contacting || !store.contact.whatsapp_e164}>
            <Icon name="chat" size={17} />
            {contacting ? COPY.contacting : COPY.contactStore}
          </button>
          <button type="button" className="outline-action" onClick={share}>
            <Icon name="share" size={15} /> {COPY.share}
          </button>
          {status === 'anonymous' ? (
            <Link to={`/auth/sign-in?from=${encodeURIComponent(`/store/${slug}`)}`} className="outline-action" style={{ textDecoration: 'none' }}>
              {COPY.signInToFollow}
            </Link>
          ) : (
            <FollowButton
              storeId={store.id}
              followerCount={engagement?.follower_count ?? null}
              onChanged={refreshEngagement}
            />
          )}
        </div>
        {!store.contact.whatsapp_e164 ? (
          <p className="small muted" style={{ marginTop: '0.5rem' }}>{COPY.contactUnavailable}</p>
        ) : null}
      </div>

      {store.description ? (
        <section aria-label={COPY.descriptionTitle} style={{ marginBottom: 16 }}>
          <h2 style={{ fontSize: 17, marginBottom: 6 }}>{COPY.descriptionTitle}</h2>
          <p style={{ margin: 0, color: '#b5afc4', fontSize: 12, lineHeight: 1.6, whiteSpace: 'pre-line' }}>{store.description}</p>
        </section>
      ) : null}

      {/* Store posts (reels/status updates) */}
      {storePosts !== null && storePosts.length > 0 ? (
        <section aria-label="Updates" style={{ marginBottom: 18 }}>
          <div className="section-heading" style={{ marginBottom: 10 }}>
            <h2 style={{ fontSize: 17 }}>Updates</h2>
          </div>
          <div className="updates-list">
            {storePosts.map((post) => (
              <PostFeedCard key={post.id} post={post} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Products */}
      <section aria-label={COPY.productsTitle}>
        <div className="section-heading" style={{ marginBottom: 10 }}>
          <h2 style={{ fontSize: 17 }}>{COPY.productsTitle}</h2>
          <span className="text-link" style={{ cursor: 'default' }}>{products ? COPY.productsSubtitle(products.total) : ''}</span>
        </div>
        <div className="row row--wrap store-filters" style={{ gap: '0.5rem', marginBottom: 12 }}>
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

        {productsLoading ? (
          <div className="product-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="product-card" style={{ aspectRatio: '0.84' }} />
            ))}
          </div>
        ) : null}
        {!productsLoading && productsError ? <ErrorBlock error={productsError} onRetry={retry} /> : null}
        {!productsLoading && !productsError && products && products.items.length === 0 ? (
          <div className="empty-state">
            <Icon name="package" size={26} />
            <strong>{COPY.emptyTitle}</strong>
            <p>{COPY.emptyDescription}</p>
          </div>
        ) : null}
        {!productsLoading && !productsError && products && products.items.length > 0 ? (
          <MaestroProductGrid items={products.items} />
        ) : null}
        {products && products.total_pages > 1 ? (
          <div style={{ marginTop: '1.25rem' }}>
            <Pagination page={products.page} totalPages={products.total_pages} onChange={setPage} />
          </div>
        ) : null}
      </section>

      <div style={{ marginTop: 20 }}>
        <ReviewsSection target="store" targetId={store.id} />
      </div>
    </div>
  )
}
