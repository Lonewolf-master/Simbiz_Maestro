/**
 * Authentication screens (T11): sign-in, sign-up, forgot-password,
 * reset-password. All strings are module consts for later i18n extraction
 * (T14). Passwords use the backend policy: min 10 chars, letter + number.
 */

import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { LogoLink } from '../../components/Navigation.tsx'
import { ApiError, apiPost } from '../../app/api.ts'
import { useAuth } from '../../app/auth.tsx'

/* ---------- Copy ---------- */

const COPY = {
  signInTitle: 'Welcome back',
  signInSubtitle: 'Sign in to save products and chat with vendors.',
  identifierLabel: 'Email or phone',
  identifierPlaceholder: 'you@example.com or +237 6XX XX XX XX',
  passwordLabel: 'Password',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  signInSubmit: 'Sign in',
  signingIn: 'Signing in…',
  noAccount: 'New to Simbingiz?',
  createAccount: 'Create an account',
  forgotPassword: 'Forgot password?',
  signUpTitle: 'Create your account',
  signUpSubtitle: 'One account for shopping and selling.',
  displayNameLabel: 'Display name',
  displayNamePlaceholder: 'Amina Ngono',
  phoneLabel: 'Phone (WhatsApp)',
  phoneHint: 'Vendors reach you here; we never share it publicly.',
  phonePlaceholder: '+237 6XX XX XX XX',
  emailLabel: 'Email',
  emailPlaceholder: 'you@example.com',
  passwordHint: 'At least 10 characters, including a letter and a number.',
  confirmPasswordLabel: 'Confirm password',
  localeLabel: 'Language',
  localeEn: 'English',
  localeFr: 'Français',
  signUpSubmit: 'Create account',
  creatingAccount: 'Creating account…',
  haveAccount: 'Already have an account?',
  passwordMismatch: 'Passwords do not match.',
  passwordPolicy: 'Password must be at least 10 characters with a letter and a number.',
  forgotTitle: 'Reset your password',
  forgotSubtitle: 'Enter your email and we will send a reset link.',
  forgotSubmit: 'Send reset link',
  forgotSending: 'Sending…',
  forgotSuccessTitle: 'Check your email',
  forgotSuccessBody:
    'If an account exists for that address, a password reset link is on its way. The link expires in 30 minutes.',
  backToSignIn: 'Back to sign in',
  resetTitle: 'Choose a new password',
  resetSubtitle: 'Pick a strong password for your account.',
  resetSubmit: 'Update password',
  resetting: 'Updating…',
  resetSuccessTitle: 'Password updated',
  resetSuccessBody: 'Your password has been changed. Sign in with your new password.',
  resetMissingToken: 'This reset link is missing its token. Request a new one.',
  genericError: 'Something went wrong. Please try again.',
} as const

function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="page" style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
      <div className="card" style={{ width: 'min(100%, 26rem)' }}>
        <div className="card__body stack" style={{ gap: '1.25rem' }}>
          <div className="center stack" style={{ gap: '0.5rem', alignItems: 'center' }}>
            <LogoLink />
            <h1 style={{ fontSize: 'var(--text-2xl)' }}>{title}</h1>
            <p className="muted small">{subtitle}</p>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <Input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        style={{ position: 'absolute', right: '0.25rem', top: '50%', transform: 'translateY(-50%)' }}
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? COPY.hidePassword : COPY.showPassword}
      >
        {visible ? COPY.hidePassword : COPY.showPassword}
      </button>
    </div>
  )
}

function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : COPY.genericError
}

function useRedirectTarget(): string {
  const location = useLocation()
  const state = location.state as { from?: string } | null
  return state?.from && state.from.startsWith('/') ? state.from : '/account'
}

/* ---------- Sign in ---------- */

export function SignInPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const redirectTo = useRedirectTarget()
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await login(identifier.trim(), password)
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setLoading(false)
    }
  }

  return (
    <AuthCard title={COPY.signInTitle} subtitle={COPY.signInSubtitle}>
      <form className="stack" style={{ gap: '1rem' }} onSubmit={submit}>
        <Input
          label={COPY.identifierLabel}
          autoComplete="username"
          required
          placeholder={COPY.identifierPlaceholder}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />
        <PasswordInput
          label={COPY.passwordLabel}
          autoComplete="current-password"
          required
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error ? <p className="field__error" role="alert">{error}</p> : null}
        <Button type="submit" size="lg" block loading={loading}>
          {loading ? COPY.signingIn : COPY.signInSubmit}
        </Button>
      </form>
      <p className="small muted center">
        <Link to="/auth/forgot-password">{COPY.forgotPassword}</Link>
      </p>
      <p className="small muted center">
        {COPY.noAccount}{' '}
        <Link to="/auth/sign-up">{COPY.createAccount}</Link>
      </p>
    </AuthCard>
  )
}

/* ---------- Sign up ---------- */

export function SignUpPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const redirectTo = useRedirectTarget()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [locale, setLocale] = useState<'en' | 'fr'>('en')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldError(null)
    if (password !== confirm) {
      setFieldError(COPY.passwordMismatch)
      return
    }
    setLoading(true)
    try {
      await register({
        email: email.trim(),
        password,
        display_name: displayName.trim(),
        ...(phone.trim() !== '' ? { phone: phone.trim() } : {}),
        locale,
      })
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setLoading(false)
    }
  }

  return (
    <AuthCard title={COPY.signUpTitle} subtitle={COPY.signUpSubtitle}>
      <form className="stack" style={{ gap: '1rem' }} onSubmit={submit}>
        <Input
          label={COPY.displayNameLabel}
          autoComplete="name"
          required
          placeholder={COPY.displayNamePlaceholder}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
        <Input
          label={COPY.emailLabel}
          type="email"
          autoComplete="email"
          required
          placeholder={COPY.emailPlaceholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          label={COPY.phoneLabel}
          type="tel"
          autoComplete="tel"
          optional
          hint={COPY.phoneHint}
          placeholder={COPY.phonePlaceholder}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <PasswordInput
          label={COPY.passwordLabel}
          autoComplete="new-password"
          required
          minLength={10}
          hint={COPY.passwordHint}
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <PasswordInput
          label={COPY.confirmPasswordLabel}
          autoComplete="new-password"
          required
          minLength={10}
          placeholder="••••••••"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          error={fieldError ?? undefined}
        />
        <Select
          label={COPY.localeLabel}
          value={locale}
          onChange={(e) => setLocale(e.target.value === 'fr' ? 'fr' : 'en')}
        >
          <option value="en">{COPY.localeEn}</option>
          <option value="fr">{COPY.localeFr}</option>
        </Select>
        {error ? <p className="field__error" role="alert">{error}</p> : null}
        <Button type="submit" size="lg" block loading={loading}>
          {loading ? COPY.creatingAccount : COPY.signUpSubmit}
        </Button>
      </form>
      <p className="small muted center">
        {COPY.haveAccount}{' '}
        <Link to="/auth/sign-in">{COPY.signInSubmit.toLowerCase()}</Link>
      </p>
    </AuthCard>
  )
}

/* ---------- Forgot password ---------- */

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      // Endpoint always returns a generic {status:'ok'} — no enumeration.
      await apiPost('/auth/forgot-password', { email: email.trim() }, { auth: false })
      setSent(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthCard
      title={sent ? COPY.forgotSuccessTitle : COPY.forgotTitle}
      subtitle={sent ? COPY.forgotSuccessBody : COPY.forgotSubtitle}
    >
      {sent ? (
        <Link to="/auth/sign-in" className="btn btn--primary btn--lg btn--block">
          {COPY.backToSignIn}
        </Link>
      ) : (
        <form className="stack" style={{ gap: '1rem' }} onSubmit={submit}>
          <Input
            label={COPY.emailLabel}
            type="email"
            autoComplete="email"
            required
            placeholder={COPY.emailPlaceholder}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error ? <p className="field__error" role="alert">{error}</p> : null}
          <Button type="submit" size="lg" block loading={loading}>
            {loading ? COPY.forgotSending : COPY.forgotSubmit}
          </Button>
        </form>
      )}
    </AuthCard>
  )
}

/* ---------- Reset password ---------- */

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const token = params.get('token') ?? ''
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [loading, setLoading] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldError(null)
    if (password !== confirm) {
      setFieldError(COPY.passwordMismatch)
      return
    }
    setLoading(true)
    try {
      await apiPost('/auth/reset-password', { token, password }, { auth: false })
      setDone(true)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  if (done) {
    return (
      <AuthCard title={COPY.resetSuccessTitle} subtitle={COPY.resetSuccessBody}>
        <Link to="/auth/sign-in" className="btn btn--primary btn--lg btn--block">
          {COPY.backToSignIn}
        </Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title={COPY.resetTitle} subtitle={COPY.resetSubtitle}>
      {token === '' ? (
        <div className="stack" style={{ gap: '1rem' }}>
          <p className="muted small">{COPY.resetMissingToken}</p>
          <Link to="/auth/forgot-password" className="btn btn--primary btn--lg btn--block">
            {COPY.forgotSubmit}
          </Link>
        </div>
      ) : (
        <form className="stack" style={{ gap: '1rem' }} onSubmit={submit}>
          <PasswordInput
            label={COPY.passwordLabel}
            autoComplete="new-password"
            required
            minLength={10}
            hint={COPY.passwordHint}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <PasswordInput
            label={COPY.confirmPasswordLabel}
            autoComplete="new-password"
            required
            minLength={10}
            placeholder="••••••••"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={fieldError ?? undefined}
          />
          {error ? <p className="field__error" role="alert">{error}</p> : null}
          <Button type="submit" size="lg" block loading={loading}>
            {loading ? COPY.resetting : COPY.resetSubmit}
          </Button>
        </form>
      )}
      <p className="small muted center">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('/auth/sign-in')}>
          {COPY.backToSignIn}
        </button>
      </p>
    </AuthCard>
  )
}
