/**
 * Application shell — one layout that repositions itself per form factor:
 * - mobile (< 768px): sticky top bar + bottom bar with the Create button;
 * - tablet (768–1199px): icon rail on the left, search in the top bar;
 * - desktop (≥ 1200px): labelled sidebar, wide content column. The menu button
 *   after the logo collapses it to the icon rail; the choice is a device
 *   preference (`sidebarCollapsed`) applied as <html data-sidebar>.
 * Immersive viewers (reels, statuses, composers) render without chrome; the
 * vendor studio renders its own workspace layout (see features/vendor/studio).
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Icon, type IconName } from '../components/icons.tsx'
import { OfflineBanner } from '../components/Feedback.tsx'
import { Drawer } from '../components/Modal.tsx'
import { Avatar } from '../components/ui.tsx'
import { Wordmark } from '../components/Wordmark.tsx'
import { useAuth, useCanOpenStore } from './auth-context.ts'
import { usePreferences } from './theme.ts'
import { useVendor } from './vendor-context.ts'
import { qk } from './query.ts'
import { listNotifications, listStoreStatuses } from '../features/api.ts'

const IMMERSIVE_PREFIXES = ['/reels', '/status/', '/create/']
const STUDIO_PREFIX = '/vendor'

interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
  badge?: number
}

function useUnreadCount(): number {
  const { status } = useAuth()
  const query = useQuery({
    queryKey: [...qk.notifications, 'unread'],
    queryFn: () => listNotifications(1, 1),
    enabled: status === 'authenticated',
    refetchInterval: 60_000,
    staleTime: 30_000,
  })
  return status === 'authenticated' ? query.data?.unread_count ?? 0 : 0
}

function Brand() {
  return (
    <NavLink to="/" className="brand" aria-label="SiMBBiZ home">
      <Wordmark />
    </NavLink>
  )
}

function TopSearch() {
  const navigate = useNavigate()
  const location = useLocation()
  const initial = location.pathname === '/search' ? new URLSearchParams(location.search).get('q') ?? '' : ''
  const [value, setValue] = useState(initial)
  const [syncedFor, setSyncedFor] = useState(initial)
  if (syncedFor !== initial) {
    setSyncedFor(initial)
    setValue(initial)
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const q = value.trim()
    navigate(q === '' ? '/search' : `/search?q=${encodeURIComponent(q)}`)
  }
  return (
    <form role="search" className="search-field" onSubmit={submit}>
      <Icon name="search" size={18} />
      <input
        type="search"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search products and stores"
        aria-label="Search products and stores"
      />
    </form>
  )
}

/** Avatar menu: exactly two choices — view profile or view status. */
function AccountMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { user } = useAuth()
  const vendor = useVendor()
  const store = vendor.activeStore
  const statuses = useQuery({
    queryKey: qk.storeStatuses(store?.id ?? 'none'),
    queryFn: () => listStoreStatuses(store?.id ?? ''),
    enabled: open && store !== null && store.status === 'active',
  })
  const hasStatus = (statuses.data?.items.length ?? 0) > 0

  const go = (path: string) => {
    onClose()
    navigate(path)
  }

  const viewStatus = () => {
    if (vendor.isVendor && store !== null) {
      go(hasStatus ? `/status/${store.id}` : '/create/status')
      return
    }
    go('/updates')
  }

  return (
    <Drawer open={open} onClose={onClose} title={user?.display_name ?? 'Your account'} className="sheet">
      <div className="menu-list">
        <button type="button" className="menu-item" onClick={() => go('/account')}>
          <span className="menu-item__icon"><Icon name="user" size={20} /></span>
          <span className="menu-item__text">
            <strong>View profile</strong>
            <small>Your account, preferences and security</small>
          </span>
          <Icon name="chevron-right" size={18} />
        </button>
        <button type="button" className="menu-item" onClick={viewStatus}>
          <span className="menu-item__icon"><Icon name="circle-dashed" size={20} /></span>
          <span className="menu-item__text">
            <strong>View status</strong>
            <small>
              {vendor.isVendor && store !== null
                ? hasStatus ? `${store.name}'s status from the last 24 hours` : 'No active status — post one for your store'
                : 'Statuses from stores you follow'}
            </small>
          </span>
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
    </Drawer>
  )
}

/** Create menu. Posting is vendor-only and always as a store (D1). */
function CreateSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { status } = useAuth()
  const vendor = useVendor()

  const go = (path: string) => {
    onClose()
    if (status !== 'authenticated') {
      navigate('/auth/sign-in', { state: { from: path } })
      return
    }
    navigate(path)
  }

  const options: { icon: IconName; title: string; body: string; path: string }[] = [
    { icon: 'shopping-bag', title: 'Add a product', body: 'List a new item in your store', path: '/vendor/products/new' },
    { icon: 'image', title: 'Share a photo or video', body: 'Post to the community feed and reels', path: '/create/post' },
    { icon: 'circle-dashed', title: 'Post a status', body: 'A 24-hour update for your followers', path: '/create/status' },
  ]

  const needsStore = status === 'authenticated' && !vendor.isVendor
  const canOpen = useCanOpenStore()

  return (
    <Drawer open={open} onClose={onClose} title="Create" className="sheet">
      {needsStore ? (
        <div className="sheet-callout">
          <span className="menu-item__icon"><Icon name="store-front" size={20} /></span>
          <div>
            <strong>Creating is for stores</strong>
            <p>{canOpen ? 'Products, posts and statuses are published by stores. Open your store to start sharing.' : 'Products, posts and statuses are published by stores. Ambassador accounts can’t open a store.'}</p>
          </div>
          {canOpen ? (
            <button type="button" className="btn btn--primary btn--sm" onClick={() => { onClose(); navigate('/vendor/onboarding') }}>
              Open a store
            </button>
          ) : null}
        </div>
      ) : (
        <div className="menu-list">
          {vendor.activeStore ? (
            <p className="sheet-context">
              Publishing as <strong>{vendor.activeStore.name}</strong>
            </p>
          ) : null}
          {options.map((option) => (
            <button key={option.path} type="button" className="menu-item" onClick={() => go(option.path)}>
              <span className="menu-item__icon"><Icon name={option.icon} size={20} /></span>
              <span className="menu-item__text">
                <strong>{option.title}</strong>
                <small>{option.body}</small>
              </span>
              <Icon name="chevron-right" size={18} />
            </button>
          ))}
        </div>
      )}
    </Drawer>
  )
}

function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])
  return online
}

export function AppShell() {
  const online = useOnlineStatus()
  const location = useLocation()
  const { status, user } = useAuth()
  const vendor = useVendor()
  const unread = useUnreadCount()
  const [createOpen, setCreateOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const { prefs, update } = usePreferences()
  const collapsed = prefs.sidebarCollapsed

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  // Pages (e.g. the "add status" bubble) can request the create sheet.
  useEffect(() => {
    const open = () => setCreateOpen(true)
    window.addEventListener('simbiz:create', open)
    return () => window.removeEventListener('simbiz:create', open)
  }, [])

  const path = location.pathname
  const immersive = IMMERSIVE_PREFIXES.some((prefix) => path.startsWith(prefix))
  const studio = path.startsWith(STUDIO_PREFIX) && path !== '/vendor/onboarding'

  // Accounts are optional (AC-0011): guests browse freely and only see
  // member-only destinations once signed in.
  const guest = status === 'anonymous'
  const member = status === 'authenticated'
  const signInState = { from: `${path}${location.search}` }

  const primary: NavItem[] = [
    { to: '/', label: 'Home', icon: 'home', end: true },
    { to: '/explore', label: 'Explore', icon: 'compass' },
    { to: '/reels', label: 'Reels', icon: 'play' },
    { to: '/updates', label: 'Updates', icon: 'circle-dashed' },
    ...(member ? [{ to: '/notifications', label: 'Notifications', icon: 'bell' as IconName, badge: unread }] : []),
  ]
  const secondary: NavItem[] = [
    { to: '/saved', label: 'Saved', icon: 'bookmark' },
    { to: '/account', label: 'Profile', icon: 'user' },
  ]

  // While the session restores, hold the slot so the header does not jump.
  const account = member ? (
    <button type="button" className="avatar-btn" aria-label="Account menu" aria-haspopup="dialog" onClick={() => setMenuOpen(true)}>
      <Avatar name={user?.display_name} src={user?.avatar_url ?? null} size={34} />
    </button>
  ) : guest ? (
    <Link to="/auth/sign-in" state={signInState} className="btn btn--secondary btn--sm shell-top__sign-in">
      Sign in
    </Link>
  ) : (
    <span className="shell-top__account-slot" aria-hidden="true" />
  )

  if (studio) {
    // The studio owns its own workspace chrome.
    return (
      <div className="shell shell--bare">
        {!online ? <OfflineBanner /> : null}
        <Outlet />
        <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
      </div>
    )
  }

  return (
    <div className={`shell${immersive ? ' shell--immersive' : ''}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      <aside id="shell-nav" className="shell-nav" aria-label="Main navigation">
        <div className="shell-nav__head">
          <Brand />
          <button
            type="button"
            className="shell-nav__toggle"
            aria-controls="shell-nav"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => update({ sidebarCollapsed: !collapsed })}
          >
            <Icon name="menu" size={22} />
          </button>
        </div>
        <nav className="side-nav__group">
          {primary.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `side-nav__item${isActive ? ' active' : ''}`} title={item.label}>
              <Icon name={item.icon} size={22} />
              <span className="side-nav__label">{item.label}</span>
              {item.badge ? <span className="count-badge" aria-label={`${item.badge} unread`}>{item.badge > 99 ? '99+' : item.badge}</span> : null}
            </NavLink>
          ))}
        </nav>
        <button type="button" className="side-nav__create" onClick={() => setCreateOpen(true)} aria-label="Create">
          <Icon name="plus" size={22} />
          <span>Create</span>
        </button>
        <div className="side-nav__divider" />
        {guest ? (
          <div className="side-nav__guest">
            <p>Sign in to follow stores, save products and join the conversation.</p>
            <Link to="/auth/sign-in" state={signInState} className="btn btn--secondary btn--md btn--block" title="Sign in">
              <Icon name="user" size={18} /><span className="side-nav__label">Sign in</span>
            </Link>
            <Link to="/auth/sign-up" state={signInState} className="side-nav__guest-link">Create an account</Link>
          </div>
        ) : null}
        {member ? (
        <nav className="side-nav__group" aria-label="Your space">
          <span className="side-nav__caption">You</span>
          {secondary.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `side-nav__item${isActive ? ' active' : ''}`} title={item.label}>
              <Icon name={item.icon} size={22} />
              <span className="side-nav__label">{item.label}</span>
            </NavLink>
          ))}
          {vendor.isVendor ? (
            <NavLink to="/vendor" className="side-nav__item" title="Vendor studio">
              <Icon name="layout" size={22} />
              <span className="side-nav__label">Vendor studio</span>
            </NavLink>
          ) : null}
        </nav>
        ) : null}
      </aside>

      <div className="shell-body">
        {!online ? <OfflineBanner /> : null}
        <header className="shell-top">
          <span className="shell-top__brand"><Brand /></span>
          <div className="shell-top__search"><TopSearch /></div>
          <span className="shell-top__spacer" />
          <div className="shell-top__actions">
            <NavLink to="/search" className="top-icon top-icon--mobile" aria-label="Search">
              <Icon name="search" size={21} />
            </NavLink>
            {member ? (
              <NavLink to="/notifications" className={({ isActive }) => `top-icon${isActive ? ' active' : ''}`} aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}>
                <Icon name="bell" size={21} />
                {unread > 0 ? <span className="count-badge" aria-hidden="true">{unread > 99 ? '99+' : unread}</span> : null}
              </NavLink>
            ) : null}
            {account}
          </div>
        </header>
        <main id="main" className="shell-main" tabIndex={-1}>
          <div className="screen-enter" key={path}>
            <Outlet />
          </div>
        </main>
      </div>

      <nav className="bottom-bar" aria-label="Main navigation">
        <NavLink to="/" end className={({ isActive }) => `bottom-bar__item${isActive ? ' active' : ''}`}>
          <Icon name="home" size={22} /><span>Home</span>
        </NavLink>
        <NavLink to="/explore" className={({ isActive }) => `bottom-bar__item${isActive ? ' active' : ''}`}>
          <Icon name="compass" size={22} /><span>Explore</span>
        </NavLink>
        <button type="button" className="bottom-bar__create" aria-label="Create" onClick={() => setCreateOpen(true)}>
          <Icon name="plus" size={26} />
        </button>
        <NavLink to="/updates" className={({ isActive }) => `bottom-bar__item${isActive ? ' active' : ''}`}>
          <Icon name="circle-dashed" size={22} /><span>Updates</span>
        </NavLink>
        {guest ? (
          <NavLink to="/auth/sign-in" state={signInState} className="bottom-bar__item">
            <Icon name="user" size={22} /><span>Sign in</span>
          </NavLink>
        ) : (
          <NavLink to="/account" className={({ isActive }) => `bottom-bar__item${isActive ? ' active' : ''}`}>
            <Icon name="user" size={22} /><span>Profile</span>
          </NavLink>
        )}
      </nav>

      <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
      <AccountMenu open={menuOpen} onClose={() => setMenuOpen(false)} />
    </div>
  )
}
