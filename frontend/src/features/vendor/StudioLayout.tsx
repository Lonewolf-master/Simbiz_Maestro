/**
 * Vendor Studio chrome (`/vendor/*`).
 *
 * Uses the same tokens as the rest of the app, so it follows the user's
 * appearance theme (DEC-0031): deep black by default with grey/white text,
 * pill buttons with grey borders, and purple reserved for the primary action
 * (UI brief item 1).
 *
 * Layout: desktop/tablet → fixed sidebar (store switcher + sections);
 * phone → compact top bar with a horizontally scrolling section tab strip.
 * The active store comes from `useVendor()`, so every studio screen and every
 * create flow works on the same store.
 */

import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon, type IconName } from '../../components/icons.tsx'
import { Avatar } from '../../components/ui.tsx'
import { Wordmark } from '../../components/Wordmark.tsx'
import { useVendor } from '../../app/vendor-context.ts'
import { storeStateLabel, storeStateTone } from '../types.ts'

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
          <span className={`status-dot status-dot--${storeStateTone(store)}`} aria-hidden="true" />
          {storeStateLabel(store)}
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
    <div className="studio">
      <aside className="studio-nav" aria-label="Studio">
        <Link to="/vendor" className="brand studio-brand" aria-label="SiMBBiZ Studio">
          <Wordmark />
          <span className="brand__tag">Studio</span>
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
          {store !== null && store.is_public ? (
            <Link to={`/store/${store.slug}`} className="studio-link"><Icon name="external" size={18} /><span>View storefront</span></Link>
          ) : null}
          <Link to="/" className="studio-link"><Icon name="arrow-left" size={18} /><span>Back to SiMBBiZ</span></Link>
        </div>
      </aside>

      <div className="studio-body">
        <header className="studio-top">
          <Link to="/" className="top-icon" aria-label="Back to SiMBBiZ"><Icon name="arrow-left" size={20} /></Link>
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
