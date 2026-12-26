/**
 * Studio overview (`/vendor`) — KPIs for the vendor, performance insights
 * (charts, funnel, followers, ratings, catalogue health), a launch checklist
 * for the active store, quick actions, recent products and live statuses.
 */

import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Icon, type IconName } from '../../components/icons.tsx'
import { Avatar, EmptyBlock } from '../../components/ui.tsx'
import { compactNumber, timeAgo } from '../../components/format.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { useAuth } from '../../app/auth-context.ts'
import { qk } from '../../app/query.ts'
import { listVendorPosts, listVendorProducts } from '../api.ts'
import { formatPrice, PRODUCT_STATUS_LABELS } from '../types.ts'
import { InsightsSection } from './insights/InsightsSection.tsx'

function Kpi({ label, value, icon, to, hint }: { label: string; value: number; icon: IconName; to?: string; hint?: string }) {
  const body = (
    <>
      <span className="kpi__icon"><Icon name={icon} size={18} /></span>
      <span className="kpi__label">{label}</span>
      <strong className="kpi__value nums">{compactNumber(value)}</strong>
      {hint ? <span className="kpi__hint">{hint}</span> : null}
    </>
  )
  return to ? <Link to={to} className="kpi">{body}</Link> : <div className="kpi">{body}</div>
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

export function StudioOverviewPage() {
  const vendor = useVendor()
  const { user } = useAuth()
  const store = vendor.activeStore
  const totals = vendor.totals
  const storeId = store?.id ?? ''

  const recent = useQuery({
    queryKey: [...qk.vendorProducts(storeId), 'recent'],
    queryFn: () => listVendorProducts(storeId, { page: 1, limit: 5 }),
    enabled: store !== null,
  })
  const statuses = useQuery({
    queryKey: [...qk.vendorPosts(storeId, 'status'), 'active'],
    queryFn: () => listVendorPosts(storeId, 1, 20, { placement: 'status', active: true }),
    enabled: store !== null,
  })
  const posts = useQuery({
    queryKey: [...qk.vendorPosts(storeId), 'recent'],
    queryFn: () => listVendorPosts(storeId, 1, 3),
    enabled: store !== null,
  })

  if (vendor.status === 'loading' || store === null) {
    return (
      <div className="studio-page">
        <div className="kpi-grid">{Array.from({ length: 4 }, (_, index) => <div key={index} className="kpi shimmer" style={{ height: 120 }} />)}</div>
      </div>
    )
  }

  const checklist: { done: boolean; label: string; to: string }[] = [
    { done: store.logo_url != null, label: 'Add a store logo', to: `/vendor/stores/${store.id}` },
    { done: Boolean(store.description && store.city), label: 'Describe your store and location', to: `/vendor/stores/${store.id}` },
    { done: (store.total_product_count ?? 0) > 0, label: 'Create your first product', to: '/vendor/products/new' },
    { done: store.is_public, label: store.status === 'pending' ? 'Wait for store approval' : 'Publish your store', to: `/vendor/stores/${store.id}` },
    { done: (posts.data?.items.length ?? 0) > 0, label: 'Share a post or status', to: '/create/post' },
  ]
  const remaining = checklist.filter((item) => !item.done).length
  // Greet the signed-in owner (their account name), never the business
  // record: the business name describes the company, not the person.
  const ownerName = user?.display_name.trim().split(/\s+/)[0] || null
  const businessName = vendor.vendor?.business_name ?? null
  const statusItems = statuses.data?.items ?? []

  return (
    <div className="studio-page">
      <header className="studio-head">
        <div>
          <p className="eyebrow">Overview</p>
          <h1>{greeting()}{ownerName ? `, ${ownerName}` : ''}</h1>
          <p>
            Here is how <strong>{store.name}</strong> is doing
            {businessName && businessName !== store.name ? <> · {businessName}</> : null}.
          </p>
        </div>
        <div className="studio-head__actions">
          <Link to="/create/status" className="btn btn--secondary btn--md"><Icon name="circle-dashed" size={16} /> Status</Link>
          <Link to="/vendor/products/new" className="btn btn--primary btn--md"><Icon name="plus" size={16} /> Add product</Link>
        </div>
      </header>

      {store.status === 'pending' ? (
        <div className="studio-banner" role="status">
          <Icon name="clock" size={18} />
          <div>
            <strong>{store.name} is waiting for approval.</strong>
            <p>A SiMBBiZ administrator reviews every new store. Set up your profile and draft products meanwhile; publishing products and sharing posts opens once it is approved.</p>
          </div>
          <Link to={`/vendor/stores/${store.id}`} className="btn btn--secondary btn--sm">Store settings</Link>
        </div>
      ) : store.status === 'suspended' || store.status === 'closed' ? (
        <div className="studio-banner studio-banner--danger" role="status">
          <Icon name="alert" size={18} />
          <div>
            <strong>{store.name} is {store.status === 'suspended' ? 'suspended' : 'closed'} by an administrator.</strong>
            <p>
              It is hidden from the public
              {store.status === 'suspended' && store.suspended_until !== null ? ` until ${new Date(store.suspended_until).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.
              {store.status_reason !== null ? ` Reason: ${store.status_reason}` : ''}
            </p>
          </div>
          <Link to={`/vendor/stores/${store.id}`} className="btn btn--secondary btn--sm">Details</Link>
        </div>
      ) : null}

      {vendor.vendor !== null && vendor.vendor.status !== 'active' ? (
        <div className="studio-banner" role="status">
          <Icon name="clock" size={18} />
          <div>
            <strong>Your vendor account is {vendor.vendor.status}.</strong>
            <p>You can prepare products now; publishing opens once your account is approved.</p>
          </div>
          <Link to="/vendor/onboarding" className="btn btn--secondary btn--sm">View application</Link>
        </div>
      ) : null}

      <section className="kpi-grid" aria-label="Key figures">
        <Kpi label="Published products" value={totals?.published_products ?? 0} icon="package" to="/vendor/products?status=published" />
        <Kpi label="Drafts" value={totals?.draft_products ?? 0} icon="file-text" to="/vendor/products?status=draft" />
        <Kpi label="In review" value={totals?.pending_products ?? 0} icon="clock" to="/vendor/products?status=pending_review" />
        <Kpi label="Followers" value={totals?.followers ?? store.follower_count ?? 0} icon="users" hint="Across all your stores" />
      </section>

      <InsightsSection />

      <div className="studio-columns">
        <section className="studio-card" aria-labelledby="recent-products">
          <div className="studio-card__head">
            <h2 id="recent-products">Recent products</h2>
            <Link to="/vendor/products" className="section-link">All products <Icon name="chevron-right" size={16} /></Link>
          </div>
          {recent.isPending ? (
            <div className="studio-list">{Array.from({ length: 3 }, (_, index) => <div key={index} className="studio-row shimmer" style={{ height: 64 }} />)}</div>
          ) : (recent.data?.items.length ?? 0) === 0 ? (
            <EmptyBlock icon="package" title="No products yet" body="Add photos, a price and a description — it takes about two minutes." action={<Link to="/vendor/products/new" className="btn btn--primary btn--sm">Add your first product</Link>} />
          ) : (
            <ul className="studio-list">
              {recent.data?.items.map((product) => (
                <li key={product.id}>
                  <Link to={`/vendor/products/${product.id}`} className="studio-row">
                    <span className="studio-thumb">
                      {product.image_url ? <img src={product.image_url} alt="" /> : <Icon name="image" size={18} />}
                    </span>
                    <span className="studio-row__main">
                      <strong>{product.name}</strong>
                      <small>{formatPrice({ amount_minor: product.price_minor_units, currency: product.currency })} · updated {timeAgo(product.updated_at)}</small>
                    </span>
                    <span className={`chip chip--${product.status}`}>{PRODUCT_STATUS_LABELS[product.status] ?? product.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="studio-stack">
          <section className="studio-card" aria-labelledby="checklist-title">
            <div className="studio-card__head">
              <h2 id="checklist-title">Launch checklist</h2>
              <span className="text-faint text-sm">{remaining === 0 ? 'All done' : `${checklist.length - remaining}/${checklist.length}`}</span>
            </div>
            <div className="progress" aria-hidden="true"><span style={{ width: `${((checklist.length - remaining) / checklist.length) * 100}%` }} /></div>
            <ul className="checklist">
              {checklist.map((item) => (
                <li key={item.label} className={item.done ? 'done' : ''}>
                  <Icon name={item.done ? 'check-circle' : 'circle-dashed'} size={18} />
                  {item.done ? <span>{item.label}</span> : <Link to={item.to}>{item.label}</Link>}
                </li>
              ))}
            </ul>
          </section>

          <section className="studio-card" aria-labelledby="live-status">
            <div className="studio-card__head">
              <h2 id="live-status">Live status</h2>
              <Link to="/create/status" className="section-link">New <Icon name="plus" size={14} /></Link>
            </div>
            {statusItems.length === 0 ? (
              <p className="text-muted text-sm">No active status. Statuses stay up for 24 hours — great for today’s offers and arrivals.</p>
            ) : (
              <Link to={`/status/${store.id}`} className="studio-row">
                <Avatar name={store.name} src={store.logo_url} size={44} ring="unseen" />
                <span className="studio-row__main">
                  <strong>{statusItems.length} active {statusItems.length === 1 ? 'status' : 'statuses'}</strong>
                  <small>{compactNumber(statusItems.reduce((sum, post) => sum + (post.view_count ?? 0), 0))} views · latest {timeAgo(statusItems[0].created_at)}</small>
                </span>
                <Icon name="chevron-right" size={18} />
              </Link>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
