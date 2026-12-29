/**
 * Home (`/`) — the storefront of the whole marketplace. Discovery only:
 * no carts, checkout or delivery (BR-013).
 *
 * Sections, top to bottom:
 * 1. Greeting + search (mobile; tablet/desktop search lives in the top bar)
 *    and category shortcuts.
 * 2. Spotlight — the top trending finds in an editorial mosaic.
 * 3. Trending now (engagement-ranked collection).
 * 4. From stores you follow (signed-in, when following).
 * 5. Reels row.
 * 6. Popular stores.
 * 7. Recently viewed (on-device history).
 * 8. Shop by category.
 * 9. New arrivals — paginated grid (stops after a few pages and hands off to
 *    Explore so the page never becomes an endless scroll).
 * 10. Open-a-store invitation (non-vendors).
 */

import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Icon } from '../../components/icons.tsx'
import { LazyVideo } from '../../components/LazyVideo.tsx'
import { Avatar, EmptyBlock, ErrorBlock, ProductGridSkeleton, SectionHead } from '../../components/ui.tsx'
import { useAuth, useCanOpenStore } from '../../app/auth-context.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { qk } from '../../app/query.ts'
import { useInfiniteFeed } from '../../app/use-infinite-feed.ts'
import { InfiniteSentinel } from '../../app/infinite.tsx'
import {
  listCategories,
  listCollection,
  listFollowingProducts,
  listProducts,
  listReels,
  listStores,
} from '../api.ts'
import { formatPrice, localizedName, type Post, type ProductListItem, type StoreListItem } from '../types.ts'
import { ProductGrid } from './ProductCard.tsx'
import { StoreFollowTile } from './StoreFollowTile.tsx'
import { readRecentlyViewed } from './recent.ts'
import { useEngagementState } from '../social/engagement.ts'

const NEW_ARRIVALS_MAX_PAGES = 4

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function MobileSearch() {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const q = value.trim()
    navigate(q === '' ? '/search' : `/search?q=${encodeURIComponent(q)}`)
  }
  return (
    <form role="search" className="search-field home-search" onSubmit={submit}>
      <Icon name="search" size={18} />
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search products and stores"
        aria-label="Search products and stores"
      />
      <button type="button" className="search-field__action" aria-label="Filters" onClick={() => navigate('/explore?filters=1')}>
        <Icon name="sliders" size={18} />
      </button>
    </form>
  )
}

function Spotlight({ items }: { items: ProductListItem[] }) {
  const [lead, ...rest] = items
  if (lead === undefined) return null
  return (
    <section className="spotlight" aria-labelledby="spotlight-title">
      <div className="spotlight__copy">
        <span className="eyebrow">Trending this week</span>
        <h2 id="spotlight-title">What local shoppers are loving right now</h2>
        <p>Ranked by recent likes, saves and conversations — with fresh listings mixed in so new stores get seen.</p>
        <div className="spotlight__actions">
          <Link to="/explore?sort=trending" className="btn btn--primary btn--md">Explore trending</Link>
          <Link to="/reels" className="btn btn--secondary btn--md"><Icon name="play" size={16} /> Watch reels</Link>
        </div>
      </div>
      <div className="spotlight__mosaic">
        {[lead, ...rest.slice(0, 2)].map((item, index) => (
          <Link key={item.id} to={`/product/${item.slug}`} className={`spotlight__tile${index === 0 ? ' spotlight__tile--lead' : ''}`}>
            {item.image_url ? <img src={item.image_url} alt="" loading={index === 0 ? 'eager' : 'lazy'} /> : <span className="pcard__placeholder"><Icon name="image" size={28} /></span>}
            <span className="spotlight__caption">
              <strong>{item.name}</strong>
              <span>{formatPrice(item.price)}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}

function ReelThumb({ reel }: { reel: Post }) {
  const media = reel.media[0]
  return (
    <Link to={`/reels?start=${reel.id}`} className="reel-thumb" aria-label={`Watch reel from ${reel.store.name ?? 'a store'}`}>
      {media?.kind === 'video' ? (
        <LazyVideo src={media.secure_url} muted playsInline preload="metadata" />
      ) : media ? (
        <img src={media.secure_url} alt="" loading="lazy" />
      ) : null}
      <span className="reel-thumb__shade" />
      <span className="reel-thumb__play"><Icon name={media?.kind === 'video' ? 'play' : 'image'} size={16} /></span>
      <span className="reel-thumb__store">
        <Avatar name={reel.store.name} src={reel.store.logo_url} size={22} />
        <span>{reel.store.name}</span>
      </span>
    </Link>
  )
}

export function HomePage() {
  const { status, user } = useAuth()
  const vendor = useVendor()
  const canOpen = useCanOpenStore()
  const signedIn = status === 'authenticated'
  const [recent] = useState(readRecentlyViewed)

  const categories = useQuery({ queryKey: qk.categories, queryFn: listCategories, staleTime: 10 * 60_000 })
  const trending = useQuery({ queryKey: qk.collection('trending'), queryFn: () => listCollection('trending', 12) })
  const reels = useQuery({ queryKey: [...qk.reels, 'home'], queryFn: () => listReels(1, 12) })
  const stores = useQuery({ queryKey: qk.stores('popular'), queryFn: () => listStores('popular', 1, 12) })
  const following = useQuery({
    queryKey: [...qk.followingProducts, 'home'],
    queryFn: () => listFollowingProducts(1, 12),
    enabled: signedIn,
  })
  const arrivals = useInfiniteFeed<ProductListItem>({
    queryKey: [...qk.products({ sort: 'newest' }), 'home'],
    fetchPage: (page) => listProducts({ sort: 'newest', page, limit: 12 }),
    maxPages: NEW_ARRIVALS_MAX_PAGES,
  })

  const topCategories = (categories.data?.items ?? []).filter((category) => category.is_active)
  const trendingItems = trending.data?.items ?? []
  const firstName = signedIn ? user?.display_name.split(/\s+/)[0] : null
  const arrivalsCapped = !arrivals.hasNextPage && (arrivals.data?.pages.length ?? 0) >= NEW_ARRIVALS_MAX_PAGES

  return (
    <div className="home">
      <header className="home-hello">
        <div>
          <p className="text-muted text-sm">{greeting()}{firstName ? `, ${firstName}` : ''}</p>
          <h1>Discover local stores</h1>
        </div>
      </header>
      <MobileSearch />

      {topCategories.length > 0 ? (
        <nav className="pill-row home-categories" aria-label="Shop by category">
          <Link to="/explore" className="pill active">For you</Link>
          {topCategories.map((category) => (
            <Link key={category.id} to={`/category/${category.slug}`} className="pill">
              {localizedName(category.names, category.slug)}
            </Link>
          ))}
        </nav>
      ) : null}

      {trending.isPending ? (
        <div className="spotlight spotlight--loading shimmer" aria-hidden="true" />
      ) : trendingItems.length > 0 ? (
        <Spotlight items={trendingItems} />
      ) : null}

      <section className="section" aria-labelledby="trending-title">
        <SectionHead id="trending-title" title="Trending now" subtitle="Popular with shoppers this week" to="/explore?sort=trending" />
        {trending.isPending ? (
          <ProductGridSkeleton count={4} />
        ) : trending.isError ? (
          <ErrorBlock message="Trending products could not be loaded." onRetry={() => void trending.refetch()} />
        ) : trendingItems.length === 0 ? (
          <EmptyBlock icon="trending" title="Nothing trending yet" body="As stores list products and shoppers engage, the most loved finds appear here." />
        ) : (
          <ProductGrid items={trendingItems.slice(3).length >= 4 ? trendingItems.slice(3) : trendingItems} layout="rail" />
        )}
      </section>

      {signedIn && (following.data?.items.length ?? 0) > 0 ? (
        <section className="section" aria-labelledby="following-title">
          <SectionHead id="following-title" title="From stores you follow" subtitle="Their newest listings" to="/updates" linkLabel="Open updates" />
          <ProductGrid items={following.data?.items ?? []} layout="rail" />
        </section>
      ) : null}

      {(reels.data?.items.length ?? 0) > 0 ? (
        <section className="section" aria-labelledby="reels-title">
          <SectionHead id="reels-title" title="Reels" subtitle="Short videos and photos from local stores" to="/reels" linkLabel="Watch all" />
          <div className="rail rail--reels">
            {reels.data?.items.map((reel) => <ReelThumb key={reel.id} reel={reel} />)}
          </div>
        </section>
      ) : null}

      {(stores.data?.items.length ?? 0) > 0 ? (
        <section className="section" aria-labelledby="stores-title">
          <SectionHead id="stores-title" title="Popular stores" subtitle="Most followed on SiMBBiZ" to="/explore?tab=stores" />
          <PopularStoresRail stores={stores.data?.items ?? []} />
        </section>
      ) : null}

      {recent.length > 0 ? (
        <section className="section" aria-labelledby="recent-title">
          <SectionHead id="recent-title" title="Recently viewed" subtitle="Saved on this device only" />
          <ProductGrid items={recent.slice(0, 12)} layout="rail" />
        </section>
      ) : null}

      {topCategories.length > 0 ? (
        <section className="section" aria-labelledby="categories-title">
          <SectionHead id="categories-title" title="Shop by category" to="/explore" linkLabel="Browse all" />
          <div className="category-tiles">
            {topCategories.slice(0, 8).map((category) => (
              <Link key={category.id} to={`/category/${category.slug}`} className="category-tile">
                <span className="category-tile__icon"><Icon name="tag" size={18} /></span>
                <span className="category-tile__name">{localizedName(category.names, category.slug)}</span>
                <span className="category-tile__count">{category.children.length > 0 ? `${category.children.length} sub-categories` : 'Browse'}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="section" aria-labelledby="arrivals-title">
        <SectionHead id="arrivals-title" title="New arrivals" subtitle="Just listed by local stores" to="/explore?sort=newest" />
        {arrivals.isPending ? (
          <ProductGridSkeleton count={8} />
        ) : arrivals.isError ? (
          <ErrorBlock message="New arrivals could not be loaded." onRetry={() => void arrivals.refetch()} />
        ) : arrivals.items.length === 0 ? (
          <EmptyBlock title="No products yet" body="Products appear here as soon as stores publish them." />
        ) : (
          <>
            <ProductGrid items={arrivals.items} />
            <InfiniteSentinel
              hasNextPage={arrivals.hasNextPage}
              isFetchingNextPage={arrivals.isFetchingNextPage}
              fetchNextPage={arrivals.fetchNextPage}
            />
            {arrivalsCapped ? (
              <div className="load-more">
                <Link to="/explore?sort=newest" className="btn btn--secondary btn--md">Keep browsing in Explore</Link>
              </div>
            ) : null}
          </>
        )}
      </section>

      {!vendor.isVendor && canOpen ? (
        <section className="section invite" aria-labelledby="invite-title">
          <div>
            <span className="eyebrow">For sellers</span>
            <h2 id="invite-title">Have products to sell?</h2>
            <p>Open a free store, list your products and reach shoppers who follow you. Customers contact you directly — no fees on sales.</p>
          </div>
          <Link to="/vendor/onboarding" className="btn btn--primary btn--md">Open your store</Link>
        </section>
      ) : null}
    </div>
  )
}

/** One follow-state lookup for the whole rail, not one per tile. */
function PopularStoresRail({ stores }: { stores: StoreListItem[] }) {
  const state = useEngagementState({ stores: stores.map((store) => store.id) })
  return (
    <div className="rail rail--follow-tiles">
      {stores.map((store) => <StoreFollowTile key={store.slug} store={store} following={state.following(store.id)} />)}
    </div>
  )
}
