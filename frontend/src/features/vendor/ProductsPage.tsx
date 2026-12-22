/**
 * Vendor product list for one store (TP-0503/0504 frontend): paginated,
 * status-filtered listing of the vendor's own products with links into the
 * product editor. Data: GET /vendor/stores/:storeId/products.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Card } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Select } from '../../components/FormControls.tsx'
import { EmptyState, ProductGridSkeleton } from '../../components/Feedback.tsx'
import { Pagination, SectionHeader } from '../../components/Navigation.tsx'
import { Icon } from '../../components/icons.tsx'
import { ApiError } from '../../app/api.ts'
import { getVendorStore, listCategories, listVendorProducts } from '../api.ts'
import {
  AVAILABILITY_LABELS,
  formatPrice,
  localizedName,
  PRODUCT_STATUS_LABELS,
  type CategoryNode,
  type ProductStatus,
  type VendorProduct,
  type VendorStore,
} from '../types.ts'

const COPY = {
  title: 'Products',
  back: 'Back to store',
  add: 'Add product',
  emptyTitle: 'No products yet',
  emptyBody: 'Create your first product listing for this store.',
  loadError: 'Could not load products.',
  retry: 'Retry',
  statusFilter: 'Filter by status',
  allStatuses: 'All statuses',
  colProduct: 'Product',
  colPrice: 'Price',
  colAvailability: 'Availability',
  colStatus: 'Status',
  colUpdated: 'Updated',
  edit: 'Edit',
  draftHint: 'Drafts are not visible to shoppers until published.',
} as const

const STATUS_FILTERS: (ProductStatus | '')[] = [
  '',
  'draft',
  'pending_review',
  'published',
  'rejected',
  'archived',
]

const PAGE_SIZE = 20

function statusBadgeVariant(status: ProductStatus): 'primary' | 'accent' | 'neutral' | 'danger' {
  if (status === 'published') return 'primary'
  if (status === 'pending_review') return 'accent'
  if (status === 'rejected' || status === 'suspended' || status === 'removed') return 'danger'
  return 'neutral'
}

export function ProductsPage() {
  const { storeId = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()

  const statusParam = searchParams.get('status') ?? ''
  const pageParam = Math.max(1, Number(searchParams.get('page') ?? '1') || 1)

  const [store, setStore] = useState<VendorStore | null>(null)
  const [categories, setCategories] = useState<Map<string, string>>(new Map())
  const [items, setItems] = useState<VendorProduct[]>([])
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Category id → display name map for the category column.
  useEffect(() => {
    let cancelled = false
    listCategories()
      .then((res) => {
        if (cancelled) return
        const map = new Map<string, string>()
        const walk = (nodes: CategoryNode[]) => {
          for (const node of nodes) {
            map.set(node.id, localizedName(node.names, node.slug))
            walk(node.children ?? [])
          }
        }
        walk(res.items)
        setCategories(map)
      })
      .catch(() => { /* category names are decorative; slugs still render */ })
    return () => { cancelled = true }
  }, [])

  // Store header loads once; product list reloads on filter/page changes.
  useEffect(() => {
    let cancelled = false
    getVendorStore(storeId)
      .then((s) => { if (!cancelled) setStore(s) })
      .catch(() => { /* header is decorative; the list still renders */ })
    return () => { cancelled = true }
  }, [storeId])

  const load = useCallback(() => {
    const status = (STATUS_FILTERS as string[]).includes(statusParam) ? (statusParam as ProductStatus) : undefined
    listVendorProducts(storeId, { ...(status ? { status } : {}), page: pageParam, limit: PAGE_SIZE })
      .then((page) => {
        setItems(page.items)
        setTotal(page.total)
        setTotalPages(page.total_pages)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : COPY.loadError))
      .finally(() => setLoading(false))
  }, [storeId, statusParam, pageParam])

  useEffect(() => { load() }, [load])

  const retry = () => {
    setLoading(true)
    setError(null)
    load()
  }

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value === '') next.delete(key)
    else next.set(key, value)
    setSearchParams(next)
  }

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header className="row row--between row--wrap" style={{ gap: '0.75rem' }}>
        <div>
          <h1>{COPY.title}{store ? ` — ${store.name}` : ''}</h1>
          <p className="muted small" style={{ marginTop: '0.25rem' }}>{COPY.draftHint}</p>
        </div>
        <div className="row" style={{ gap: '0.5rem' }}>
          <Link to={`/vendor/stores/${storeId}`} className="btn btn--ghost btn--sm">{COPY.back}</Link>
          <Link to={`/vendor/products/new?store=${storeId}`} className="btn btn--primary btn--sm">
            <Icon name="plus" size={16} /> {COPY.add}
          </Link>
        </div>
      </header>

      <div style={{ maxWidth: '16rem' }}>
        <Select
          label={COPY.statusFilter}
          value={statusParam}
          onChange={(e) => { setParam('status', e.target.value); setParam('page', '') }}
        >
          {STATUS_FILTERS.map((s) => (
            <option key={s} value={s}>{s === '' ? COPY.allStatuses : PRODUCT_STATUS_LABELS[s]}</option>
          ))}
        </Select>
      </div>

      {loading ? (
        <ProductGridSkeleton count={6} />
      ) : error !== null ? (
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <p role="alert" className="field__error">{error}</p>
            <Button variant="secondary" onClick={retry}>{COPY.retry}</Button>
          </div>
        </Card>
      ) : items.length === 0 ? (
        <EmptyState icon="package" title={COPY.emptyTitle} description={COPY.emptyBody} />
      ) : (
        <>
          <SectionHeader title={`${total} product${total === 1 ? '' : 's'}`} />
          <div className="stack" style={{ gap: '0.75rem' }}>
            {items.map((product) => (
              <Card key={product.id} interactive>
                <Link to={`/vendor/products/${product.id}`} className="card__body row row--between" style={{ gap: '1rem', textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="row" style={{ gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{product.name}</strong>
                      <Badge variant={statusBadgeVariant(product.status)}>{PRODUCT_STATUS_LABELS[product.status]}</Badge>
                    </div>
                    <p className="muted small" style={{ marginTop: '0.25rem' }}>
                      {formatPrice({ amount_minor: product.price_minor_units, currency: product.currency })}
                      {' · '}{AVAILABILITY_LABELS[product.availability]}
                      {product.category_id !== null ? ` · ${categories.get(product.category_id) ?? product.category_id.slice(0, 8)}` : ''}
                      {' · /'}{product.slug}
                    </p>
                  </div>
                  <span className="muted small" style={{ whiteSpace: 'nowrap' }}>
                    {product.updated_at ? new Date(product.updated_at).toLocaleDateString() : ''}
                  </span>
                </Link>
              </Card>
            ))}
          </div>
          <Pagination page={pageParam} totalPages={totalPages} onChange={(p) => setParam('page', String(p))} />
        </>
      )}
    </div>
  )
}
