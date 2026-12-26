/**
 * Studio products (`/vendor/products`, `/vendor/stores/:storeId/products`).
 *
 * Lists the active store's products (or the store in the URL, which then
 * becomes the active store), filtered by status, paginated, as a table or a
 * grid of cards (the choice is remembered on this device). Both show the
 * primary photo and its moderation state so vendors can see what shoppers
 * will see.
 */

import { useEffect } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Icon } from '../../components/icons.tsx'
import { EmptyBlock, ErrorBlock } from '../../components/ui.tsx'
import { useVendor } from '../../app/vendor-context.ts'
import { qk } from '../../app/query.ts'
import { listVendorProducts } from '../api.ts'
import type { ProductStatus } from '../types.ts'
import { ProductGrid, ProductGridSkeleton, ProductTable, ViewToggle } from './ProductViews.tsx'
import { useViewPreference } from './view-preference.ts'

const FILTERS: { value: ProductStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'draft', label: 'Drafts' },
  { value: 'pending_review', label: 'In review' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'archived', label: 'Archived' },
]

const PAGE_SIZE = 20

export function ProductsPage() {
  const { storeId: routeStoreId } = useParams()
  const vendor = useVendor()
  const [params, setParams] = useSearchParams()
  const status = (FILTERS.find((filter) => filter.value === params.get('status'))?.value ?? '') as ProductStatus | ''
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)
  const [view, setView] = useViewPreference('studio-products', 'table')

  // A store in the URL becomes the active store (deep links, switcher).
  const { ownedStore, setActiveStoreId, activeStore } = vendor
  useEffect(() => {
    if (routeStoreId && ownedStore(routeStoreId) && activeStore?.id !== routeStoreId) setActiveStoreId(routeStoreId)
  }, [routeStoreId, ownedStore, setActiveStoreId, activeStore])

  const store = (routeStoreId ? ownedStore(routeStoreId) : null) ?? activeStore
  const storeId = store?.id ?? ''

  const products = useQuery({
    queryKey: [...qk.vendorProducts(storeId, status || undefined), page],
    queryFn: () => listVendorProducts(storeId, { ...(status ? { status } : {}), page, limit: PAGE_SIZE }),
    enabled: storeId !== '',
    placeholderData: keepPreviousData,
  })

  const setFilter = (value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set('status', value)
    else next.delete('status')
    next.delete('page')
    setParams(next)
  }

  const setPage = (value: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(value))
    setParams(next)
    window.scrollTo({ top: 0 })
  }

  const data = products.data

  return (
    <div className="studio-page">
      <header className="studio-head">
        <div>
          <p className="eyebrow">Catalogue</p>
          <h1>Products</h1>
          <p>{store ? `Everything listed in ${store.name}.` : 'Your listings.'} Only published products are visible to shoppers.</p>
        </div>
        <div className="studio-head__actions">
          <Link to="/vendor/products/new" className="btn btn--primary btn--md"><Icon name="plus" size={16} /> Add product</Link>
        </div>
      </header>

      <div className="studio-toolbar">
        <div className="pill-row studio-filters" role="tablist" aria-label="Filter by status">
          {FILTERS.map((filter) => (
            <button key={filter.value || 'all'} type="button" role="tab" className="pill" aria-selected={status === filter.value} onClick={() => setFilter(filter.value)}>
              {filter.label}
            </button>
          ))}
        </div>
        <ViewToggle value={view} onChange={setView} label="Product layout" />
      </div>

      <section className={`studio-card${view === 'table' ? ' studio-card--flush' : ''}`} aria-live="polite">
        {products.isPending ? (
          view === 'grid'
            ? <ProductGridSkeleton count={8} />
            : <div className="studio-list">{Array.from({ length: 5 }, (_, index) => <div key={index} className="studio-row shimmer" style={{ height: 72 }} />)}</div>
        ) : products.isError ? (
          <ErrorBlock message="Products could not be loaded." onRetry={() => void products.refetch()} />
        ) : (data?.items.length ?? 0) === 0 ? (
          <EmptyBlock
            icon="package"
            title={status ? `No ${FILTERS.find((filter) => filter.value === status)?.label.toLowerCase()} products` : 'No products yet'}
            body={status ? 'Try another filter.' : 'Create your first listing with photos, price and availability.'}
            action={!status ? <Link to="/vendor/products/new" className="btn btn--primary btn--sm">Add product</Link> : undefined}
          />
        ) : (
          <>
            {view === 'grid' ? <ProductGrid products={data?.items ?? []} /> : <ProductTable products={data?.items ?? []} />}
            {data && data.total_pages > 1 ? (
              <nav className="pager" aria-label="Pagination">
                <button type="button" className="btn btn--secondary btn--sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><Icon name="chevron-left" size={16} /> Previous</button>
                <span className="text-muted text-sm nums">Page {page} of {data.total_pages} · {data.total} products</span>
                <button type="button" className="btn btn--secondary btn--sm" disabled={!data.has_next} onClick={() => setPage(page + 1)}>Next <Icon name="chevron-right" size={16} /></button>
              </nav>
            ) : null}
          </>
        )}
      </section>
    </div>
  )
}
