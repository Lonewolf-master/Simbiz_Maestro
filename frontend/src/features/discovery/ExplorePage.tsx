/**
 * Explore (`/explore`) — the browsing workspace.
 *
 * Products tab: debounced search, sort pills (Newest / Popular / price),
 * category pills, and a filter panel (category, availability, price range)
 * that is a bottom sheet on phones/tablets and a sticky sidebar on desktop.
 * Every filter is mirrored in the URL so results are shareable and the back
 * button works. Results are split into numbered pages (FR-0188); the page is
 * in the URL too (`?page=`) and resets to 1 whenever a filter changes.
 *
 * Stores tab: the public store directory (popular / newest), numbered pages.
 *
 * With no query or filters, Explore leads with trending products and newly
 * opened stores so the page is never a blank grid.
 */

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Drawer } from '../../components/Modal.tsx'
import { Icon } from '../../components/icons.tsx'
import { EmptyBlock, ErrorBlock, ProductGridSkeleton, SectionHead } from '../../components/ui.tsx'
import { qk } from '../../app/query.ts'
import { usePagedList } from '../../app/use-paged-list.ts'
import { PagedListFooter } from '../../components/PagedListFooter.tsx'
import { listCategories, listCollection, listProducts, listStores, type ProductSort } from '../api.ts'
import {
  AVAILABILITY_LABELS,
  localizedName,
  type Availability,
  type CategoryNode,
  type ProductListItem,
  type StoreListItem,
} from '../types.ts'
import { ProductGrid } from './ProductCard.tsx'
import { StoreCard } from './StoreCard.tsx'

const SORTS: { value: ProductSort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'popular', label: 'Popular' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
]

const AVAILABILITIES: Availability[] = ['available', 'made_to_order', 'temporarily_unavailable', 'out_of_stock']

interface Filters {
  q: string
  category: string
  availability: string
  minPrice: string
  maxPrice: string
  sort: ProductSort
}

function parseSort(raw: string | null): ProductSort {
  if (raw === 'trending' || raw === 'popular') return 'popular'
  if (raw === 'price_asc' || raw === 'price_desc') return raw
  return 'newest'
}

function readFilters(params: URLSearchParams): Filters {
  return {
    q: params.get('q') ?? '',
    category: params.get('category') ?? '',
    availability: params.get('availability') ?? '',
    minPrice: params.get('min_price') ?? '',
    maxPrice: params.get('max_price') ?? '',
    sort: parseSort(params.get('sort')),
  }
}

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}

function flatten(nodes: CategoryNode[], depth = 0): { node: CategoryNode; depth: number }[] {
  return nodes.flatMap((node) => [{ node, depth }, ...flatten(node.children ?? [], depth + 1)])
}

function toPrice(raw: string): number | undefined {
  if (raw.trim() === '') return undefined
  const value = Number(raw)
  return Number.isFinite(value) && value >= 0 ? value : undefined
}

function FilterForm({
  filters,
  categories,
  onChange,
  onReset,
}: {
  filters: Filters
  categories: CategoryNode[]
  onChange: (patch: Partial<Filters>) => void
  onReset: () => void
}) {
  const options = useMemo(() => flatten(categories.filter((category) => category.is_active)), [categories])
  const ids = useId()
  return (
    <div className="filter-form">
      <label className="field">
        <span className="field__label">Category</span>
        <select className="field__control" value={filters.category} onChange={(event) => onChange({ category: event.target.value })}>
          <option value="">All categories</option>
          {options.map(({ node, depth }) => (
            <option key={node.id} value={node.slug}>
              {`${'\u2003'.repeat(depth)}${localizedName(node.names, node.slug)}`}
            </option>
          ))}
        </select>
      </label>

      <div className="filter-form__group" role="group" aria-labelledby={`${ids}-availability`}>
        <span id={`${ids}-availability`} className="field__label">Availability</span>
        <div className="pill-row pill-row--wrap">
          <button type="button" className="pill" aria-pressed={filters.availability === ''} onClick={() => onChange({ availability: '' })}>Any</button>
          {AVAILABILITIES.map((value) => (
            <button key={value} type="button" className="pill" aria-pressed={filters.availability === value} onClick={() => onChange({ availability: value })}>
              {AVAILABILITY_LABELS[value]}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-form__group" role="group" aria-labelledby={`${ids}-price`}>
        <span id={`${ids}-price`} className="field__label">Price</span>
        <div className="filter-form__price">
          <input className="field__control" type="number" min={0} inputMode="numeric" placeholder="Min" aria-label="Minimum price" value={filters.minPrice} onChange={(event) => onChange({ minPrice: event.target.value })} />
          <span aria-hidden="true">–</span>
          <input className="field__control" type="number" min={0} inputMode="numeric" placeholder="Max" aria-label="Maximum price" value={filters.maxPrice} onChange={(event) => onChange({ maxPrice: event.target.value })} />
        </div>
      </div>

      <button type="button" className="btn btn--secondary btn--md btn--block filter-form__reset" onClick={onReset}>
        <Icon name="refresh" size={16} /> Reset filters
      </button>
    </div>
  )
}

function ActiveChip({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <button type="button" className="pill pill--removable" onClick={onRemove}>
      {children} <Icon name="x" size={14} />
    </button>
  )
}

const PAGE_SIZE = 24

function StoresTab() {
  const [sort, setSortState] = useState<'popular' | 'new'>('popular')
  const anchor = useRef<HTMLDivElement>(null)
  const stores = usePagedList<StoreListItem>({
    queryKey: [...qk.stores(sort), 'directory'],
    fetchPage: (page) => listStores(sort, page, PAGE_SIZE),
  })
  const setSort = (next: 'popular' | 'new') => {
    if (next === sort) return
    setSortState(next)
    stores.setPage(1)
  }
  return (
    <section className="section" aria-label="Store directory">
      <div className="toolbar">
        <div className="segmented" role="tablist" aria-label="Sort stores">
          <button type="button" role="tab" aria-selected={sort === 'popular'} onClick={() => setSort('popular')}>Most followed</button>
          <button type="button" role="tab" aria-selected={sort === 'new'} onClick={() => setSort('new')}>Newest</button>
        </div>
      </div>
      {stores.isPending ? (
        <div className="store-grid" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="scard shimmer" style={{ height: 150 }} />)}
        </div>
      ) : stores.isError ? (
        <ErrorBlock message="Stores could not be loaded." onRetry={() => void stores.refetch()} />
      ) : stores.items.length === 0 ? (
        <EmptyBlock icon="store" title="No stores yet" body="Approved stores appear here as soon as they open." />
      ) : (
        <>
          <div ref={anchor} className="store-grid paged-list" aria-busy={stores.isPlaceholderData || undefined}>
            {stores.items.map((store) => <StoreCard key={store.slug} store={store} />)}
          </div>
          <PagedListFooter
            page={stores.page}
            totalPages={stores.totalPages}
            total={stores.total}
            pageSize={stores.pageSize}
            shown={stores.items.length}
            noun="stores"
            onChange={stores.setPage}
            anchor={anchor}
            busy={stores.isPlaceholderData}
          />
        </>
      )}
    </section>
  )
}

export function ExplorePage() {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'stores' ? 'stores' : 'products'
  const [filters, setFilters] = useState<Filters>(() => readFilters(params))
  const [sheetOpen, setSheetOpen] = useState(() => params.get('filters') === '1')
  const debouncedQ = useDebounced(filters.q.trim(), 350)
  const minPrice = useDebounced(filters.minPrice, 500)
  const maxPrice = useDebounced(filters.maxPrice, 500)

  // Mirror filters into the URL (replace, so typing does not flood history).
  // The page number survives only while the filters are unchanged (first
  // render, shared link); any filter change starts again at page 1.
  const filterSignature = JSON.stringify([tab, debouncedQ, filters.category, filters.availability, minPrice, maxPrice, filters.sort])
  const lastSignature = useRef(filterSignature)
  useEffect(() => {
    const keepPage = lastSignature.current === filterSignature
    lastSignature.current = filterSignature
    const next = new URLSearchParams()
    if (tab === 'stores') next.set('tab', 'stores')
    if (debouncedQ) next.set('q', debouncedQ)
    if (filters.category) next.set('category', filters.category)
    if (filters.availability) next.set('availability', filters.availability)
    if (minPrice) next.set('min_price', minPrice)
    if (maxPrice) next.set('max_price', maxPrice)
    if (filters.sort !== 'newest') next.set('sort', filters.sort)
    setParams((current) => {
      const page = current.get('page')
      if (keepPage && page !== null) next.set('page', page)
      return next
    }, { replace: true })
  }, [filterSignature, tab, debouncedQ, filters.category, filters.availability, minPrice, maxPrice, filters.sort, setParams])

  const categories = useQuery({ queryKey: qk.categories, queryFn: listCategories, staleTime: 10 * 60_000 })
  const allCategories = useMemo(() => categories.data?.items ?? [], [categories.data])
  const topCategories = allCategories.filter((category) => category.is_active)
  const categoryName = useMemo(() => {
    const match = flatten(allCategories).find(({ node }) => node.slug === filters.category)
    return match ? localizedName(match.node.names, match.node.slug) : filters.category
  }, [allCategories, filters.category])

  const query = useMemo(() => ({
    q: debouncedQ || undefined,
    category: filters.category || undefined,
    include_subcategories: filters.category ? true : undefined,
    availability: (filters.availability || undefined) as Availability | undefined,
    min_price: toPrice(minPrice),
    max_price: toPrice(maxPrice),
    sort: filters.sort,
  }), [debouncedQ, filters.category, filters.availability, minPrice, maxPrice, filters.sort])

  const resultsAnchor = useRef<HTMLDivElement>(null)
  const products = usePagedList<ProductListItem>({
    queryKey: qk.products(query),
    fetchPage: (page) => listProducts({ ...query, page, limit: PAGE_SIZE }),
    enabled: tab === 'products',
  })

  const refined = query.q !== undefined || query.category !== undefined || query.availability !== undefined ||
    query.min_price !== undefined || query.max_price !== undefined
  const trending = useQuery({
    queryKey: qk.collection('trending'),
    queryFn: () => listCollection('trending', 12),
    enabled: tab === 'products' && !refined,
  })

  const patch = (next: Partial<Filters>) => setFilters((current) => ({ ...current, ...next }))
  const reset = () => setFilters((current) => ({ ...current, category: '', availability: '', minPrice: '', maxPrice: '', q: '' }))
  const setTab = (next: 'products' | 'stores') => {
    const copy = new URLSearchParams(params)
    if (next === 'stores') copy.set('tab', 'stores')
    else copy.delete('tab')
    copy.delete('page')
    setParams(copy, { replace: true })
  }

  const total = products.data !== undefined ? products.total : undefined
  const activeCount = [filters.category, filters.availability, filters.minPrice, filters.maxPrice].filter(Boolean).length
  const filterForm = <FilterForm filters={filters} categories={allCategories} onChange={patch} onReset={reset} />

  return (
    <div className="explore">
      <header className="page-head page-head--stack">
        <div>
          <h1>Explore</h1>
          <p>Browse every product and store on SiMBBiZ.</p>
        </div>
        <div className="explore-search">
          <div className="search-field" role="search">
            <Icon name="search" size={18} />
            <input
              type="search"
              value={filters.q}
              onChange={(event) => patch({ q: event.target.value })}
              placeholder={tab === 'stores' ? 'Search products (switch to Products)' : 'Search products'}
              aria-label="Search products"
              onFocus={() => { if (tab === 'stores') setTab('products') }}
            />
            {filters.q ? (
              <button type="button" className="search-field__action" aria-label="Clear search" onClick={() => patch({ q: '' })}>
                <Icon name="x" size={16} />
              </button>
            ) : null}
          </div>
        </div>
        <div className="segmented" role="tablist" aria-label="Explore">
          <button type="button" role="tab" aria-selected={tab === 'products'} onClick={() => setTab('products')}>Products</button>
          <button type="button" role="tab" aria-selected={tab === 'stores'} onClick={() => setTab('stores')}>Stores</button>
        </div>
      </header>

      {tab === 'stores' ? <StoresTab /> : (
        <div className="explore-layout">
          <aside className="explore-filters panel" aria-label="Filters">
            <div className="panel__head"><h2>Filters</h2>{activeCount > 0 ? <span className="text-faint text-xs">{activeCount} active</span> : null}</div>
            <div className="panel__body">{filterForm}</div>
          </aside>

          <div className="explore-results">
            <div className="toolbar">
              <button type="button" className="btn btn--secondary btn--sm explore-filter-btn" onClick={() => setSheetOpen(true)}>
                <Icon name="sliders" size={16} /> Filters{activeCount > 0 ? ` · ${activeCount}` : ''}
              </button>
              <div className="pill-row" role="group" aria-label="Sort products">
                {SORTS.map((option) => (
                  <button key={option.value} type="button" className="pill" aria-pressed={filters.sort === option.value} onClick={() => patch({ sort: option.value })}>
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {filters.category === '' && topCategories.length > 0 ? (
              <nav className="pill-row explore-categories" aria-label="Categories">
                {topCategories.map((category) => (
                  <button key={category.id} type="button" className="pill pill--soft" onClick={() => patch({ category: category.slug })}>
                    {localizedName(category.names, category.slug)}
                  </button>
                ))}
              </nav>
            ) : null}

            {activeCount > 0 || query.q ? (
              <div className="pill-row pill-row--wrap explore-active" aria-label="Active filters">
                {query.q ? <ActiveChip onRemove={() => patch({ q: '' })}>“{query.q}”</ActiveChip> : null}
                {filters.category ? <ActiveChip onRemove={() => patch({ category: '' })}>{categoryName}</ActiveChip> : null}
                {filters.availability ? <ActiveChip onRemove={() => patch({ availability: '' })}>{AVAILABILITY_LABELS[filters.availability as Availability] ?? filters.availability}</ActiveChip> : null}
                {filters.minPrice ? <ActiveChip onRemove={() => patch({ minPrice: '' })}>From {filters.minPrice}</ActiveChip> : null}
                {filters.maxPrice ? <ActiveChip onRemove={() => patch({ maxPrice: '' })}>Up to {filters.maxPrice}</ActiveChip> : null}
                <button type="button" className="section-link" onClick={reset}>Clear all</button>
              </div>
            ) : null}

            {!refined && (trending.data?.items.length ?? 0) > 0 ? (
              <section className="section" aria-labelledby="explore-trending">
                <SectionHead id="explore-trending" title="Trending now" subtitle="Most liked, saved and discussed this week" />
                <ProductGrid items={trending.data?.items ?? []} layout="rail" />
              </section>
            ) : null}

            <section className="section" aria-labelledby="explore-results-title">
              <div className="section-head">
                <div>
                  <h2 id="explore-results-title">{refined ? 'Results' : 'All products'}</h2>
                  {total !== undefined ? <p aria-live="polite">{total.toLocaleString()} {total === 1 ? 'product' : 'products'}</p> : null}
                </div>
              </div>
              {products.isPending ? (
                <ProductGridSkeleton count={8} />
              ) : products.isError ? (
                <ErrorBlock message="Products could not be loaded." onRetry={() => void products.refetch()} />
              ) : products.items.length === 0 ? (
                <EmptyBlock
                  icon="search"
                  title="No products match"
                  body="Try different keywords, widen the price range or clear the filters."
                  action={<button type="button" className="btn btn--secondary btn--sm" onClick={reset}>Clear filters</button>}
                />
              ) : (
                <>
                  <div ref={resultsAnchor} className="paged-list" aria-busy={products.isPlaceholderData || undefined}>
                    <ProductGrid items={products.items} />
                  </div>
                  <PagedListFooter
                    page={products.page}
                    totalPages={products.totalPages}
                    total={products.total}
                    pageSize={products.pageSize}
                    shown={products.items.length}
                    noun="products"
                    onChange={products.setPage}
                    anchor={resultsAnchor}
                    busy={products.isPlaceholderData}
                  />
                </>
              )}
            </section>
          </div>
        </div>
      )}

      <Drawer open={sheetOpen} onClose={() => setSheetOpen(false)} title="Filters" className="sheet">
        {filterForm}
        <button type="button" className="btn btn--primary btn--md btn--block" style={{ marginTop: 'var(--space-5)' }} onClick={() => setSheetOpen(false)}>
          Show results
        </button>
      </Drawer>
    </div>
  )
}
