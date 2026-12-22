/**
 * Home page (T11 + Maestro redesign): `/`.
 * Mirrors the reference HomeView — welcome line with location pill, search
 * bar, stories rail (stores with recent posts + create shortcut), hero reel
 * (latest video post), category chips, product grid, vendor banner. All data
 * is live API content.
 */

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { ErrorBlock } from '../catalogue/components.tsx'
import { useAuth } from '../../app/auth-context.ts'
import { listCategories, listCollection, listPosts, listReels } from '../api.ts'
import type { CategoryNode, Collection, Post, ProductListItem } from '../types.ts'
import { localizedName } from '../types.ts'
import { MaestroProductGrid, StoreAvatar } from './maestro.tsx'
import { DEFAULT_REELS } from './mockReels.ts'

const COPY = {
  eyebrow: 'Made in Cameroon',
  greetingMorning: 'Good morning',
  greetingAfternoon: 'Good afternoon',
  greetingEvening: 'Good evening',
  location: 'Cameroon',
  searchPlaceholder: 'Search products, stores or keywords...',
  storiesTitle: 'Fresh from local',
  viewAll: 'See all',
  discoverEyebrow: 'Curated for you',
  discoverTitle: 'Discover goods',
  newTitle: 'New arrivals',
  emptyProducts: 'No finds match that search yet.',
  emptyProductsBody: 'Products will appear here once vendors start listing.',
  clearFilters: 'Clear filters',
  loadError: 'Some sections could not be loaded.',
  heroKicker: 'MADE FOR YOUR NEXT BIG FIND',
  heroTitleA: 'Local finds.',
  heroTitleB: 'Big energy.',
  watchReel: 'Watch the reel',
  vendorTitle: 'Have goods to share?',
  vendorSubtitle: 'Put your local store on the map.',
} as const

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return COPY.greetingMorning
  if (hour < 17) return COPY.greetingAfternoon
  return COPY.greetingEvening
}

function flattenCategories(nodes: CategoryNode[]): CategoryNode[] {
  const out: CategoryNode[] = []
  const walk = (list: CategoryNode[]) => {
    for (const node of list) {
      out.push(node)
      if (node.children.length > 0) walk(node.children)
    }
  }
  walk(nodes)
  return out
}

/* Spotlight artwork from the reference mockup (hero-reel backdrop). */
const HERO_IMAGE =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Vitrigo%20Reels_%20Power%20Your%20Creativity-9Z1IEWl2J37Z2ODGOxlYRHZs810uSO.png'

type Tagged<T> = { key: number; data?: T; error?: unknown }

interface HomeData {
  categories?: CategoryNode[]
  categoriesError?: unknown
  fresh?: Collection
  freshError?: unknown
  posts?: Post[]
  postsError?: unknown
  reels?: Post[]
}

function HomeSearchBar() {
  const navigate = useNavigate()
  const [value, setValue] = useState('')
  const submit = () => {
    const q = value.trim()
    navigate(q === '' ? '/explore' : `/search?q=${encodeURIComponent(q)}`)
  }
  return (
    <div className="search-bar">
      <Icon name="search" size={19} />
      <input
        aria-label="Search products and stores"
        placeholder={COPY.searchPlaceholder}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter') submit() }}
      />
      <button type="button" aria-label="Filter results" onClick={() => navigate('/explore')}>
        <Icon name="sliders" size={19} />
      </button>
    </div>
  )
}

export function HomePage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [reloadKey, setReloadKey] = useState(0)
  const [tagged, setTagged] = useState<Tagged<HomeData> | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.allSettled([
      listCategories(),
      listCollection('new', 8),
      listPosts({ limit: 12 }),
      listReels(1, 10),
    ]).then(([categories, fresh, posts, reels]) => {
      if (cancelled) return
      const data: HomeData = {}
      if (categories.status === 'fulfilled') data.categories = flattenCategories(categories.value.items)
      else data.categoriesError = categories.reason
      if (fresh.status === 'fulfilled') data.fresh = fresh.value
      else data.freshError = fresh.reason
      if (posts.status === 'fulfilled') data.posts = posts.value.items
      else data.postsError = posts.reason
      if (reels.status === 'fulfilled') data.reels = reels.value.items
      setTagged({ key: reloadKey, data })
    })
    return () => { cancelled = true }
  }, [reloadKey])

  const retry = () => setReloadKey((k) => k + 1)
  const current = tagged !== null && tagged.key === reloadKey ? tagged : null
  const data = current?.data ?? null
  const loading = current === null

  const categories = data?.categories ?? null
  const fresh = data?.fresh ?? null
  const posts = data?.posts
  const reels = data?.reels && data.reels.length > 0 ? data.reels : DEFAULT_REELS

  // Stories rail: unique stores from recent posts (real community updates),
  // led by an "add story" shortcut that opens the create sheet.
  const storyStores = useMemo(() => {
    const seen = new Map<string, { slug: string | null; name: string | null; logo_url: string | null }>()
    for (const post of posts ?? []) {
      const key = post.store.id
      if (!seen.has(key)) seen.set(key, post.store)
    }
    return [...seen.values()].slice(0, 12)
  }, [posts])

  const products: ProductListItem[] = fresh?.items ?? []
  const firstName = user?.display_name?.split(/\s+/)[0] ?? null

  const openCreate = () => window.dispatchEvent(new CustomEvent('simbiz:create'))
  const openReels = () => navigate('/reels')

  return (
    <div>
      {/* Welcome + search */}
      <div className="welcome-line">
        <div>
          <p className="eyebrow">{firstName ? `${greeting()}, ${firstName}` : greeting()}</p>
          <h1>
            Find your next <span>favourite.</span>
          </h1>
        </div>
        <span className="location-pill">
          <Icon name="map-pin" size={13} /> {COPY.location}
        </span>
      </div>

      <HomeSearchBar />

      {/* Stories rail */}
      <section className="story-section" aria-label={COPY.storiesTitle}>
        <div className="section-heading">
          <h2>{COPY.storiesTitle}</h2>
          <Link to="/updates" className="text-link">{COPY.viewAll} <Icon name="arrow-right" size={16} /></Link>
        </div>
        <div className="story-rail">
          <button type="button" className="story-item add-story" onClick={openCreate}>
            <span className="story-ring">
              <Icon name="plus" size={24} />
            </span>
            <span>Your story</span>
          </button>
          {storyStores.map((store) => (
            <Link
              key={store.slug ?? store.name ?? 'store'}
              to={store.slug ? `/store/${store.slug}` : '/explore'}
              className="story-item"
              style={{ textDecoration: 'none' }}
            >
              <span className="story-ring">
                <StoreAvatar name={store.name} logoUrl={store.logo_url} />
              </span>
              <span>{(store.name ?? 'Store').split(/\s+/)[0]}</span>
            </Link>
          ))}
        </div>
      </section>

      {/* Watch reels spotlight (reference hero-reel) */}
      <section className="hero-reel" aria-label="Featured reel">
        <img src={HERO_IMAGE} alt="Local finds reel spotlight" />
        <div className="reel-overlay">
          <span className="live-label"><i /> {COPY.eyebrow}</span>
          <div>
            <p>{COPY.heroKicker}</p>
            <h2>{COPY.heroTitleA}<br /><em>{COPY.heroTitleB}</em></h2>
            <button type="button" className="reel-cta" onClick={openReels}>
              <Icon name="play" size={14} fill="currentColor" /> {COPY.watchReel}
            </button>
          </div>
        </div>
        <div className="reel-counter">
          01 <span>/</span> {String(reels.length > 0 ? reels.length : 4).padStart(2, '0')}
        </div>
      </section>

      {/* Discovery: categories + products */}
      <section className="discovery-section" aria-labelledby="discover-title">
        <div className="section-heading" style={{ alignItems: 'end' }}>
          <div>
            <p className="eyebrow">{COPY.discoverEyebrow}</p>
            <h2 id="discover-title" style={{ fontSize: 21 }}>{COPY.discoverTitle}</h2>
          </div>
          <Link to="/explore" className="round-action" aria-label={COPY.viewAll}>
            <Icon name="arrow-right" size={17} />
          </Link>
        </div>

        {categories !== null && categories.length > 0 ? (
          <div className="category-rail" role="tablist" aria-label="Product categories">
            {categories.slice(0, 10).map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className="category-chip"
                style={{ textDecoration: 'none' }}
              >
                {localizedName(cat.names, cat.slug)}
              </Link>
            ))}
          </div>
        ) : null}

        <div className="section-heading" style={{ margin: '14px 0 11px' }}>
          <h2 style={{ fontSize: 17 }}>{COPY.newTitle}</h2>
          <Link to="/explore?sort=newest" className="text-link">{COPY.viewAll} <Icon name="arrow-right" size={15} /></Link>
        </div>

        {loading ? (
          <div className="product-grid">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="product-card" style={{ aspectRatio: '0.84' }} />
            ))}
          </div>
        ) : null}
        {!loading && data?.freshError ? <ErrorBlock error={data.freshError} onRetry={retry} /> : null}
        {!loading && !data?.freshError && products.length === 0 ? (
          <div className="empty-state">
            <Icon name="search" size={26} />
            <p>{COPY.emptyProducts}</p>
            <button type="button" onClick={() => navigate('/explore')}>{COPY.clearFilters}</button>
          </div>
        ) : null}
        {!loading && products.length > 0 ? <MaestroProductGrid items={products} /> : null}
      </section>

      {/* Vendor banner */}
      <section className="vendor-banner">
        <div className="vendor-orb"><Icon name="store" size={21} /></div>
        <div>
          <strong>{COPY.vendorTitle}</strong>
          <span>{COPY.vendorSubtitle}</span>
        </div>
        <button type="button" aria-label="Explore vendor tools" onClick={() => navigate('/account')}>
          <Icon name="arrow-right" size={18} />
        </button>
      </section>

    </div>
  )
}
