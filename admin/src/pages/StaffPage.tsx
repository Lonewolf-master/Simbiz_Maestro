import { useState, type FormEvent } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import { changeStaffRole, createStaff, deleteUsers, listStaff, resendActivation, resetStaffMfa, type StaffRow } from '../lib/endpoints.ts'
import { formatDate, formatRelative, humanize } from '../lib/format.ts'
import { useStaff } from '../lib/session.ts'
import { DEFAULT_PHONE_COUNTRY, isPhoneComplete, phoneLengthMessage, toInternational } from '@simbiz/ui-theme/phone'
import { Badge, Button, Card, Dialog, Empty, ErrorNote, FilterSelect, Loading, Note, PageHeader, Pager, PhoneField, SearchBox, SelectField, StatusBadge, TextField, Toolbar, type PhoneValue } from '../components/ui.tsx'
import { usePageSize } from '../components/use-page-size.ts'
import { useToast } from '../components/toast-context.ts'
import { BulkDeleteDialog, SelectAllCell, SelectionBar, SelectRowCell, type BulkItem } from '../components/BulkDelete.tsx'
import { allMatchingOf, useRowSelection } from '../components/use-row-selection.ts'
import { useDebounced } from './use-debounced.ts'

type Pending = { kind: 'mfa' | 'revoke'; staff: StaffRow; role?: 'super_admin' | 'admin' | 'ambassador' } | null

const NOUN = { one: 'staff account', many: 'staff accounts' }

export default function StaffPage() {
  const me = useStaff()
  const toast = useToast()
  const client = useQueryClient()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = usePageSize()
  const [registerOpen, setRegisterOpen] = useState(false)
  const [pending, setPending] = useState<Pending>(null)

  const query = useQuery({
    queryKey: ['staff', { q, role, status, page, pageSize }],
    queryFn: () => listStaff({ q, role, status, page, limit: pageSize }),
    placeholderData: keepPreviousData,
  })
  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['staff'] })
    void client.invalidateQueries({ queryKey: ['overview'] })
  }

  const resend = useMutation({
    mutationFn: (id: string) => resendActivation(id),
    onSuccess: (result) => toast.show(`A new activation code was sent to ${result.destination}.`),
    onError: (error) => toast.show(errorMessage(error), 'error'),
  })
  const grant = useMutation({
    mutationFn: (input: { id: string; role: 'super_admin' | 'admin' | 'ambassador' }) => changeStaffRole(input.id, input.role, 'grant'),
    onSuccess: (result) => {
      toast.show(result.changed ? 'Role granted.' : 'They already had this role.')
      refresh()
    },
    onError: (error) => toast.show(errorMessage(error), 'error'),
  })
  const confirm = useMutation({
    mutationFn: async (action: NonNullable<Pending>) => {
      if (action.kind === 'mfa') return resetStaffMfa(action.staff.id)
      return changeStaffRole(action.staff.id, action.role ?? 'admin', 'revoke')
    },
    onSuccess: (_result, action) => {
      toast.show(action.kind === 'mfa' ? 'Authenticator removed. They set it up again at their next sign-in.' : 'Role removed. Their portal sessions ended.')
      setPending(null)
      refresh()
    },
  })

  const emailAvailable = query.data?.email_delivery_available ?? true

  // Bulk delete (DEC-0055): press and hold a staff member, or use "Select".
  // Never yourself or a Super Admin.
  const items = query.data?.items ?? []
  const deletable = (id: string) => {
    const row = items.find((item) => item.id === id)
    return row !== undefined && row.id !== me.id && !row.roles.includes('super_admin')
  }
  // "Select all N" covers every page of the current search and filters (DEC-0060).
  const filters = { q, role, status, scope: 'staff' }
  const selection = useRowSelection(items.map((row) => row.id), deletable, undefined, { total: query.data?.total ?? 0, scope: JSON.stringify(filters) })
  const [deleting, setDeleting] = useState<BulkItem[] | null>(null)

  return (
    <div className="page">
      <PageHeader
        title="Staff"
        description="Admins use this portal; ambassadors use the web app. Only you, the Super Admin, can add staff, change their roles or delete them (press and hold to select)."
        actions={<Button variant="primary" icon="plus" onClick={() => setRegisterOpen(true)} disabled={!emailAvailable}>Register staff</Button>}
      />
      {!emailAvailable && (
        <Note tone="warning">Email sending is not set up, so new staff cannot receive their activation code. Registering staff is off until it is.</Note>
      )}
      <Toolbar>
        <SearchBox label="Search staff" placeholder="Name or email" value={search} onChange={(value) => { setSearch(value); setPage(1) }} />
        <FilterSelect label="Role" value={role} onChange={(value) => { setRole(value); setPage(1) }} options={[{ value: '', label: 'All roles' }, { value: 'super_admin', label: 'Super Admins' }, { value: 'admin', label: 'Admins' }, { value: 'ambassador', label: 'Ambassadors' }]} />
        <FilterSelect label="Status" value={status} onChange={(value) => { setStatus(value); setPage(1) }} options={[{ value: '', label: 'All statuses' }, { value: 'pending_activation', label: 'Not activated' }, { value: 'active', label: 'Active' }, { value: 'suspended', label: 'Suspended' }]} />
        {!selection.active && items.some((row) => deletable(row.id)) && (
          <Button size="sm" variant="ghost" icon="check" className="toolbar__end" onClick={() => selection.start()} title="Or press and hold a staff member">Select</Button>
        )}
      </Toolbar>
      <SelectionBar
        selection={selection}
        noun={NOUN}
        onDelete={() => setDeleting(selection.allMatching ? [] : items.filter((row) => selection.selected.includes(row.id)).map((row) => ({ id: row.id, name: row.display_name })))}
      />

      <Card padded={false}>
        {query.isError ? (
          <div className="pad"><ErrorNote error={query.error} onRetry={() => void query.refetch()} /></div>
        ) : query.data === undefined ? (
          <div className="pad"><Loading rows={6} /></div>
        ) : query.data.items.length === 0 ? (
          <Empty icon="shield-check" title="No staff match" />
        ) : (
          <div className="table-wrap">
            <table className="table table--rows table--selectable">
              <thead>
                <tr>
                  {selection.active && <SelectAllCell selection={selection} noun={NOUN.many} />}
                  <th scope="col">Staff member</th>
                  <th scope="col">Status</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Authenticator</th>
                  <th scope="col">Last sign-in</th>
                  <th scope="col"><span className="visually-hidden">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((row) => {
                  const protectedRow = row.id === me.id || row.roles.includes('super_admin')
                  return (
                    <tr key={row.id} {...selection.rowProps(row.id)}>
                      {selection.active && <SelectRowCell selection={selection} id={row.id} name={row.display_name} />}
                      <th scope="row">
                        <span className="cell-title">{row.display_name}{row.id === me.id && <span className="muted small"> (you)</span>}</span>
                        <span className="cell-sub">{row.email}</span>
                        <span className="cell-sub">Added {formatDate(row.created_at)}{row.created_by !== null ? ` by ${row.created_by}` : ''}</span>
                      </th>
                      <td><StatusBadge status={row.status} /></td>
                      <td>
                        <span className="badges">
                          {row.roles.filter((r) => r !== 'user').map((r) => <Badge key={r} tone={r === 'ambassador' ? 'neutral' : 'primary'}>{humanize(r)}</Badge>)}
                        </span>
                      </td>
                      <td>{row.roles.includes('ambassador') && !row.roles.includes('admin') && !row.roles.includes('super_admin') ? <span className="muted small">Not needed</span> : row.mfa_enabled ? <Badge tone="success" icon="check">On</Badge> : <Badge tone="warning">Not set up</Badge>}</td>
                      <td>{formatRelative(row.last_login_at)}</td>
                      <td className="actions-cell">
                        {!protectedRow && (
                          <span className="row-actions" hidden={selection.active}>
                            {row.status === 'pending_activation' && (
                              <Button size="sm" icon="send" busy={resend.isPending && resend.variables === row.id} onClick={() => resend.mutate(row.id)} disabled={!emailAvailable}>Resend code</Button>
                            )}
                            {row.roles.includes('admin') ? (
                              <Button size="sm" variant="ghost" onClick={() => setPending({ kind: 'revoke', staff: row, role: 'admin' })}>Remove admin</Button>
                            ) : (
                              <Button size="sm" variant="ghost" busy={grant.isPending && grant.variables?.id === row.id && grant.variables.role === 'admin'} onClick={() => grant.mutate({ id: row.id, role: 'admin' })}>Make admin</Button>
                            )}
                            {!row.roles.includes('super_admin') && (
                              <Button size="sm" variant="ghost" busy={grant.isPending && grant.variables?.id === row.id && grant.variables.role === 'super_admin'} onClick={() => grant.mutate({ id: row.id, role: 'super_admin' })}>Make super admin</Button>
                            )}
                            {row.roles.includes('ambassador') ? (
                              <Button size="sm" variant="ghost" onClick={() => setPending({ kind: 'revoke', staff: row, role: 'ambassador' })}>Remove ambassador</Button>
                            ) : (
                              <Button size="sm" variant="ghost" busy={grant.isPending && grant.variables?.id === row.id && grant.variables.role === 'ambassador'} onClick={() => grant.mutate({ id: row.id, role: 'ambassador' })}>Make ambassador</Button>
                            )}
                            {row.mfa_enabled && <Button size="sm" variant="ghost" onClick={() => setPending({ kind: 'mfa', staff: row })}>Reset authenticator</Button>}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {query.data !== undefined && <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="staff" onPage={setPage} pageSize={pageSize} onPageSize={setPageSize} />}
      </Card>

      <RegisterDialog open={registerOpen} onClose={() => setRegisterOpen(false)} onCreated={refresh} />
      <BulkDeleteDialog
        open={deleting !== null}
        items={deleting ?? []}
        all={allMatchingOf(selection, filters)}
        noun={NOUN}
        warning={<>Their accounts are deleted: they can no longer sign in to the portal or the web app, and their email can be used again. This cannot be undone from the portal.</>}
        reasonHint="Kept in the audit log."
        run={deleteUsers}
        onClose={() => setDeleting(null)}
        onDone={() => {
          selection.stop()
          refresh()
          void client.invalidateQueries({ queryKey: ['users'] })
        }}
      />

      <Dialog
        open={pending !== null}
        size="sm"
        title={pending?.kind === 'mfa' ? 'Reset authenticator?' : `Remove the ${pending?.role ?? ''} role?`}
        onClose={() => {
          confirm.reset()
          setPending(null)
        }}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
            <Button variant="danger" busy={confirm.isPending} onClick={() => pending !== null && confirm.mutate(pending)}>
              {pending?.kind === 'mfa' ? 'Reset authenticator' : 'Remove role'}
            </Button>
          </>
        }
      >
        {pending?.kind === 'mfa' ? (
          <p>{pending.staff.display_name}’s authenticator app and recovery codes stop working. They set up a new one at their next sign-in. Do this only after confirming who is asking, for example by phone.</p>
        ) : (
          <p>{pending?.staff.display_name} loses the {pending?.role} role at once and is signed out of the portal.</p>
        )}
        {confirm.isError && <Note tone="danger">{errorMessage(confirm.error)}</Note>}
      </Dialog>
    </div>
  )
}

function RegisterDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, number: '' })
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [role, setRole] = useState<'super_admin' | 'admin' | 'ambassador'>('admin')
  const [done, setDone] = useState<string | null>(null)
  const mutation = useMutation({
    mutationFn: () => createStaff({ display_name: name.trim(), email: email.trim(), role, ...(phone.number.trim() !== '' ? { phone: toInternational(phone.country, phone.number) } : {}) }),
    onSuccess: (result) => {
      setDone(result.message)
      onCreated()
    },
  })

  const close = () => {
    setName('')
    setEmail('')
    setPhone({ country: DEFAULT_PHONE_COUNTRY, number: '' })
    setPhoneError(null)
    setRole('admin')
    setDone(null)
    mutation.reset()
    onClose()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (phone.number.trim() !== '' && !isPhoneComplete(phone.country, phone.number)) {
      setPhoneError(phoneLengthMessage(phone.country))
      return
    }
    mutation.mutate()
  }

  return (
    <Dialog open={open} title="Register staff" onClose={close}>
      {done !== null ? (
        <div className="stack">
          <Note tone="success">{done}</Note>
          <p className="muted small">They open the portal, choose “Activate a new account”, enter the code and pick their own password. Admins then set up an authenticator app at their first sign-in.</p>
          <div className="row row--end"><Button variant="primary" onClick={close}>Done</Button></div>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <TextField label="Full name" value={name} maxLength={80} onChange={(event) => setName(event.target.value)} required autoFocus />
          <TextField label="Work email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required hint="The activation code is sent here. They must use it within 24 hours to set their own password." />
          <PhoneField label="Phone (optional)" value={phone} error={phoneError} onChange={(next) => { setPhone(next); setPhoneError(null) }} hint="Pick the country code, then type the number. Lets them receive reset codes on WhatsApp." />
          <SelectField label="Role" value={role} onChange={(event) => setRole(event.target.value as 'super_admin' | 'admin' | 'ambassador')} hint={role === 'super_admin' ? 'Has complete control of the portal, including staff management and all administrative features.' : role === 'admin' ? 'Can use this portal: analytics, accounts, moderation, stores and the audit log.' : 'Uses the web app with every user feature except opening a vendor account. Ambassador tools are coming soon.'}>
            <option value="super_admin">Super Admin</option>
            <option value="admin">Admin</option>
            <option value="ambassador">Ambassador</option>
          </SelectField>
          {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
          <div className="row row--end">
            <Button variant="ghost" onClick={close}>Cancel</Button>
            <Button type="submit" variant="primary" busy={mutation.isPending} disabled={name.trim() === '' || email.trim() === ''}>Create and send code</Button>
          </div>
        </form>
      )}
    </Dialog>
  )
}
