/**
 * Studio stores (`/vendor/stores`) — the vendor's stores with status,
 * counts and entry points. Choosing a store makes it the active store for
 * the whole app (create flows, studio sections).
 *
 * Sub-store creation stays hidden behind `feature.substores` (TODO-0005).
 */

import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { Avatar, EmptyBlock } from '../../components/ui.tsx'
import { compactNumber } from '../../components/format.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { STORE_STATUS_LABELS } from '../types.ts'
import { BusinessProfileCard } from './BusinessProfileCard.tsx'

export function StudioStoresPage() {
  const vendor = useVendor()
  const navigate = useNavigate()

  const open = (storeId: string, path = '') => {
    vendor.setActiveStoreId(storeId)
    navigate(`/vendor/stores/${storeId}${path}`)
  }

  return (
    <div className="studio-page">
      <header className="studio-head">
        <div>
          <p className="eyebrow">Stores</p>
          <h1>Your stores</h1>
          <p>Each store has its own products, posts, status and followers.</p>
        </div>
      </header>

      <BusinessProfileCard />

      {vendor.stores.length === 0 ? (
        <EmptyBlock icon="store" title="No stores yet" body="Finish onboarding to create your main store." action={<Link to="/vendor/onboarding" className="btn btn--primary btn--sm">Continue onboarding</Link>} />
      ) : (
        <div className="studio-store-grid">
          {vendor.stores.map((store) => {
            const active = vendor.activeStore?.id === store.id
            return (
              <article key={store.id} className={`studio-store${active ? ' studio-store--active' : ''}`}>
                <div className="studio-store__banner">
                  {store.banner_url ? <img src={store.banner_url} alt="" /> : null}
                </div>
                <div className="studio-store__body">
                  <Avatar name={store.name} src={store.logo_url} size={56} className="studio-store__logo" />
                  <div className="studio-store__title">
                    <h2>{store.name}</h2>
                    <p>
                      <span className={`status-dot status-dot--${store.status}`} aria-hidden="true" /> {STORE_STATUS_LABELS[store.status] ?? store.status}
                      {store.is_main ? ' · Main store' : ''}
                      {active ? ' · Active in studio' : ''}
                    </p>
                  </div>
                  <dl className="studio-store__stats">
                    <div><dt>Products</dt><dd className="nums">{compactNumber(store.total_product_count ?? store.published_product_count ?? 0)}</dd></div>
                    <div><dt>Published</dt><dd className="nums">{compactNumber(store.published_product_count ?? 0)}</dd></div>
                    <div><dt>Followers</dt><dd className="nums">{compactNumber(store.follower_count ?? 0)}</dd></div>
                  </dl>
                  <div className="studio-store__actions">
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => open(store.id)}><Icon name="settings" size={14} /> Manage</button>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => open(store.id, '/products')}><Icon name="package" size={14} /> Products</button>
                    {store.status === 'active' ? (
                      <Link to={`/store/${store.slug}`} className="btn btn--ghost btn--sm"><Icon name="external" size={14} /> Storefront</Link>
                    ) : null}
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
