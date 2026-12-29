/** Shared layout pieces for the sign-in, sign-up, recovery and Google screens. */

import { useId, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { FormField, Input } from '../../components/FormControls.tsx'
import { Icon } from '../../components/icons.tsx'
import { Wordmark } from '../../components/Wordmark.tsx'
import { isSafePath, MEMBER_ONLY_PREFIXES } from './auth-paths.ts'

const COPY = {
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  continueAsGuest: 'Continue as guest',
  guestNote: 'Browse, search and contact stores without an account.',
  or: 'or',
} as const

export function AuthScreen({ title, subtitle, children, guest = false }: { title: string; subtitle: string; children: ReactNode; guest?: boolean }) {
  return (
    <main className="auth-page">
      <div className="auth-content" role="region" aria-label={title}>
        <NavLink to="/" className="brand auth-brand" aria-label="SiMBBiZ home">
          <Wordmark />
        </NavLink>
        <h1>{title}</h1>
        <p className="auth-sub">{subtitle}</p>
        {children}
        {guest ? <GuestOption /> : null}
      </div>
    </main>
  )
}

function GuestOption() {
  const navigate = useNavigate()
  const location = useLocation()
  const state = location.state as { from?: string } | null
  const query = new URLSearchParams(location.search).get('from')
  const from = isSafePath(state?.from) ? state.from : isSafePath(query) ? query : null
  const target = from !== null && !MEMBER_ONLY_PREFIXES.some((prefix) => from.startsWith(prefix)) ? from : '/'
  return (
    <div className="auth-guest">
      <div className="auth-divider" role="separator"><span>{COPY.or}</span></div>
      <Button variant="secondary" size="lg" block onClick={() => navigate(target, { replace: true })}>
        {COPY.continueAsGuest}
      </Button>
      <p className="auth-guest__note">{COPY.guestNote}</p>
    </div>
  )
}

export function PasswordInput({ label, hint, id, ...props }: React.ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false)
  const autoId = useId()
  const controlId = id ?? autoId
  return (
    <FormField label={label ?? ''} htmlFor={controlId} hint={hint}>
      <div className="password-field">
        <Input {...props} id={controlId} aria-describedby={hint ? `${controlId}-hint` : undefined} type={visible ? 'text' : 'password'} />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? COPY.hidePassword : COPY.showPassword}
          aria-pressed={visible}
        >
          <Icon name={visible ? 'eye-off' : 'eye'} size={17} />
        </button>
      </div>
    </FormField>
  )
}
