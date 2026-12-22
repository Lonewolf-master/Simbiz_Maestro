/**
 * Simbiz Maestro UI kit — mockup-faithful components (product cards, store
 * avatars, post feed cards, reels viewer, post composer) wired to the real
 * API. Visual language ported from simbiz-maestro-mobile-ui; all data comes
 * from the backend — no fixture content.
 */

import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import {
  createPostComment,
  createVendorPost,
  getProductEngagement,
  likeProduct,
  likePost,
  listPostComments,
  deleteVendorPost,
  listVendorPosts,
  savePost,
  saveProduct,
  unlikePost,
  unlikeProduct,
  unsavePost,
  unsaveProduct,
  uploadMediaFile,
} from '../api.ts'
import type { EngagementSummary, Post, PostComment, ProductListItem, VendorStore } from '../types.ts'
import { AVAILABILITY_LABELS, formatPrice } from '../types.ts'

const COPY = {
  save: 'Save',
  saved: 'Saved',
  like: 'Like',
  comment: 'Comment',
  share: 'Share',
  follow: 'Follow',
  following: 'Following',
  visitStore: 'Visit store',
  contactVendor: 'Contact vendor',
  viewProduct: 'View product',
  signInToSave: 'Sign in to save items',
  postComposerTitle: 'Create post',
  postComposerIntro: 'Share a status or photo with your followers.',
  postBodyLabel: 'What’s happening?',
  postBodyPlaceholder: 'Share an update…',
  postMediaLabel: 'Add photo or video',
  postSubmit: 'Post',
  postSubmitting: 'Posting…',
  postSuccess: 'Your post is live.',
  postFailed: 'Could not publish the post. Please try again.',
  commentsTitle: 'Comments',
  commentsEmpty: 'No comments yet.',
  commentPlaceholder: 'Write a comment…',
  commentPost: 'Post',
  anonymous: 'Customer',
  reelsTitle: 'Reels',
  nextReel: 'Next',
  shopNow: 'Shop now',
  viewStore: 'View store',
  loadError: 'Something went wrong. Please try again.',
} as const

function signInPath(from: string): string {
  return `/auth/sign-in?from=${encodeURIComponent(from)}`
}

function initials(name: string | null | undefined): string {
  return (name ?? 'S')
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export function StoreAvatar({ name, logoUrl, big = false }: { name: string | null | undefined; logoUrl?: string | null; big?: boolean }) {
  const [failed, setFailed] = useState(false)
  return (
    <span className={`store-avatar${big ? ' big' : ''}`} aria-hidden="true">
      {logoUrl && !failed ? (
        <img
          src={logoUrl}
          alt=""
          onError={() => setFailed(true)}
          style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
        />
      ) : (
        initials(name)
      )}
    </span>
  )
}

/* ---------- Product card (mockup product-grid) ---------- */

export function MaestroProductCard({ item }: { item: ProductListItem }) {
  const navigate = useNavigate()
  const { status } = useAuth()
  const { toast } = useToast()
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [engagement, setEngagement] = useState<EngagementSummary | null>(null)
  const [liked, setLiked] = useState(false)
  const [likeBusy, setLikeBusy] = useState(false)
  const destination = item.share_url !== '' ? item.share_url : `/product/${item.slug}`

  const toggleSave = async (event: React.MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (busy) return
    if (status === 'anonymous') {
      navigate(signInPath(window.location.pathname))
      return
    }
    setBusy(true)
    const next = !saved
    setSaved(next)
    try {
      if (next) await saveProduct(item.id)
      else await unsaveProduct(item.id)
    } catch (err) {
      setSaved(!next)
      toast(err instanceof ApiError ? err.message : COPY.loadError, 'error')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    let cancelled = false
    getProductEngagement(item.id)
      .then((data) => { if (!cancelled) setEngagement(data) })
      .catch(() => { if (!cancelled) setEngagement(null) })
    return () => { cancelled = true }
  }, [item.id])

  const toggleLike = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (likeBusy) return
    if (status === 'anonymous') {
      navigate(signInPath(window.location.pathname))
      return
    }
    const next = !liked
    setLiked(next)
    setLikeBusy(true)
    setEngagement((value) => value ? { ...value, like_count: Math.max(0, value.like_count + (next ? 1 : -1)) } : value)
    try {
      if (next) await likeProduct(item.id)
      else await unlikeProduct(item.id)
    } catch (err) {
      setLiked(!next)
      setEngagement((value) => value ? { ...value, like_count: Math.max(0, value.like_count + (next ? -1 : 1)) } : value)
      toast(err instanceof ApiError ? err.message : COPY.loadError, 'error')
    } finally {
      setLikeBusy(false)
    }
  }

  const openComments = () => {
    navigate(destination, { state: { openComments: true } })
  }

  return (
    <article className="product-card">
      <Link to={destination} className="product-photo" aria-label={item.name}>
        {item.image_url ? (
          <img src={item.image_url} alt={item.name} loading="lazy" />
        ) : (
          <span style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', color: '#4a4557' }}>
            <Icon name="package" size={34} />
          </span>
        )}
        <span className="photo-shade" />
        <span className="product-open" aria-hidden="true">
          <Icon name="chevron-right" size={14} />
        </span>
      </Link>
      <button
        type="button"
        className={`save-chip${saved ? ' is-saved' : ''}`}
        onClick={toggleSave}
        aria-pressed={saved}
        aria-label={saved ? COPY.saved : COPY.save}
      >
        <Icon name="bookmark" size={12} fill={saved ? 'currentColor' : 'none'} />
        {saved ? COPY.saved : COPY.save}
      </button>
      <div className="product-info">
        <Link to={destination} className="product-title">{item.name}</Link>
        <p className="product-price">{formatPrice(item.price)}</p>
        <div className="product-card-engagement" aria-label={`${engagement?.like_count ?? 0} likes and ${engagement?.comment_count ?? 0} comments`}>
          <button type="button" className={liked ? 'is-liked' : ''} onClick={toggleLike} disabled={likeBusy} aria-pressed={liked} aria-label={liked ? 'Unlike product' : 'Like product'}>
            <Icon name="heart" size={14} fill={liked ? 'currentColor' : 'none'} />
            <span>{engagement?.like_count ?? '–'}</span>
          </button>
          <button type="button" onClick={openComments} aria-label="Open product comments">
            <Icon name="chat" size={14} />
            <span>{engagement?.comment_count ?? '–'}</span>
          </button>
        </div>
        <div className="product-meta">
          {item.store ? (
            <Link to={`/store/${item.store.slug}`} className="store-mini">
              <StoreAvatar name={item.store.name} logoUrl={item.store.logo_url} />
              <span className="store-name">{item.store.name}</span>
            </Link>
          ) : (
            <span />
          )}
          <span className="product-availability" title={AVAILABILITY_LABELS[item.availability] ?? item.availability}>
            {item.availability !== 'available' ? AVAILABILITY_LABELS[item.availability] : ''}
          </span>
        </div>
      </div>
    </article>
  )
}

export function MaestroProductGrid({ items }: { items: ProductListItem[] }) {
  return (
    <div className="product-grid">
      {items.map((item) => (
        <MaestroProductCard key={item.id} item={item} />
      ))}
    </div>
  )
}

/* ---------- Post engagement buttons (session-local like/save state) ---------- */

function usePostEngagement(post: Post) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status } = useAuth()
  const [liked, setLiked] = useState(false)
  const [saved, setSaved] = useState(false)
  const [counts, setCounts] = useState(post.engagement)
  const [busy, setBusy] = useState(false)

  const requireAuth = () => {
    if (status === 'anonymous') {
      navigate(signInPath(window.location.pathname))
      return false
    }
    return true
  }

  const toggleLike = async () => {
    if (busy || !requireAuth()) return
    setBusy(true)
    const next = !liked
    setLiked(next)
    setCounts((c) => ({ ...c, like_count: c.like_count + (next ? 1 : -1) }))
    try {
      if (next) await likePost(post.id)
      else await unlikePost(post.id)
    } catch (err) {
      setLiked(!next)
      setCounts((c) => ({ ...c, like_count: c.like_count + (next ? -1 : 1) }))
      toast(err instanceof ApiError ? err.message : COPY.loadError, 'error')
    } finally {
      setBusy(false)
    }
  }

  const toggleSave = async () => {
    if (busy || !requireAuth()) return
    setBusy(true)
    const next = !saved
    setSaved(next)
    try {
      if (next) await savePost(post.id)
      else await unsavePost(post.id)
    } catch (err) {
      setSaved(!next)
      toast(err instanceof ApiError ? err.message : COPY.loadError, 'error')
    } finally {
      setBusy(false)
    }
  }

  return { liked, saved, counts, busy, toggleLike, toggleSave, requireAuth }
}

function PostMediaGrid({ post }: { post: Post }) {
  const media = post.media.filter((item) => item.kind !== 'other')
  if (media.length === 0) return null
  const primary = media[0]
  if (primary.kind === 'video') {
    return (
      <video
        src={primary.secure_url}
        poster={undefined}
        controls
        playsInline
        preload="metadata"
        style={{ width: '100%', maxHeight: 420, borderRadius: 14, background: '#000', display: 'block' }}
      />
    )
  }
  return (
    <div className={`product-grid${media.length === 1 ? ' post-media-single' : ''}`} style={media.length === 1 ? { display: 'block' } : undefined}>
      {media.slice(0, 4).map((item) => (
        <img
          key={item.id}
          src={item.secure_url}
          alt=""
          loading="lazy"
          style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 14, display: 'block' }}
        />
      ))}
    </div>
  )
}

export function PostFeedCard({ post }: { post: Post }) {
  const { toast } = useToast()
  const { liked, saved, counts, busy, toggleLike, toggleSave, requireAuth } = usePostEngagement(post)
  const [commentsOpen, setCommentsOpen] = useState(false)

  const share = async () => {
    const url = `${window.location.origin}/updates`
    try {
      await navigator.clipboard.writeText(url)
      toast('Link copied.', 'success')
    } catch {
      toast(url, 'info')
    }
  }

  return (
    <article className="update-row" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, cursor: 'default' }}>
      <header style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Link to={post.store.slug ? `/store/${post.store.slug}` : '/explore'} aria-label={post.store.name ?? 'Store'}>
          <StoreAvatar name={post.store.name} logoUrl={post.store.logo_url} />
        </Link>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link to={post.store.slug ? `/store/${post.store.slug}` : '/explore'} style={{ color: 'inherit', textDecoration: 'none' }}>
            <strong style={{ fontSize: 12 }}>{post.store.name ?? 'Store'}</strong>
          </Link>
          <span style={{ display: 'block', color: '#8e8799', fontSize: 10 }}>
            {new Date(post.created_at).toLocaleDateString()}
          </span>
        </div>
        {post.store.slug ? (
          <Link to={`/store/${post.store.slug}`} className="text-link" style={{ fontSize: 10 }}>
            {COPY.viewStore}
          </Link>
        ) : null}
      </header>

      {post.body !== '' ? <p style={{ margin: 0, fontSize: 12, lineHeight: 1.55, color: '#e8e4ee', whiteSpace: 'pre-line' }}>{post.body}</p> : null}
      <PostMediaGrid post={post} />

      <footer style={{ display: 'flex', alignItems: 'center', gap: 14, borderTop: '1px solid #23222c', paddingTop: 8 }}>
        <button type="button" className={`like-button${liked ? ' liked' : ''}`} onClick={toggleLike} disabled={busy} aria-pressed={liked}>
          <Icon name="heart" size={15} fill={liked ? 'currentColor' : 'none'} />
          {counts.like_count}
        </button>
        <button
          type="button"
          className="like-button"
          onClick={() => {
            if (!requireAuth()) return
            setCommentsOpen((open) => !open)
          }}
        >
          <Icon name="chat" size={15} />
          {counts.comment_count}
        </button>
        <button type="button" className={`like-button${saved ? ' liked' : ''}`} onClick={toggleSave} disabled={busy} aria-pressed={saved}>
          <Icon name="bookmark" size={15} fill={saved ? 'currentColor' : 'none'} />
          {COPY.save}
        </button>
        <button type="button" className="like-button" onClick={share}>
          <Icon name="share" size={15} />
          {COPY.share}
        </button>
      </footer>

      {commentsOpen ? <PostComments postId={post.id} /> : null}
    </article>
  )
}

function PostComments({ postId }: { postId: string }) {
  const navigate = useNavigate()
  const { status } = useAuth()
  const { toast } = useToast()
  const [comments, setComments] = useState<PostComment[] | null>(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    listPostComments(postId, 1, 50)
      .then((data) => { if (!cancelled) setComments(data.items) })
      .catch(() => { if (!cancelled) setComments([]) })
    return () => { cancelled = true }
  }, [postId])

  const submit = async () => {
    const body = draft.trim()
    if (body === '' || busy) return
    if (status === 'anonymous') {
      navigate(signInPath(window.location.pathname))
      return
    }
    setBusy(true)
    try {
      const { comment } = await createPostComment(postId, body)
      setComments((list) => [...(list ?? []), comment])
      setDraft('')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.loadError, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ borderTop: '1px solid #23222c', paddingTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {comments === null ? <p className="muted small">Loading…</p> : null}
      {comments !== null && comments.length === 0 ? <p className="muted small">{COPY.commentsEmpty}</p> : null}
      {comments?.map((comment) => (
        <div key={comment.id} style={{ display: 'flex', gap: 8 }}>
          <StoreAvatar name={comment.author.display_name} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong style={{ fontSize: 11 }}>{comment.author.display_name ?? COPY.anonymous}</strong>
            <p style={{ margin: '2px 0 0', fontSize: 11, color: '#c8c3d8' }}>{comment.body}</p>
          </div>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') void submit() }}
          placeholder={COPY.commentPlaceholder}
          aria-label={COPY.commentPlaceholder}
          style={{
            flex: 1, border: '1px solid #2a2934', borderRadius: 999, padding: '8px 12px',
            background: '#15151d', color: '#f5f1ff', fontSize: 12, outline: 'none',
          }}
        />
        <button type="button" className="reel-cta" onClick={submit} disabled={busy || draft.trim() === ''}>
          {COPY.commentPost}
        </button>
      </div>
    </div>
  )
}

/* ---------- Reels viewer ---------- */

export function ReelsViewer({
  reels,
  startIndex,
  onClose,
}: {
  reels: Post[]
  startIndex: number
  onClose: () => void
}) {
  const [index, setIndex] = useState(startIndex)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const touchStartY = useRef<number | null>(null)
  const reel = reels[index]

  const goNext = () => setIndex((i) => Math.min(i + 1, reels.length - 1))
  const goPrevious = () => setIndex((i) => Math.max(i - 1, 0))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowDown') setIndex((i) => Math.min(i + 1, reels.length - 1))
      if (event.key === 'ArrowUp') setIndex((i) => Math.max(i - 1, 0))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, reels.length])

  useEffect(() => {
    videoRef.current?.play().catch(() => undefined)
  }, [index])

  if (reel === undefined) return null
  const media = reel.media.find((item) => item.kind === 'video' || item.kind === 'image')

  const handleWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaY) < 20) return
    if (event.deltaY > 0) goNext()
    else goPrevious()
  }

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    touchStartY.current = event.touches[0]?.clientY ?? null
  }

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const startY = touchStartY.current
    const endY = event.changedTouches[0]?.clientY
    touchStartY.current = null
    if (startY === null || endY === undefined || Math.abs(startY - endY) < 45) return
    if (startY > endY) goNext()
    else goPrevious()
  }

  return (
    <div className="reels-screen" role="dialog" aria-modal="true" aria-label={COPY.reelsTitle} onWheel={handleWheel} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      {media?.kind === 'video' ? (
        <video
          ref={videoRef}
          className="reel-background"
          src={media.secure_url}
          autoPlay
          loop
          playsInline
          controls={false}
        />
      ) : media ? (
        <img className="reel-background" src={media.secure_url} alt="" />
      ) : (
        <div className="reel-background" style={{ background: 'linear-gradient(160deg,#251044,#08090d)' }} />
      )}
      <div className="reels-shade" />

      <div className="reels-top">
        <button type="button" className="reels-back" onClick={onClose} aria-label="Back">
          <Icon name="arrow-left" size={21} />
        </button>
        <div className="reels-progress" aria-label={`Reel ${index + 1} of ${reels.length}`}>
          {reels.map((item, i) => (
            <span key={item.id} className={i <= index ? 'complete' : ''} />
          ))}
        </div>
        <span className="reels-label">{COPY.reelsTitle}</span>
      </div>

      {/* key remounts engagement state per reel; children are flex siblings
          of .reels-screen exactly like the reference markup */}
      <ReelSlide
        key={reel.id}
        reel={reel}
        canNext={index < reels.length - 1}
        onNext={goNext}
      />
    </div>
  )
}

function ReelSlide({ reel, canNext, onNext }: { reel: Post; canNext: boolean; onNext: () => void }) {
  const navigate = useNavigate()
  const { status } = useAuth()
  const { toast } = useToast()
  const { liked, counts, busy, toggleLike } = usePostEngagement(reel)
  const body = reel.body.trim()
  const title = body === '' ? (reel.store.name ?? COPY.reelsTitle) : body.split('\n')[0].slice(0, 90)
  const description = body === ''
    ? `Fresh from ${reel.store.name ?? 'a local store'}. Discover this pick on Simbiz Maestro.`
    : body.length > title.length ? body.slice(title.length).trim() : `Fresh from ${reel.store.name ?? 'a local store'}.`

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      toast('Link copied.', 'success')
    } catch {
      toast(COPY.loadError, 'info')
    }
  }

  return (
    <>
      <div className="reels-actions">
        <button
          type="button"
          onClick={toggleLike}
          disabled={busy}
          aria-pressed={liked}
          aria-label={liked ? 'Unlike reel' : 'Like reel'}
          className={liked ? 'reel-liked' : ''}
        >
          <Icon name="heart" size={25} fill={liked ? 'currentColor' : 'none'} />
          <small>{counts.like_count}</small>
        </button>
        <button
          type="button"
          aria-label="Discuss reel"
          onClick={() => {
            if (status === 'anonymous') {
              navigate(signInPath(window.location.pathname))
              return
            }
            toast('Comments are on the updates feed.', 'info')
          }}
        >
          <Icon name="chat" size={24} />
          <small>{counts.comment_count}</small>
        </button>
        <button type="button" aria-label="Share reel" onClick={share}>
          <Icon name="share" size={23} />
          <small>{COPY.share}</small>
        </button>
      </div>

      <div className="reels-caption">
        <div className="reels-store">
          <StoreAvatar name={reel.store.name} logoUrl={reel.store.logo_url} />
          <strong>{reel.store.name ?? 'Store'}</strong>
          {reel.store.slug ? (
            <button type="button" onClick={() => navigate(`/store/${reel.store.slug}`)}>{COPY.follow}</button>
          ) : null}
        </div>
        <h1>{title}</h1>
        <p>{description}</p>
        {reel.store.slug ? (
          <Link to={`/store/${reel.store.slug}`} className="reels-shop">
            <Icon name="shopping-bag" size={17} /> {COPY.shopNow} <Icon name="arrow-right" size={16} />
          </Link>
        ) : null}
      </div>

      {canNext ? (
        <button type="button" className="reels-next" onClick={onNext} aria-label="Watch next reel">
          <span>Next reel</span>
          <Icon name="arrow-right" size={17} />
        </button>
      ) : null}
    </>
  )
}

/* ---------- Post composer (vendor) ---------- */

export function PostComposer({
  open,
  onClose,
  stores,
}: {
  open: boolean
  onClose: () => void
  stores: VendorStore[]
}) {
  const { toast } = useToast()
  const [pickedStoreId, setPickedStoreId] = useState<string | null>(null)
  const [body, setBody] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  // Default to the main store; explicit picks win. Derived during render —
  // no effect needed (react-hooks/set-state-in-effect).
  const storeId = pickedStoreId
    ?? (stores.find((store) => store.is_main)?.id ?? stores[0]?.id ?? '')

  if (!open) return null

  const submit = async () => {
    if (busy || storeId === '' || body.trim() === '') return
    setBusy(true)
    try {
      const mediaIds: string[] = []
      if (file !== null) {
        const kind = file.type.startsWith('video/') ? 'video' : 'image'
        const asset = await uploadMediaFile(file, storeId, kind)
        mediaIds.push(asset.id)
      }
      await createVendorPost(storeId, { body: body.trim(), ...(mediaIds.length > 0 ? { media_ids: mediaIds } : {}) })
      toast(COPY.postSuccess, 'success')
      setBody('')
      setFile(null)
      onClose()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.postFailed, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="overlay" role="presentation" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-sheet" role="dialog" aria-modal="true" aria-label={COPY.postComposerTitle}>
        <div className="sheet-handle" />
        <div className="sheet-heading">
          <h2>{COPY.postComposerTitle}</h2>
          <button type="button" onClick={onClose} aria-label="Close">
            <Icon name="x" size={20} />
          </button>
        </div>
        <p className="sheet-intro">{COPY.postComposerIntro}</p>

        {stores.length > 1 ? (
          <div style={{ marginBottom: 12 }}>
            <label className="field__label" htmlFor="post-store">Store</label>
            <select
              id="post-store"
              value={storeId}
              onChange={(event) => setPickedStoreId(event.target.value)}
              style={{ width: '100%', border: '1px solid #2a2934', borderRadius: 12, padding: '10px 12px', background: '#15151d', color: '#f5f1ff' }}
            >
              {stores.map((store) => (
                <option key={store.id} value={store.id}>{store.name}</option>
              ))}
            </select>
          </div>
        ) : null}

        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={COPY.postBodyPlaceholder}
          aria-label={COPY.postBodyLabel}
          rows={4}
          maxLength={2000}
          style={{
            width: '100%', border: '1px solid #2a2934', borderRadius: 14, padding: '12px',
            background: '#15151d', color: '#f5f1ff', fontSize: 13, resize: 'vertical', outline: 'none',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
            hidden
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
          <button type="button" className="outline-action" onClick={() => fileRef.current?.click()}>
            <Icon name="camera" size={16} /> {COPY.postMediaLabel}
            {file ? ` — ${file.name}` : ''}
          </button>
        </div>

        <button
          type="button"
          className="apply-filters"
          onClick={submit}
          disabled={busy || storeId === '' || body.trim() === ''}
          style={{ marginTop: 16 }}
        >
          {busy ? COPY.postSubmitting : COPY.postSubmit}
        </button>
      </section>
    </div>
  )
}

/* ---------- Vendor posts manager (simple list for store page) ---------- */

export function VendorPostsSection({ storeId }: { storeId: string }) {
  const [posts, setPosts] = useState<Post[] | null>(null)
  const { toast } = useToast()

  const load = () => {
    listVendorPosts(storeId, 1, 20)
      .then((data) => setPosts(data.items))
      .catch(() => setPosts([]))
  }

  useEffect(load, [storeId])

  const remove = async (postId: string) => {
    try {
      await deleteVendorPost(storeId, postId)
      setPosts((list) => (list ?? []).filter((post) => post.id !== postId))
      toast('Post deleted.', 'success')
    } catch {
      toast(COPY.loadError, 'error')
    }
  }

  if (posts === null || posts.length === 0) return null
  return (
    <section style={{ marginTop: 18 }}>
      <div className="section-heading" style={{ marginBottom: 10 }}>
        <h2 style={{ fontSize: 17 }}>Your posts</h2>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {posts.map((post) => (
          <div key={post.id} className="update-row">
            <div className="update-copy">
              <strong>{post.body.slice(0, 80)}{post.body.length > 80 ? '…' : ''}</strong>
              <span>{new Date(post.created_at).toLocaleDateString()} · {post.status}</span>
            </div>
            <button type="button" className="text-link" onClick={() => void remove(post.id)}>Delete</button>
          </div>
        ))}
      </div>
    </section>
  )
}
