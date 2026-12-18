/**
 * Category page (T11): `/category/:slug`.
 * Header from `GET /categories/:slug`, product grid from `GET /products`
 * with category/include_subcategories + price/availability/sort filters.
 * Filterable attribute definitions are rendered as typed controls but kept
 * disabled: attribute-value public filtering is deferred backend-side
 * (TODO-0050) — the API rejects unknown params, so we do not fake it.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { Drawer } from '../../components/Modal.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Pagination } from '../../components/Navigation.tsx'
import { getCategory, listProducts } from '../api.ts'
import type { Availability, CategoryDetail, Page, ProductListItem } from '../types.ts'
import { localizedName } from '../types.ts'
import { ErrorBlock, ProductGrid } from './components.tsx'
import { ApiError } from '../../app/api.ts'

const COPY = {
  products: 'products',
  filters: 'Filters',
  clearFilters: 'Clear filters',
  apply: 'Apply',
  categoryError: 'This category could not be found.',
  sortLabel: 'Sort by',
  sortNewest: 'Newest',
  sortPriceAsc: 'Price: low to high',
  sortPriceDesc: 'Price: high to low',
  availabilityLabel: 'Availability',
  anyAvailability: 'Any availability',
  minPrice: 'Min price (XAF)',
  maxPrice: 'Max price (XAF)',
  attrComingSoon: 'Attribute filters are coming soon.',
  includeSubcategories: 'Include subcategories',
  resultCount: (n: number) => `${n} ${n === 1 ? 'product' : 'products'}`,
  emptyTitle: 'No products in this category yet',
  emptyDescription: 'Vendors have not listed anything here yet. Check back soon or browse other categories.',
  browseAll: 'Browse all products',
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
  minPrice: string
  maxPrice: string
  availability: string
  sort: string
  includeSubs: boolean
  page: number
}

const DEFAULT_FILTERS: FilterState = {
  minPrice: '',
  maxPrice: '',
  availability: '',
  sort: 'newest',
  includeSubs: true,
  page: 1,
}

function FiltersForm({
  filters,
  onChange,
  category,
  onReset,
}: {
  filters: FilterState
  onChange: (next: FilterState) => void
  category: CategoryDetail | null
  onReset: () => void
}) {
  const set = (patch: Partial<FilterState>) => onChange({ ...filters, ...patch, page: 1 })
  return (
    <div className="filter-panel">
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
        <Input
          label={COPY.minPrice}
          type="number"
          min={0}
          inputMode="numeric"
          value={filters.minPrice}
          onChange={(e) => set({ minPrice: e.target.value })}
        />
        <Input
          label={COPY.maxPrice}
          type="number"
          min={0}
          inputMode="numeric"
          value={filters.maxPrice}
          onChange={(e) => set({ maxPrice: e.target.value })}
        />
      </div>
      <label className="row small" style={{ gap: '0.5rem', cursor: 'pointer' }}>
        <input
          type="checkbox"
          checked={filters.includeSubs}
          onChange={(e) => set({ includeSubs: e.target.checked })}
        />
        {COPY.includeSubcategories}
      </label>
      {category && category.filterable_attributes.length > 0 ? (
        <div className="stack" style={{ gap: '0.5rem' }}>
          <span className="field__label">{COPY.filters}</span>
          {category.filterable_attributes.map((attr) => (
            <Input
              key={attr.key}
              label={localizedName(attr.label, attr.key)}
              disabled
              hint={COPY.attrComingSoon}
            />
          ))}
        </div>
      ) : null}
      <div className="row" style={{ gap: '0.5rem' }}>
        <Button variant="secondary" size="sm" onClick={onReset}>
          {COPY.clearFilters}
        </Button>
      </div>
    </div>
  )
}

export function CategoryPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const [category, setCategory] = useState<CategoryDetail | null>(null)
  const [categoryError, setCategoryError] = useState<ApiError | Error | null>(null)
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [products, setProducts] = useState<Page<ProductListItem> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<ApiError | Error | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  // Category metadata (name, children, attribute defs).
  useEffect(() => {
    let cancelled = false
    setCategory(null)
    setCategoryError(null)
    getCategory(slug)
      .then((data) => { if (!cancelled) setCategory(data) })
      .catch((err: unknown) => { if (!cancelled) setCategoryError(err instanceof Error ? err : new Error(String(err))) })
    return () => { cancelled = true }
  }, [slug])

  // Product grid.
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    const min = filters.minPrice.trim() === '' ? undefined : Number(filters.minPrice)
    const max = filters.maxPrice.trim() === '' ? undefined : Number(filters.maxPrice)
    listProducts({
      category: slug,
      include_subcategories: filters.includeSubs,
      sort: filters.sort as 'newest' | 'price_asc' | 'price_desc',
      availability: (filters.availability || undefined) as Availability | undefined,
      min_price: Number.isFinite(min) ? min : undefined,
      max_price: Number.isFinite(max) ? max : undefined,
      page: filters.page,
      limit: 24,
    })
      .then((data) => { if (!cancelled) setProducts(data) })
      .catch((err: unknown) => { if (!cancelled) setError(err instanceof Error ? err : new Error(String(err))) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [slug, filters, reloadKey])

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])
  const resetFilters = useCallback(() => setFilters(DEFAULT_FILTERS), [])

  const title = category ? localizedName(category.names, slug) : slug
  const hasActiveFilters =
    filters.minPrice !== '' || filters.maxPrice !== '' || filters.availability !== '' || !filters.includeSubs || filters.sort !== 'newest'

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header>
        <nav className="small muted" aria-label="Breadcrumb">
          <Link to="/explore">{COPY.browseAll}</Link>
          {' / '}
          <span>{title}</span>
        </nav>
        <h1 style={{ marginTop: '0.25rem' }}>{title}</h1>
        {category?.description ? <p className="muted" style={{ marginTop: '0.25rem' }}>{category.description}</p> : null}
        {category && category.children.length > 0 ? (
          <div className="row row--wrap" style={{ marginTop: '0.75rem' }}>
            {category.children.map((child) => (
              <Link key={child.id} to={`/category/${child.slug}`} className="chip" style={{ textDecoration: 'none' }}>
                {localizedName(child.names, child.slug)}
              </Link>
            ))}
          </div>
        ) : null}
      </header>

      {categoryError ? (
        <EmptyState icon="grid" title={COPY.categoryError} action={<Link to="/explore" className="btn btn--secondary btn--md">{COPY.browseAll}</Link>} />
      ) : null}

      <div className="explore-layout">
        <aside className="filter-aside card" aria-label={COPY.filters}>
          <div className="card__body">
            <FiltersForm filters={filters} onChange={setFilters} category={category} onReset={resetFilters} />
          </div>
        </aside>

        <section aria-label={title} className="stack" style={{ gap: '1rem' }}>
          <div className="row row--between row--wrap">
            <p className="muted small" role="status">
              {products ? COPY.resultCount(products.total) : '…'}
              {hasActiveFilters ? (
                <>
                  {' · '}
                  <button type="button" className="btn btn--ghost btn--sm" onClick={resetFilters}>
                    {COPY.clearFilters}
                  </button>
                </>
              ) : null}
            </p>
            <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(true)}>
              <Icon name="filter" size={16} /> {COPY.filters}
            </Button>
          </div>

          {loading ? <ProductGridSkeleton count={8} /> : null}
          {!loading && error ? <ErrorBlock error={error} onRetry={retry} /> : null}
          {!loading && !error && products && products.items.length === 0 ? (
            <EmptyState
              icon="package"
              title={COPY.emptyTitle}
              description={hasActiveFilters
                ? 'Try clearing the filters to see everything in this category.'
                : COPY.emptyDescription}
              action={
                <div className="row" style={{ gap: '0.5rem', justifyContent: 'center' }}>
                  {hasActiveFilters ? (
                    <Button variant="secondary" onClick={resetFilters}>{COPY.clearFilters}</Button>
                  ) : null}
                  <Link to="/explore" className="btn btn--primary btn--md">{COPY.browseAll}</Link>
                </div>
              }
            />
          ) : null}
          {!loading && !error && products && products.items.length > 0 ? <ProductGrid items={products.items} /> : null}

          {products && products.total_pages > 1 ? (
            <Pagination page={products.page} totalPages={products.total_pages} onChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
          ) : null}
        </section>
      </div>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={COPY.filters}>
        <FiltersForm
          filters={filters}
          onChange={(next) => { setFilters(next); setDrawerOpen(false) }}
          category={category}
          onReset={() => { resetFilters(); setDrawerOpen(false) }}
        />
        <div style={{ marginTop: '1rem' }}>
          <Button block onClick={() => setDrawerOpen(false)}>{COPY.apply}</Button>
        </div>
      </Drawer>
    </div>
  )
}
