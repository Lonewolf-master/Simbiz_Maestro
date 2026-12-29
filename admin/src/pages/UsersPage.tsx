import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { listUsers } from '../lib/endpoints.ts'
import { formatDate, formatRelative, humanize } from '../lib/format.ts'
import { Badge, Card, Empty, ErrorNote, FilterSelect, Loading, PageHeader, Pager, SearchBox, StatusBadge, Toolbar } from '../components/ui.tsx'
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

  const query = useQuery({
    queryKey: ['users', { q, status, role, sort, page }],
    queryFn: () => listUsers({ q, status, role, sort, page, limit: 25 }),
    placeholderData: keepPreviousData,
  })

  return (
    <div className="page">
      <PageHeader title="Accounts" description="Every account on the platform. Opening an account’s details is recorded in the audit log." />
      <Toolbar>
        <SearchBox label="Search accounts" placeholder="Name, email or phone" value={search} onChange={setSearch} />
        <FilterSelect label="Status" value={status} onChange={(value) => setParam('status', value)} options={STATUS_OPTIONS} />
        <FilterSelect label="Role" value={role} onChange={(value) => setParam('role', value)} options={ROLE_OPTIONS} />
        <FilterSelect label="Sort" value={sort} onChange={(value) => setParam('sort', value)} options={SORT_OPTIONS} />
      </Toolbar>
      <Card padded={false}>
        {query.isError ? (
          <div className="pad"><ErrorNote error={query.error} onRetry={() => void query.refetch()} /></div>
        ) : query.data === undefined ? (
          <div className="pad"><Loading rows={8} /></div>
        ) : query.data.items.length === 0 ? (
          <Empty icon="users" title="No accounts match">Try a different search or filter.</Empty>
        ) : (
          <div className="table-wrap">
            <table className="table table--rows">
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col">Status</th>
                  <th scope="col">Roles</th>
                  <th scope="col">Joined</th>
                  <th scope="col">Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((user) => (
                  <tr key={user.id}>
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
          <Pager page={page} totalPages={query.data.total_pages} total={query.data.total} noun="accounts" onPage={(next) => setParam('page', String(next))} />
        )}
      </Card>
    </div>
  )
}
