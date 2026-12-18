/**
 * Home page (T11): `/`.
 * Live data only: category chips from GET /categories, "New arrivals" from
 * GET /collections/new, and a popularity rail from GET /collections/trending
 * labelled honestly — the API discloses `rule`; when trending is still the
 * placeholder alias we say so instead of faking engagement ranking.
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../../components/Cards.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { SectionHeader } from '../../components/Navigation.tsx'
import { listCategories, listCollection } from '../api.ts'
import type { CategoryNode, Collection, ProductListItem } from '../types.ts'
import { localizedName } from '../types.ts'
import { ErrorBlock, ProductGrid } from '../catalogue/components.tsx'

const COPY = {
  heroEyebrow: 'Made in Cameroon',
  heroTitle: 'Discover goods from local vendors near you',
  heroBody:
    'Simbiz connects Cameroonian shoppers with nearby stores and makers. Browse real products, chat with vendors on WhatsApp, and support local trade.',
  heroCta: 'Start exploring',
  heroVendorCta: 'Sell on Simbiz',
  categoriesTitle: 'Browse categories',
  categoriesSubtitle: 'Find goods by what you love',
  newTitle: 'New arrivals',
  newSubtitle: 'The latest products from local vendors',
  trendingTitle: 'Popular right now',
  trendingHonestSubtitle: 'We are still measuring real popularity — showing recent listings for now.',
  trendingRealSubtitle: 'What shoppers are engaging with',
  viewAll: 'View all',
  howTitle: 'How Simbiz works',
  how1Title: 'Discover',
  how1Text: 'Browse products and stores from vendors across Cameroon.',
  how2Title: 'Chat on WhatsApp',
  how2Text: 'Questions about size, stock, or price? Message the vendor directly — Simbiz never processes your payment.',
  how3Title: 'Buy locally',
  how3Text: 'Agree on pickup or delivery with the vendor. Transactions happen directly between you two.',
  vendorCtaTitle: 'Have a store or make products?',
  vendorCtaBody:
    'Join Simbiz to reach customers in your city. Create a vendor account, list your products, and get contacted on WhatsApp.',
  vendorCtaButton: 'Become a vendor',
  loadError: 'Some sections could not be loaded.',
} as const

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

function ProductRail({
  title,
  subtitle,
  action,
  state,
  items,
  error,
  onRetry,
}: {
  title: string
  subtitle?: string
  action?: React.ReactNode
  state: 'loading' | 'error' | 'empty' | 'ready'
  items: ProductListItem[]
  error?: unknown
  onRetry?: () => void
}) {
  return (
    <section aria-label={title}>
      <SectionHeader title={title} subtitle={subtitle} action={action} />
      {state === 'loading' ? <ProductGridSkeleton count={4} /> : null}
      {state === 'error' ? <ErrorBlock error={error} onRetry={onRetry ?? (() => {})} /> : null}
      {state === 'empty' ? (
        <EmptyState
          icon="package"
          title="Nothing here yet"
          description="Products will appear here once vendors start listing."
        />
      ) : null}
      {state === 'ready' ? <ProductGrid items={items} /> : null}
    </section>
  )
}

export function HomePage() {
  const [categories, setCategories] = useState<CategoryNode[] | null>(null)
  const [categoriesError, setCategoriesError] = useState<unknown>(null)
  const [fresh, setFresh] = useState<Collection | null>(null)
  const [freshState, setFreshState] = useState<'loading' | 'error' | 'ready'>('loading')
  const [trending, setTrending] = useState<Collection | null>(null)
  const [trendingState, setTrendingState] = useState<'loading' | 'error' | 'ready'>('loading')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setCategories(null)
    setCategoriesError(null)
    listCategories()
      .then((data) => { if (!cancelled) setCategories(data.items) })
      .catch((err: unknown) => { if (!cancelled) setCategoriesError(err) })
    return () => { cancelled = true }
  }, [reloadKey])

  useEffect(() => {
    let cancelled = false
    setFreshState('loading')
    listCollection('new', 8)
      .then((data) => { if (!cancelled) { setFresh(data); setFreshState('ready') } })
      .catch(() => { if (!cancelled) setFreshState('error') })
    return () => { cancelled = true }
  }, [reloadKey])

  useEffect(() => {
    let cancelled = false
    setTrendingState('loading')
    listCollection('trending', 8)
      .then((data) => { if (!cancelled) { setTrending(data); setTrendingState('ready') } })
      .catch(() => { if (!cancelled) setTrendingState('error') })
    return () => { cancelled = true }
  }, [reloadKey])

  const retry = () => setReloadKey((k) => k + 1)
  const flatCategories = categories ? flattenCategories(categories).slice(0, 12) : []
  const trendingIsPlaceholder = trending?.rule === 'placeholder_same_as_new_pending_engagement_signals'

  return (
    <div className="page stack" style={{ gap: '2rem' }}>
      <section className="hero" aria-labelledby="home-hero-title">
        <span className="hero__eyebrow">
          <Icon name="map-pin" size={14} /> {COPY.heroEyebrow}
        </span>
        <h1 id="home-hero-title">{COPY.heroTitle}</h1>
        <p>{COPY.heroBody}</p>
        <div className="hero__actions">
          <Link to="/explore" className="btn btn--lg" style={{ background: '#fff', color: 'var(--color-primary-strong)' }}>
            {COPY.heroCta}
          </Link>
          <Link to="/vendor/onboarding" className="btn btn--secondary btn--lg">
            {COPY.heroVendorCta}
          </Link>
        </div>
      </section>

      <section aria-labelledby="categories-title">
        <SectionHeader title={COPY.categoriesTitle} subtitle={COPY.categoriesSubtitle} />
        {categoriesError ? (
          <ErrorBlock error={categoriesError} onRetry={retry} />
        ) : categories === null ? (
          <ProductGridSkeleton count={2} />
        ) : flatCategories.length === 0 ? (
          <EmptyState icon="grid" title="No categories yet" description="Categories appear once the catalogue is seeded." />
        ) : (
          <div className="row row--wrap" role="list">
            {flatCategories.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                role="listitem"
                className="chip"
                style={{ textDecoration: 'none' }}
              >
                {localizedName(cat.names, cat.slug)}
              </Link>
            ))}
          </div>
        )}
      </section>

      <ProductRail
        title={COPY.newTitle}
        subtitle={COPY.newSubtitle}
        action={<Link to="/explore?sort=newest" className="section-header__action">{COPY.viewAll}</Link>}
        state={freshState === 'ready' && fresh && fresh.items.length > 0 ? 'ready' : freshState === 'ready' ? 'empty' : freshState}
        items={fresh?.items ?? []}
        error={freshState === 'error' ? new Error(COPY.loadError) : undefined}
        onRetry={retry}
      />

      <ProductRail
        title={COPY.trendingTitle}
        subtitle={trendingIsPlaceholder ? COPY.trendingHonestSubtitle : COPY.trendingRealSubtitle}
        state={trendingState === 'ready' && trending && trending.items.length > 0 ? 'ready' : trendingState === 'ready' ? 'empty' : trendingState}
        items={trending?.items ?? []}
        error={trendingState === 'error' ? new Error(COPY.loadError) : undefined}
        onRetry={retry}
      />

      <section aria-labelledby="how-title">
        <SectionHeader title={COPY.howTitle} />
        <div className="grid grid--3">
          {[
            { icon: 'compass' as const, title: COPY.how1Title, text: COPY.how1Text },
            { icon: 'chat' as const, title: COPY.how2Title, text: COPY.how2Text },
            { icon: 'map-pin' as const, title: COPY.how3Title, text: COPY.how3Text },
          ].map((step) => (
            <Card key={step.title}>
              <div className="card__body stack" style={{ gap: '0.5rem' }}>
                <span className="badge badge--primary" style={{ width: 'fit-content' }}>
                  <Icon name={step.icon} size={14} />
                </span>
                <h3 className="card__title" style={{ marginTop: '0.25rem' }}>{step.title}</h3>
                <p className="card__subtitle" style={{ lineHeight: 1.6 }}>{step.text}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="vendor-cta-title">
        <Card>
          <div className="card__body row row--wrap row--between" style={{ gap: '1rem' }}>
            <div style={{ maxWidth: '34rem' }}>
              <h3 id="vendor-cta-title">{COPY.vendorCtaTitle}</h3>
              <p className="card__subtitle" style={{ marginTop: '0.375rem', lineHeight: 1.6 }}>
                {COPY.vendorCtaBody}
              </p>
            </div>
            <Link to="/vendor/onboarding" className="btn btn--primary btn--lg">
              {COPY.vendorCtaButton}
            </Link>
          </div>
        </Card>
      </section>
    </div>
  )
}
