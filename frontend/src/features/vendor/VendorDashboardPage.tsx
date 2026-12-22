/**
 * Vendor dashboard (TP-0403): overview of the vendor profile, stores, and
 * published-product totals, with entry points into store management and the
 * product catalogue. All data comes from GET /vendor/dashboard.
 *
 * Scope notes (honest states):
 * - Sub-store creation is not offered: it is gated by the `feature.substores`
 *   platform flag pending the pilot placement decision (TODO-0005).
 * - Store publish requires an active vendor + `store.publish` permission; the
 *   API enforces both, the UI surfaces the resulting errors.
 */

import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { LoadingBlock, EmptyState } from '../../components/Feedback.tsx'
import { SectionHeader } from '../../components/Navigation.tsx'
import { Icon } from '../../components/icons.tsx'
import { ApiError } from '../../app/api.ts'
import { getVendorDashboard } from '../api.ts'
import { STORE_STATUS_LABELS, type VendorDashboard } from '../types.ts'

const COPY = {
  title: 'Vendor studio',
  subtitle: 'Manage your stores and product listings.',
  totalsStores: 'Stores',
  totalsPublished: 'Published products',
  productsCta: 'Products',
  manageStore: 'Manage store',
  addProduct: 'Add product',
  onboardingCta: 'Complete vendor profile',
  emptyTitle: 'No stores yet',
  emptyBody: 'Your vendor account does not have a store yet. Finish onboarding to create your main store.',
  loadError: 'Could not load your vendor dashboard.',
  retry: 'Retry',
  mainBadge: 'Main store',
  viewPublic: 'View public page',
  unpublishedNote: 'Only published products are visible to shoppers.',
} as const

export function VendorDashboardPage() {
  const [dashboard, setDashboard] = useState<VendorDashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // States are only set inside async callbacks; `loading` starts true and the
  // retry button re-arms it from an event handler (react-hooks/set-state-in-effect).
  const load = useCallback(() => {
    getVendorDashboard()
      .then((d) => {
        setDashboard(d)
        setError(null)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : COPY.loadError))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { load() }, [load])

  const retry = () => {
    setLoading(true)
    setError(null)
    load()
  }

  if (loading && dashboard === null) {
    return <div className="page"><LoadingBlock label="Loading your studio…" /></div>
  }

  if (error !== null || dashboard === null) {
    return (
      <div className="page">
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <p role="alert" className="field__error">{error ?? COPY.loadError}</p>
            <Button variant="secondary" onClick={retry}>{COPY.retry}</Button>
          </div>
        </Card>
      </div>
    )
  }

  const { vendor, stores, totals } = dashboard

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header>
        <h1>{COPY.title}</h1>
        <p className="muted" style={{ marginTop: '0.25rem' }}>{COPY.subtitle}</p>
      </header>

      <section aria-label="Overview" className="row row--wrap" style={{ gap: '1rem' }}>
        <Card className="" style={{ flex: '1 1 12rem' }}>
          <div className="card__body">
            <p className="muted small">{COPY.totalsStores}</p>
            <p style={{ fontSize: 'var(--text-2xl)', fontWeight: 700 }}>{totals.stores}</p>
          </div>
        </Card>
        <Card style={{ flex: '1 1 12rem' }}>
          <div className="card__body">
            <p className="muted small">{COPY.totalsPublished}</p>
            <p style={{ fontSize: 'var(--text-2xl)', fontWeight: 700 }}>{totals.published_products}</p>
          </div>
        </Card>
        <Card style={{ flex: '2 1 20rem' }}>
          <div className="card__body row row--between" style={{ gap: '1rem' }}>
            <div>
              <strong>{vendor.business_name}</strong>
              <p className="card__subtitle" style={{ marginTop: '0.25rem' }}>
                Status: {vendor.status} · Verification: {vendor.verification_status}
              </p>
            </div>
            {vendor.status !== 'active' ? (
              <Link to="/vendor/onboarding" className="btn btn--secondary btn--sm">{COPY.onboardingCta}</Link>
            ) : null}
          </div>
        </Card>
      </section>

      <section aria-label="Stores">
        <SectionHeader title="Stores" />
        {stores.length === 0 ? (
          <EmptyState icon="store" title={COPY.emptyTitle} description={COPY.emptyBody} />
        ) : (
          <div className="stack" style={{ gap: '1rem' }}>
            {stores.map((store) => (
              <Card key={store.id}>
                <div className="card__body stack" style={{ gap: '0.75rem' }}>
                  <div className="row row--between row--wrap" style={{ gap: '0.5rem' }}>
                    <div className="row" style={{ gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 'var(--text-lg)' }}>{store.name}</strong>
                      {store.is_main ? <Badge variant="primary">{COPY.mainBadge}</Badge> : null}
                      <Badge variant={store.status === 'active' ? 'primary' : 'neutral'}>
                        {STORE_STATUS_LABELS[store.status] ?? store.status}
                      </Badge>
                    </div>
                    <span className="muted small">/{store.slug}</span>
                  </div>
                  <p className="muted small">
                    {store.published_product_count ?? 0} published product(s)
                    {store.city ? ` · ${[store.area, store.city].filter(Boolean).join(', ')}` : ''}
                  </p>
                  <div className="row row--wrap" style={{ gap: '0.5rem' }}>
                    <Link to={`/vendor/stores/${store.id}`} className="btn btn--secondary btn--sm">
                      {COPY.manageStore}
                    </Link>
                    <Link to={`/vendor/stores/${store.id}/products`} className="btn btn--secondary btn--sm">
                      <Icon name="package" size={16} /> {COPY.productsCta}
                    </Link>
                    <Link to={`/vendor/products/new?store=${store.id}`} className="btn btn--primary btn--sm">
                      <Icon name="plus" size={16} /> {COPY.addProduct}
                    </Link>
                    {store.status === 'active' ? (
                      <a href={`/store/${store.slug}`} className="btn btn--ghost btn--sm" target="_blank" rel="noreferrer">
                        {COPY.viewPublic}
                      </a>
                    ) : null}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
        <p className="muted small" style={{ marginTop: '0.75rem' }}>{COPY.unpublishedNote}</p>
      </section>
    </div>
  )
}
