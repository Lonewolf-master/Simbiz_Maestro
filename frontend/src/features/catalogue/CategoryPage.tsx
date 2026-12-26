/**
 * Category page (T11 + TP-0603): `/category/:slug`.
 * Header from `GET /categories/:slug`, product grid from `GET /products`
 * with category/include_subcategories + price/availability/sort filters and
 * attribute-equality filters (`attr[key]=value`) rendered from the category's
 * filterable attribute definitions. Filter state lives in the URL query so
 * filtered views are shareable and survive reloads.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { Drawer } from '../../components/Modal.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Pagination } from '../../components/Navigation.tsx'
import { getCategory, listProducts } from '../api.ts'
import type { AttributeDefinition, Availability, CategoryDetail, Page, ProductListItem } from '../types.ts'
import { localizedName } from '../types.ts'
import { ErrorBlock, ProductGrid } from './components.tsx'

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
  anyValue: 'Any',
  yes: 'Yes',
  no: 'No',
  minPrice: 'Min price (XAF)',
  maxPrice: 'Max price (XAF)',
  includeSubcategories: 'Include subcategories',
  resultCount: (n: number) => `${n} ${n === 1 ? 'product' : 'products'}`,
  emptyTitle: 'No products in this category yet',
  emptyDescription: 'Vendors have not listed anything here yet. Check back soon or browse other categories.',
  emptyFiltered: 'Try clearing the filters to see everything in this category.',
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

const AVAILABILITY_VALUES: ReadonlySet<string> = new Set(
  AVAILABILITY_OPTIONS.map((o) => o.value).filter((v) => v !== ''),
)

interface FilterState {
  minPrice: string
  maxPrice: string
  availability: string
  sort: string
  includeSubs: boolean
  attrs: Record<string, string>
  page: number
}

const DEFAULT_FILTERS: FilterState = {
  minPrice: '',
  maxPrice: '',
  availability: '',
  sort: 'newest',
  includeSubs: true,
  attrs: {},
  page: 1,
}

function isAvailabilityValue(value: string): value is Availability {
  return AVAILABILITY_VALUES.has(value)
}

/** Parses the URL query into filter state (single source of truth). */
function filtersFromParams(params: URLSearchParams): FilterState {
  const attrs: Record<string, string> = {}
  for (const [key, value] of params.entries()) {
    const match = /^attr\[([a-z][a-z0-9_]*)\]$/.exec(key)
    if (match !== null && value !== '') attrs[match[1] as string] = value
  }
  const availability = params.get('availability') ?? ''
  const sort = params.get('sort') ?? 'newest'
  const page = Number(params.get('page') ?? '1')
  return {
    minPrice: params.get('min_price') ?? '',
    maxPrice: params.get('max_price') ?? '',
    availability: isAvailabilityValue(availability) ? availability : '',
    sort: SORT_OPTIONS.some((o) => o.value === sort) ? sort : 'newest',
    includeSubs: params.get('include_subcategories') !== 'false',
    attrs,
    page: Number.isInteger(page) && page > 0 ? page : 1,
  }
}

/** Serializes filter state back to URL params, omitting defaults. */
function paramsFromFilters(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams()
  if (filters.minPrice.trim() !== '') params.set('min_price', filters.minPrice.trim())
  if (filters.maxPrice.trim() !== '') params.set('max_price', filters.maxPrice.trim())
  if (filters.availability !== '') params.set('availability', filters.availability)
  if (filters.sort !== 'newest') params.set('sort', filters.sort)
  if (!filters.includeSubs) params.set('include_subcategories', 'false')
  for (const [key, value] of Object.entries(filters.attrs)) {
    if (value !== '') params.set(`attr[${key}]`, value)
  }
  if (filters.page > 1) params.set('page', String(filters.page))
  return params
}

function FiltersForm({
  filters,
  onChange,
  filterableAttributes,
}: {
  filters: FilterState
  onChange: (next: FilterState) => void
  filterableAttributes: AttributeDefinition[]
}) {
  const set = (patch: Partial<FilterState>) => onChange({ ...filters, ...patch, page: 1 })
  const setAttr = (key: string, value: string) => {
    const attrs = { ...filters.attrs }
    if (value === '') delete attrs[key]
    else attrs[key] = value
    onChange({ ...filters, attrs, page: 1 })
  }

  const scalarAttributes = filterableAttributes.filter((attr) => attr.type !== 'list')

  return (
    <div className="filter-form">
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
      {scalarAttributes.length > 0 ? (
        <div className="stack" style={{ gap: '0.75rem' }}>
          <span className="field__label">{COPY.filters}</span>
          {scalarAttributes.map((attr) => (
            <AttributeFilterControl
              key={attr.key}
              attribute={attr}
              value={filters.attrs[attr.key] ?? ''}
              onChange={(value) => setAttr(attr.key, value)}
            />
          ))}
        </div>
      ) : null}
      <div>
        <Button variant="ghost" size="sm" onClick={() => onChange(DEFAULT_FILTERS)}>
          {COPY.clearFilters}
        </Button>
      </div>
    </div>
  )
}

/** One filterable attribute → typed control. Only scalar types are offered;
 * `list` attributes are excluded upstream (equality on lists is meaningless). */
function AttributeFilterControl({
  attribute,
  value,
  onChange,
}: {
  attribute: AttributeDefinition
  value: string
  onChange: (value: string) => void
}) {
  const label = localizedName(attribute.label ?? {}, attribute.key)
  if (attribute.type === 'enum' && Array.isArray(attribute.allowed_values) && attribute.allowed_values.length > 0) {
    return (
      <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{COPY.anyValue}</option>
        {attribute.allowed_values.map((v) => (
          <option key={String(v)} value={String(v)}>{String(v)}</option>
        ))}
      </Select>
    )
  }
  if (attribute.type === 'boolean') {
    return (
      <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        <option value="">{COPY.anyValue}</option>
        <option value="true">{COPY.yes}</option>
        <option value="false">{COPY.no}</option>
      </Select>
    )
  }
  return (
    <Input
      label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={attribute.unit ?? undefined}
    />
  )
}

type CategoryState =
  | { slug: string; data: CategoryDetail }
  | { slug: string; error: Error }

export function CategoryPage() {
  const { slug = '' } = useParams<{ slug: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const [categoryState, setCategoryState] = useState<CategoryState | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [productState, setProductState] = useState<{
    key: string
    data?: Page<ProductListItem>
    error?: Error
  } | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const filters = useMemo(() => filtersFromParams(searchParams), [searchParams])

  const updateFilters = useCallback(
    (next: FilterState) => {
      setSearchParams(paramsFromFilters(next), { replace: true })
    },
    [setSearchParams],
  )

  // Category metadata (name, children, attribute defs). State is tagged with
  // the slug it belongs to, so stale data is derived-away instead of reset
  // synchronously in the effect (react-hooks/set-state-in-effect).
  useEffect(() => {
    let cancelled = false
    getCategory(slug)
      .then((data) => { if (!cancelled) setCategoryState({ slug, data }) })
      .catch((err: unknown) => {
        if (!cancelled) setCategoryState({ slug, error: err instanceof Error ? err : new Error(String(err)) })
      })
    return () => { cancelled = true }
  }, [slug])

  const category = categoryState !== null && 'data' in categoryState && categoryState.slug === slug
    ? categoryState.data
    : null
  const categoryError = categoryState !== null && 'error' in categoryState && categoryState.slug === slug
    ? categoryState.error
    : null

  // Product grid — refetches whenever the URL-derived filters change. Same
  // tagged-state pattern: `key` embeds slug + filters + reload counter.
  const productQuery = useMemo(() => {
    const min = filters.minPrice.trim() === '' ? undefined : Number(filters.minPrice)
    const max = filters.maxPrice.trim() === '' ? undefined : Number(filters.maxPrice)
    return {
      category: slug,
      include_subcategories: filters.includeSubs,
      sort: filters.sort as 'newest' | 'price_asc' | 'price_desc',
      availability: isAvailabilityValue(filters.availability) ? filters.availability : undefined,
      min_price: Number.isFinite(min) ? min : undefined,
      max_price: Number.isFinite(max) ? max : undefined,
      attributes: filters.attrs,
      page: filters.page,
      limit: 24,
    }
  }, [slug, filters])
  const stateKey = `${JSON.stringify(productQuery)}#${reloadKey}`

  useEffect(() => {
    let cancelled = false
    listProducts(productQuery)
      .then((data) => { if (!cancelled) setProductState({ key: stateKey, data }) })
      .catch((err: unknown) => {
        if (!cancelled) setProductState({ key: stateKey, error: err instanceof Error ? err : new Error(String(err)) })
      })
    return () => { cancelled = true }
  }, [productQuery, stateKey])

  const current = productState !== null && productState.key === stateKey ? productState : null
  const products = current?.data ?? null
  const error = current?.error ?? null
  const loading = current === null

  const retry = useCallback(() => setReloadKey((k) => k + 1), [])
  const resetFilters = useCallback(() => updateFilters(DEFAULT_FILTERS), [updateFilters])

  const title = category ? localizedName(category.names, slug) : slug
  const hasActiveFilters =
    filters.minPrice !== ''
    || filters.maxPrice !== ''
    || filters.availability !== ''
    || !filters.includeSubs
    || filters.sort !== 'newest'
    || Object.keys(filters.attrs).length > 0

  const activeCount = [filters.minPrice, filters.maxPrice, filters.availability].filter(Boolean).length
    + Object.keys(filters.attrs).length + (filters.includeSubs ? 0 : 1)

  return (
    <div className="explore category-page">
      <nav className="pd-crumbs" aria-label="Breadcrumb">
        <Link to="/explore">Explore</Link>
        <Icon name="chevron-right" size={14} />
        <span aria-current="page">{title}</span>
      </nav>
      <header className="page-head page-head--stack">
        <div>
          <h1>{title}</h1>
          <p>{category?.description || 'Browse products from stores in this category.'}</p>
        </div>
      </header>

      {category && category.children.length > 0 ? (
        <nav className="pill-row explore-categories" aria-label="Subcategories">
          {category.children.map((child) => (
            <Link key={child.id} to={`/category/${child.slug}`} className="pill pill--soft">
              {localizedName(child.names, child.slug)}
            </Link>
          ))}
        </nav>
      ) : null}

      {categoryError ? (
        <EmptyState icon="grid" title={COPY.categoryError} action={<Link to="/explore" className="btn btn--secondary btn--md">{COPY.browseAll}</Link>} />
      ) : null}

      <div className="explore-layout">
        <aside className="explore-filters panel" aria-label={COPY.filters}>
          <div className="panel__head"><h2>{COPY.filters}</h2>{activeCount > 0 ? <span className="text-faint text-xs">{activeCount} active</span> : null}</div>
          <div className="panel__body">
            <FiltersForm
              filters={filters}
              onChange={updateFilters}
              filterableAttributes={category?.filterable_attributes ?? []}
            />
          </div>
        </aside>

        <section aria-label={title} className="explore-results">
          <div className="toolbar">
            <button type="button" className="btn btn--secondary btn--sm explore-filter-btn" onClick={() => setDrawerOpen(true)}>
              <Icon name="sliders" size={16} /> {COPY.filters}{activeCount > 0 ? ` · ${activeCount}` : ''}
            </button>
            <div className="pill-row" role="group" aria-label={COPY.sortLabel}>
              {SORT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="pill"
                  aria-pressed={filters.sort === option.value}
                  onClick={() => updateFilters({ ...filters, sort: option.value, page: 1 })}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="section-head">
            <div>
              <h2>{products ? COPY.resultCount(products.total) : 'Products'}</h2>
            </div>
            {hasActiveFilters ? <button type="button" className="section-link text-btn" onClick={resetFilters}>{COPY.clearFilters}</button> : null}
          </div>

          {loading ? <ProductGridSkeleton count={8} /> : null}
          {!loading && error ? <ErrorBlock error={error} onRetry={retry} /> : null}
          {!loading && !error && products && products.items.length === 0 ? (
            <EmptyState
              icon="package"
              title={COPY.emptyTitle}
              description={hasActiveFilters ? COPY.emptyFiltered : COPY.emptyDescription}
              action={
                <div className="not-found__actions">
                  {hasActiveFilters ? (
                    <Button variant="secondary" onClick={resetFilters}>{COPY.clearFilters}</Button>
                  ) : null}
                  <Link to="/explore" className="btn btn--secondary btn--md">{COPY.browseAll}</Link>
                </div>
              }
            />
          ) : null}
          {!loading && !error && products && products.items.length > 0 ? <ProductGrid items={products.items} /> : null}

          {products && products.total_pages > 1 ? (
            <Pagination page={products.page} totalPages={products.total_pages} onChange={(p) => updateFilters({ ...filters, page: p })} />
          ) : null}
        </section>
      </div>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title={COPY.filters}>
        <FiltersForm
          filters={filters}
          onChange={updateFilters}
          filterableAttributes={category?.filterable_attributes ?? []}
        />
        <div style={{ marginTop: '1rem' }}>
          <Button variant="solid" block onClick={() => setDrawerOpen(false)}>{COPY.apply}</Button>
        </div>
      </Drawer>
    </div>
  )
}
