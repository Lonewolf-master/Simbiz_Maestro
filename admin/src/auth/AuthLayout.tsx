import type { ReactNode } from 'react'
import { Icon } from '@simbiz/ui-theme/icons-outlined'
import { Wordmark } from '@simbiz/ui-theme/wordmark'

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="auth">
      <main className="auth__panel">
        <div className="auth__brand">
          <span className="brand" role="img" aria-label="SiMBBiZ Admin">
            <Wordmark />
            <span className="brand__tag" aria-hidden="true">Admin</span>
          </span>
        </div>
        <h1 className="auth__title">{title}</h1>
        {subtitle !== undefined && <p className="auth__subtitle">{subtitle}</p>}
        {children}
        {footer !== undefined && <div className="auth__footer">{footer}</div>}
      </main>
      <p className="auth__legal">
        <Icon name="lock" size={14} /> Staff only. Every sign-in and action is recorded.
      </p>
    </div>
  )
}

/** Numeric one-time code input (authenticator or emailed code). */
export function CodeInput({ id, digits, value, onChange, autoFocus = false, label }: {
  id: string
  digits: number
  value: string
  onChange: (value: string) => void
  autoFocus?: boolean
  label: string
}) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>{label}</label>
      <input
        id={id}
        className="input input--code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={`[0-9]{${digits}}`}
        maxLength={digits}
        placeholder={'•'.repeat(digits)}
        value={value}
        // Users paste codes with spaces or dashes; keep digits only.
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, digits))}
        autoFocus={autoFocus}
        required
      />
    </div>
  )
}
