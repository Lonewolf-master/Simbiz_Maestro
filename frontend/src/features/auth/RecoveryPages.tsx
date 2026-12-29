/**
 * Password reset and account activation with 8-digit codes (DEC-0041,
 * DEC-0042). Forgot password: code by email or WhatsApp → a short-lived reset
 * token → new password. Activation: accounts the Super Admin created
 * (ambassadors) enter the emailed code and choose their own password.
 * Responses never say whether an account exists.
 */

import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { FormField, Input } from '../../components/FormControls.tsx'
import { ApiError, apiGet, apiPost } from '../../app/api.ts'
import { AuthScreen, PasswordInput } from './AuthScreen.tsx'

const CODE_DIGITS = 8
const RESEND_SECONDS = 60
const PASSWORD_HINT = 'At least 10 characters, including a letter and a number.'

interface RecoveryOptions {
  channels: { email: boolean; whatsapp: boolean }
  code_length: number
}

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'
}

function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must be at least 10 characters with a letter and a number.'
  }
  if (password !== confirm) return 'Passwords do not match.'
  return null
}

function CodeField({ label, value, onChange, autoFocus = false }: { label: string; value: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  const id = useId()
  return (
    <FormField label={label} htmlFor={id}>
      <input
        id={id}
        className="field__control field__control--code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={`[0-9]{${CODE_DIGITS}}`}
        maxLength={CODE_DIGITS}
        placeholder={'•'.repeat(CODE_DIGITS)}
        value={value}
        // People paste codes with spaces or dashes; keep digits only.
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, CODE_DIGITS))}
        autoFocus={autoFocus}
        required
      />
    </FormField>
  )
}

/* ---------- Forgot password ---------- */

export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [options, setOptions] = useState<RecoveryOptions | null>(null)
  const [channel, setChannel] = useState<'email' | 'whatsapp'>('email')
  const [identifier, setIdentifier] = useState('')
  const [step, setStep] = useState<'request' | 'code' | 'password'>('request')
  const [code, setCode] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    apiGet<RecoveryOptions>('/auth/recovery-options', { auth: false })
      .then((result) => {
        setOptions(result)
        if (!result.channels.email && result.channels.whatsapp) setChannel('whatsapp')
      })
      .catch(() => setOptions({ channels: { email: false, whatsapp: false }, code_length: CODE_DIGITS }))
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const requestCode = async (event?: FormEvent) => {
    event?.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await apiPost<{ message: string }>('/auth/forgot-password', { identifier: identifier.trim(), channel }, { auth: false })
      setMessage(result.message)
      setStep('code')
      setCooldown(RESEND_SECONDS)
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await apiPost<{ reset_token: string }>('/auth/reset-password/verify', { identifier: identifier.trim(), code }, { auth: false })
      setToken(result.reset_token)
      setStep('password')
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setCode('')
      setBusy(false)
    }
  }

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault()
    const problem = passwordProblem(password, confirm)
    if (problem !== null || token === null) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await apiPost('/auth/reset-password', { token, password }, { auth: false })
      navigate('/auth/sign-in', { replace: true, state: { notice: 'Password changed. Sign in with your new password.' } })
    } catch (caught) {
      setError(errorText(caught))
      setBusy(false)
    }
  }

  const noChannel = options !== null && !options.channels.email && !options.channels.whatsapp
  const both = options !== null && options.channels.email && options.channels.whatsapp
  const back = (
    <p className="small muted center">
      <Link to="/auth/sign-in">Back to sign in</Link>
    </p>
  )

  if (step === 'password') {
    return (
      <AuthScreen title="Choose a new password" subtitle="Changing your password signs you out on every device.">
        <form className="stack" style={{ gap: '1rem' }} onSubmit={submitPassword}>
          <PasswordInput label="New password" autoComplete="new-password" required minLength={10} hint={PASSWORD_HINT} value={password} onChange={(event) => setPassword(event.target.value)} autoFocus />
          <PasswordInput label="Confirm password" autoComplete="new-password" required minLength={10} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          {error ? <p className="field__error" role="alert">{error}</p> : null}
          <Button type="submit" size="lg" block loading={busy}>Update password</Button>
        </form>
        {back}
      </AuthScreen>
    )
  }

  if (step === 'code') {
    return (
      <AuthScreen title="Enter the code" subtitle={message ?? 'Check your messages for the code.'}>
        <form className="stack" style={{ gap: '1rem' }} onSubmit={submitCode}>
          <CodeField label={`${CODE_DIGITS}-digit code`} value={code} onChange={setCode} autoFocus />
          <p className="small muted">The code expires in 10 minutes. After 5 wrong tries you need a new one.</p>
          {error ? <p className="field__error" role="alert">{error}</p> : null}
          <Button type="submit" size="lg" block loading={busy} disabled={code.length !== CODE_DIGITS}>Continue</Button>
          <Button variant="ghost" block disabled={cooldown > 0 || busy} onClick={() => void requestCode()}>
            {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
          </Button>
        </form>
        {back}
      </AuthScreen>
    )
  }

  return (
    <AuthScreen title="Reset your password" subtitle={`We’ll send you an ${CODE_DIGITS}-digit code. For your privacy we never say whether an account exists.`}>
      <form className="stack" style={{ gap: '1rem' }} onSubmit={requestCode}>
        {both ? (
          <div className="field">
            <span className="field__label" id="reset-channel-label">Send the code by</span>
            <div className="segmented" role="radiogroup" aria-labelledby="reset-channel-label">
              {(['email', 'whatsapp'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={channel === value}
                  aria-selected={channel === value}
                  onClick={() => { setChannel(value); setIdentifier(''); setError(null) }}
                >
                  {value === 'email' ? 'Email' : 'WhatsApp'}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {noChannel ? <p className="field__error" role="alert">Reset codes cannot be sent at the moment. Please try again later.</p> : null}
        <Input
          label={channel === 'whatsapp' ? 'Phone number on your account' : 'Email'}
          type={channel === 'whatsapp' ? 'tel' : 'email'}
          autoComplete={channel === 'whatsapp' ? 'tel' : 'email'}
          placeholder={channel === 'whatsapp' ? '+237 6XX XX XX XX' : 'you@example.com'}
          hint={channel === 'whatsapp' ? 'The code arrives as a WhatsApp message from SiMBBiZ.' : undefined}
          required
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
        />
        {error ? <p className="field__error" role="alert">{error}</p> : null}
        <Button type="submit" size="lg" block loading={busy} disabled={identifier.trim() === '' || noChannel || options === null}>Send code</Button>
      </form>
      {back}
    </AuthScreen>
  )
}

/* ---------- Activate an account ---------- */

export function ActivateAccountPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const problem = passwordProblem(password, confirm)
    if (problem !== null) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await apiPost<{ message: string }>('/auth/activate', { email: email.trim(), code, password }, { auth: false })
      navigate('/auth/sign-in', { replace: true, state: { notice: result.message } })
    } catch (caught) {
      setCode('')
      setError(errorText(caught))
      setBusy(false)
    }
  }

  return (
    <AuthScreen title="Activate your account" subtitle="Enter the 8-digit code from your activation email and choose your own password. The code works for 24 hours.">
      <form className="stack" style={{ gap: '1rem' }} onSubmit={submit}>
        <Input label="Email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} autoFocus />
        <CodeField label="Activation code" value={code} onChange={setCode} />
        <PasswordInput label="New password" autoComplete="new-password" required minLength={10} hint={PASSWORD_HINT} value={password} onChange={(event) => setPassword(event.target.value)} />
        <PasswordInput label="Confirm password" autoComplete="new-password" required minLength={10} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        {error ? <p className="field__error" role="alert">{error}</p> : null}
        <Button type="submit" size="lg" block loading={busy} disabled={email.trim() === '' || code.length !== CODE_DIGITS}>Activate account</Button>
        <p className="small muted">Code expired? Ask the SiMBBiZ team member who created your account to send a new one.</p>
      </form>
      <p className="small muted center">
        <Link to="/auth/sign-in">Back to sign in</Link>
      </p>
    </AuthScreen>
  )
}
