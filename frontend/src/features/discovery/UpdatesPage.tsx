/**
 * Updates page (Maestro redesign): `/updates`.
 * Mirrors the reference UpdatesView — segmented Status/Chats control, "My
 * Status" rail (stores with recent posts + create shortcut), searchable
 * store/conversation rows, follow-more CTA. Real notifications and the
 * community posts feed are kept as additional sections.
 */

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { useAuth } from '../../app/auth-context.ts'
import {
  listNotifications,
  listPosts,
  markAllNotificationsRead,
  markNotificationRead,
} from '../api.ts'
import type { AppNotification, Post } from '../types.ts'
import { PostFeedCard, StoreAvatar } from './maestro.tsx'

const COPY = {
  eyebrow: 'YOUR COMMUNITY',
  title: 'Updates',
  statusTab: 'Status',
  chatsTab: 'Chats',
  myStatus: 'My Status',
  seeAll: 'See all',
  postStatus: 'Post status',
  storesHeading: 'Stores',
  conversationsHeading: 'Conversations',
  searchStores: 'Search your stores...',
  notificationsTitle: 'Notifications',
  notificationsEmpty: 'You’re all caught up.',
  signInTitle: 'Sign in to see your updates',
  signInBody: 'Follow stores and interact with posts to get personalized updates here.',
  signInCta: 'Sign in',
  markAllRead: 'Mark all read',
  feedTitle: 'Community',
  feedEmpty: 'No posts yet — vendors will share updates here.',
  noStores: 'No store updates yet.',
  followMoreTitle: 'Follow more stores',
  followMoreSubtitle: 'Discover amazing products and deals',
  followMoreCta: 'Explore',
  loadError: 'Could not load updates.',
} as const

type Tagged<T> = { key: number; data?: T; error?: unknown }

function timeAgo(iso: string): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return ''
  const mins = Math.floor((Date.now() - then) / 60_000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  return new Date(iso).toLocaleDateString()
}

function notificationText(notification: AppNotification): { title: string; body: string } {
  const pick = (record: Record<string, string>) => record.en ?? record.fr ?? Object.values(record)[0] ?? ''
  return { title: pick(notification.title), body: pick(notification.body) }
}

function NotificationRow({ notification, onRead }: { notification: AppNotification; onRead: (id: string) => void }) {
  const navigate = useNavigate()
  const text = notificationText(notification)
  const unread = notification.read_at === null
  return (
    <button
      type="button"
      className="update-row"
      onClick={() => {
        if (unread) onRead(notification.id)
        if (notification.link) navigate(notification.link)
      }}
      style={{ opacity: unread ? 1 : 0.65 }}
    >
      <span className="update-avatar">
        <Icon name={notification.type.includes('comment') ? 'chat' : notification.type.includes('follow') ? 'user' : 'bell'} size={18} />
        {unread ? <i /> : null}
      </span>
      <span className="update-copy">
        <strong>{text.title || notification.type}</strong>
        {text.body !== '' ? <span>{text.body}</span> : null}
      </span>
      <span className="update-trailing">
        <small>{timeAgo(notification.created_at)}</small>
        {unread ? <b>•</b> : null}
      </span>
      <Icon name="chevron-right" size={19} className="update-chevron" />
    </button>
  )
}

interface StoreUpdate {
  id: string
  slug: string | null
  name: string | null
  logo_url: string | null
  text: string
  time: string
}

export function UpdatesPage() {
  const { status } = useAuth()
  const authed = status === 'authenticated'
  const [mode, setMode] = useState<'Status' | 'Chats'>('Status')
  const [search, setSearch] = useState('')
  const [reloadKey] = useState(0)
  const [postsState, setPostsState] = useState<Tagged<Post[]> | null>(null)
  const [notificationsState, setNotificationsState] = useState<Tagged<{ items: AppNotification[]; unread_count: number }> | null>(null)

  useEffect(() => {
    let cancelled = false
    listPosts({ limit: 30 })
      .then((data) => { if (!cancelled) setPostsState({ key: reloadKey, data: data.items }) })
      .catch((err: unknown) => { if (!cancelled) setPostsState({ key: reloadKey, error: err }) })
    if (authed) {
      listNotifications(1, 30)
        .then((data) => { if (!cancelled) setNotificationsState({ key: reloadKey, data: { items: data.items, unread_count: data.unread_count } }) })
        .catch((err: unknown) => { if (!cancelled) setNotificationsState({ key: reloadKey, error: err }) })
    }
    return () => { cancelled = true }
  }, [reloadKey, authed])

  const posts = useMemo(
    () => (postsState !== null && postsState.key === reloadKey ? postsState.data ?? [] : []),
    [postsState, reloadKey],
  )
  const notifications = notificationsState !== null && notificationsState.key === reloadKey
    ? notificationsState.data ?? null
    : null

  // Latest post per store powers both the status rail and the store rows.
  const storeUpdates = useMemo<StoreUpdate[]>(() => {
    const seen = new Map<string, StoreUpdate>()
    for (const post of posts) {
      const key = post.store.id
      if (seen.has(key)) continue
      seen.set(key, {
        id: key,
        slug: post.store.slug,
        name: post.store.name,
        logo_url: post.store.logo_url,
        text: post.body !== '' ? post.body : 'Shared a new post',
        time: timeAgo(post.created_at),
      })
    }
    const query = search.trim().toLowerCase()
    return [...seen.values()]
      .filter((item) => query === '' || (item.name ?? '').toLowerCase().includes(query))
      .slice(0, 20)
  }, [posts, search])

  const markRead = async (id: string) => {
    setNotificationsState((state) => {
      if (state === null || !('data' in state) || state.data === undefined) return state
      return {
        ...state,
        data: {
          ...state.data,
          items: state.data.items.map((item) => (item.id === id ? { ...item, read_at: new Date().toISOString() } : item)),
          unread_count: Math.max(0, state.data.unread_count - 1),
        },
      }
    })
    try {
      await markNotificationRead(id)
    } catch { /* optimistic update stands */ }
  }

  const markAll = async () => {
    setNotificationsState((state) => {
      if (state === null || !('data' in state) || state.data === undefined) return state
      return {
        ...state,
        data: {
          ...state.data,
          items: state.data.items.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })),
          unread_count: 0,
        },
      }
    })
    try {
      await markAllNotificationsRead()
    } catch { /* optimistic update stands */ }
  }

  const openCreate = () => window.dispatchEvent(new CustomEvent('simbiz:create'))

  return (
    <div>
      <div className="page-heading updates-title">
        <div>
          <p className="eyebrow">{COPY.eyebrow}</p>
          <h1>{COPY.title}</h1>
        </div>
        <div className="segmented" role="tablist" aria-label="Updates view">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'Status'}
            className={mode === 'Status' ? 'active' : ''}
            onClick={() => setMode('Status')}
          >
            {COPY.statusTab}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'Chats'}
            className={mode === 'Chats' ? 'active' : ''}
            onClick={() => setMode('Chats')}
          >
            {COPY.chatsTab}
          </button>
        </div>
      </div>

      {mode === 'Status' ? (
        <section className="status-section">
          <div className="section-heading">
            <h2>{COPY.myStatus}</h2>
            <Link to="/updates" className="text-link">{COPY.seeAll} <Icon name="arrow-right" size={15} /></Link>
          </div>
          <div className="status-rail">
            <button type="button" className="status-item" onClick={openCreate}>
              <span className="status-ring status-add">
                <Icon name="plus" size={23} />
              </span>
              <span>{COPY.postStatus}</span>
            </button>
            {storeUpdates.map((store) => (
              <Link
                key={store.id}
                to={store.slug ? `/store/${store.slug}` : '/explore'}
                className="status-item"
                style={{ textDecoration: 'none' }}
              >
                <span className="status-ring">
                  <StoreAvatar name={store.name} logoUrl={store.logo_url} />
                </span>
                <span>{(store.name ?? 'Store').split(/\s+/)[0]}</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section className="stores-section">
        <div className="stores-heading">
          <h2>{mode === 'Chats' ? COPY.conversationsHeading : COPY.storesHeading}</h2>
          <div className="search-bar updates-searchbar">
            <Icon name="search" size={18} />
            <input
              aria-label="Search stores"
              placeholder={COPY.searchStores}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
        <div className="updates-list">
          {storeUpdates.length === 0 ? (
            <p className="muted small" style={{ padding: '8px 2px' }}>{COPY.noStores}</p>
          ) : (
            storeUpdates.map((store) => (
              <Link
                key={store.id}
                to={store.slug ? `/store/${store.slug}` : '/explore'}
                className="update-row"
                style={{ textDecoration: 'none' }}
              >
                <span className="update-avatar">
                  <StoreAvatar name={store.name} logoUrl={store.logo_url} />
                  <i />
                </span>
                <span className="update-copy">
                  <strong>{store.name ?? 'Store'}</strong>
                  <span>{store.text}</span>
                </span>
                <span className="update-trailing">
                  <small>{store.time}</small>
                </span>
                <Icon name="chevron-right" size={19} className="update-chevron" />
              </Link>
            ))
          )}
        </div>
      </section>

      {mode === 'Status' ? (
        <>
          {/* Notifications (real backend data) */}
          <section className="stores-section" style={{ marginTop: 22 }}>
            <div className="stores-heading">
              <h2>{COPY.notificationsTitle}</h2>
              {authed && (notifications?.unread_count ?? 0) > 0 ? (
                <button type="button" className="text-link" onClick={() => void markAll()}>{COPY.markAllRead}</button>
              ) : null}
            </div>
            {!authed ? (
              <div className="follow-more" style={{ cursor: 'default' }}>
                <span className="follow-icon"><Icon name="bell" size={19} /></span>
                <span>
                  <strong>{COPY.signInTitle}</strong>
                  <small>{COPY.signInBody}</small>
                </span>
                <Link to="/auth/sign-in" className="follow-link">{COPY.signInCta}</Link>
              </div>
            ) : notifications === null ? (
              <p className="muted small">Loading…</p>
            ) : notifications.items.length === 0 ? (
              <p className="muted small">{COPY.notificationsEmpty}</p>
            ) : (
              <div className="updates-list">
                {notifications.items.map((notification) => (
                  <NotificationRow key={notification.id} notification={notification} onRead={(id) => void markRead(id)} />
                ))}
              </div>
            )}
          </section>

          {/* Community posts feed */}
          <section style={{ marginTop: 22 }}>
            <div className="section-heading" style={{ marginBottom: 12 }}>
              <h2 style={{ fontSize: 17 }}>{COPY.feedTitle}</h2>
            </div>
            {posts.length === 0 ? (
              <div className="empty-state">
                <Icon name="chat" size={26} />
                <p>{COPY.feedEmpty}</p>
                <Link to="/explore" className="text-link">{COPY.feedTitle}</Link>
              </div>
            ) : (
              <div className="updates-list">
                {posts.map((post) => (
                  <PostFeedCard key={post.id} post={post} />
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}

      {postsState !== null && 'error' in postsState ? (
        <p className="muted small" style={{ marginTop: 8 }}>{COPY.loadError}</p>
      ) : null}

      <Link to="/explore" className="follow-more" style={{ textDecoration: 'none' }}>
        <span className="follow-icon"><Icon name="grid" size={22} /></span>
        <span>
          <strong>{COPY.followMoreTitle}</strong>
          <small>{COPY.followMoreSubtitle}</small>
        </span>
        <span className="follow-link">{COPY.followMoreCta} <Icon name="arrow-right" size={15} /></span>
      </Link>
    </div>
  )
}
