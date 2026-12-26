/**
 * Store posts in feeds (Updates → Community, store pages).
 *
 * Posts are always published by a store (DEC-0024 / D1): the header shows the
 * store, likes and saves land on the post, follows land on the store. The
 * viewer's like/save state is batched once per feed via `useEngagementState`.
 */

import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { Avatar } from '../../components/ui.tsx'
import { compactNumber, timeAgo } from '../../components/format.ts'
import { Drawer } from '../../components/Modal.tsx'
import { useToast } from '../../components/toast-context.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useInfiniteFeed } from '../../app/use-infinite-feed.ts'
import { InfiniteSentinel } from '../../app/infinite.tsx'
import { queryClient } from '../../app/query.ts'
import { ApiError } from '../../app/api.ts'
import { createPostComment, listPostComments } from '../api.ts'
import type { Post, PostComment } from '../types.ts'
import { useEngagementState, useEngagementToggle } from './engagement.ts'
import { sharePost, useRequireAuth } from './post-actions.ts'

type Engagement = ReturnType<typeof useEngagementState>

const CAPTION_CLAMP = 220

function PostMedia({ post }: { post: Post }) {
  const media = post.media.filter((item) => item.kind === 'image' || item.kind === 'video')
  const [index, setIndex] = useState(0)
  if (media.length === 0) return null
  const current = media[Math.min(index, media.length - 1)]
  return (
    <div className="post-media">
      {current.kind === 'video' ? (
        <video src={current.secure_url} controls playsInline preload="metadata" />
      ) : (
        <img src={current.secure_url} alt="" loading="lazy" />
      )}
      {media.length > 1 ? (
        <>
          <button type="button" className="post-media__nav post-media__nav--prev" aria-label="Previous photo" disabled={index === 0} onClick={() => setIndex((value) => Math.max(0, value - 1))}>
            <Icon name="chevron-left" size={18} />
          </button>
          <button type="button" className="post-media__nav post-media__nav--next" aria-label="Next photo" disabled={index >= media.length - 1} onClick={() => setIndex((value) => Math.min(media.length - 1, value + 1))}>
            <Icon name="chevron-right" size={18} />
          </button>
          <div className="post-media__dots" aria-hidden="true">
            {media.map((item, dot) => <span key={item.id} className={dot === index ? 'active' : ''} />)}
          </div>
        </>
      ) : null}
    </div>
  )
}

export function PostCard({ post, state }: { post: Post; state: Engagement }) {
  const { toast } = useToast()
  const requireAuth = useRequireAuth()
  const toggle = useEngagementToggle()
  const liked = state.likedPost(post.id)
  const saved = state.savedPost(post.id)
  const [likeDelta, setLikeDelta] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [commentDelta, setCommentDelta] = useState(0)
  const storeHref = post.store.slug ? `/store/${post.store.slug}` : null
  const body = post.body.trim()
  const long = body.length > CAPTION_CLAMP

  const onLike = () => {
    if (!requireAuth()) return
    const next = !liked
    setLikeDelta((value) => value + (next ? 1 : -1))
    toggle.mutate(
      { kind: 'like-post', id: post.id, on: next },
      { onError: () => { setLikeDelta((value) => value + (next ? -1 : 1)); toast('Could not update your like.', 'error') } },
    )
  }

  const onSave = () => {
    if (!requireAuth()) return
    const next = !saved
    toggle.mutate(
      { kind: 'save-post', id: post.id, on: next },
      {
        onSuccess: () => toast(next ? 'Saved to your list.' : 'Removed from saved.', 'success'),
        onError: () => toast('Could not update saved items.', 'error'),
      },
    )
  }

  return (
    <article className="post-card">
      <header className="post-card__head">
        {storeHref ? (
          <Link to={storeHref} className="post-card__store">
            <Avatar name={post.store.name} src={post.store.logo_url} size={40} />
            <span>
              <strong>{post.store.name ?? 'Store'}</strong>
              <time dateTime={post.created_at}>{timeAgo(post.created_at)}</time>
            </span>
          </Link>
        ) : (
          <span className="post-card__store">
            <Avatar name={post.store.name} src={post.store.logo_url} size={40} />
            <span><strong>{post.store.name ?? 'Store'}</strong><time dateTime={post.created_at}>{timeAgo(post.created_at)}</time></span>
          </span>
        )}
        {storeHref ? <Link to={storeHref} className="btn btn--secondary btn--sm">Visit store</Link> : null}
      </header>

      {body !== '' ? (
        <p className="post-card__body">
          {long && !expanded ? `${body.slice(0, CAPTION_CLAMP).trimEnd()}… ` : body}
          {long ? (
            <button type="button" className="text-btn" onClick={() => setExpanded((value) => !value)}>
              {expanded ? ' Show less' : 'more'}
            </button>
          ) : null}
        </p>
      ) : null}

      <PostMedia post={post} />

      <footer className="post-card__actions">
        <button type="button" className="action-btn" aria-pressed={liked} onClick={onLike}>
          <Icon name="heart" size={18} /> <span className="nums">{compactNumber(Math.max(0, post.engagement.like_count + likeDelta))}</span>
          <span className="sr-only">likes</span>
        </button>
        <button type="button" className="action-btn" onClick={() => setCommentsOpen(true)}>
          <Icon name="chat" size={18} /> <span className="nums">{compactNumber(post.engagement.comment_count + commentDelta)}</span>
          <span className="sr-only">comments</span>
        </button>
        <span className="post-card__spacer" />
        <button type="button" className="action-btn" aria-pressed={saved} onClick={onSave} aria-label={saved ? 'Remove from saved' : 'Save post'}>
          <Icon name="bookmark" size={18} />
        </button>
        <button type="button" className="action-btn" onClick={() => void sharePost(post, toast)} aria-label="Share post">
          <Icon name="share" size={18} />
        </button>
      </footer>

      <PostCommentsSheet
        postId={post.id}
        open={commentsOpen}
        onClose={() => setCommentsOpen(false)}
        onPosted={() => setCommentDelta((value) => value + 1)}
      />
    </article>
  )
}

export function PostFeed({ items }: { items: Post[] }) {
  const state = useEngagementState({ posts: items.map((post) => post.id) })
  return (
    <div className="post-feed">
      {items.map((post) => <PostCard key={post.id} post={post} state={state} />)}
    </div>
  )
}

export function PostFeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="post-feed" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="post-card">
          <div className="post-card__head">
            <div className="shimmer" style={{ width: 40, height: 40, borderRadius: '50%' }} />
            <div style={{ flex: 1 }}><div className="shimmer" style={{ height: 12, width: '40%' }} /></div>
          </div>
          <div className="shimmer" style={{ height: 12, width: '86%', margin: '0 var(--space-4)' }} />
          <div className="shimmer post-media" style={{ marginTop: 12 }} />
        </div>
      ))}
    </div>
  )
}

/** Comments live in a sheet so feeds stay scannable; paginated. */
export function PostCommentsSheet({
  postId,
  open,
  onClose,
  onPosted,
}: {
  postId: string
  open: boolean
  onClose: () => void
  onPosted?: () => void
}) {
  const { status } = useAuth()
  const { toast } = useToast()
  const requireAuth = useRequireAuth()
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [posted, setPosted] = useState<PostComment[]>([])
  const queryKey = ['posts', postId, 'comments'] as const
  const comments = useInfiniteFeed<PostComment>({
    queryKey,
    fetchPage: (page) => listPostComments(postId, page, 20),
    enabled: open,
  })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const body = draft.trim()
    if (body === '' || busy || !requireAuth()) return
    setBusy(true)
    try {
      const { comment } = await createPostComment(postId, body)
      setPosted((list) => [...list, comment])
      setDraft('')
      onPosted?.()
      void queryClient.invalidateQueries({ queryKey })
    } catch (error) {
      toast(error instanceof ApiError ? error.message : 'Could not post your comment.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const known = new Set(comments.items.map((comment) => comment.id))
  const all = [...comments.items, ...posted.filter((comment) => !known.has(comment.id))]

  return (
    <Drawer open={open} onClose={onClose} title="Comments" side="responsive" className="comments-sheet">
      <div className="comments">
        {comments.isPending ? (
          <p className="text-muted text-sm">Loading comments…</p>
        ) : all.length === 0 ? (
          <p className="text-muted text-sm comments__empty">No comments yet. Ask the store a question or share what you think.</p>
        ) : (
          <ul className="comments__list">
            {all.map((comment) => (
              <li key={comment.id} className="comment">
                <Avatar name={comment.author.display_name} size={32} />
                <div className="comment__main">
                  <p className="comment__meta"><strong>{comment.author.display_name ?? 'Shopper'}</strong> <span>{timeAgo(comment.created_at)}</span></p>
                  <p className="comment__body">{comment.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <InfiniteSentinel hasNextPage={comments.hasNextPage} isFetchingNextPage={comments.isFetchingNextPage} fetchNextPage={comments.fetchNextPage} label="Older comments" />
      </div>
      <form className="comment-form" onSubmit={submit}>
        <input
          className="field__control"
          value={draft}
          maxLength={1000}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={status === 'authenticated' ? 'Add a comment…' : 'Sign in to comment'}
          aria-label="Add a comment"
        />
        <button type="submit" className="btn btn--primary btn--md" disabled={busy || draft.trim() === ''} aria-label="Post comment">
          <Icon name="send" size={16} />
        </button>
      </form>
    </Drawer>
  )
}
