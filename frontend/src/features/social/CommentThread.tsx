/**
 * Threaded comments for products and posts (PO request, 2026-12-26).
 *
 * Layout: the conversation scrolls on top; the composer is pinned to the
 * bottom of the panel. Threads are one level deep (backend migration 0018):
 * every comment has Reply, and replying to a reply joins the same top-level
 * thread, prefixed with an @mention of the person answered.
 *
 * Edit and delete use the shared /comments/:id endpoints, so they work for
 * product and post comments alike. Only the author sees them.
 */

import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import type { QueryKey } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { Avatar } from '../../components/ui.tsx'
import { Icon } from '../../components/icons.tsx'
import { timeAgo } from '../../components/format.ts'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { queryClient } from '../../app/query.ts'
import { useInfiniteFeed } from '../../app/use-infinite-feed.ts'
import { InfiniteSentinel } from '../../app/infinite.tsx'
import { createCommentReply, deleteProductComment, listCommentReplies, updateProductComment } from '../api.ts'
import { useRequireAuth } from './post-actions.ts'

/** The fields every comment view carries (product and post comments). */
export interface ThreadComment {
  id: string
  author: { user_id: string; display_name: string | null }
  body: string
  status: string
  parent_id: string | null
  reply_count: number
  created_at: string
  updated_at: string
}

interface ThreadPage {
  items: ThreadComment[]
  pagination: { has_next: boolean }
}

type Mode =
  | { kind: 'new' }
  | { kind: 'reply'; target: ThreadComment; rootId: string }
  | { kind: 'edit'; target: ThreadComment; rootId: string | null }

const MAX_LENGTH = 2000
const ANON = 'Shopper'

const repliesKey = (rootId: string) => ['comments', 'replies', rootId] as const

function nameOf(comment: ThreadComment): string {
  return comment.author.display_name?.trim() || ANON
}

function wasEdited(comment: ThreadComment): boolean {
  return new Date(comment.updated_at).getTime() - new Date(comment.created_at).getTime() > 1000
}

export function CommentThread({
  queryKey,
  fetchPage,
  createComment,
  enabled,
  emptyText,
  onCountChange,
}: {
  queryKey: QueryKey
  fetchPage: (page: number) => Promise<ThreadPage>
  createComment: (body: string) => Promise<ThreadComment>
  enabled: boolean
  emptyText: string
  /** Called with +n / -n when comments or replies are added or removed. */
  onCountChange?: (delta: number) => void
}) {
  const { status, user } = useAuth()
  const location = useLocation()
  const { toast } = useToast()
  const requireAuth = useRequireAuth()
  const [mode, setMode] = useState<Mode>({ kind: 'new' })
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  /** Comments posted this session that the loaded pages may not include yet. */
  const [posted, setPosted] = useState<ThreadComment[]>([])
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const feed = useInfiniteFeed<ThreadComment>({ queryKey, fetchPage, enabled })
  const known = new Set(feed.items.map((comment) => comment.id))
  const items = [...feed.items, ...posted.filter((comment) => !known.has(comment.id))]

  const isOwn = (comment: ThreadComment) => user !== null && comment.author.user_id === user.id

  const focusComposer = () => {
    window.requestAnimationFrame(() => {
      const node = inputRef.current
      if (node === null) return
      node.focus()
      node.setSelectionRange(node.value.length, node.value.length)
      autoSize(node)
    })
  }

  const startReply = (target: ThreadComment, rootId: string) => {
    if (!requireAuth()) return
    setMode({ kind: 'reply', target, rootId })
    // Replying inside a thread names the person answered.
    setDraft(target.parent_id !== null && !isOwn(target) ? `@${nameOf(target)} ` : '')
    focusComposer()
  }

  const startEdit = (target: ThreadComment, rootId: string | null) => {
    setMode({ kind: 'edit', target, rootId })
    setDraft(target.body)
    focusComposer()
  }

  const reset = () => {
    setMode({ kind: 'new' })
    setDraft('')
    if (inputRef.current !== null) inputRef.current.style.height = ''
  }

  const expand = (rootId: string) => setExpanded((set) => new Set(set).add(rootId))
  const toggle = (rootId: string) =>
    setExpanded((set) => {
      const next = new Set(set)
      if (next.has(rootId)) next.delete(rootId)
      else next.add(rootId)
      return next
    })

  const refreshThread = async (rootId: string | null) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey }),
      rootId !== null ? queryClient.invalidateQueries({ queryKey: repliesKey(rootId) }) : Promise.resolve(),
    ])
  }

  const scrollTo = (id: string) => {
    window.requestAnimationFrame(() => {
      document.getElementById(`comment-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    })
  }

  const submit = async (event?: FormEvent) => {
    event?.preventDefault()
    const body = draft.trim()
    if (body === '' || busy || !requireAuth()) return
    setBusy(true)
    try {
      if (mode.kind === 'edit') {
        await updateProductComment(mode.target.id, body)
        await refreshThread(mode.rootId)
        setPosted((list) => list.map((item) => (item.id === mode.target.id ? { ...item, body } : item)))
        toast('Comment updated.', 'success')
      } else if (mode.kind === 'reply') {
        const reply = await createCommentReply(mode.target.id, body)
        expand(mode.rootId)
        onCountChange?.(1)
        await refreshThread(mode.rootId)
        scrollTo(reply.id)
      } else {
        const comment = await createComment(body)
        setPosted((list) => [...list, comment])
        onCountChange?.(1)
        await refreshThread(null)
        scrollTo(comment.id)
      }
      reset()
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not post your comment. Please try again.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (comment: ThreadComment, rootId: string | null) => {
    if (busy) return
    if (!window.confirm(comment.parent_id === null && comment.reply_count > 0
      ? 'Delete this comment and its replies?'
      : 'Delete this comment?')) return
    setBusy(true)
    try {
      await deleteProductComment(comment.id)
      setPosted((list) => list.filter((item) => item.id !== comment.id))
      onCountChange?.(-(1 + (comment.parent_id === null ? comment.reply_count : 0)))
      if (mode.kind !== 'new' && mode.target.id === comment.id) reset()
      await refreshThread(rootId)
      toast('Comment deleted.', 'info')
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not delete the comment.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends; Shift+Enter adds a new line.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      void submit()
    }
    if (event.key === 'Escape' && mode.kind !== 'new') {
      event.stopPropagation()
      reset()
    }
  }

  const itemProps = { isOwn, busy, onReply: startReply, onEdit: startEdit, onDelete: remove }

  return (
    <div className="thread">
      <div className="thread__scroll">
        {feed.isPending && enabled ? (
          <p className="thread__message">Loading comments…</p>
        ) : feed.isError ? (
          <p className="thread__message" role="alert">Could not load comments.</p>
        ) : items.length === 0 ? (
          <div className="thread__empty">
            <Icon name="chat" size={22} />
            <p>{emptyText}</p>
          </div>
        ) : (
          <ul className="thread__list">
            {items.map((comment) => (
              <CommentItem key={comment.id} comment={comment} rootId={comment.id} {...itemProps}>
                {comment.reply_count > 0 || expanded.has(comment.id) ? (
                  <>
                    <button type="button" className="tc__toggle" aria-expanded={expanded.has(comment.id)} onClick={() => toggle(comment.id)}>
                      <span aria-hidden="true" className="tc__toggle-line" />
                      {expanded.has(comment.id)
                        ? 'Hide replies'
                        : `View ${comment.reply_count} ${comment.reply_count === 1 ? 'reply' : 'replies'}`}
                    </button>
                    {expanded.has(comment.id) ? <Replies rootId={comment.id} itemProps={itemProps} /> : null}
                  </>
                ) : null}
              </CommentItem>
            ))}
          </ul>
        )}
        <InfiniteSentinel
          hasNextPage={feed.hasNextPage}
          isFetchingNextPage={feed.isFetchingNextPage}
          fetchNextPage={feed.fetchNextPage}
          label="More comments"
        />
      </div>

      <div className="thread__composer">
        {status === 'anonymous' ? (
          <Link to="/auth/sign-in" state={{ from: `${location.pathname}${location.search}` }} className="thread__sign-in">
            Sign in to join the conversation
          </Link>
        ) : (
          <>
            {mode.kind !== 'new' ? (
              <div className="thread__context">
                <span>
                  {mode.kind === 'reply' ? <>Replying to <strong>{nameOf(mode.target)}</strong></> : 'Editing your comment'}
                </span>
                <button type="button" onClick={reset} aria-label="Cancel">
                  <Icon name="x" size={14} />
                </button>
              </div>
            ) : null}
            <form className="thread__form" onSubmit={(event) => void submit(event)}>
              <Avatar name={user?.display_name ?? ANON} src={user?.avatar_url ?? null} size={32} />
              <textarea
                ref={inputRef}
                className="thread__input"
                rows={1}
                value={draft}
                maxLength={MAX_LENGTH}
                placeholder={mode.kind === 'reply' ? `Reply to ${nameOf(mode.target)}…` : 'Add a comment…'}
                aria-label={mode.kind === 'reply' ? `Reply to ${nameOf(mode.target)}` : 'Add a comment'}
                onChange={(event) => { setDraft(event.target.value); autoSize(event.target) }}
                onKeyDown={onKeyDown}
              />
              <button
                type="submit"
                className="thread__send"
                disabled={busy || draft.trim() === ''}
                aria-label={mode.kind === 'edit' ? 'Save comment' : mode.kind === 'reply' ? 'Send reply' : 'Post comment'}
              >
                <Icon name={mode.kind === 'edit' ? 'check' : 'send'} size={16} />
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}

function autoSize(node: HTMLTextAreaElement) {
  node.style.height = 'auto'
  node.style.height = `${Math.min(node.scrollHeight, 140)}px`
}

interface ItemProps {
  isOwn: (comment: ThreadComment) => boolean
  busy: boolean
  onReply: (comment: ThreadComment, rootId: string) => void
  onEdit: (comment: ThreadComment, rootId: string | null) => void
  onDelete: (comment: ThreadComment, rootId: string | null) => void
}

function CommentItem({
  comment,
  rootId,
  isReply = false,
  isOwn,
  busy,
  onReply,
  onEdit,
  onDelete,
  children,
}: ItemProps & { comment: ThreadComment; rootId: string; isReply?: boolean; children?: ReactNode }) {
  const own = isOwn(comment)
  return (
    <li className={`tc${isReply ? ' tc--reply' : ''}`} id={`comment-${comment.id}`}>
      <Avatar name={nameOf(comment)} size={isReply ? 26 : 32} />
      <div className="tc__main">
        <p className="tc__meta">
          <strong>{nameOf(comment)}</strong>
          <time dateTime={comment.created_at}>{timeAgo(comment.created_at)}</time>
          {wasEdited(comment) ? <span>· edited</span> : null}
        </p>
        <p className="tc__body">{comment.body}</p>
        <div className="tc__actions">
          <button type="button" onClick={() => onReply(comment, rootId)}>Reply</button>
          {own ? (
            <>
              <button type="button" onClick={() => onEdit(comment, isReply ? rootId : null)}>Edit</button>
              <button type="button" onClick={() => onDelete(comment, isReply ? rootId : null)} disabled={busy}>Delete</button>
            </>
          ) : null}
        </div>
        {children}
      </div>
    </li>
  )
}

function Replies({ rootId, itemProps }: { rootId: string; itemProps: ItemProps }) {
  const replies = useInfiniteFeed<ThreadComment>({
    queryKey: repliesKey(rootId),
    fetchPage: (page) => listCommentReplies(rootId, page, 20),
  })
  if (replies.isPending) return <p className="tc__loading">Loading replies…</p>
  if (replies.isError) return <p className="tc__loading" role="alert">Could not load replies.</p>
  return (
    <>
      <ul className="tc__replies">
        {replies.items.map((reply) => (
          <CommentItem key={reply.id} comment={reply} rootId={rootId} isReply {...itemProps} />
        ))}
      </ul>
      {replies.hasNextPage ? (
        <button type="button" className="tc__toggle" onClick={() => void replies.fetchNextPage()} disabled={replies.isFetchingNextPage}>
          <span aria-hidden="true" className="tc__toggle-line" /> More replies
        </button>
      ) : null}
    </>
  )
}
