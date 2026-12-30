import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import { getUser, reactivateUser, revokeUserSessions, suspendUser, unlockUser, userActivity, userSessions, userSignIns, type UserDetail } from '../lib/endpoints.ts'
import { describeAgent, formatDateTime, formatNumber, formatRelative, humanize } from '../lib/format.ts'
import { PERMISSIONS, useCan, useStaff } from '../lib/session.ts'
import { Badge, Button, Card, Dialog, Empty, ErrorNote, KeyValues, Loading, Note, PageHeader, Pager, Segmented, StatusBadge, TextArea, TextField } from '../components/ui.tsx'
import { usePageSize } from '../components/use-page-size.ts'
import { useToast } from '../components/toast-context.ts'
import { describeAudit } from './audit-text.ts'

type Action = 'suspend' | 'reactivate' | 'revoke' | null
type Tab = 'activity' | 'sign_ins' | 'sessions'

export default function UserDetailPage() {
  const { id = '' } = useParams()
  // Each fetch is audited (admin.user_viewed): no background refetching.
  const query = useQuery({ queryKey: ['user', id], queryFn: () => getUser(id), staleTime: 5 * 60_000, refetchOnWindowFocus: false })
  const [tab, setTab] = useState<Tab>('activity')
  const [action, setAction] = useState<Action>(null)

  if (query.isPending) return <Loading rows={8} />
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
  const user = query.data

  return (
    <div className="page">
      <p className="breadcrumb"><Link to="/users">Accounts</Link> <span aria-hidden="true">/</span> {user.display_name}</p>
      <PageHeader
        title={user.display_name}
        description={
          <span className="badges">
            <StatusBadge status={user.status} />
            {user.roles.map((role) => <Badge key={role} tone={role === 'admin' || role === 'super_admin' ? 'primary' : 'neutral'}>{humanize(role)}</Badge>)}
            {user.mfa_enabled && <Badge tone="success" icon="shield-check">Authenticator on</Badge>}
          </span>
        }
        actions={<UserActions user={user} onAction={setAction} />}
      />

      {user.status === 'suspended' && (
        <Note tone="warning">
          Suspended {formatRelative(user.suspended_at)}{user.suspended_until !== null ? `, until ${formatDateTime(user.suspended_until)}` : ' with no end date'}.
          {user.suspension_reason !== null && <> Reason: “{user.suspension_reason}”</>}
        </Note>
      )}

      <div className="grid-2">
        <Card title="Account">
          <KeyValues
            items={[
              { label: 'Email', value: <>{user.email ?? '—'} {user.email !== null && <Badge tone={user.email_verified ? 'success' : 'neutral'}>{user.email_verified ? 'Verified' : 'Not verified'}</Badge>}</> },
              { label: 'Phone', value: <>{user.phone ?? '—'} {user.phone !== null && user.phone_verified && <Badge tone="success">Verified</Badge>}</> },
              { label: 'Language', value: user.locale.toUpperCase() },
              { label: 'Joined', value: formatDateTime(user.created_at) },
              { label: 'Last sign-in', value: formatDateTime(user.last_login_at) },
              { label: 'Password', value: user.has_password ? 'Set' : 'None (Google sign-in or not activated)' },
              { label: 'Failed attempts', value: `${user.failed_login_attempts ?? 0}${user.is_locked ? ` · locked until ${formatDateTime(user.locked_until)}` : ''}` },
              { label: 'Signed-in devices', value: formatNumber(user.active_sessions) },
            ]}
          />
        </Card>
        <Card title="Activity totals">
          <dl className="totals">
            {Object.entries({
              follows: 'Follows',
              likes: 'Likes',
              saves: 'Saves',
              comments: 'Comments',
              reviews: 'Reviews',
              reports_filed: 'Reports filed',
              failed_sign_ins_30d: 'Failed sign-ins (30 days)',
            }).map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>{formatNumber(user.counts[key] ?? 0)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      {user.vendor !== null && (
        <Card title="Vendor" subtitle={user.vendor.business_name}>
          <div className="badges">
            <StatusBadge status={user.vendor.status} />
            <Badge>Verification: {humanize(user.vendor.verification_status)}</Badge>
          </div>
          {user.stores.length > 0 && (
            <ul className="plain-list">
              {user.stores.map((store) => (
                <li key={store.id}>
                  <span>{store.name}{store.is_main && <span className="muted small"> · main store</span>}</span>
                  <StatusBadge status={store.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card
        padded={false}
        title="History"
        actions={
          <Segmented
            label="History"
            value={tab}
            onChange={setTab}
            options={[{ value: 'activity', label: 'Activity' }, { value: 'sign_ins', label: 'Sign-ins' }, { value: 'sessions', label: 'Devices' }]}
          />
        }
      >
        {tab === 'activity' && <ActivityTab id={user.id} />}
        {tab === 'sign_ins' && <SignInsTab id={user.id} />}
        {tab === 'sessions' && <SessionsTab id={user.id} />}
      </Card>

      <ActionDialog user={user} action={action} onClose={() => setAction(null)} />
    </div>
  )
}

function UserActions({ user, onAction }: { user: UserDetail; onAction: (action: Action) => void }) {
  const can = useCan()
  const staff = useStaff()
  const toast = useToast()
  const client = useQueryClient()
  const unlock = useMutation({
    mutationFn: () => unlockUser(user.id),
    onSuccess: () => {
      toast.show('Account unlocked.')
      void client.invalidateQueries({ queryKey: ['user', user.id] })
    },
    onError: (error) => toast.show(errorMessage(error), 'error'),
  })

  if (!can(PERMISSIONS.usersManage)) return null
  if (user.id === staff.id) return <span className="muted small">This is your account</span>
  if (user.roles.includes('super_admin')) return <span className="muted small">Super Admin accounts are managed outside the portal</span>
  if (user.roles.includes('admin') && !can(PERMISSIONS.staff)) return <span className="muted small">Only the Super Admin can act on staff</span>

  return (
    <>
      {user.is_locked && <Button icon="lock" size="sm" busy={unlock.isPending} onClick={() => unlock.mutate()}>Unlock</Button>}
      {user.active_sessions > 0 && <Button icon="logout" size="sm" onClick={() => onAction('revoke')}>Sign out everywhere</Button>}
      {user.status === 'suspended' || user.status === 'deactivated' ? (
        <Button variant="primary" size="sm" icon="check" onClick={() => onAction('reactivate')}>Reactivate</Button>
      ) : user.status === 'active' ? (
        <Button variant="danger" size="sm" icon="alert" onClick={() => onAction('suspend')}>Suspend</Button>
      ) : null}
    </>
  )
}

function ActionDialog({ user, action, onClose }: { user: UserDetail; action: Action; onClose: () => void }) {
  const toast = useToast()
  const client = useQueryClient()
  const [reason, setReason] = useState('')
  const [duration, setDuration] = useState<'temporary' | 'permanent'>('temporary')
  const [days, setDays] = useState('7')
  const mutation = useMutation({
    mutationFn: async () => {
      const text = reason.trim()
      if (action === 'suspend') return suspendUser(user.id, text, duration === 'permanent' ? null : Number(days))
      if (action === 'reactivate') return reactivateUser(user.id, text)
      return revokeUserSessions(user.id, text)
    },
    onSuccess: () => {
      toast.show(action === 'suspend' ? 'Account suspended and signed out.' : action === 'reactivate' ? 'Account reactivated.' : 'Signed out of every device.')
      void client.invalidateQueries({ queryKey: ['user', user.id] })
      void client.invalidateQueries({ queryKey: ['users'] })
      setReason('')
      onClose()
    },
  })

  const titles = { suspend: `Suspend ${user.display_name}`, reactivate: `Reactivate ${user.display_name}`, revoke: `Sign ${user.display_name} out everywhere` }
  const daysValue = Number(days)
  const invalid = reason.trim().length < 5 || (action === 'suspend' && duration === 'temporary' && (!Number.isInteger(daysValue) || daysValue < 1 || daysValue > 365))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!invalid) mutation.mutate()
  }

  return (
    <Dialog
      open={action !== null}
      title={action === null ? '' : titles[action]}
      onClose={() => {
        mutation.reset()
        onClose()
      }}
    >
      <form className="stack" onSubmit={submit}>
        {action === 'suspend' && (
          <>
            <p>They are signed out at once and cannot sign in or post until the suspension ends. Their stores stay as they are.</p>
            <Segmented label="Length" value={duration} onChange={setDuration} options={[{ value: 'temporary', label: 'For a number of days' }, { value: 'permanent', label: 'Until reactivated' }]} />
            {duration === 'temporary' && <TextField label="Days" type="number" min={1} max={365} value={days} onChange={(event) => setDays(event.target.value)} required />}
          </>
        )}
        {action === 'reactivate' && <p>They can sign in again straight away.</p>}
        {action === 'revoke' && <p>Every device signed in to this account is signed out. Use this if the account may be in someone else’s hands.</p>}
        <TextArea label="Reason" hint="5 to 500 characters. Kept in the audit log." value={reason} maxLength={500} onChange={(event) => setReason(event.target.value)} required rows={3} />
        {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
        <div className="row row--end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant={action === 'reactivate' ? 'primary' : 'danger'} busy={mutation.isPending} disabled={invalid}>
            {action === 'suspend' ? 'Suspend account' : action === 'reactivate' ? 'Reactivate' : 'Sign out everywhere'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function ActivityTab({ id }: { id: string }) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize()
  const query = useQuery({ queryKey: ['user-activity', id, page, pageSize], queryFn: () => userActivity(id, page, pageSize), placeholderData: keepPreviousData })
  if (query.isError) return <div className="pad"><ErrorNote error={query.error} /></div>
  if (query.data === undefined) return <div className="pad"><Loading /></div>
  if (query.data.items.length === 0) return <Empty title="No recorded activity" />
  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">What</th>
              <th scope="col">By</th>
            </tr>
          </thead>
          <tbody>
            {query.data.items.map((entry) => (
              <tr key={entry.id}>
                <td className="nowrap">{formatDateTime(entry.created_at)}</td>
                <td>{describeAudit(entry)}</td>
                <td>{entry.actor_user_id === id ? 'This account' : entry.actor_name ?? 'System'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="events" onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />
    </>
  )
}

function SignInsTab({ id }: { id: string }) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize()
  const query = useQuery({ queryKey: ['user-sign-ins', id, page, pageSize], queryFn: () => userSignIns(id, page, pageSize), placeholderData: keepPreviousData })
  if (query.isError) return <div className="pad"><ErrorNote error={query.error} /></div>
  if (query.data === undefined) return <div className="pad"><Loading /></div>
  if (query.data.items.length === 0) return <Empty title="No sign-ins recorded" />
  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th scope="col">When</th>
              <th scope="col">Result</th>
              <th scope="col">Where</th>
              <th scope="col">Method</th>
              <th scope="col">Device</th>
              <th scope="col">IP address</th>
            </tr>
          </thead>
          <tbody>
            {query.data.items.map((event) => (
              <tr key={event.id}>
                <td className="nowrap">{formatDateTime(event.created_at)}</td>
                <td><StatusBadge status={event.outcome} />{event.reason !== null && <span className="muted small"> {humanize(event.reason)}</span>}</td>
                <td>{event.surface === 'admin' ? 'Admin portal' : 'Web app'}</td>
                <td>{humanize(event.method)}</td>
                <td>{describeAgent(event.user_agent)}</td>
                <td className="mono">{event.ip ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="sign-ins" onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />
    </>
  )
}

function SessionsTab({ id }: { id: string }) {
  const query = useQuery({ queryKey: ['user-sessions', id], queryFn: () => userSessions(id) })
  if (query.isError) return <div className="pad"><ErrorNote error={query.error} /></div>
  if (query.data === undefined) return <div className="pad"><Loading /></div>
  if (query.data.items.length === 0) return <Empty title="Not signed in on any device" />
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Device</th>
            <th scope="col">Where</th>
            <th scope="col">Signed in</th>
            <th scope="col">Last used</th>
            <th scope="col">Expires</th>
            <th scope="col">IP address</th>
          </tr>
        </thead>
        <tbody>
          {query.data.items.map((session) => (
            <tr key={session.id}>
              <td>{describeAgent(session.user_agent)}</td>
              <td>{session.surface === 'admin' ? 'Admin portal' : 'Web app'}</td>
              <td className="nowrap">{formatDateTime(session.created_at)}</td>
              <td>{formatRelative(session.last_used_at ?? session.created_at)}</td>
              <td className="nowrap">{formatDateTime(session.expires_at)}</td>
              <td className="mono">{session.ip ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
