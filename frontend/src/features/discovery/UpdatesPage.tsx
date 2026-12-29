/**
 * Updates (`/updates`) — what the stores you follow have been up to.
 *
 * 1. Status rail: a "My status" / "Add status" bubble first (vendors publish
 *    through their active store; shoppers are invited to open a store — D1),
 *    then followed stores with a live status, unseen first.
 * 2. Community: "New products" (grouped by day) and "Posts", each scoped to
 *    Following or Everyone, split into numbered pages (FR-0188) so readers
 *    jump between pages instead of scrolling one endless list.
 *
 * Notifications moved to their own page (`/notifications`). There are no
 * chats: SiMBBiZ is business-only and contact happens through the store's own
 * channels (BR-013, D1).
 */

import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Icon } from '../../components/icons.tsx'
import { Avatar, EmptyBlock, ErrorBlock, ProductGridSkeleton } from '../../components/ui.tsx'
import { useAuth } from '../../app/auth-context.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { qk } from '../../app/query.ts'
import { usePagedList } from '../../app/use-paged-list.ts'
import { PagedListFooter } from '../../components/PagedListFooter.tsx'
import {
  listFollowingPosts,
  listFollowingProducts,
  listFollowingStatuses,
  listPosts,
  listProducts,
  listStoreStatuses,
} from '../api.ts'
import type { Post, ProductListItem } from '../types.ts'
import { PostFeed, PostFeedSkeleton } from '../social/PostCard.tsx'
import { ProductGrid } from './ProductCard.tsx'

type Tab = 'products' | 'posts'
type Scope = 'following' | 'everyone'

function dayLabel(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  const startOf = (value: Date) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime()
  const diff = Math.round((startOf(today) - startOf(date)) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Yesterday'
  if (diff < 7) return date.toLocaleDateString(undefined, { weekday: 'long' })
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: today.getFullYear() === date.getFullYear() ? undefined : 'numeric' })
}

function groupByDay(items: ProductListItem[]): { label: string; items: ProductListItem[] }[] {
  const groups: { label: string; items: ProductListItem[] }[] = []
  for (const item of items) {
    const label = dayLabel(item.published_at ?? item.created_at ?? new Date().toISOString())
    const last = groups[groups.length - 1]
    if (last !== undefined && last.label === label) last.items.push(item)
    else groups.push({ label, items: [item] })
  }
  return groups
}

function StatusRail() {
  const navigate = useNavigate()
  const { status } = useAuth()
  const vendor = useVendor()
  const signedIn = status === 'authenticated'
  const store = vendor.activeStore

  const following = useQuery({
    queryKey: qk.followingStatuses,
    queryFn: listFollowingStatuses,
    enabled: signedIn,
    refetchInterval: 120_000,
  })
  const mine = useQuery({
    queryKey: qk.storeStatuses(store?.id ?? 'none'),
    queryFn: () => listStoreStatuses(store?.id ?? ''),
    enabled: store !== null,
  })
  const myCount = mine.data?.items.length ?? 0
  const groups = (following.data?.groups ?? []).filter((group) => group.store.id !== store?.id)

  const openMine = () => {
    if (store === null) {
      window.dispatchEvent(new Event('simbiz:create'))
      return
    }
    navigate(myCount > 0 ? `/status/${store.id}` : '/create/status')
  }

  return (
    <section className="section" aria-labelledby="status-title">
      <div className="section-head">
        <div>
          <h2 id="status-title">Status</h2>
          <p>Disappears after 24 hours</p>
        </div>
        {store !== null ? (
          <Link to="/create/status" className="btn btn--secondary btn--sm"><Icon name="plus" size={16} /> New status</Link>
        ) : null}
      </div>
      <div className="story-rail" role="list">
        <div role="listitem">
          <button type="button" className="story" onClick={openMine}>
            <span style={{ position: 'relative' }}>
              {store !== null ? (
                <Avatar name={store.name} src={store.logo_url} size={64} ring={myCount > 0 ? 'seen' : undefined} />
              ) : (
                <span className="story__placeholder"><Icon name="circle-dashed" size={30} /></span>
              )}
              {myCount === 0 ? <span className="story__add"><Icon name="plus" size={14} /></span> : null}
            </span>
            <span className="story__label">{store !== null ? (myCount > 0 ? 'My status' : 'Add status') : 'Add status'}</span>
          </button>
        </div>
        {following.isPending && signedIn ? (
          Array.from({ length: 4 }, (_, index) => (
            <div key={index} role="listitem" className="story" aria-hidden="true">
              <span className="shimmer" style={{ width: 68, height: 68, borderRadius: '50%' }} />
              <span className="shimmer" style={{ width: 48, height: 10 }} />
            </div>
          ))
        ) : (
          groups.map((group) => (
            <div key={group.store.id} role="listitem">
              <Link to={`/status/${group.store.id}?from=following`} className="story" aria-label={`${group.store.name ?? 'Store'} status${group.has_unseen ? ', new' : ''}`}>
                <Avatar name={group.store.name} src={group.store.logo_url} size={64} ring={group.has_unseen ? 'unseen' : 'seen'} />
                <span className="story__label">{group.store.name}</span>
              </Link>
            </div>
          ))
        )}
      </div>
      {!signedIn ? (
        <p className="text-muted text-sm">
          <Link to="/auth/sign-in" state={{ from: '/updates' }}>Sign in</Link> and follow stores to see their statuses here.
        </p>
      ) : following.isSuccess && groups.length === 0 ? (
        <p className="text-muted text-sm">No new statuses from stores you follow. <Link to="/explore?tab=stores">Find stores to follow</Link></p>
      ) : null}
    </section>
  )
}

const PRODUCTS_PER_PAGE = 12
const POSTS_PER_PAGE = 10

function CommunityProducts({ scope }: { scope: Scope }) {
  const anchor = useRef<HTMLDivElement>(null)
  const feed = usePagedList<ProductListItem>({
    queryKey: scope === 'following' ? [...qk.followingProducts, 'updates'] : [...qk.products({ sort: 'newest' }), 'updates'],
    fetchPage: (page) => (scope === 'following' ? listFollowingProducts(page, PRODUCTS_PER_PAGE) : listProducts({ sort: 'newest', page, limit: PRODUCTS_PER_PAGE })),
  })
  const groups = useMemo(() => groupByDay(feed.items), [feed.items])

  if (feed.isPending) return <ProductGridSkeleton count={8} />
  if (feed.isError) return <ErrorBlock message="New products could not be loaded." onRetry={() => void feed.refetch()} />
  if (feed.items.length === 0) {
    return scope === 'following' ? (
      <EmptyBlock icon="store" title="Nothing new from your stores" body="Follow more stores to see their new products here every day." action={<Link to="/explore?tab=stores" className="btn btn--secondary btn--sm">Discover stores</Link>} />
    ) : (
      <EmptyBlock title="No products yet" />
    )
  }
  return (
    <>
      <div ref={anchor} className="paged-list" aria-busy={feed.isPlaceholderData || undefined}>
        {groups.map((group) => (
          <div key={group.label} className="day-group">
            <h3 className="day-group__label">{group.label}</h3>
            <ProductGrid items={group.items} />
          </div>
        ))}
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
  )
}

function CommunityPosts({ scope }: { scope: Scope }) {
  const anchor = useRef<HTMLDivElement>(null)
  const feed = usePagedList<Post>({
    queryKey: scope === 'following' ? [...qk.followingPosts] : [...qk.communityPosts],
    fetchPage: (page) => (scope === 'following' ? listFollowingPosts(page, POSTS_PER_PAGE) : listPosts({ placement: 'community', page, limit: POSTS_PER_PAGE })),
  })
  if (feed.isPending) return <PostFeedSkeleton />
  if (feed.isError) return <ErrorBlock message="Posts could not be loaded." onRetry={() => void feed.refetch()} />
  if (feed.items.length === 0) {
    return scope === 'following' ? (
      <EmptyBlock icon="megaphone" title="No posts from your stores yet" body="Stores you follow share photos, videos and announcements here." action={<Link to="/explore?tab=stores" className="btn btn--secondary btn--sm">Discover stores</Link>} />
    ) : (
      <EmptyBlock icon="megaphone" title="No posts yet" body="Store announcements, photos and videos appear here." />
    )
  }
  return (
    <>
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
    </>
  )
}

export function UpdatesPage() {
  const { status } = useAuth()
  const signedIn = status === 'authenticated'
  const [tab, setTabState] = useState<Tab>('products')
  const [scopeChoice, setScopeState] = useState<Scope>('following')
  const scope: Scope = signedIn ? scopeChoice : 'everyone'
  const [, setParams] = useSearchParams()

  // A new tab or scope starts again at page 1.
  const resetPage = () => setParams((current) => {
    const updated = new URLSearchParams(current)
    updated.delete('page')
    return updated
  }, { replace: true })
  const setTab = (next: Tab) => { if (next !== tab) { setTabState(next); resetPage() } }
  const setScope = (next: Scope) => { if (next !== scopeChoice) { setScopeState(next); resetPage() } }

  return (
    <div className="updates">
      <header className="page-head">
        <div>
          <h1>Updates</h1>
          <p>Statuses, new products and posts from local stores.</p>
        </div>
      </header>

      <StatusRail />

      <section className="section" aria-labelledby="community-title">
        <div className="section-head section-head--wrap">
          <div>
            <h2 id="community-title">Community</h2>
            <p>{scope === 'following' ? 'From stores you follow' : 'From every store on SiMBBiZ'}</p>
          </div>
          {signedIn ? (
            <div className="pill-row" role="group" aria-label="Show updates from">
              <button type="button" className="pill" aria-pressed={scope === 'following'} onClick={() => setScope('following')}>Following</button>
              <button type="button" className="pill" aria-pressed={scope === 'everyone'} onClick={() => setScope('everyone')}>Everyone</button>
            </div>
          ) : null}
        </div>
        <div className="segmented segmented--full" role="tablist" aria-label="Community">
          <button type="button" role="tab" aria-selected={tab === 'products'} onClick={() => setTab('products')}>New products</button>
          <button type="button" role="tab" aria-selected={tab === 'posts'} onClick={() => setTab('posts')}>Posts</button>
        </div>
        <div className="community-body" role="tabpanel">
          {tab === 'products' ? <CommunityProducts key={scope} scope={scope} /> : <CommunityPosts key={scope} scope={scope} />}
        </div>
      </section>
    </div>
  )
}
