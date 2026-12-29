import { useId, useState, type FormEvent } from 'react'
import { ApiError, errorMessage } from '../lib/api.ts'
import { confirmMfaSetup, startMfaSetup, type MfaEnrollment } from '../lib/endpoints.ts'
import { useSession, useStaff } from '../lib/session.ts'
import { Badge, Button, Card, Note, TextField } from '../components/ui.tsx'
import { EnrollmentKey, RecoveryCodesPanel } from '../components/mfa.tsx'
import { CodeInput } from '../auth/AuthLayout.tsx'

type Step =
  | { name: 'idle' }
  | { name: 'password' }
  | { name: 'scan'; enrollment: MfaEnrollment }
  | { name: 'codes'; codes: string[] }

/**
 * The signed-in person's own authenticator app (DEC-0046). Optional: without
 * it the portal signs in with email and password; once on, every sign-in
 * also needs a code from the app (or a recovery code).
 */
export function AuthenticatorCard() {
  const staff = useStaff()
  const { reloadUser } = useSession()
  const [step, setStep] = useState<Step>({ name: 'idle' })
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const codeId = useId()

  const cancel = () => {
    setStep({ name: 'idle' })
    setPassword('')
    setCode('')
    setError(null)
  }

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const enrollment = await startMfaSetup(password)
      setPassword('')
      setStep({ name: 'scan', enrollment })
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
      const result = await confirmMfaSetup(code)
      setCode('')
      setStep({ name: 'codes', codes: result.recovery_codes })
    } catch (caught) {
      setCode('')
      if (caught instanceof ApiError && caught.code === 'MFA_NOT_STARTED') setStep({ name: 'password' })
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const finish = () => {
    setStep({ name: 'idle' })
    void reloadUser()
  }

  if (step.name === 'codes') {
    return (
      <Card title="Save your recovery codes" subtitle="The authenticator app is on. If you lose your phone, each code lets you sign in once. They are shown only now.">
        <RecoveryCodesPanel email={staff.email} codes={step.codes} doneLabel="Done" onDone={finish} />
      </Card>
    )
  }

  const enabled = staff.mfa.enabled
  return (
    <Card
      title="Your two-step sign-in"
      subtitle="An authenticator app adds a 6-digit code to every sign-in, so a stolen password is not enough."
      actions={enabled ? <Badge tone="success" icon="check">On</Badge> : <Badge tone="warning">Off</Badge>}
    >
      {enabled ? (
        <p className="muted small">
          Every sign-in to this portal needs a code from your authenticator app. {staff.mfa.recovery_codes_left} recovery code{staff.mfa.recovery_codes_left === 1 ? '' : 's'} left.
          New phone or lost it? Ask the Super Admin to reset your authenticator; you then sign in with your password and can set it up again here.
        </p>
      ) : step.name === 'idle' ? (
        <div className="stack">
          <p className="muted small">You sign in with your email and password only. Turning the app on is recommended for staff accounts.</p>
          <div className="row"><Button variant="primary" icon="shield" onClick={() => setStep({ name: 'password' })}>Set up an authenticator app</Button></div>
        </div>
      ) : step.name === 'password' ? (
        <form className="stack mfa-setup" onSubmit={submitPassword}>
          <TextField label="Current password" type="password" autoComplete="current-password" hint="To keep someone at an unattended screen from adding their own phone." value={password} onChange={(event) => setPassword(event.target.value)} required autoFocus />
          {error && <Note tone="danger">{error}</Note>}
          <div className="row">
            <Button type="submit" variant="primary" busy={busy} disabled={password === ''}>Continue</Button>
            <Button onClick={cancel}>Cancel</Button>
          </div>
        </form>
      ) : (
        <form className="stack mfa-setup" onSubmit={submitCode}>
          <ol className="steps">
            <li>Open an authenticator app such as Google Authenticator, Microsoft Authenticator or 1Password, and add an account by scanning this code.</li>
          </ol>
          <EnrollmentKey enrollment={step.enrollment} />
          <ol className="steps" start={2}>
            <li>Enter the 6-digit code the app shows.</li>
          </ol>
          <CodeInput id={codeId} digits={6} value={code} onChange={setCode} label="Code from the app" autoFocus />
          {error && <Note tone="danger">{error}</Note>}
          <div className="row">
            <Button type="submit" variant="primary" busy={busy} disabled={code.length !== 6}>Turn on</Button>
            <Button onClick={cancel}>Cancel</Button>
          </div>
        </form>
      )}
    </Card>
  )
}
