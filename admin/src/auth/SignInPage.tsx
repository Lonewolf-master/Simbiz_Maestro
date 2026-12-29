import { useId, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ApiError, errorMessage, type SessionGrant } from '../lib/api.ts'
import { activateMfa, signIn, startMfaEnrollment, verifyMfa, type MfaEnrollment } from '../lib/endpoints.ts'
import { useSession } from '../lib/session.ts'
import { Button, Note, TextField } from '../components/ui.tsx'
import { EnrollmentKey, RecoveryCodesPanel } from '../components/mfa.tsx'
import { AuthLayout, CodeInput } from './AuthLayout.tsx'

type Step =
  | { name: 'credentials' }
  | { name: 'verify'; ticket: string; useRecovery: boolean }
  | { name: 'enroll'; ticket: string; enrollment: MfaEnrollment | null }
  | { name: 'recovery_codes'; grant: SessionGrant }

const END_MESSAGES: Record<string, string> = {
  idle: 'You were signed out after 30 minutes without activity.',
  expired: 'Your session ended. Sign in again.',
  password_changed: 'Your password was changed. Sign in with the new one.',
}

export function SignInPage() {
  const { state, completeSignIn } = useSession()
  const [step, setStep] = useState<Step>({ name: 'credentials' })
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const codeId = useId()
  const reason = state.status === 'signed_out' ? state.reason : null
  const location = useLocation()
  const notice = (location.state as { notice?: unknown } | null)?.notice

  const restart = (message: string) => {
    setStep({ name: 'credentials' })
    setPassword('')
    setCode('')
    setError(message)
  }

  const handleError = (caught: unknown) => {
    if (caught instanceof ApiError && (caught.code === 'MFA_TICKET_INVALID' || caught.code === 'MFA_LOCKED' || caught.code === 'MFA_ALREADY_ENABLED' || caught.code === 'MFA_NOT_STARTED')) {
      restart(caught.message)
      return
    }
    setError(errorMessage(caught))
  }

  const submitCredentials = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await signIn(email.trim(), password)
      // The password is not needed again; drop it from memory.
      setPassword('')
      setCode('')
      if (result.status === 'signed_in') {
        completeSignIn(result)
      } else if (result.status === 'mfa_required') {
        setStep({ name: 'verify', ticket: result.mfa_ticket, useRecovery: false })
      } else {
        setStep({ name: 'enroll', ticket: result.mfa_ticket, enrollment: null })
        setStep({ name: 'enroll', ticket: result.mfa_ticket, enrollment: await startMfaEnrollment(result.mfa_ticket) })
      }
    } catch (caught) {
      handleError(caught)
    } finally {
      setBusy(false)
    }
  }

  const submitVerify = async (event: FormEvent) => {
    event.preventDefault()
    if (step.name !== 'verify') return
    setBusy(true)
    setError(null)
    try {
      const grant = await verifyMfa(step.ticket, step.useRecovery ? { recovery_code: code.trim() } : { code })
      completeSignIn(grant)
    } catch (caught) {
      setCode('')
      handleError(caught)
    } finally {
      setBusy(false)
    }
  }

  const submitEnroll = async (event: FormEvent) => {
    event.preventDefault()
    if (step.name !== 'enroll') return
    setBusy(true)
    setError(null)
    try {
      const grant = await activateMfa(step.ticket, code)
      setCode('')
      setStep({ name: 'recovery_codes', grant })
    } catch (caught) {
      setCode('')
      handleError(caught)
    } finally {
      setBusy(false)
    }
  }

  if (step.name === 'recovery_codes') {
    const grant = step.grant
    return (
      <AuthLayout title="Save your recovery codes" subtitle="If you lose your phone, each of these codes lets you sign in once. They are shown only now.">
        <RecoveryCodesPanel email={grant.user.email} codes={grant.recovery_codes ?? []} doneLabel="Go to the portal" onDone={() => completeSignIn(grant)} />
      </AuthLayout>
    )
  }

  if (step.name === 'enroll') {
    return (
      <AuthLayout
        title="Set up your authenticator app"
        subtitle="The admin portal needs a second step at every sign-in. Use an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password."
        footer={<button type="button" className="link-btn" onClick={() => restart('')}>Cancel and start again</button>}
      >
        {step.enrollment === null ? (
          <p className="muted">Preparing your set-up code…</p>
        ) : (
          <form className="stack" onSubmit={submitEnroll}>
            <ol className="steps">
              <li>Open the app and add an account by scanning this code.</li>
            </ol>
            <EnrollmentKey enrollment={step.enrollment} />
            <ol className="steps" start={2}>
              <li>Enter the 6-digit code the app shows.</li>
            </ol>
            <CodeInput id={codeId} digits={6} value={code} onChange={setCode} label="Code from the app" autoFocus />
            {error && <Note tone="danger">{error}</Note>}
            <Button type="submit" variant="primary" busy={busy} disabled={code.length !== 6}>Turn on and continue</Button>
          </form>
        )}
      </AuthLayout>
    )
  }

  if (step.name === 'verify') {
    return (
      <AuthLayout
        title="Two-step check"
        subtitle={step.useRecovery ? 'Enter one of the recovery codes you saved when you set up the app. Each code works once.' : 'Enter the 6-digit code from your authenticator app.'}
        footer={<button type="button" className="link-btn" onClick={() => restart('')}>Use a different account</button>}
      >
        <form className="stack" onSubmit={submitVerify}>
          {step.useRecovery ? (
            <TextField
              label="Recovery code"
              value={code}
              onChange={(event) => setCode(event.target.value.slice(0, 20))}
              autoComplete="off"
              spellCheck={false}
              placeholder="XXXX-XXXX"
              autoFocus
              required
            />
          ) : (
            <CodeInput id={codeId} digits={6} value={code} onChange={setCode} label="Authentication code" autoFocus />
          )}
          {error && <Note tone="danger">{error}</Note>}
          <Button type="submit" variant="primary" busy={busy} disabled={step.useRecovery ? code.trim().length < 8 : code.length !== 6}>Verify</Button>
          <button
            type="button"
            className="link-btn"
            onClick={() => {
              setCode('')
              setError(null)
              setStep({ ...step, useRecovery: !step.useRecovery })
            }}
          >
            {step.useRecovery ? 'Use the authenticator app' : 'Lost your phone? Use a recovery code'}
          </button>
        </form>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Use the email and password of the staff account the Super Admin created for you. If you turned on an authenticator app, you enter its code next."
      footer={
        <>
          <Link to="/forgot-password">Forgot password?</Link>
          <span aria-hidden="true">·</span>
          <Link to="/activate">Activate a new account</Link>
        </>
      }
    >
      <form className="stack" onSubmit={submitCredentials}>
        {typeof notice === 'string' && error === null && <Note tone="success">{notice}</Note>}
        {reason !== null && END_MESSAGES[reason] !== undefined && error === null && typeof notice !== 'string' && <Note tone="info">{END_MESSAGES[reason]}</Note>}
        <TextField label="Email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus />
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
        {error ? <Note tone="danger">{error}</Note> : null}
        <Button type="submit" variant="primary" busy={busy} disabled={email.trim() === '' || password === ''}>Sign in</Button>
      </form>
    </AuthLayout>
  )
}
