/**
 * Explore page (T11): `/explore`.
 * Product grid over GET /products with category/price/availability/sort
 * filters, debounced text search (q), pagination, result count, and an
 * empty state with reset. Filters collapse into a drawer on small screens.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select, SearchInput } from '../../components/FormControls.tsx'
import { Drawer } from '../../components/Modal.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Pagination } from '../../components/Navigation.tsx'
import { listCategories, listProducts } from '../api.ts'
import type { Availability, CategoryNode, Page, ProductListItem } from '../types.ts'
import { localizedName } from '../types.ts'
import { ErrorBlock, ProductGrid } from '../catalogue/components.tsx'

const COPY = {
  title: 'Explore',
  subtitle: 'Find products and stores from local Cameroonian vendors.',
  searchPlaceholder: 'Search products, stores, or categories…',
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
  const [products, setProducts] = useState<Page<ProductListItem> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const debouncedQ = useDebounced(filters.q, 350)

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
    setLoading(true)
    setError(null)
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
      .then((data) => { if (!cancelled) setProducts(data) })
      .catch((err: unknown) => { if (!cancelled) setError(err) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [debouncedQ, filters.category, filters.minPrice, filters.maxPrice, filters.availability, filters.sort, filters.page, reloadKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])
  const resetFilters = useCallback(() => setFilters({ q: '', category: '', minPrice: '', maxPrice: '', availability: '', sort: 'newest', page: 1 }), [])
  const set = useCallback((patch: Partial<FilterState>) => setFilters((f) => ({ ...f, ...patch, page: 1 })), [])

  const hasActiveFilters =
    filters.q !== '' || filters.category !== '' || filters.minPrice !== '' ||
    filters.maxPrice !== '' || filters.availability !== '' || filters.sort !== 'newest'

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
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header>
        <h1>{COPY.title}</h1>
        <p className="muted" style={{ marginTop: '0.25rem' }}>{COPY.subtitle}</p>
      </header>

      <SearchInput
        value={filters.q}
        onChange={(e) => set({ q: e.target.value })}
        onClear={() => set({ q: '' })}
        placeholder={COPY.searchPlaceholder}
      />

      <div className="explore-layout">
        <aside className="filter-aside card" aria-label={COPY.filters}>
          <div className="card__body">{filterForm}</div>
        </aside>

        <section aria-label={COPY.title} className="stack" style={{ gap: '1rem' }}>
          <div className="row row--between row--wrap">
            <p className="muted small" role="status">
              {products ? COPY.resultCount(products.total) : '…'}
            </p>
            <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(true)}>
              <Icon name="filter" size={16} /> {COPY.filters}
            </Button>
          </div>

          {loading ? <ProductGridSkeleton count={8} /> : null}
          {!loading && error ? <ErrorBlock error={error} onRetry={retry} /> : null}
          {!loading && !error && products && products.items.length === 0 ? (
            <EmptyState
              icon="search"
              title={COPY.emptyTitle}
              description={COPY.emptyDescription}
              action={hasActiveFilters ? <Button variant="secondary" onClick={resetFilters}>{COPY.reset}</Button> : undefined}
            />
          ) : null}
          {!loading && !error && products && products.items.length > 0 ? <ProductGrid items={products.items} /> : null}

          {products && products.total_pages > 1 ? (
            <Pagination page={products.page} totalPages={products.total_pages} onChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
          ) : null}
        </section>
      </div>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={COPY.filters}>
        {filterForm}
        <div style={{ marginTop: '1rem' }}>
          <Button block onClick={() => setDrawerOpen(false)}>{COPY.apply}</Button>
        </div>
      </Drawer>
    </div>
  )
}
