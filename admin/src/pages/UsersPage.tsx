import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteUsers, listUsers } from '../lib/endpoints.ts'
import { formatDate, formatRelative, humanize } from '../lib/format.ts'
import { PERMISSIONS, useCan, useStaff } from '../lib/session.ts'
import { Badge, Button, Card, Empty, ErrorNote, FilterSelect, Loading, PageHeader, Pager, SearchBox, StatusBadge, Toolbar } from '../components/ui.tsx'
import { usePageSize } from '../components/use-page-size.ts'
import { BulkDeleteDialog, SelectAllCell, SelectionBar, SelectRowCell, type BulkItem } from '../components/BulkDelete.tsx'
import { allMatchingOf, useRowSelection } from '../components/use-row-selection.ts'
import { useDebounced } from './use-debounced.ts'

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'pending_activation', label: 'Not activated' },
  { value: 'deactivated', label: 'Deactivated' },
]

const ROLE_OPTIONS = [
  { value: '', label: 'All roles' },
  { value: 'user', label: 'Users' },
  { value: 'vendor', label: 'Vendors' },
  { value: 'ambassador', label: 'Ambassadors' },
  { value: 'admin', label: 'Admins' },
  { value: 'super_admin', label: 'Super Admins' },
]

const NOUN = { one: 'account', many: 'accounts' }

const SORT_OPTIONS = [
  { value: 'created_desc', label: 'Newest first' },
  { value: 'created_asc', label: 'Oldest first' },
  { value: 'last_login_desc', label: 'Recently signed in' },
  { value: 'name_asc', label: 'Name A–Z' },
]

export default function UsersPage() {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('q') ?? '')
  const q = useDebounced(search.trim())
  const status = params.get('status') ?? ''
  const role = params.get('role') ?? ''
  const sort = params.get('sort') ?? 'created_desc'
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value === '') next.delete(key)
    else next.set(key, value)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  // Keep the URL in step with the settled search text (and reset to page 1).
  useEffect(() => {
    setParams((current) => {
      if ((current.get('q') ?? '') === q) return current
      const next = new URLSearchParams(current)
      if (q === '') next.delete('q')
      else next.set('q', q)
      next.delete('page')
      return next
    }, { replace: true })
  }, [q, setParams])

  const [pageSize, setPageSize] = usePageSize()
  const query = useQuery({
    queryKey: ['users', { q, status, role, sort, page, pageSize }],
    queryFn: () => listUsers({ q, status, role, sort, page, limit: pageSize }),
    placeholderData: keepPreviousData,
  })

  // Bulk delete (DEC-0054): press and hold a row, or use "Select". Your own
  // account and Super Admins never; other admins only with staff.manage.
  const me = useStaff()
  const can = useCan()
  const client = useQueryClient()
  const canDelete = can(PERMISSIONS.usersManage)
  const canManageStaff = can(PERMISSIONS.staff)
  const items = query.data?.items ?? []
  const deletable = (id: string) => {
    const user = items.find((item) => item.id === id)
    if (user === undefined || user.id === me.id || user.roles.includes('super_admin')) return false
    return canManageStaff || !user.roles.includes('admin')
  }
  // "Select all N" covers every page of the current search and filters (DEC-0060).
  const filters = { q, status, role }
  const selection = useRowSelection(canDelete ? items.map((item) => item.id) : [], deletable, undefined, {
    total: canDelete ? (query.data?.total ?? 0) : 0,
    scope: JSON.stringify(filters),
  })
  const [deleting, setDeleting] = useState<BulkItem[] | null>(null)

  return (
    <div className="page">
      <PageHeader title="Accounts" description={canDelete ? 'Every account on the platform. Opening an account’s details is recorded in the audit log. Press and hold an account to select several and delete them.' : 'Every account on the platform. Opening an account’s details is recorded in the audit log.'} />
      <Toolbar>
        <SearchBox label="Search accounts" placeholder="Name, email or phone" value={search} onChange={setSearch} />
        <FilterSelect label="Status" value={status} onChange={(value) => setParam('status', value)} options={STATUS_OPTIONS} />
        <FilterSelect label="Role" value={role} onChange={(value) => setParam('role', value)} options={ROLE_OPTIONS} />
        <FilterSelect label="Sort" value={sort} onChange={(value) => setParam('sort', value)} options={SORT_OPTIONS} />
        {canDelete && !selection.active && items.length > 0 && (
          <Button size="sm" variant="ghost" icon="check" className="toolbar__end" onClick={() => selection.start()} title="Or press and hold an account">Select</Button>
        )}
      </Toolbar>
      <SelectionBar
        selection={selection}
        noun={NOUN}
        onDelete={() => setDeleting(selection.allMatching ? [] : items.filter((item) => selection.selected.includes(item.id)).map((item) => ({ id: item.id, name: item.display_name })))}
      />
      <Card padded={false}>
        {query.isError ? (
          <div className="pad"><ErrorNote error={query.error} onRetry={() => void query.refetch()} /></div>
        ) : query.data === undefined ? (
          <div className="pad"><Loading rows={8} /></div>
        ) : query.data.items.length === 0 ? (
          <Empty icon="users" title="No accounts match">Try a different search or filter.</Empty>
        ) : (
          <div className="table-wrap">
            <table className={`table table--rows${canDelete ? ' table--selectable' : ''}`}>
              <thead>
                <tr>
                  {selection.active && <SelectAllCell selection={selection} noun={NOUN.many} />}
                  <th scope="col">Account</th>
                  <th scope="col">Status</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((user) => (
                  <tr key={user.id} {...(canDelete ? selection.rowProps(user.id) : {})}>
                    {selection.active && <SelectRowCell selection={selection} id={user.id} name={user.display_name} />}
                    <th scope="row">
                      <Link to={`/users/${user.id}`} className="cell-link">
                        <span className="cell-title">{user.display_name}</span>
                        <span className="cell-sub">{user.email ?? user.phone ?? 'No email'}</span>
                      </Link>
                    </th>
                    <td>
                      <span className="badges">
                        <StatusBadge status={user.status} />
                        {user.is_locked && <Badge tone="warning" icon="lock">Locked</Badge>}
                      </span>
                    </td>
                    <td>
                      <span className="badges">
                        {user.roles.filter((r) => r !== 'user').map((r) => <Badge key={r} tone={r === 'super_admin' || r === 'admin' ? 'primary' : 'neutral'}>{humanize(r)}</Badge>)}
                        {user.roles.every((r) => r === 'user') && <span className="muted small">User</span>}
                      </span>
                    </td>
                    <td>{formatDate(user.created_at)}</td>
                    <td>{formatRelative(user.last_login_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {query.data !== undefined && (
          <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="accounts" onPage={(next) => setParam('page', String(next))} pageSize={pageSize} onPageSize={setPageSize} />
        )}
      </Card>
      <BulkDeleteDialog
        open={deleting !== null}
        items={deleting ?? []}
        all={allMatchingOf(selection, filters)}
        noun={NOUN}
        warning={<>They can no longer sign in, and what they posted leaves SiMBBiZ. A vendor’s stores and products go too. Their email and phone can be used for a new account.</>}
        reasonHint="Kept in the audit log."
        run={deleteUsers}
        onClose={() => setDeleting(null)}
        onDone={() => {
          selection.stop()
          void client.invalidateQueries({ queryKey: ['users'] })
          void client.invalidateQueries({ queryKey: ['stores'] })
          void client.invalidateQueries({ queryKey: ['overview'] })
        }}
      />
    </div>
  )
}
