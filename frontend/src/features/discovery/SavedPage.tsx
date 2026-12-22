/**
 * Saved page (T11): `/saved` — requires auth (route is wrapped in
 * RequireAuth). Lists the caller's saved products via GET /users/me/saved.
 * Saved rows carry slug/name/store but no price — links go to the product
 * or store page rather than fabricating a card.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Skeleton } from '../../components/Feedback.tsx'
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
    <div className="updates-list">
      <article className="update-row" style={{ cursor: 'default' }}>
        <span className="update-avatar"><Icon name="bookmark" size={18} /></span>
        <div className="update-copy">
          {product ? (
            <>
              <Link to={to} style={{ color: 'inherit', textDecoration: 'none' }}>
                <strong>{product.name}</strong>
              </Link>
              <span>{[product.store_name, when].filter(Boolean).join(' · ')}</span>
            </>
          ) : (
            <>
              <strong>{COPY.removedItem}</strong>
              <span>{when}</span>
            </>
          )}
        </div>
        {product ? (
          <span className="update-trailing">
            <Link to={to} className="text-link" style={{ fontSize: 10 }}>{COPY.viewProduct}</Link>
          </span>
        ) : null}
      </article>
    </div>
  )
}

export function SavedPage() {
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  // Tagged-state pattern: the result carries the page+reload key it belongs
  // to, so stale pages are derived-away instead of reset in the effect
  // (react-hooks/set-state-in-effect).
  const stateKey = `${page}#${reloadKey}`
  const [state, setState] = useState<{
    key: string
    data?: SavedPageData
    error?: unknown
  } | null>(null)

  useEffect(() => {
    let cancelled = false
    listSaved(page, 20)
      .then((d) => { if (!cancelled) setState({ key: stateKey, data: d }) })
      .catch((err: unknown) => { if (!cancelled) setState({ key: stateKey, error: err }) })
    return () => { cancelled = true }
  }, [page, stateKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])

  const current = state !== null && state.key === stateKey ? state : null
  const data = current?.data ?? null
  const loading = current === null
  const error = current !== null && 'error' in current ? current.error : null

  return (
    <div>
      <div className="page-heading">
        <p className="eyebrow">YOUR COLLECTION</p>
        <h1>{COPY.title}</h1>
        <p>{COPY.subtitle}</p>
      </div>

      {loading ? (
        <div className="stack" style={{ gap: '0.75rem' }} role="status" aria-label="Loading saved items">
          <Skeleton className="skeleton--text" style={{ height: '4rem' }} />
          <Skeleton className="skeleton--text" style={{ height: '4rem' }} />
          <Skeleton className="skeleton--text" style={{ height: '4rem' }} />
        </div>
      ) : null}

      {!loading && error ? <ErrorBlock error={error} onRetry={retry} /> : null}

      {!loading && !error && data && data.items.length === 0 ? (
        <div className="empty-state">
          <Icon name="bookmark" size={26} />
          <strong>{COPY.emptyTitle}</strong>
          <p>{COPY.emptyDescription}</p>
          <Link to="/explore" className="text-link">{COPY.browse}</Link>
        </div>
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
