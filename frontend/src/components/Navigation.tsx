import { cloneElement, useEffect, useId, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './icons.tsx'
import type { IconName } from './icons.tsx'

/* ---------- Logo / wordmark ---------- */

export function Logo({ size = 32, withWordmark = true }: { size?: number; withWordmark?: boolean }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
        <rect width="32" height="32" rx="8" fill="var(--color-primary)" />
        <path d="M7 14.5 16 8l9 6.5v9.5h-5v-5.5h-8V24H7z" fill="#fff" />
        <path d="M11 14.5h10v2H11z" fill="var(--color-primary)" />
      </svg>
      {withWordmark ? (
        <span style={{ fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--color-text)' }}>
          Simbing<span style={{ color: 'var(--color-primary)' }}>iz</span>
        </span>
      ) : null}
    </span>
  )
}

export function LogoLink({ to = '/', withWordmark = true }: { to?: string; withWordmark?: boolean }) {
  return (
    <Link to={to} aria-label="Simbingiz — home" style={{ textDecoration: 'none' }}>
      <Logo withWordmark={withWordmark} />
    </Link>
  )
}

/* ---------- SectionHeader ---------- */

export interface SectionHeaderProps {
  title: string
  subtitle?: string
  action?: ReactNode
}

export function SectionHeader({ title, subtitle, action }: SectionHeaderProps) {
  return (
    <div className="section-header">
      <div>
        <h2 className="section-header__title">{title}</h2>
        {subtitle ? <p className="section-header__subtitle">{subtitle}</p> : null}
      </div>
      {action ? <div className="section-header__action">{action}</div> : null}
    </div>
  )
}

/* ---------- Tabs ---------- */

export interface TabItem {
  id: string
  label: string
  icon?: IconName
}

export function Tabs({
  tabs,
  active,
  onChange,
  ariaLabel = 'Sections',
}: {
  tabs: TabItem[]
  active: string
  onChange: (id: string) => void
  ariaLabel?: string
}) {
  return (
    <div className="tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={tab.id === active}
          className={`tabs__tab${tab.id === active ? ' tabs__tab--active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.icon ? <Icon name={tab.icon} size={16} style={{ verticalAlign: '-0.2em', marginRight: '0.375rem' }} /> : null}
          {tab.label}
        </button>
      ))}
    </div>
  )
}

/* ---------- Pagination ---------- */

function pageRange(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages = new Set<number>([1, total, current - 1, current, current + 1])
  const sorted = Array.from(pages).filter((p) => p >= 1 && p <= total).sort((a, b) => a - b)
  const out: (number | '…')[] = []
  let prev = 0
  for (const p of sorted) {
    if (p - prev > 1) out.push('…')
    out.push(p)
    prev = p
  }
  return out
}

export function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  if (totalPages <= 1) return null
  return (
    <nav className="pagination" aria-label="Pagination">
      <button
        type="button"
        className="pagination__btn"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label="Previous page"
      >
        <Icon name="chevron-left" size={16} />
      </button>
      {pageRange(page, totalPages).map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} className="pagination__gap" aria-hidden="true">…</span>
        ) : (
          <button
            key={p}
            type="button"
            className={`pagination__btn${p === page ? ' pagination__btn--active' : ''}`}
            onClick={() => onChange(p)}
            aria-label={`Page ${p}`}
            aria-current={p === page ? 'page' : undefined}
          >
            {p}
          </button>
        ),
      )}
      <button
        type="button"
        className="pagination__btn"
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
        aria-label="Next page"
      >
        <Icon name="chevron-right" size={16} />
      </button>
    </nav>
  )
}

/* ---------- Dropdown ---------- */

export interface DropdownItem {
  label: string
  icon?: IconName
  onSelect?: () => void
  href?: string
  danger?: boolean
}

export function Dropdown({ trigger, items, label }: { trigger: ReactElement; items: DropdownItem[]; label: string }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const toggle = () => setOpen((v) => !v)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  type TriggerProps = {
    onClick?: () => void
    'aria-expanded'?: boolean
    'aria-controls'?: string
    'aria-haspopup'?: 'menu'
    'aria-label'?: string
  }
  // Note: any onClick already on the trigger is replaced — the dropdown owns it.
  const triggerWithProps = cloneElement(trigger as ReactElement<TriggerProps>, {
    onClick: toggle,
    'aria-expanded': open,
    'aria-controls': menuId,
    'aria-haspopup': 'menu',
    'aria-label': label,
  })

  return (
    <div className="dropdown" ref={rootRef}>
      {triggerWithProps}
      {open ? (
        <div className="dropdown__menu" id={menuId} role="menu">
          {items.map((item, i) =>
            item.href ? (
              <a key={i} className={`dropdown__item${item.danger ? ' dropdown__item--danger' : ''}`} role="menuitem" href={item.href}>
                {item.icon ? <Icon name={item.icon} size={16} /> : null}
                {item.label}
              </a>
            ) : (
              <button
                key={i}
                type="button"
                className={`dropdown__item${item.danger ? ' dropdown__item--danger' : ''}`}
                role="menuitem"
                onClick={() => {
                  setOpen(false)
                  item.onSelect?.()
                }}
              >
                {item.icon ? <Icon name={item.icon} size={16} /> : null}
                {item.label}
              </button>
            ),
          )}
        </div>
      ) : null}
    </div>
  )
}
