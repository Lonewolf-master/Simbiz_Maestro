/**
 * Public storefront: `/store/:slug`.
 *
 * Header (cover, logo with status ring → /status/:storeId, trust badges,
 * stats, Follow / WhatsApp / Share), then two tabs:
 *   - Products — grid with sort + availability filters, in numbered pages;
 *   - Posts    — the store's community posts (photos, videos, announcements),
 *                in numbered pages (FR-0188; `?page=` resets on tab change).
 * Reviews open in the shared review panel (side panel on desktop, bottom
 * sheet on phones), the same one product pages use. `?reviews=open` (and the
 * legacy `?tab=reviews`) opens it directly.
 * People follow and review stores, never other people (DEC-0029). There is no
 * cart or checkout: buyers contact the store on WhatsApp (SRS scope).
 */

import { useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Icon } from '../../components/icons.tsx'
import { Avatar, EmptyBlock, ErrorBlock as InlineError, ProductGridSkeleton } from '../../components/ui.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useIsOwnStore } from '../../app/ownership.ts'
import { qk } from '../../app/query.ts'
import { usePagedList } from '../../app/use-paged-list.ts'
import { PagedListFooter } from '../../components/PagedListFooter.tsx'
import { getPublicStore, getStoreEngagement, listPosts, listStoreProducts, listStoreStatuses, recordContactClick } from '../api.ts'
import { localizedName, type Availability, type Post, type ProductListItem, type PublicStore } from '../types.ts'
import { FollowButton, ReviewsSection } from '../social/SocialSections.tsx'
import { PostFeed, PostFeedSkeleton } from '../social/PostCard.tsx'
import { ProductGrid } from '../discovery/ProductCard.tsx'
import { TrustBadges } from './components.tsx'

const COPY = {
  notFoundTitle: 'Store not found',
  notFoundDescription: 'This store may have closed or is not publicly listed.',
  browseAll: 'Browse stores',
  loadFailed: 'This store could not be loaded. Check your connection and try again.',
  contactStore: 'Chat on WhatsApp',
  contacting: 'Opening…',
  contactUnavailable: 'This store has not set up WhatsApp contact yet.',
  contactFailed: 'Could not start the chat. Please try again.',
  share: 'Share',
  shareCopied: 'Store link copied.',
  viewStatus: 'View status',
} as const

type Tab = 'products' | 'posts'
const TABS: { id: Tab; label: string }[] = [
  { id: 'products', label: 'Products' },
  { id: 'posts', label: 'Posts' },
]

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
] as const
type StoreSort = (typeof SORT_OPTIONS)[number]['value']

const AVAILABILITY_OPTIONS: { value: '' | Availability; label: string }[] = [
  { value: '', label: 'Any availability' },
  { value: 'available', label: 'Available' },
  { value: 'made_to_order', label: 'Made to order' },
  { value: 'temporarily_unavailable', label: 'Temporarily unavailable' },
  { value: 'out_of_stock', label: 'Out of stock' },
]

function formatCount(n: number | null | undefined): string {
  if (n === null || n === undefined) return '—'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return String(n)
}

export function StorePage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const storeQuery = useQuery({
    queryKey: ['store', slug],
    queryFn: () => getPublicStore(slug),
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 2,
  })

  if (storeQuery.isPending) {
    return (
      <div className="store-page">
        <div className="store-hero store-hero--loading shimmer" aria-hidden="true" />
        <ProductGridSkeleton count={8} />
      </div>
    )
  }
  if (storeQuery.isError) {
    const notFound = storeQuery.error instanceof ApiError && storeQuery.error.status === 404
    return (
      <div className="store-page">
        {notFound ? (
          <EmptyBlock
            icon="store"
            title={COPY.notFoundTitle}
            body={COPY.notFoundDescription}
            action={<Link to="/explore?tab=stores" className="btn btn--secondary btn--sm">{COPY.browseAll}</Link>}
          />
        ) : (
          <InlineError message={COPY.loadFailed} onRetry={() => void storeQuery.refetch()} />
        )}
      </div>
    )
  }
  return <Storefront store={storeQuery.data} />
}

function Storefront({ store }: { store: PublicStore }) {
  const { toast } = useToast()
  const queryClient = useQueryClient()
  const [params, setParams] = useSearchParams()
  const tabParam = params.get('tab')
  const tab: Tab = tabParam === 'posts' ? 'posts' : 'products'
  const reviewsOpen = params.get('reviews') === 'open' || tabParam === 'reviews'
  const [contacting, setContacting] = useState(false)
  // Owners manage their store here; they never follow, contact or review it.
  const isOwner = useIsOwnStore({ id: store.id })

  const engagementKey = ['store-engagement', store.id] as const
  const engagement = useQuery({ queryKey: engagementKey, queryFn: () => getStoreEngagement(store.id) })
  const statuses = useQuery({ queryKey: qk.storeStatuses(store.id), queryFn: () => listStoreStatuses(store.id) })
  const statusItems = statuses.data?.items ?? []
  const ring = statusItems.length === 0 ? undefined : statusItems.some((item) => item.seen !== true) ? 'unseen' : 'seen'

  const location = [store.location.area, store.location.city].filter(Boolean).join(', ')
  const hasWhatsApp = Boolean(store.contact.whatsapp_e164)

  const selectTab = (next: Tab) => {
    const copy = new URLSearchParams(params)
    if (next === 'products') copy.delete('tab')
    else copy.set('tab', next)
    if (next !== tab) copy.delete('page')
    setParams(copy, { replace: true })
  }

  const setReviewsOpen = (next: boolean) => {
    const copy = new URLSearchParams(params)
    if (copy.get('tab') === 'reviews') copy.delete('tab')
    if (next) copy.set('reviews', 'open')
    else copy.delete('reviews')
    setParams(copy, { replace: true })
  }

  const contactStore = async () => {
    if (contacting) return
    setContacting(true)
    try {
      const result = await recordContactClick({ target_type: 'store', target_id: store.id, client_event_id: crypto.randomUUID() })
      window.open(result.contact_url, '_blank', 'noopener,noreferrer')
    } catch (err) {
      toast(err instanceof ApiError && err.code === 'CONTACT_NOT_CONFIGURED' ? COPY.contactUnavailable : COPY.contactFailed, 'error')
    } finally {
      setContacting(false)
    }
  }

  const share = async () => {
    const url = `${window.location.origin}/store/${store.slug}`
    const nav = navigator as Navigator & { share?: (data: { title: string; url: string }) => Promise<void> }
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ title: store.name, url })
        return
      } catch { /* cancelled — fall back to copying */ }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast(COPY.shareCopied, 'success')
    } catch {
      toast(url, 'info')
    }
  }

  const logo = <Avatar name={store.name} src={store.branding.logo_url} size={88} ring={ring} className="store-hero__logo" />

  return (
    <div className="store-page">
      <section className="store-hero" aria-labelledby="store-name">
        <div className="store-hero__cover">
          {store.branding.banner_url ? <img src={store.branding.banner_url} alt="" /> : null}
        </div>
        <div className="store-hero__body">
          <div className="store-hero__identity">
            {ring ? (
              <Link to={`/status/${store.id}`} className="store-hero__logo-link" aria-label={`${COPY.viewStatus}: ${store.name}`}>{logo}</Link>
            ) : logo}
            <div className="store-hero__titles">
              <h1 id="store-name">{store.name}</h1>
              <p className="store-hero__meta">
                {store.category ? <span>{localizedName(store.category.names, store.category.slug ?? '')}</span> : null}
                {location ? <span><Icon name="map-pin" size={14} /> {location}</span> : null}
                {!store.is_main ? <span>Branch of {store.vendor.business_name}</span> : null}
              </p>
              <TrustBadges trust={store.trust} />
            </div>
          </div>

          <dl className="store-hero__stats">
            <div><dt>Products</dt><dd className="nums">{formatCount(store.published_product_count)}</dd></div>
            <div><dt>Followers</dt><dd className="nums">{formatCount(engagement.data?.follower_count)}</dd></div>
            <div className="store-hero__stat-link">
              <dt>Rating</dt>
              <dd className="nums">
                <button type="button" onClick={() => setReviewsOpen(true)} aria-label="Open store reviews">
                  {engagement.data?.rating_visible && engagement.data.review_average !== null
                    ? <><Icon name="star" size={14} /> {engagement.data.review_average.toFixed(1)}</>
                    : '—'}
                </button>
              </dd>
            </div>
          </dl>

          <div className="store-hero__actions">
            {isOwner ? (
              <>
                <Link to={`/vendor/stores/${store.id}`} className="btn btn--primary btn--md"><Icon name="settings" size={16} /> Manage store</Link>
                <Link to="/vendor" className="btn btn--secondary btn--md"><Icon name="bar-chart" size={16} /> Insights</Link>
              </>
            ) : (
              <>
                <FollowButton
                  storeId={store.id}
                  followerCount={null}
                  onChanged={() => void queryClient.invalidateQueries({ queryKey: engagementKey })}
                />
                <button
                  type="button"
                  className="btn btn--secondary btn--md"
                  onClick={contactStore}
                  disabled={contacting || !hasWhatsApp}
                  title={hasWhatsApp ? undefined : COPY.contactUnavailable}
                >
                  <Icon name="chat" size={16} /> {contacting ? COPY.contacting : COPY.contactStore}
                </button>
              </>
            )}
            <button type="button" className="btn btn--ghost btn--md" onClick={share} aria-label={COPY.share}>
              <Icon name="share" size={16} /> <span className="store-hero__share-label">{COPY.share}</span>
            </button>
          </div>
          {isOwner ? <p className="owner-note"><Icon name="store" size={15} /> This is your store. Shoppers see Follow and Chat on WhatsApp here.</p> : null}
          {!hasWhatsApp && !isOwner ? <p className="form-note">{COPY.contactUnavailable}</p> : null}

          {store.description ? <p className="store-hero__about">{store.description}</p> : null}
        </div>
      </section>

      <div className="store-tabs">
        <div className="store-tabs__list" role="tablist" aria-label="Store sections">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              id={`store-tab-${item.id}`}
              aria-selected={tab === item.id}
              aria-controls={`store-panel-${item.id}`}
              onClick={() => selectTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {/* Reviews open the shared review panel rather than a tab panel. */}
        <button
          type="button"
          className="store-tabs__reviews"
          aria-haspopup="dialog"
          aria-expanded={reviewsOpen}
          onClick={() => setReviewsOpen(true)}
        >
          <Icon name="star" size={15} />
          Reviews
          {engagement.data ? <span className="store-tabs__count nums">{engagement.data.review_count}</span> : null}
        </button>
      </div>

      <div role="tabpanel" id={`store-panel-${tab}`} aria-labelledby={`store-tab-${tab}`} className="store-panel">
        {tab === 'products' ? <StoreProducts slug={store.slug} /> : null}
        {tab === 'posts' ? <StorePosts storeId={store.id} /> : null}
      </div>

      <ReviewsSection
        target="store"
        targetId={store.id}
        open={reviewsOpen}
        onOpenChange={setReviewsOpen}
        onChanged={() => void queryClient.invalidateQueries({ queryKey: engagementKey })}
        canWrite={!isOwner}
      />
    </div>
  )
}

function StoreProducts({ slug }: { slug: string }) {
  const [sort, setSortState] = useState<StoreSort>('newest')
  const [availability, setAvailabilityState] = useState<'' | Availability>('')
  const anchor = useRef<HTMLDivElement>(null)
  const feed = usePagedList<ProductListItem>({
    queryKey: ['store-products', slug, sort, availability],
    fetchPage: (page) => listStoreProducts(slug, { sort, availability: availability || undefined, page, limit: 24 }),
  })
  // A new sort or filter starts again at page 1.
  const setSort = (next: StoreSort) => { setSortState(next); feed.setPage(1) }
  const setAvailability = (next: '' | Availability) => { setAvailabilityState(next); feed.setPage(1) }

  return (
    <>
      <div className="store-filters">
        <label className="select-pill">
          <span className="sr-only">Sort by</span>
          <select value={sort} onChange={(event) => setSort(event.target.value as StoreSort)}>
            {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <Icon name="chevron-down" size={14} />
        </label>
        <label className="select-pill">
          <span className="sr-only">Availability</span>
          <select value={availability} onChange={(event) => setAvailability(event.target.value as '' | Availability)}>
            {AVAILABILITY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <Icon name="chevron-down" size={14} />
        </label>
      </div>
      {feed.isPending ? <ProductGridSkeleton count={8} /> : null}
      {feed.isError ? <InlineError message="Products could not be loaded." onRetry={() => void feed.refetch()} /> : null}
      {feed.isSuccess && feed.items.length === 0 ? (
        <EmptyBlock
          title={availability ? 'No products match this filter' : 'No products listed yet'}
          body={availability ? 'Try a different availability.' : 'This store has not published any products yet.'}
        />
      ) : null}
      {feed.items.length > 0 ? (
        <>
          <div ref={anchor} className="paged-list" aria-busy={feed.isPlaceholderData || undefined}>
            <ProductGrid items={feed.items} />
          </div>
          <PagedListFooter
            page={feed.page}
            totalPages={feed.totalPages}
            total={feed.total}
            pageSize={feed.pageSize}
            shown={feed.items.length}
            noun="products"
            onChange={feed.setPage}
            anchor={anchor}
            busy={feed.isPlaceholderData}
          />
        </>
      ) : null}
    </>
  )
}

function StorePosts({ storeId }: { storeId: string }) {
  const anchor = useRef<HTMLDivElement>(null)
  const feed = usePagedList<Post>({
    queryKey: ['store-posts', storeId],
    fetchPage: (page) => listPosts({ store_id: storeId, placement: 'community', page, limit: 10 }),
  })
  if (feed.isPending) return <PostFeedSkeleton />
  if (feed.isError) return <InlineError message="Posts could not be loaded." onRetry={() => void feed.refetch()} />
  if (feed.items.length === 0) {
    return <EmptyBlock icon="megaphone" title="No posts yet" body="Photos, videos and announcements from this store appear here." />
  }
  return (
    <div className="store-posts">
      <div ref={anchor} className="paged-list" aria-busy={feed.isPlaceholderData || undefined}>
        <PostFeed items={feed.items} />
      </div>
      <PagedListFooter
        page={feed.page}
        totalPages={feed.totalPages}
        total={feed.total}
        pageSize={feed.pageSize}
        shown={feed.items.length}
        noun="posts"
        onChange={feed.setPage}
        anchor={anchor}
        busy={feed.isPlaceholderData}
      />
    </div>
  )
}
