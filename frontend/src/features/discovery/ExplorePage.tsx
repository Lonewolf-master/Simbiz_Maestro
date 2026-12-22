/**
 * Explore page (T11): `/explore`.
 * Product grid over GET /products with category/price/availability/sort
 * filters, debounced text search (q), pagination, result count, and an
 * empty state with reset. Filters collapse into a drawer on small screens.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { Drawer } from '../../components/Modal.tsx'
import { Icon } from '../../components/icons.tsx'
import { Pagination } from '../../components/Navigation.tsx'
import { listCategories, listProducts } from '../api.ts'
import type { Availability, CategoryNode, Page, ProductListItem } from '../types.ts'
import { localizedName } from '../types.ts'
import { ErrorBlock } from '../catalogue/components.tsx'
import { MaestroProductGrid } from './maestro.tsx'

const COPY = {
  eyebrow: 'THE LOCAL GOODS EDIT',
  title: 'Explore',
  subtitle: 'Good things, made close to home.',
  searchPlaceholder: 'Search products, stores or keywords...',
  featureKicker: 'MAESTRO’S PICK',
  featureTitle: 'Discover a little closer.',
  featureBody: 'Thoughtful finds from independent Cameroonian stores.',
  trendingTitle: 'Trending near you',
  itemsLabel: (n: number) => `${n} ${n === 1 ? 'item' : 'items'}`,
  filters: 'Filters',
  clearFilters: 'Clear filters',
  apply: 'Apply',
  categoryLabel: 'Category',
  allCategories: 'All categories',
  sortLabel: 'Sort by',
  sortNewest: 'Newest',
  sortPriceAsc: 'Price: low to high',
  sortPriceDesc: 'Price: high to low',
  availabilityLabel: 'Availability',
  anyAvailability: 'Any availability',
  minPrice: 'Min price (XAF)',
  maxPrice: 'Max price (XAF)',
  resultCount: (n: number) => `${n} ${n === 1 ? 'product' : 'products'}`,
  emptyTitle: 'No products match',
  emptyDescription: 'Try different keywords or clear the filters to see more.',
  reset: 'Reset filters',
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

interface FilterState {
  q: string
  category: string
  minPrice: string
  maxPrice: string
  availability: string
  sort: string
  page: number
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

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(t)
  }, [value, delayMs])
  return debounced
}

export function ExplorePage() {
  const [params, setParams] = useSearchParams()
  const [categories, setCategories] = useState<CategoryNode[]>([])
  const [filters, setFilters] = useState<FilterState>(() => ({
    q: params.get('q') ?? '',
    category: params.get('category') ?? '',
    minPrice: params.get('min_price') ?? '',
    maxPrice: params.get('max_price') ?? '',
    availability: params.get('availability') ?? '',
    sort: params.get('sort') ?? 'newest',
    page: 1,
  }))
  const [drawerOpen, setDrawerOpen] = useState(false)
  // Tagged-state pattern: the result carries the query key it belongs to, so
  // stale pages are derived-away instead of reset synchronously in the effect
  // (react-hooks/set-state-in-effect).
  const [reloadKey, setReloadKey] = useState(0)

  const debouncedQ = useDebounced(filters.q, 350)
  const [productState, setProductState] = useState<{
    key: string
    data?: Page<ProductListItem>
    error?: unknown
  } | null>(null)
  const queryKey = JSON.stringify({
    q: debouncedQ.trim(),
    category: filters.category,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    availability: filters.availability,
    sort: filters.sort,
    page: filters.page,
    reloadKey,
  })

  useEffect(() => {
    listCategories()
      .then((data) => setCategories(flattenCategories(data.items)))
      .catch(() => setCategories([]))
  }, [])

  // Keep the URL in sync so results are shareable.
  useEffect(() => {
    const next = new URLSearchParams()
    if (filters.q.trim()) next.set('q', filters.q.trim())
    if (filters.category) next.set('category', filters.category)
    if (filters.minPrice) next.set('min_price', filters.minPrice)
    if (filters.maxPrice) next.set('max_price', filters.maxPrice)
    if (filters.availability) next.set('availability', filters.availability)
    if (filters.sort !== 'newest') next.set('sort', filters.sort)
    setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ, filters.category, filters.minPrice, filters.maxPrice, filters.availability, filters.sort])

  useEffect(() => {
    let cancelled = false
    const min = filters.minPrice.trim() === '' ? undefined : Number(filters.minPrice)
    const max = filters.maxPrice.trim() === '' ? undefined : Number(filters.maxPrice)
    listProducts({
      q: debouncedQ.trim() || undefined,
      category: filters.category || undefined,
      include_subcategories: filters.category ? true : undefined,
      sort: filters.sort as 'newest' | 'price_asc' | 'price_desc',
      availability: (filters.availability || undefined) as Availability | undefined,
      min_price: Number.isFinite(min) ? min : undefined,
      max_price: Number.isFinite(max) ? max : undefined,
      page: filters.page,
      limit: 24,
    })
      .then((data) => { if (!cancelled) setProductState({ key: queryKey, data }) })
      .catch((err: unknown) => { if (!cancelled) setProductState({ key: queryKey, error: err }) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- queryKey encodes every input
  }, [queryKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])
  const current = productState !== null && productState.key === queryKey ? productState : null
  const products = current?.data ?? null
  const loading = current === null
  const error = current !== null && 'error' in current ? current.error : null
  const resetFilters = useCallback(() => setFilters({ q: '', category: '', minPrice: '', maxPrice: '', availability: '', sort: 'newest', page: 1 }), [])
  const set = useCallback((patch: Partial<FilterState>) => setFilters((f) => ({ ...f, ...patch, page: 1 })), [])

  const hasActiveFilters =
    filters.q !== '' || filters.category !== '' || filters.minPrice !== '' ||
    filters.maxPrice !== '' || filters.availability !== '' || filters.sort !== 'newest'

  const activeCategory = categories.find((cat) => cat.slug === filters.category)
  const gridTitle = activeCategory ? localizedName(activeCategory.names, activeCategory.slug) : COPY.trendingTitle

  const filterForm = useMemo(() => (
    <div className="filter-panel">
      <div>
        <span className="field__label">{COPY.categoryLabel}</span>
        <Select value={filters.category} onChange={(e) => set({ category: e.target.value })} aria-label={COPY.categoryLabel}>
          <option value="">{COPY.allCategories}</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.slug}>{localizedName(cat.names, cat.slug)}</option>
          ))}
        </Select>
      </div>
      <div>
        <span className="field__label">{COPY.sortLabel}</span>
        <Select value={filters.sort} onChange={(e) => set({ sort: e.target.value })} aria-label={COPY.sortLabel}>
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Select>
      </div>
      <div>
        <span className="field__label">{COPY.availabilityLabel}</span>
        <Select value={filters.availability} onChange={(e) => set({ availability: e.target.value })} aria-label={COPY.availabilityLabel}>
          {AVAILABILITY_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Select>
      </div>
      <div className="row" style={{ gap: '0.5rem' }}>
        <Input label={COPY.minPrice} type="number" min={0} inputMode="numeric" value={filters.minPrice} onChange={(e) => set({ minPrice: e.target.value })} />
        <Input label={COPY.maxPrice} type="number" min={0} inputMode="numeric" value={filters.maxPrice} onChange={(e) => set({ maxPrice: e.target.value })} />
      </div>
      <Button variant="secondary" size="sm" onClick={resetFilters}>{COPY.clearFilters}</Button>
    </div>
  ), [filters, categories, set, resetFilters])

  return (
    <div>
      <div className="page-heading">
        <p className="eyebrow">{COPY.eyebrow}</p>
        <h1>{COPY.title}</h1>
        <p>{COPY.subtitle}</p>
      </div>

      <div className="search-bar" style={{ marginBottom: 14 }}>
        <Icon name="search" size={19} />
        <input
          value={filters.q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder={COPY.searchPlaceholder}
          aria-label={COPY.searchPlaceholder}
        />
        <button type="button" aria-label={COPY.filters} onClick={() => setDrawerOpen(true)}>
          <Icon name="sliders" size={19} />
        </button>
      </div>

      {categories.length > 0 ? (
        <div className="category-rail" role="list">
          <button
            type="button"
            role="listitem"
            className={`category-chip${filters.category === '' ? ' selected' : ''}`}
            onClick={() => set({ category: '' })}
          >
            {COPY.allCategories}
          </button>
          {categories.slice(0, 12).map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="listitem"
              className={`category-chip${filters.category === cat.slug ? ' selected' : ''}`}
              onClick={() => set({ category: cat.slug })}
            >
              {localizedName(cat.names, cat.slug)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="explore-feature">
        <div><Icon name="sparkles" size={17} /><span>{COPY.featureKicker}</span></div>
        <strong>{COPY.featureTitle}</strong>
        <p>{COPY.featureBody}</p>
      </div>

      <div className="section-heading explore-title">
        <h2>{gridTitle}</h2>
        <span>{products ? COPY.itemsLabel(products.total) : '…'}</span>
      </div>
      {hasActiveFilters ? (
        <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '-6px 0 10px' }}>
          <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(true)}>
            <Icon name="filter" size={16} /> {COPY.filters}
          </Button>
        </div>
      ) : null}

      {loading ? (
        <div className="product-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="product-card" style={{ aspectRatio: '0.84' }} />
          ))}
        </div>
      ) : null}
      {!loading && error ? <ErrorBlock error={error} onRetry={retry} /> : null}
      {!loading && !error && products && products.items.length === 0 ? (
        <div className="empty-state">
          <Icon name="search" size={26} />
          <strong>{COPY.emptyTitle}</strong>
          <p>{COPY.emptyDescription}</p>
          {hasActiveFilters ? (
            <button type="button" className="text-link" onClick={resetFilters}>{COPY.reset}</button>
          ) : null}
        </div>
      ) : null}
      {!loading && !error && products && products.items.length > 0 ? <MaestroProductGrid items={products.items} /> : null}

      {products && products.total_pages > 1 ? (
        <div style={{ marginTop: '1.25rem' }}>
          <Pagination page={products.page} totalPages={products.total_pages} onChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
        </div>
      ) : null}

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={COPY.filters}>
        {filterForm}
        <div style={{ marginTop: '1rem' }}>
          <Button block onClick={() => setDrawerOpen(false)}>{COPY.apply}</Button>
        </div>
      </Drawer>
    </div>
  )
}
