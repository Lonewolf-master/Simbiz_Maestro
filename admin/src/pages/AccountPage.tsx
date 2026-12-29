import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../lib/api.ts'
import { changePassword } from '../lib/endpoints.ts'
import { formatDateTime, humanize } from '../lib/format.ts'
import { useSession, useStaff } from '../lib/session.ts'
import { Badge, Button, Card, KeyValues, Note, PageHeader, TextField } from '../components/ui.tsx'
import { PASSWORD_HINT, passwordProblem } from '../auth/password.ts'

export default function AccountPage() {
  const staff = useStaff()
  const { signOut } = useSession()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const problem = passwordProblem(next, confirm)
    if (problem !== null) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await changePassword(current, next)
      // The server ended every session, this one included.
      await signOut('password_changed')
    } catch (caught) {
      setError(errorMessage(caught))
      setBusy(false)
    }
  }

  return (
    <div className="page page--narrow">
      <PageHeader title="My account" />
      <Card title="Profile">
        <KeyValues
          items={[
            { label: 'Name', value: staff.display_name },
            { label: 'Email', value: staff.email },
            { label: 'Roles', value: <span className="badges">{staff.roles.filter((role) => role !== 'user').map((role) => <Badge key={role} tone="primary">{humanize(role)}</Badge>)}</span> },
            { label: 'Last sign-in', value: formatDateTime(staff.last_login_at) },
            { label: 'Authenticator app', value: staff.mfa.enabled ? `On · ${staff.mfa.recovery_codes_left} recovery code${staff.mfa.recovery_codes_left === 1 ? '' : 's'} left` : 'Not set up' },
          ]}
        />
        <p className="muted small">To change your name or email, ask the Super Admin. {staff.mfa.enabled ? 'Lost your phone? Ask the Super Admin to reset your authenticator.' : <>Turn on the authenticator app in <Link to="/security">Security</Link>.</>}</p>
      </Card>
      <Card title="Change password" subtitle="You are signed out everywhere afterwards.">
        <form className="stack" onSubmit={submit}>
          <TextField label="Current password" type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} required />
          <TextField label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} value={next} onChange={(event) => setNext(event.target.value)} required />
          <TextField label="Repeat the new password" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
          {error && <Note tone="danger">{error}</Note>}
          <div className="row"><Button type="submit" variant="primary" busy={busy} disabled={current === '' || next === ''}>Change password</Button></div>
        </form>
      </Card>
    </div>
  )
}
