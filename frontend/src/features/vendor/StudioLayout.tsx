/**
 * Vendor Studio chrome (`/vendor/*`).
 *
 * Always rendered on the deep-black studio palette (grey/white text, black
 * pill buttons with grey borders, purple reserved for the primary action),
 * independent of the shopper's chosen theme — so the studio reads as one
 * professional workspace (UI brief item 1; DEC-0028, proposed).
 *
 * Layout: desktop/tablet → fixed sidebar (store switcher + sections);
 * phone → compact top bar with a horizontally scrolling section tab strip.
 * The active store comes from `useVendor()`, so every studio screen and every
 * create flow works on the same store.
 */

import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon, type IconName } from '../../components/icons.tsx'
import { Avatar } from '../../components/ui.tsx'
import { useVendor } from '../../app/vendor-context.ts'
import { STORE_STATUS_LABELS } from '../types.ts'

const SECTIONS: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: '/vendor', label: 'Overview', icon: 'bar-chart', end: true },
  { to: '/vendor/products', label: 'Products', icon: 'package' },
  { to: '/vendor/posts', label: 'Posts & status', icon: 'megaphone' },
  { to: '/vendor/stores', label: 'Stores', icon: 'store-front' },
]

function StoreSwitcher() {
  const vendor = useVendor()
  const navigate = useNavigate()
  const location = useLocation()
  const store = vendor.activeStore
  if (store === null) return null

  const change = (storeId: string) => {
    vendor.setActiveStoreId(storeId)
    // Store-scoped URLs follow the switch.
    const match = location.pathname.match(/^\/vendor\/stores\/[^/]+(\/products)?$/)
    if (match) navigate(`/vendor/stores/${storeId}${match[1] ?? ''}`)
  }

  return (
    <div className="studio-switcher">
      <Avatar name={store.name} src={store.logo_url} size={38} />
      <div className="studio-switcher__text">
        {vendor.stores.length > 1 ? (
          <select value={store.id} onChange={(event) => change(event.target.value)} aria-label="Active store">
            {vendor.stores.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        ) : (
          <strong>{store.name}</strong>
        )}
        <small>
          <span className={`status-dot status-dot--${store.status}`} aria-hidden="true" />
          {STORE_STATUS_LABELS[store.status] ?? store.status}
        </small>
      </div>
      {vendor.stores.length > 1 ? <Icon name="chevron-down" size={16} /> : null}
    </div>
  )
}

export function StudioLayout() {
  const vendor = useVendor()
  const store = vendor.activeStore

  return (
    <div className="studio" data-theme="midnight">
      <aside className="studio-nav" aria-label="Studio">
        <Link to="/vendor" className="brand studio-brand">
          <span className="brand__mark" aria-hidden="true">S</span>
          <span className="brand__name">Studio</span>
        </Link>
        <StoreSwitcher />
        <nav className="studio-nav__links">
          {SECTIONS.map((section) => (
            <NavLink key={section.to} to={section.to} end={section.end} className={({ isActive }) => `studio-link${isActive ? ' active' : ''}`}>
              <Icon name={section.icon} size={19} />
              <span>{section.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="studio-nav__cta">
          <Link to="/vendor/products/new" className="btn btn--primary btn--md btn--block"><Icon name="plus" size={16} /> Add product</Link>
          <Link to="/create/post" className="btn btn--secondary btn--md btn--block"><Icon name="image" size={16} /> New post</Link>
        </div>
        <div className="studio-nav__foot">
          {store !== null && store.status === 'active' ? (
            <Link to={`/store/${store.slug}`} className="studio-link"><Icon name="external" size={18} /><span>View storefront</span></Link>
          ) : null}
          <Link to="/" className="studio-link"><Icon name="arrow-left" size={18} /><span>Back to Simbiz</span></Link>
        </div>
      </aside>

      <div className="studio-body">
        <header className="studio-top">
          <Link to="/" className="top-icon" aria-label="Back to Simbiz"><Icon name="arrow-left" size={20} /></Link>
          <StoreSwitcher />
          <Link to="/vendor/products/new" className="btn btn--primary btn--sm studio-top__add" aria-label="Add product"><Icon name="plus" size={16} /><span>Add</span></Link>
        </header>
        <nav className="studio-tabs" aria-label="Studio sections">
          {SECTIONS.map((section) => (
            <NavLink key={section.to} to={section.to} end={section.end} className={({ isActive }) => `studio-tab${isActive ? ' active' : ''}`}>
              <Icon name={section.icon} size={16} /> {section.label}
            </NavLink>
          ))}
        </nav>
        <main id="main" className="studio-main">
          {vendor.status === 'error' ? (
            <div className="empty" role="alert">
              <h3>Your studio could not be loaded</h3>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => void vendor.refresh()}>Try again</button>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>
    </div>
  )
}
