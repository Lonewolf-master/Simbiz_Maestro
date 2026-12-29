import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Wordmark } from '@simbiz/ui-theme/wordmark'
import { Icon, type IconName } from '@simbiz/ui-theme/icons-outlined'
import { fetchOverview } from '../lib/endpoints.ts'
import { usePreferences } from '../lib/prefs.ts'
import { PERMISSIONS, useCan, useSession, useStaff } from '../lib/session.ts'
import { Button, Dialog, IconButton } from '../components/ui.tsx'
import { humanize } from '../lib/format.ts'

interface NavItem {
  to: string
  label: string
  icon: IconName
  permission?: string
  /** Overview queue count shown as a badge. */
  queue?: string
}

const NAV: { heading: string; items: NavItem[] }[] = [
  {
    heading: 'Insights',
    items: [
      { to: '/', label: 'Overview', icon: 'layout', permission: PERMISSIONS.analytics },
      { to: '/analytics', label: 'Analytics', icon: 'bar-chart', permission: PERMISSIONS.analytics },
    ],
  },
  {
    heading: 'People',
    items: [
      { to: '/users', label: 'Accounts', icon: 'users', permission: PERMISSIONS.usersView },
      { to: '/staff', label: 'Staff', icon: 'shield-check', permission: PERMISSIONS.staff, queue: 'pending_activations' },
    ],
  },
  {
    heading: 'Trust & safety',
    items: [
      { to: '/reports', label: 'Reports', icon: 'alert', permission: PERMISSIONS.moderation, queue: 'open_reports' },
      { to: '/media', label: 'Media review', icon: 'image', permission: PERMISSIONS.media, queue: 'pending_media' },
      { to: '/security', label: 'Security', icon: 'shield', permission: PERMISSIONS.security, queue: 'locked_accounts' },
      { to: '/audit', label: 'Audit log', icon: 'list', permission: PERMISSIONS.audit },
    ],
  },
  {
    heading: 'Marketplace',
    items: [
      { to: '/stores', label: 'Stores', icon: 'store', permission: PERMISSIONS.stores, queue: 'pending_stores' },
      { to: '/catalogue', label: 'Categories', icon: 'layers', permission: PERMISSIONS.catalogue },
    ],
  },
  {
    heading: 'Platform',
    items: [
      { to: '/settings', label: 'Settings', icon: 'settings', permission: PERMISSIONS.config },
      { to: '/ambassadors', label: 'Ambassadors', icon: 'sparkles', permission: PERMISSIONS.staff },
      { to: '/appearance', label: 'Appearance', icon: 'palette' },
      { to: '/account', label: 'My account', icon: 'user' },
    ],
  },
]

export function Shell() {
  const can = useCan()
  const staff = useStaff()
  const { signOut, idleWarning, stayActive } = useSession()
  const { prefs, update } = usePreferences()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const menuRef = useRef<HTMLDivElement>(null)
  const overview = useQuery({ queryKey: ['overview'], queryFn: fetchOverview, enabled: can(PERMISSIONS.analytics) })
  const queues = overview.data?.queues ?? {}

  // The top app bar tints once content scrolls under it (Material behaviour).
  useEffect(() => {
    const root = document.documentElement
    const onScroll = () => {
      root.dataset.scrolled = String(window.scrollY > 4)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      delete root.dataset.scrolled
    }
  }, [])

  // Close the drawer and menu after navigating.
  const [lastPath, setLastPath] = useState(location.pathname)
  if (lastPath !== location.pathname) {
    setLastPath(location.pathname)
    setDrawerOpen(false)
    setMenuOpen(false)
  }

  useEffect(() => {
    if (!menuOpen) return
    const onPointer = (event: PointerEvent) => {
      if (menuRef.current !== null && !menuRef.current.contains(event.target as Node)) setMenuOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const initials = staff.display_name.split(/\s+/).map((part) => part.charAt(0)).join('').slice(0, 2).toUpperCase()
  const role = staff.roles.includes('super_admin') ? 'Super Admin' : staff.roles.includes('admin') ? 'Admin' : humanize(staff.roles[0] ?? 'staff')

  return (
    <div className={`shell${drawerOpen ? ' shell--drawer' : ''}`}>
      <a className="skip-link" href="#main">Skip to content</a>
      <aside className="sidebar" aria-label="Main navigation">
        <div className="sidebar__brand">
          {/* Main menu button before the logo, as in Google's apps. */}
          <IconButton
            icon="menu"
            label={prefs.sidebarCollapsed ? 'Expand the menu' : 'Collapse the menu'}
            className="sidebar__collapse"
            aria-expanded={!prefs.sidebarCollapsed}
            onClick={() => update({ sidebarCollapsed: !prefs.sidebarCollapsed })}
          />
          <span className="brand" role="img" aria-label="SiMBBiZ Admin">
            <Wordmark />
            <span className="brand__tag" aria-hidden="true">Admin</span>
          </span>
        </div>
        <nav className="sidebar__nav">
          {NAV.map((group) => {
            const items = group.items.filter((item) => item.permission === undefined || can(item.permission))
            if (items.length === 0) return null
            return (
              <div key={group.heading} className="nav-group">
                <p className="nav-group__heading">{group.heading}</p>
                <ul>
                  {items.map((item) => {
                    const count = item.queue !== undefined ? queues[item.queue] ?? 0 : 0
                    return (
                      <li key={item.to}>
                        <NavLink to={item.to} end={item.to === '/'} className="nav-link" title={item.label}>
                          <Icon name={item.icon} size={20} />
                          <span className="nav-link__label">{item.label}</span>
                          {count > 0 && <span className="nav-link__count" aria-label={`${count} waiting`}>{count > 99 ? '99+' : count}</span>}
                        </NavLink>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </nav>
      </aside>
      <button type="button" className="scrim" aria-label="Close menu" tabIndex={-1} onClick={() => setDrawerOpen(false)} />

      <div className="main-col">
        <header className="topbar">
          <IconButton icon="menu" label="Open menu" className="topbar__menu" onClick={() => setDrawerOpen(true)} />
          <span className="brand topbar__brand" role="img" aria-label="SiMBBiZ Admin">
            <Wordmark />
            <span className="brand__tag" aria-hidden="true">Admin</span>
          </span>
          <div className="topbar__spacer" />
          <span className="topbar__env" title="Times in charts and filters are UTC.">UTC</span>
          <div className="user-menu" ref={menuRef}>
            <button type="button" className="user-menu__trigger" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
              <span className="avatar" aria-hidden="true">{initials}</span>
              <span className="user-menu__text">
                <span className="user-menu__name">{staff.display_name}</span>
                <span className="user-menu__role">{role}</span>
              </span>
              <Icon name="chevron-down" size={18} />
            </button>
            {menuOpen && (
              <div className="menu" role="menu">
                <p className="menu__email">{staff.email}</p>
                <NavLink to="/account" role="menuitem" className="menu__item"><Icon name="user" size={18} /> My account</NavLink>
                <NavLink to="/appearance" role="menuitem" className="menu__item"><Icon name="palette" size={18} /> Appearance</NavLink>
                <button type="button" role="menuitem" className="menu__item" onClick={() => void signOut('signed_out')}>
                  <Icon name="logout" size={18} /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        <main id="main" className="content" tabIndex={-1}>
          {!staff.mfa.enabled ? null : staff.mfa.recovery_codes_left <= 2 && (
            <div className="banner" role="status">
              <Icon name="alert" size={18} />
              <span>Only {staff.mfa.recovery_codes_left} recovery code{staff.mfa.recovery_codes_left === 1 ? '' : 's'} left. Ask the Super Admin to reset your authenticator to get new codes.</span>
            </div>
          )}
          <Outlet />
        </main>
      </div>

      <Dialog
        open={idleWarning !== null}
        title="Are you still there?"
        size="sm"
        onClose={stayActive}
        footer={
          <>
            <Button variant="ghost" onClick={() => void signOut('signed_out')}>Sign out</Button>
            <Button variant="primary" onClick={stayActive}>Stay signed in</Button>
          </>
        }
      >
        <p>For security you will be signed out in <strong>{idleWarning ?? 0} seconds</strong> because there has been no activity.</p>
      </Dialog>
    </div>
  )
}
