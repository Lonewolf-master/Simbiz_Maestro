/**
 * Saved page (T11): `/saved` — requires auth (route is wrapped in
 * RequireAuth). Lists the caller's saved products via GET /users/me/saved.
 * Saved rows carry slug/name/store but no price — links go to the product
 * or store page rather than fabricating a card.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card } from '../../components/Cards.tsx'
import { EmptyState, Skeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Pagination } from '../../components/Navigation.tsx'
import { listSaved } from '../api.ts'
import type { SavedItem, SavedPage as SavedPageData } from '../types.ts'
import { ErrorBlock } from '../catalogue/components.tsx'

const COPY = {
  title: 'Saved',
  subtitle: 'Products you bookmarked for later.',
  emptyTitle: 'Nothing saved yet',
  emptyDescription: 'Tap the save button on any product to keep it here.',
  browse: 'Start exploring',
  removedItem: 'This item is no longer available.',
  viewProduct: 'View product',
  loadError: 'Could not load your saved items.',
} as const

function SavedRow({ item }: { item: SavedItem }) {
  const product = item.product
  const to = product ? `/product/${product.slug}` : '#'
  const when = new Date(item.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
  return (
    <Card>
      <div className="card__body row" style={{ gap: '1rem' }}>
        <span className="badge badge--primary" style={{ padding: '0.5rem' }} aria-hidden="true">
          <Icon name="bookmark" size={18} />
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          {product ? (
            <>
              <Link to={to} style={{ fontWeight: 700, color: 'var(--color-text)' }}>{product.name}</Link>
              <p className="card__subtitle small" style={{ marginTop: '0.125rem' }}>
                {[product.store_name, when].filter(Boolean).join(' · ')}
              </p>
            </>
          ) : (
            <>
              <p className="card__title" style={{ marginTop: 0 }}>{COPY.removedItem}</p>
              <p className="card__subtitle small">{when}</p>
            </>
          )}
        </div>
        {product ? (
          <Link to={to} className="btn btn--secondary btn--sm">{COPY.viewProduct}</Link>
        ) : null}
      </div>
    </Card>
  )
}

export function SavedPage() {
  const [data, setData] = useState<SavedPageData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    listSaved(page, 20)
      .then((d) => { if (!cancelled) setData(d) })
      .catch((err: unknown) => { if (!cancelled) setError(err) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [page, reloadKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header>
        <h1>{COPY.title}</h1>
        <p className="muted" style={{ marginTop: '0.25rem' }}>{COPY.subtitle}</p>
      </header>

      {loading ? (
        <div className="stack" style={{ gap: '0.75rem' }} role="status" aria-label="Loading saved items">
          <Skeleton className="skeleton--text" style={{ height: '4rem' }} />
          <Skeleton className="skeleton--text" style={{ height: '4rem' }} />
          <Skeleton className="skeleton--text" style={{ height: '4rem' }} />
        </div>
      ) : null}

      {!loading && error ? <ErrorBlock error={error} onRetry={retry} /> : null}

      {!loading && !error && data && data.items.length === 0 ? (
        <EmptyState
          icon="bookmark"
          title={COPY.emptyTitle}
          description={COPY.emptyDescription}
          action={<Link to="/explore" className="btn btn--primary btn--md">{COPY.browse}</Link>}
        />
      ) : null}

      {!loading && !error && data && data.items.length > 0 ? (
        <div className="stack" style={{ gap: '0.75rem' }}>
          {data.items.map((item) => (
            <SavedRow key={item.id} item={item} />
          ))}
        </div>
      ) : null}

      {data && data.pagination.has_next ? (
        <Pagination page={data.pagination.page} totalPages={Math.max(1, Math.ceil(data.pagination.total / data.pagination.limit))} onChange={setPage} />
      ) : null}
    </div>
  )
}
