/**
 * Admin portal building blocks. Colours come from the shared theme tokens, so
 * every component follows the chosen Appearance theme.
 */

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Icon, type IconName } from '@simbiz/ui-theme/icons-outlined'
import { phoneCountry, phoneCountryOptions, splitInternational } from '@simbiz/ui-theme/phone'
import { PAGE_SIZES } from './use-page-size.ts'
import { errorMessage } from '../lib/api.ts'
import { humanize } from '../lib/format.ts'

/* ---------- Buttons ---------- */

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  icon?: IconName
  busy?: boolean
}

export function Button({ variant = 'secondary', size = 'md', icon, busy = false, children, className, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={['btn', `btn--${variant}`, `btn--${size}`, className ?? ''].filter(Boolean).join(' ')}
      disabled={disabled === true || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy ? <span className="spinner" aria-hidden="true" /> : icon !== undefined ? <Icon name={icon} size={size === 'sm' ? 16 : 18} /> : null}
      {children}
    </button>
  )
}

export function IconButton({ icon, label, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string }) {
  return (
    <button type="button" className={['icon-btn', className ?? ''].filter(Boolean).join(' ')} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={20} />
    </button>
  )
}

/* ---------- Form fields ---------- */

interface FieldShellProps {
  label: string
  hint?: ReactNode
  error?: string | null
  children: (props: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode
}

export function FieldShell({ label, hint, error, children }: FieldShellProps) {
  const id = useId()
  const hintId = hint !== undefined ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined
  return (
    <div className={`field${error ? ' field--invalid' : ''}`}>
      <label className="field__label" htmlFor={id}>{label}</label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint !== undefined && <p id={hintId} className="field__hint">{hint}</p>}
      {error ? <p id={errorId} className="field__error" role="alert">{error}</p> : null}
    </div>
  )
}

export function TextField({ label, hint, error, ...input }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null }) {
  return (
    <FieldShell label={label} hint={hint} error={error ?? null}>
      {({ id, describedBy, invalid }) => <input id={id} className="input" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...input} />}
    </FieldShell>
  )
}

export function TextArea({ label, hint, error, ...input }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; hint?: ReactNode; error?: string | null }) {
  return (
    <FieldShell label={label} hint={hint} error={error ?? null}>
      {({ id, describedBy, invalid }) => <textarea id={id} className="input input--area" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...input} />}
    </FieldShell>
  )
}

export function SelectField({ label, hint, error, children, ...select }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode; error?: string | null }) {
  return (
    <FieldShell label={label} hint={hint} error={error ?? null}>
      {({ id, describedBy, invalid }) => (
        <select id={id} className="input input--select" aria-describedby={describedBy} aria-invalid={invalid || undefined} {...select}>
          {children}
        </select>
      )}
    </FieldShell>
  )
}

/** A phone number as entered: the chosen country (ISO code) and the number typed after its code. */
export interface PhoneValue {
  country: string
  number: string
}

/**
 * Phone number with a country-code picker (DEC-0053): pick the code (Cameroon
 * +237 first), then type only the number. A number typed or pasted with its
 * own "+code" switches the picker to that country. Use toInternational() from
 * @simbiz/ui-theme/phone to get +237671234567.
 */
export function PhoneField({ label, hint, error, value, onChange, required, autoFocus, disabled }: {
  label: string
  hint?: ReactNode
  error?: string | null
  value: PhoneValue
  onChange: (value: PhoneValue) => void
  required?: boolean
  autoFocus?: boolean
  disabled?: boolean
}) {
  const countries = useMemo(() => phoneCountryOptions(), [])
  const country = phoneCountry(value.country)
  const typeNumber = (text: string) => {
    const split = splitInternational(text, value.country)
    onChange(split === null ? { country: value.country, number: text } : { country: split.country, number: split.national })
  }
  return (
    <FieldShell label={label} hint={hint} error={error ?? null}>
      {({ id, describedBy, invalid }) => (
        <div className="phone-field">
          <span className={`input phone-field__country${invalid ? ' phone-field__country--invalid' : ''}`}>
            <span aria-hidden="true">+{country.dial}</span>
            <Icon name="chevron-down" size={18} />
            <select aria-label="Country code" value={country.code} disabled={disabled} onChange={(event) => onChange({ country: event.target.value, number: value.number })}>
              {countries.map((option) => <option key={option.code} value={option.code}>{option.name} (+{option.dial})</option>)}
            </select>
          </span>
          <input
            id={id}
            className="input phone-field__number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={country.sample}
            value={value.number}
            required={required}
            autoFocus={autoFocus}
            disabled={disabled}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => typeNumber(event.target.value)}
          />
        </div>
      )}
    </FieldShell>
  )
}

/** Compact select for filter bars (label is visually hidden). */
export function FilterSelect({ label, value, onChange, options }: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  const id = useId()
  return (
    <span className="filter">
      <label className="visually-hidden" htmlFor={id}>{label}</label>
      <select id={id} className="input input--select input--sm" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </span>
  )
}

export function SearchBox({ value, onChange, placeholder, label }: { value: string; onChange: (value: string) => void; placeholder: string; label: string }) {
  const id = useId()
  return (
    <span className="search-box">
      <Icon name="search" size={18} />
      <label className="visually-hidden" htmlFor={id}>{label}</label>
      <input id={id} type="search" className="input input--sm" value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} />
    </span>
  )
}

export function Segmented<T extends string>({ label, value, onChange, options }: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          className={option.value === value ? 'is-active' : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.value === value && <Icon name="check" size={18} />}
          {option.label}
        </button>
      ))}
    </div>
  )
}

/* ---------- Layout ---------- */

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {description !== undefined && <p className="page-header__desc">{description}</p>}
      </div>
      {actions !== undefined && <div className="page-header__actions">{actions}</div>}
    </header>
  )
}

export function Card({ title, subtitle, actions, children, className, padded = true }: {
  title?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  padded?: boolean
}) {
  return (
    <section className={['card', padded ? '' : 'card--flush', className ?? ''].filter(Boolean).join(' ')}>
      {(title !== undefined || actions !== undefined) && (
        <header className="card__header">
          <div>
            {title !== undefined && <h2 className="card__title">{title}</h2>}
            {subtitle !== undefined && <p className="card__subtitle">{subtitle}</p>}
          </div>
          {actions !== undefined && <div className="card__actions">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="toolbar">{children}</div>
}

/* ---------- Status ---------- */

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger'

export function Badge({ tone = 'neutral', children, icon }: { tone?: Tone; children: ReactNode; icon?: IconName }) {
  return (
    <span className={`badge badge--${tone}`}>
      {icon !== undefined && <Icon name={icon} size={14} />}
      {children}
    </span>
  )
}

const STATUS_TONES: Record<string, Tone> = {
  active: 'success',
  approved: 'success',
  resolved: 'success',
  success: 'success',
  published: 'success',
  pending: 'warning',
  pending_activation: 'warning',
  in_review: 'warning',
  open: 'warning',
  locked: 'warning',
  draft: 'neutral',
  dismissed: 'neutral',
  closed: 'neutral',
  deactivated: 'neutral',
  suspended: 'danger',
  rejected: 'danger',
  removed: 'danger',
  failure: 'danger',
  blocked: 'danger',
  hidden: 'danger',
}

const STATUS_ICONS: Partial<Record<Tone, IconName>> = { success: 'check', warning: 'clock', danger: 'alert' }

export function StatusBadge({ status }: { status: string }) {
  const tone = STATUS_TONES[status] ?? 'neutral'
  return <Badge tone={tone} {...(STATUS_ICONS[tone] !== undefined ? { icon: STATUS_ICONS[tone] } : {})}>{humanize(status)}</Badge>
}


/* ---------- Feedback ---------- */

export function Loading({ label = 'Loading…', rows = 3 }: { label?: string; rows?: number }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: rows }, (_, index) => <div key={index} className="skeleton" style={{ width: `${92 - index * 14}%` }} />)}
    </div>
  )
}

export function Empty({ icon = 'info', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <Icon name={icon} size={28} />
      <p className="empty__title">{title}</p>
      {children !== undefined && <div className="empty__body">{children}</div>}
    </div>
  )
}

export function ErrorNote({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div className="note note--danger" role="alert">
      <Icon name="alert" size={18} />
      <span>{errorMessage(error)}</span>
      {onRetry !== undefined && <Button size="sm" variant="ghost" onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export function Note({ tone = 'info', children, icon }: { tone?: 'info' | 'warning' | 'danger' | 'success'; children: ReactNode; icon?: IconName }) {
  const fallback: IconName = tone === 'success' ? 'check' : tone === 'info' ? 'info' : 'alert'
  return (
    <div className={`note note--${tone}`} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon name={icon ?? fallback} size={18} />
      <div>{children}</div>
    </div>
  )
}

/* ---------- Pagination ---------- */

export function Pager({ page, totalPages, total, onPage, noun = 'results', pageSize, onPageSize }: {
  page: number
  totalPages: number
  total: number
  onPage: (page: number) => void
  noun?: string
  /** With onPageSize, shows a "per page" choice (DEC-0055). */
  pageSize?: number
  onPageSize?: (size: number) => void
}) {
  const sizeId = useId()
  if (total === 0) return null
  return (
    <nav className="pager" aria-label="Pages">
      <span className="pager__info">{total.toLocaleString()} {noun} · page {page} of {Math.max(1, totalPages)}</span>
      {pageSize !== undefined && onPageSize !== undefined && (
        <span className="pager__size">
          <label htmlFor={sizeId}>Per page</label>
          <select id={sizeId} className="input input--select input--sm" value={pageSize} onChange={(event) => { onPageSize(Number(event.target.value)); onPage(1) }}>
            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </span>
      )}
      <div className="pager__buttons">
        <IconButton icon="chevron-left" label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} />
        <IconButton icon="chevron-right" label="Next page" disabled={page >= totalPages} onClick={() => onPage(page + 1)} />
      </div>
    </nav>
  )
}

/* ---------- Dialog ---------- */

export function Dialog({ open, title, onClose, children, footer, size = 'md' }: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg'
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  // The content stays rendered while the closing animation plays.
  const [rendered, setRendered] = useState(open)
  if (open && !rendered) setRendered(true)

  useEffect(() => {
    const dialog = ref.current
    if (dialog === null) return
    if (open) {
      dialog.removeAttribute('data-closing')
      if (!dialog.open) dialog.showModal()
      return
    }
    if (!dialog.open) return
    dialog.setAttribute('data-closing', '')
    const reduced = document.documentElement.dataset.reduceMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => {
      dialog.removeAttribute('data-closing')
      dialog.close()
      setRendered(false)
    }, reduced ? 0 : 180)
    return () => window.clearTimeout(timer)
  }, [open])

  return (
    <dialog
      ref={ref}
      className={`dialog dialog--${size}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      {rendered && (
        <div className="dialog__panel">
          <header className="dialog__header">
            <h2 id={titleId}>{title}</h2>
            <IconButton icon="x" label="Close" onClick={onClose} />
          </header>
          <div className="dialog__body">{children}</div>
          {footer !== undefined && <footer className="dialog__footer">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}

/* ---------- Data list ---------- */

export function KeyValues({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="kv">
      {items.map((item) => (
        <div key={item.label} className="kv__row">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
