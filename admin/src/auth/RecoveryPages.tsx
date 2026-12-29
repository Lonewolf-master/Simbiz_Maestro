import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../lib/api.ts'
import { activateAccount, recoveryOptions, requestResetCode, resetPassword, verifyResetCode, type RecoveryOptions } from '../lib/endpoints.ts'
import { Button, Note, Segmented, TextField } from '../components/ui.tsx'
import { AuthLayout, CodeInput } from './AuthLayout.tsx'
import { PASSWORD_HINT, passwordProblem } from './password.ts'

const CODE_DIGITS = 8

/** Forgot password: code by email or WhatsApp, then a new password. */
export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const codeId = useId()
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
    recoveryOptions().then(setOptions).catch(() => setOptions({ channels: { email: false, whatsapp: false }, code_length: CODE_DIGITS }))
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
      const result = await requestResetCode(identifier.trim(), channel)
      setMessage(result.message)
      setStep('code')
      setCooldown(60)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await verifyResetCode(identifier.trim(), code)
      setToken(result.reset_token)
      setCode('')
      setStep('password')
    } catch (caught) {
      setCode('')
      setError(errorMessage(caught))
    } finally {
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
      await resetPassword(token, password)
      navigate('/sign-in', { replace: true, state: { notice: 'Password changed. Sign in with your new password.' } })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const noChannel = options !== null && !options.channels.email && !options.channels.whatsapp
  const footer = <Link to="/sign-in">Back to sign in</Link>

  if (step === 'password') {
    return (
      <AuthLayout title="Choose a new password" subtitle={PASSWORD_HINT} footer={footer}>
        <form className="stack" onSubmit={submitPassword}>
          <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required autoFocus />
          <TextField label="Repeat the new password" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
          {error && <Note tone="danger">{error}</Note>}
          <Button type="submit" variant="primary" busy={busy}>Change password</Button>
          <p className="muted small">Changing the password signs you out everywhere.</p>
        </form>
      </AuthLayout>
    )
  }

  if (step === 'code') {
    return (
      <AuthLayout title="Enter the code" subtitle={message ?? undefined} footer={footer}>
        <form className="stack" onSubmit={submitCode}>
          <CodeInput id={codeId} digits={CODE_DIGITS} value={code} onChange={setCode} label={`${CODE_DIGITS}-digit code`} autoFocus />
          <p className="muted small">The code expires in 10 minutes. After 5 wrong tries you need a new one.</p>
          {error && <Note tone="danger">{error}</Note>}
          <Button type="submit" variant="primary" busy={busy} disabled={code.length !== CODE_DIGITS}>Continue</Button>
          <Button variant="ghost" disabled={cooldown > 0 || busy} onClick={() => void requestCode()}>
            {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
          </Button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Reset your password" subtitle="We’ll send an 8-digit code. For your privacy we never say whether an account exists." footer={footer}>
      <form className="stack" onSubmit={requestCode}>
        {options !== null && options.channels.whatsapp && options.channels.email && (
          <Segmented
            label="Send the code by"
            value={channel}
            onChange={(value) => {
              setChannel(value)
              setIdentifier('')
            }}
            options={[{ value: 'email', label: 'Email' }, { value: 'whatsapp', label: 'WhatsApp' }]}
          />
        )}
        {noChannel && <Note tone="warning">Password reset codes cannot be sent at the moment. Ask the Super Admin for help.</Note>}
        <TextField
          label={channel === 'whatsapp' ? 'Phone number on your account' : 'Email'}
          type={channel === 'whatsapp' ? 'tel' : 'email'}
          autoComplete={channel === 'whatsapp' ? 'tel' : 'username'}
          placeholder={channel === 'whatsapp' ? '+237 6XX XXX XXX' : undefined}
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          required
          autoFocus
        />
        {error && <Note tone="danger">{error}</Note>}
        <Button type="submit" variant="primary" busy={busy} disabled={identifier.trim() === '' || noChannel}>Send code</Button>
      </form>
    </AuthLayout>
  )
}

/** First sign-in for an account the Super Admin created: code from the email + own password. */
export function ActivatePage() {
  const navigate = useNavigate()
  const codeId = useId()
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
      const result = await activateAccount(email.trim(), code, password)
      navigate('/sign-in', { replace: true, state: { notice: `${result.message} You will then set up your authenticator app.` } })
    } catch (caught) {
      setCode('')
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Activate your account"
      subtitle="Enter the 8-digit code from your activation email and choose your own password. The code is valid for 24 hours."
      footer={<Link to="/sign-in">Back to sign in</Link>}
    >
      <form className="stack" onSubmit={submit}>
        <TextField label="Email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus />
        <CodeInput id={codeId} digits={CODE_DIGITS} value={code} onChange={setCode} label="Activation code" />
        <TextField label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} value={password} onChange={(event) => setPassword(event.target.value)} required />
        <TextField label="Repeat the new password" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
        {error && <Note tone="danger">{error}</Note>}
        <Button type="submit" variant="primary" busy={busy} disabled={email.trim() === '' || code.length !== CODE_DIGITS}>Activate account</Button>
        <p className="muted small">Code expired? Ask the Super Admin to send a new one.</p>
      </form>
    </AuthLayout>
  )
}
