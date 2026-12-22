import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../components/icons.tsx'
import { OfflineBanner } from '../components/Feedback.tsx'
import { Drawer } from '../components/Modal.tsx'
import { useAuth } from './auth-context.ts'
import { listVendorStores } from '../features/api.ts'
import type { VendorStore } from '../features/types.ts'
import { PostComposer } from '../features/discovery/maestro.tsx'

/**
 * Simbiz Maestro app shell — mobile-app frame with status bar, brand top bar,
 * bottom nav (Home / Explore / Create / Updates / Profile), matching the
 * approved simbiz-maestro-mobile-ui design. Vendor/admin tooling routes get
 * a wider frame; consumer routes keep the 620px app column.
 */

const WIDE_PREFIXES = ['/vendor', '/admin']
/* Routes rendered full-bleed with their own chrome (mockup hides nav/status there) */
const CHROMELESS_PREFIXES = ['/reels']
const NAV_HIDDEN_PREFIXES = ['/product', '/reels']
const TOPBAR_HIDDEN_PREFIXES = ['/product', '/reels']

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <span>S</span>
    </span>
  )
}

function StatusBar() {
  const [time, setTime] = useState(() =>
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''),
  )
  useEffect(() => {
    const timer = window.setInterval(() => {
      setTime(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/i, ''))
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return (
    <div className="status-bar" aria-hidden="true">
      <span>{time}</span>
      <span className="status-indicators">
        <i />
        <i />
        <b>24</b>
      </span>
    </div>
  )
}

function TopBar() {
  const navigate = useNavigate()
  const { status, user } = useAuth()
  const initials = (user?.display_name ?? 'G')
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <header className="topbar-maestro">
      <NavLink to="/" className="brand-lockup" aria-label="Simbiz home">
        <BrandMark />
        <div>
          <strong>Simbiz</strong>
          <span>maestro</span>
        </div>
      </NavLink>
      <div className="top-actions">
        <button
          type="button"
          className="icon-button"
          aria-label="Search"
          onClick={() => navigate('/search')}
        >
          <Icon name="search" size={21} />
        </button>
        <NavLink to="/updates" className="icon-button notification-button" aria-label="Updates">
          <Icon name="bell" size={21} />
          <i />
        </NavLink>
        <NavLink to="/account" className="profile-avatar" aria-label="Open profile">
          {status === 'authenticated' ? initials : 'AM'}
        </NavLink>
      </div>
    </header>
  )
}

function BottomNav({ onCreate }: { onCreate: () => void }) {
  const items = [
    { to: '/', label: 'Home', icon: 'home' as const, end: true },
    { to: '/explore', label: 'Explore', icon: 'compass' as const },
    { to: '/updates', label: 'Updates', icon: 'chat' as const },
    { to: '/account', label: 'Profile', icon: 'user' as const },
  ]
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {items.slice(0, 2).map(({ to, label, icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
        >
          <Icon name={icon} size={21} />
          <span>{label}</span>
        </NavLink>
      ))}
      <button type="button" className="create-button" aria-label="Create" onClick={onCreate}>
        <Icon name="plus" size={28} />
      </button>
      {items.slice(2).map(({ to, label, icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
        >
          <span className="nav-dot" />
          <Icon name={icon} size={21} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

function CreateSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const { status, isVendor } = useAuth()
  const [composerOpen, setComposerOpen] = useState(false)
  const [stores, setStores] = useState<VendorStore[]>([])

  // Load vendor stores lazily when the composer is requested.
  useEffect(() => {
    if (!composerOpen || !isVendor) return
    let cancelled = false
    listVendorStores()
      .then((data) => { if (!cancelled) setStores(data.items) })
      .catch(() => { if (!cancelled) setStores([]) })
    return () => { cancelled = true }
  }, [composerOpen, isVendor])

  if (!open && !composerOpen) return null

  const goTo = (path: string) => {
    onClose()
    if (status === 'anonymous') {
      navigate(`/auth/sign-in?from=${encodeURIComponent(path)}`)
      return
    }
    if (!isVendor) {
      navigate('/vendor/onboarding')
      return
    }
    navigate(path)
  }

  const openComposer = () => {
    onClose()
    if (status === 'anonymous') {
      navigate(`/auth/sign-in?from=${encodeURIComponent('/updates')}`)
      return
    }
    if (!isVendor) {
      navigate('/vendor/onboarding')
      return
    }
    setComposerOpen(true)
  }

  const options = [
    {
      icon: 'play' as const,
      title: 'Post a status',
      subtitle: 'Share what’s happening today',
      run: openComposer,
    },
    {
      icon: 'shopping-bag' as const,
      title: 'Add a product',
      subtitle: 'Showcase a new local find',
      run: () => goTo('/vendor/products/new'),
    },
    {
      icon: 'image' as const,
      title: 'Share a photo',
      subtitle: 'Capture a moment worth sharing',
      run: openComposer,
    },
  ]

  return (
    <>
      {open ? (
        <Drawer open={open} onClose={onClose} title="Create something" className="create-drawer">
          <div className="create-sheet-content">
            <p className="sheet-intro">Share a moment or add a product to the community.</p>
            <div className="create-options">
              {options.map((option) => (
                <button key={option.title} type="button" onClick={option.run}>
                  <span>
                    <Icon name={option.icon} size={20} />
                  </span>
                  <strong>{option.title}</strong>
                  <small>{option.subtitle}</small>
                  <Icon name="chevron-right" size={18} />
                </button>
              ))}
            </div>
          </div>
        </Drawer>
      ) : null}
      <PostComposer
        open={composerOpen}
        onClose={() => { setComposerOpen(false); onClose() }}
        stores={stores}
      />
    </>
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
  const [createOpen, setCreateOpen] = useState(false)

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  // Pages (e.g. the home stories rail) can request the create sheet.
  useEffect(() => {
    const open = () => setCreateOpen(true)
    window.addEventListener('simbiz:create', open)
    return () => window.removeEventListener('simbiz:create', open)
  }, [])

  const path = location.pathname
  const wide = WIDE_PREFIXES.some((prefix) => path.startsWith(prefix))
  const chromeless = CHROMELESS_PREFIXES.some((prefix) => path.startsWith(prefix))
  const navHidden = NAV_HIDDEN_PREFIXES.some((prefix) => path.startsWith(prefix))
  const topbarHidden = TOPBAR_HIDDEN_PREFIXES.some((prefix) => path.startsWith(prefix))

  return (
    <div className="app-frame-wrap">
      <div className={`app-frame${wide ? ' app-frame--wide' : ''}`}>
        {!online ? <OfflineBanner /> : null}
        {!chromeless ? <StatusBar /> : null}
        {!chromeless && !topbarHidden ? <TopBar /> : null}
        <main className="page-content" style={{ paddingTop: 0 }}>
          <div className="screen-content" key={path}>
            <Outlet />
          </div>
        </main>
        {!navHidden ? <BottomNav onCreate={() => setCreateOpen(true)} /> : null}
        <div className="home-indicator" />
        <CreateSheet open={createOpen} onClose={() => setCreateOpen(false)} />
      </div>
    </div>
  )
}
