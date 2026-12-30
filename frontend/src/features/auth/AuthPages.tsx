/**
 * Authentication screens (T11): sign-in and sign-up. Code-based password
 * reset and account activation live in RecoveryPages.tsx. All strings are module consts for later i18n extraction
 * (T14). Passwords use the backend policy: min 10 chars, letter + number.
 */

import { useCallback, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, PhoneInput, Select, type PhoneValue } from '../../components/FormControls.tsx'
import { DEFAULT_PHONE_COUNTRY, isPhoneComplete, phoneLengthMessage, toInternational } from '@simbiz/ui-theme/phone'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import type { TokenPair } from '../../app/api.ts'
import type { EmailVerification } from '../../app/email-verification.ts'
import type { GoogleChallenge, GoogleSignedIn } from '../../app/google.ts'
import { EmailVerifyWaiting } from './EmailVerification.tsx'
import { isSafePath } from './auth-paths.ts'
import { AuthScreen, PasswordInput } from './AuthScreen.tsx'
import { GoogleAuthButton, GoogleSignUpWaiting } from './GoogleAuth.tsx'

/* ---------- Copy ---------- */

const COPY = {
  signInTitle: 'Welcome back',
  signInSubtitle: 'Sign in to save products, follow stores and join the conversation.',
  identifierLabel: 'Email or phone',
  identifierPlaceholder: 'you@example.com or +237 6XX XX XX XX',
  passwordLabel: 'Password',
  signInSubmit: 'Sign in',
  signingIn: 'Signing in…',
  noAccount: 'New to SiMBBiZ?',
  createAccount: 'Create an account',
  forgotPassword: 'Forgot password?',
  activateAccount: 'Activate an account',
  signUpTitle: 'Create your account',
  signUpSubtitle: 'One account for shopping and selling.',
  displayNameLabel: 'Display name',
  displayNamePlaceholder: 'Amina Ngono',
  phoneLabel: 'Phone (WhatsApp)',
  phoneHint: 'Pick your country code, then type your number. Vendors reach you here; we never share it publicly.',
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
  genericError: 'Something went wrong. Please try again.',
  orEmail: 'or use your email',
  linkedNotice: 'Your Google account is now linked. For your security, the old password was removed: use Google, or set a password with “Forgot password?”.',
} as const

function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : COPY.genericError
}

/** Where to go after auth: router state `from`, else `?from=`, else /account. */
function useRedirectTarget(): string {
  const location = useLocation()
  const state = location.state as { from?: string } | null
  const query = new URLSearchParams(location.search).get('from')
  if (isSafePath(state?.from)) return state.from
  if (isSafePath(query)) return query
  return '/account'
}

/** Finishes any Google sign-in: adopt the session, explain a removed password, go on. */
function useGoogleFinish(redirectTo: string) {
  const { adoptTokens } = useAuth()
  const navigate = useNavigate()
  return useCallback(async (result: GoogleSignedIn) => {
    await adoptTokens(result.tokens)
    if (result.password_removed === true) {
      navigate('/account', { replace: true, state: { notice: COPY.linkedNotice } })
      return
    }
    navigate(redirectTo, { replace: true })
  }, [adoptTokens, navigate, redirectTo])
}

/** After email verification (DEC-0057): adopt the session the check returned, go on. */
function useVerifiedFinish(redirectTo: string) {
  const { adoptTokens } = useAuth()
  const navigate = useNavigate()
  return useCallback(async (tokens: TokenPair) => {
    await adoptTokens(tokens)
    navigate(redirectTo, { replace: true })
  }, [adoptTokens, navigate, redirectTo])
}

function OrDivider() {
  return <div className="auth-divider" role="separator"><span>{COPY.orEmail}</span></div>
}

/* ---------- Sign in ---------- */

export function SignInPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const redirectTo = useRedirectTarget()
  const location = useLocation()
  const notice = (location.state as { notice?: unknown } | null)?.notice
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [verification, setVerification] = useState<EmailVerification | null>(null)
  const finishGoogle = useGoogleFinish(redirectTo)
  const finishVerified = useVerifiedFinish(redirectTo)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const pending = await login(identifier.trim(), password)
      if (pending !== null) {
        setVerification(pending)
        setLoading(false)
        return
      }
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setLoading(false)
    }
  }

  if (verification !== null) {
    return <EmailVerifyWaiting verification={verification} onSignedIn={finishVerified} onCancel={() => { setVerification(null); setPassword('') }} />
  }

  return (
    <AuthScreen title={COPY.signInTitle} subtitle={COPY.signInSubtitle} guest>
      {typeof notice === 'string' ? <p className="auth-notice" role="status">{notice}</p> : null}
      <GoogleAuthButton intent="sign_in" onSignedIn={finishGoogle} />
      <OrDivider />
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
        {' · '}
        <Link to="/auth/activate">{COPY.activateAccount}</Link>
      </p>
      <p className="small muted center">
        {COPY.noAccount}{' '}
        <Link to="/auth/sign-up" state={{ from: redirectTo }}>{COPY.createAccount}</Link>
      </p>
    </AuthScreen>
  )
}

/* ---------- Sign up ---------- */

export function SignUpPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const redirectTo = useRedirectTarget()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, number: '' })
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [locale, setLocale] = useState<'en' | 'fr'>('en')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [challenge, setChallenge] = useState<GoogleChallenge | null>(null)
  const [verification, setVerification] = useState<EmailVerification | null>(null)
  const finishGoogle = useGoogleFinish(redirectTo)
  const finishVerified = useVerifiedFinish(redirectTo)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setFieldError(null)
    setPhoneError(null)
    const hasPhone = phone.number.trim() !== ''
    if (hasPhone && !isPhoneComplete(phone.country, phone.number)) {
      setPhoneError(phoneLengthMessage(phone.country))
      return
    }
    if (password !== confirm) {
      setFieldError(COPY.passwordMismatch)
      return
    }
    setLoading(true)
    try {
      const pending = await register({
        email: email.trim(),
        password,
        display_name: displayName.trim(),
        ...(hasPhone ? { phone: toInternational(phone.country, phone.number) } : {}),
        locale,
      })
      // New email accounts confirm their email first (DEC-0057).
      if (pending !== null) {
        setVerification(pending)
        setLoading(false)
        return
      }
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
      setLoading(false)
    }
  }

  if (challenge !== null) {
    return <GoogleSignUpWaiting challenge={challenge} onSignedIn={finishGoogle} onCancel={() => setChallenge(null)} />
  }
  if (verification !== null) {
    // The account exists now; cancelling goes to sign-in, where a new link can be sent.
    return <EmailVerifyWaiting verification={verification} onSignedIn={finishVerified} onCancel={() => navigate('/auth/sign-in', { replace: true, state: { from: redirectTo } })} />
  }

  return (
    <AuthScreen title={COPY.signUpTitle} subtitle={COPY.signUpSubtitle} guest>
      <GoogleAuthButton intent="sign_up" locale={locale} onSignedIn={finishGoogle} onChallenge={setChallenge} />
      <OrDivider />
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
        <PhoneInput
          label={COPY.phoneLabel}
          optional
          hint={COPY.phoneHint}
          error={phoneError ?? undefined}
          value={phone}
          onChange={(next) => { setPhone(next); setPhoneError(null) }}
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
        <Link to="/auth/sign-in" state={{ from: redirectTo }}>{COPY.signInSubmit.toLowerCase()}</Link>
      </p>
    </AuthScreen>
  )
}
