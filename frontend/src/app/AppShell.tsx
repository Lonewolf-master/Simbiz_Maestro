import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { IconButton } from '../components/Button.tsx'
import { Drawer } from '../components/Modal.tsx'
import { Dropdown, LogoLink } from '../components/Navigation.tsx'
import { Icon } from '../components/icons.tsx'
import type { IconName } from '../components/icons.tsx'
import { useToast } from '../components/toast-context.ts'
import { OfflineBanner } from '../components/Feedback.tsx'
import { useTheme } from './theme.ts'
import { useAuth } from './auth.tsx'

interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/explore', label: 'Explore', icon: 'compass' },
  { to: '/saved', label: 'Saved', icon: 'bookmark' },
  { to: '/account', label: 'Account', icon: 'user' },
]

const BOTTOM_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/explore', label: 'Explore', icon: 'compass' },
  { to: '/search', label: 'Search', icon: 'search' },
  { to: '/saved', label: 'Saved', icon: 'bookmark' },
  { to: '/account', label: 'Account', icon: 'user' },
]

const COPY = {
  signIn: 'Sign in',
  createAccount: 'Create account',
  signOut: 'Sign out',
  vendorStudio: 'Vendor studio',
  becomeVendor: 'Become a vendor',
  notificationsSoon: 'Notifications are not available yet.',
} as const

function LanguageSwitcher() {
  const { toast } = useToast()
  return (
    <Dropdown
      label="Change language"
      trigger={<IconButton icon={<Icon name="globe" size={20} />} aria-label="Change language" />}
      items={[
        { label: 'English', onSelect: () => toast('Language switching arrives with the i18n milestone.', 'info') },
        { label: 'Français', onSelect: () => toast('Language switching arrives with the i18n milestone.', 'info') },
      ]}
    />
  )
}

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  return (
    <IconButton
      icon={<Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={toggleTheme}
    />
  )
}

function NotificationsButton() {
  const { toast } = useToast()
  return (
    <IconButton
      icon={<Icon name="bell" size={20} />}
      aria-label="Notifications"
      onClick={() => toast(COPY.notificationsSoon, 'info')}
    />
  )
}

function Sidebar() {
  const { status, user, logout } = useAuth()
  const authed = status === 'authenticated'

  return (
    <aside className="sidebar" aria-label="Primary">
      <LogoLink />
      <nav className="sidebar__nav" aria-label="Main">
        {PRIMARY_NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => `sidebar__link${isActive ? ' sidebar__link--active' : ''}`}
          >
            <Icon name={item.icon} size={20} />
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__section">For vendors</div>
      <nav className="sidebar__nav" aria-label="Vendor">
        <NavLink
          to="/vendor/onboarding"
          className={({ isActive }) => `sidebar__link${isActive ? ' sidebar__link--active' : ''}`}
        >
          <Icon name="store" size={20} />
          {COPY.becomeVendor}
        </NavLink>
        {authed ? (
          <NavLink
            to="/vendor"
            className={({ isActive }) => `sidebar__link${isActive ? ' sidebar__link--active' : ''}`}
          >
            <Icon name="grid" size={20} />
            {COPY.vendorStudio}
          </NavLink>
        ) : null}
      </nav>
      <div className="sidebar__footer stack" style={{ gap: '0.5rem' }}>
        <div className="row">
          <LanguageSwitcher />
          <ThemeToggle />
        </div>
        {authed ? (
          <>
            <div className="small muted" style={{ padding: '0 0.25rem' }}>
              {user?.display_name}
            </div>
            <button
              type="button"
              className="btn btn--secondary btn--md btn--block"
              onClick={() => void logout()}
            >
              {COPY.signOut}
            </button>
          </>
        ) : (
          <>
            <NavLink to="/auth/sign-in" className="btn btn--primary btn--md btn--block">
              {COPY.signIn}
            </NavLink>
            <NavLink to="/auth/sign-up" className="btn btn--ghost btn--md btn--block">
              {COPY.createAccount}
            </NavLink>
          </>
        )}
      </div>
    </aside>
  )
}

function MobileMenu() {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const { status, user, logout } = useAuth()
  const close = () => setOpen(false)

  const items: { to: string; label: string; icon: IconName; end?: boolean }[] = [
    ...PRIMARY_NAV,
    { to: '/vendor/onboarding', label: COPY.becomeVendor, icon: 'store' as IconName },
  ]
  if (status === 'authenticated') {
    items.push({ to: '/vendor', label: COPY.vendorStudio, icon: 'grid' as IconName })
  } else {
    items.push({ to: '/auth/sign-in', label: COPY.signIn, icon: 'user' as IconName })
  }

  return (
    <>
      <IconButton
        icon={<Icon name="menu" size={22} />}
        aria-label="Open menu"
        onClick={() => setOpen(true)}
      />
      <Drawer open={open} onClose={close} title="Menu" side="right">
        <nav className="stack" style={{ gap: '0.25rem' }} aria-label="Mobile menu">
          {items.map((item) => (
            <NavLink
              key={item.to + item.label}
              to={item.to}
              end={item.end}
              onClick={() => {
                close()
                navigate(item.to)
              }}
              className="sidebar__link"
              style={{ fontSize: 'var(--text-base)', padding: '0.75rem' }}
            >
              <Icon name={item.icon} size={22} />
              {item.label}
            </NavLink>
          ))}
          {status === 'authenticated' ? (
            <button
              type="button"
              className="sidebar__link"
              style={{ border: 'none', background: 'none', cursor: 'pointer', width: '100%', textAlign: 'left', fontSize: 'var(--text-base)', padding: '0.75rem' }}
              onClick={() => {
                close()
                void logout().then(() => navigate('/', { replace: true }))
              }}
            >
              <Icon name="logout" size={22} />
              {COPY.signOut}
              {user ? ` (${user.display_name})` : ''}
            </button>
          ) : null}
        </nav>
        <hr className="divider" />
        <div className="row row--between">
          <span className="small muted">Appearance</span>
          <ThemeToggle />
        </div>
        <div className="row row--between" style={{ marginTop: '0.75rem' }}>
          <span className="small muted">Language</span>
          <LanguageSwitcher />
        </div>
      </Drawer>
    </>
  )
}

function TopBar() {
  const navigate = useNavigate()
  const { status } = useAuth()
  return (
    <header className="topbar">
      <MobileMenu />
      <LogoLink withWordmark={false} />
      <button type="button" className="topbar__search" onClick={() => navigate('/search')} aria-label="Search">
        <Icon name="search" size={18} />
        <span>Search Cameroon goods…</span>
      </button>
      <div className="topbar__actions">
        {status === 'authenticated' ? (
          <NavLink to="/account" className="icon-btn" aria-label="Account" style={{ textDecoration: 'none', color: 'inherit' }}>
            <Icon name="user" size={20} />
          </NavLink>
        ) : null}
        <NotificationsButton />
      </div>
    </header>
  )
}

function BottomNav() {
  return (
    <nav className="bottomnav" aria-label="Mobile">
      {BOTTOM_NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `bottomnav__item${isActive ? ' bottomnav__item--active' : ''}`}
        >
          <Icon name={item.icon} size={22} />
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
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
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-shell__main">
        {!online ? <OfflineBanner /> : null}
        <TopBar />
        <main className="app-shell__content">
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
