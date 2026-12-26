/**
 * Notifications (`/notifications`) — its own page, opened from the bell.
 *
 * Covers: new products and posts from followed stores, likes / comments /
 * follows on your stores' content, store approval and go-live, and any
 * other system message. Filterable by kind, paginated, mark one or all read.
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Icon, type IconName } from '../../components/icons.tsx'
import { EmptyBlock, ErrorBlock } from '../../components/ui.tsx'
import { timeAgo } from '../../components/format.ts'
import { useToast } from '../../components/toast-context.ts'
import { qk, queryClient } from '../../app/query.ts'
import { useInfiniteFeed } from '../../app/use-infinite-feed.ts'
import { InfiniteSentinel } from '../../app/infinite.tsx'
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api.ts'
import type { AppNotification } from '../types.ts'

type Filter = 'all' | 'unread' | 'stores' | 'activity' | 'account'

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'stores', label: 'From stores' },
  { value: 'activity', label: 'Activity' },
  { value: 'account', label: 'Account' },
]

function categoryOf(type: string): Exclude<Filter, 'all' | 'unread'> {
  if (type.startsWith('store.new_')) return 'stores'
  if (type === 'store.followed' || type.endsWith('.liked') || type.includes('comment') || type.includes('review')) return 'activity'
  return 'account'
}

function iconOf(type: string): IconName {
  if (type === 'store.new_product') return 'package'
  if (type === 'store.new_post') return 'megaphone'
  if (type.endsWith('.liked')) return 'heart'
  if (type.includes('comment')) return 'chat'
  if (type.includes('review')) return 'star'
  if (type === 'store.followed') return 'users'
  if (type === 'vendor.approved' || type === 'store.live') return 'check-circle'
  if (type.startsWith('vendor.')) return 'store-front'
  return 'bell'
}

function pick(record: Record<string, string>): string {
  const lang = document.documentElement.lang.startsWith('fr') ? 'fr' : 'en'
  return record[lang] ?? record.en ?? Object.values(record)[0] ?? ''
}

function dayBucket(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 86_400_000
  if (diff < 1) return 'Today'
  if (diff < 7) return 'This week'
  return 'Earlier'
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const [filter, setFilter] = useState<Filter>('all')
  const feed = useInfiniteFeed<AppNotification>({
    queryKey: [...qk.notifications, 'page'],
    fetchPage: (page) => listNotifications(page, 30),
  })
  const unreadCount = (feed.data?.pages[0] as { unread_count?: number } | undefined)?.unread_count ?? 0

  const refresh = () => void queryClient.invalidateQueries({ queryKey: qk.notifications })
  const readOne = useMutation({ mutationFn: markNotificationRead, onSuccess: refresh })
  const readAll = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => { refresh(); toast('All notifications marked as read.', 'success') },
    onError: () => toast('Could not mark notifications as read.', 'error'),
  })

  const visible = feed.items.filter((item) => {
    if (filter === 'all') return true
    if (filter === 'unread') return item.read_at === null
    return categoryOf(item.type) === filter
  })

  const open = (item: AppNotification) => {
    if (item.read_at === null) readOne.mutate(item.id)
    if (item.link) navigate(item.link)
  }

  return (
    <div className="notifications">
      <header className="page-head">
        <div>
          <h1>Notifications</h1>
          <p>{unreadCount > 0 ? `${unreadCount} unread` : 'You’re all caught up'}</p>
        </div>
        <div className="page-head__actions">
          <button type="button" className="btn btn--secondary btn--sm" disabled={unreadCount === 0 || readAll.isPending} onClick={() => readAll.mutate()}>
            <Icon name="check" size={16} /> Mark all read
          </button>
          <button type="button" className="top-icon" aria-label="Notification settings" onClick={() => navigate('/account?section=notifications')}>
            <Icon name="settings" size={20} />
          </button>
        </div>
      </header>

      <div className="pill-row" role="group" aria-label="Filter notifications">
        {FILTERS.map((option) => (
          <button key={option.value} type="button" className="pill" aria-pressed={filter === option.value} onClick={() => setFilter(option.value)}>
            {option.label}
          </button>
        ))}
      </div>

      <section className="section panel notifications__list" aria-label="Notifications">
        {feed.isPending ? (
          <div className="list" aria-hidden="true">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="row-item">
                <span className="shimmer" style={{ width: 40, height: 40, borderRadius: '50%' }} />
                <div className="row-item__main"><div className="shimmer" style={{ height: 12, width: '60%' }} /></div>
              </div>
            ))}
          </div>
        ) : feed.isError ? (
          <ErrorBlock message="Notifications could not be loaded." onRetry={() => void feed.refetch()} />
        ) : visible.length === 0 ? (
          <EmptyBlock icon="bell" title={filter === 'all' ? 'No notifications yet' : 'Nothing here'} body="Follow stores to hear about their new products and posts. Activity on your store shows up here too." />
        ) : (
          <ul className="list" role="list">
            {visible.map((item, index) => {
              const bucket = dayBucket(item.created_at)
              const previous = index > 0 ? dayBucket(visible[index - 1].created_at) : null
              const header = bucket !== previous ? bucket : null
              const unread = item.read_at === null
              return (
                <li key={item.id}>
                  {header ? <h2 className="list__group">{header}</h2> : null}
                  <button type="button" className={`row-item notif${unread ? ' notif--unread' : ''}`} onClick={() => open(item)}>
                    <span className={`notif__icon notif__icon--${categoryOf(item.type)}`}><Icon name={iconOf(item.type)} size={18} /></span>
                    <span className="row-item__main">
                      <span className="notif__title">{pick(item.title)}</span>
                      {Object.keys(item.body).length > 0 ? <span className="notif__body">{pick(item.body)}</span> : null}
                    </span>
                    <span className="row-item__end">
                      <time dateTime={item.created_at}>{timeAgo(item.created_at)}</time>
                      {unread ? <span className="notif__dot" aria-label="Unread" /> : null}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <InfiniteSentinel hasNextPage={feed.hasNextPage} isFetchingNextPage={feed.isFetchingNextPage} fetchNextPage={feed.fetchNextPage} label="Older notifications" />
      </section>
    </div>
  )
}
