/**
 * Social engagement UI (Wave H / T13): like button, follow button,
 * product comments, and product/store reviews.
 *
 * Contracts: backend `modules/social` — counts come from
 * GET /products|stores/:id/engagement; lists are public; mutations require
 * auth (social.engage / review.create permissions enforced server-side).
 *
 * Honest limitation: the API exposes counts but not the viewer's own
 * like/follow state, so toggle buttons track state locally for the session
 * and rely on idempotent POST/DELETE for correctness.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Avatar } from '../../components/ui.tsx'
import { Button } from '../../components/Button.tsx'
import { Input, Select, Textarea } from '../../components/FormControls.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { Drawer, Modal } from '../../components/Modal.tsx'
import { RatingStars } from '../../components/RatingStars.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useEngagementState, useEngagementToggle } from './engagement.ts'
import {
  createProductComment,
  createProductReview,
  createStoreReview,
  deleteProductComment,
  deleteProductReview,
  deleteStoreReview,
  listProductComments,
  listProductReviews,
  listStoreReviews,
  updateProductComment,
  updateProductReview,
  updateStoreReview,
  reportSocialContent,
  type SocialReportTargetType,
} from '../api.ts'
import type { SocialComment, SocialReview, SocialReviewsPage } from '../types.ts'

const COPY = {
  like: 'Like',
  liked: 'Liked',
  follow: 'Follow',
  following: 'Following',
  followers: (n: number) => `${n} ${n === 1 ? 'follower' : 'followers'}`,
  likes: (n: number) => `${n} ${n === 1 ? 'like' : 'likes'}`,
  commentsTitle: 'Comments',
  commentsEmpty: 'No comments yet. Be the first to share your thoughts.',
  commentPlaceholder: 'Write a comment…',
  commentPost: 'Post comment',
  commentSave: 'Save',
  commentCancel: 'Cancel',
  commentEdit: 'Edit',
  commentDelete: 'Delete',
  commentDeleted: 'Comment deleted.',
  commentFailed: 'Could not post the comment. Please try again.',
  signInToEngage: 'Sign in to engage',
  reviewsTitle: 'Reviews',
  reviewsEmpty: 'No reviews yet. Share your experience.',
  writeReview: 'Write a review',
  editReview: 'Edit review',
  reviewTitleLabel: 'Title (optional)',
  reviewTitlePlaceholder: 'Sum it up',
  reviewBodyLabel: 'Review (optional)',
  reviewBodyPlaceholder: 'What did you think?',
  reviewSubmit: 'Submit review',
  reviewUpdate: 'Update review',
  reviewDelete: 'Delete',
  reviewDeleted: 'Review deleted.',
  reviewFailed: 'Could not submit the review. Please try again.',
  reviewSignIn: 'Sign in to write a review',
  loadMore: 'Load more',
  loading: 'Loading…',
  anonymous: 'Customer',
  edited: 'edited',
  filterLabel: 'Filter by rating',
  allRatings: 'All ratings',
  starsLabel: (n: number) => `${n} out of 5 stars`,
  ratingCount: (avg: number, n: number) => `${avg.toFixed(1)} · ${n} ${n === 1 ? 'review' : 'reviews'}`,
  report: 'Report',
  reportTitle: 'Report content',
  reportReason: 'Reason',
  reportReasonPlaceholder: 'Choose a reason',
  reportDetails: 'Details (optional)',
  reportSubmit: 'Submit report',
  reportDone: 'Thanks — our team will review this report.',
  reportFailed: 'Could not submit the report. Please try again.',
} as const

const REPORT_REASONS = ['spam', 'harassment', 'misleading', 'off_topic', 'personal_information', 'other'] as const

function formatDate(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString()
}

function signInPath(from: string): string {
  return `/auth/sign-in?from=${encodeURIComponent(from)}`
}

/** Shared TikTok-style half-sheet for product conversation and reviews. */
function EngagementSheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Drawer open={open} onClose={onClose} title={title} side="responsive" className="engagement-drawer">
      <section className="engagement-sheet" aria-label={title}>{children}</section>
    </Drawer>
  )
}

function ReportContentButton({ targetType, targetId }: { targetType: SocialReportTargetType; targetId: string }) {
  const navigate = useNavigate()
  const { status } = useAuth()
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [details, setDetails] = useState('')
  const [busy, setBusy] = useState(false)

  const show = () => {
    if (status === 'anonymous') {
      navigate(signInPath(window.location.pathname))
      return
    }
    setOpen(true)
  }

  const submit = async () => {
    if (reason === '' || busy) return
    setBusy(true)
    try {
      await reportSocialContent(targetType, targetId, reason, details.trim() || undefined)
      setOpen(false)
      setReason('')
      setDetails('')
      toast(COPY.reportDone, 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.reportFailed, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={show}>{COPY.report}</Button>
      <Modal
        open={open}
        onClose={() => { if (!busy) setOpen(false) }}
        title={COPY.reportTitle}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>{COPY.commentCancel}</Button>
            <Button onClick={submit} loading={busy} disabled={reason === ''}>{COPY.reportSubmit}</Button>
          </>
        )}
      >
        <div className="stack" style={{ gap: '1rem' }}>
          <Select label={COPY.reportReason} required value={reason} onChange={(event) => setReason(event.target.value)}>
            <option value="">{COPY.reportReasonPlaceholder}</option>
            {REPORT_REASONS.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>
          <Textarea label={COPY.reportDetails} rows={3} value={details} onChange={(event) => setDetails(event.target.value)} />
        </div>
      </Modal>
    </>
  )
}

/* ---------- Like button ---------- */

/** Likes land on the product (owned by a store), never on a person. State
 * comes from the shared engagement cache so it is accurate on load. */
export function LikeButton({
  productId,
  likeCount,
  onChanged,
}: {
  productId: string
  likeCount: number | null
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status } = useAuth()
  const state = useEngagementState({ products: [productId] })
  const toggle = useEngagementToggle()
  const liked = state.likedProduct(productId)

  const onClick = () => {
    if (status !== 'authenticated') {
      navigate(signInPath(window.location.pathname))
      return
    }
    toggle.mutate({ kind: 'like-product', id: productId, on: !liked }, {
      onSuccess: onChanged,
      onError: (err) => toast(err instanceof ApiError ? err.message : COPY.commentFailed, 'error'),
    })
  }

  return (
    <button type="button" className="engage-btn engage-btn--like" onClick={onClick} disabled={toggle.isPending} aria-pressed={liked}>
      <Icon name="heart" size={17} fill={liked ? 'currentColor' : 'none'} />
      <span>{liked ? COPY.liked : COPY.like}</span>
      {likeCount !== null ? <span className="engage-btn__count nums">{likeCount}</span> : null}
    </button>
  )
}

/* ---------- Follow button ---------- */

/** People follow stores (never other people). */
export function FollowButton({
  storeId,
  followerCount,
  onChanged,
}: {
  storeId: string
  followerCount: number | null
  onChanged: () => void
}) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status } = useAuth()
  const state = useEngagementState({ stores: [storeId] })
  const toggle = useEngagementToggle()
  const following = state.following(storeId)

  const onClick = () => {
    if (status !== 'authenticated') {
      navigate(signInPath(window.location.pathname))
      return
    }
    toggle.mutate({ kind: 'follow-store', id: storeId, on: !following }, {
      onSuccess: onChanged,
      onError: (err) => toast(err instanceof ApiError ? err.message : COPY.commentFailed, 'error'),
    })
  }

  return (
    <Button variant={following ? 'secondary' : 'primary'} size="md" onClick={onClick} loading={toggle.isPending} aria-pressed={following}>
      {following ? <><Icon name="check" size={16} /> {COPY.following}</> : <><Icon name="plus" size={16} /> {COPY.follow}</>}
      {followerCount !== null ? <span className="engage-btn__count nums">{followerCount}</span> : null}
    </Button>
  )
}

/* ---------- Comments ---------- */

interface CommentDraft {
  id: string | null
  body: string
}

export function CommentsSection({
  productId,
  commentCount = null,
  initialOpen = false,
}: {
  productId: string
  commentCount?: number | null
  initialOpen?: boolean
}) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status, user } = useAuth()
  const [items, setItems] = useState<SocialComment[] | null>(null)
  const [hasNext, setHasNext] = useState(false)
  const [page, setPage] = useState(1)
  const [error, setError] = useState<unknown>(null)
  const [draft, setDraft] = useState<CommentDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(initialOpen)

  const load = useCallback(
    (targetPage: number, append: boolean) => {
      return listProductComments(productId, { page: targetPage, limit: 10 })
        .then((data) => {
          setItems((prev) => (append && prev ? [...prev, ...data.items] : data.items))
          setHasNext(data.pagination.has_next)
          setPage(targetPage)
          setError(null)
        })
        .catch((err: unknown) => setError(err))
    },
    [productId],
  )

  useEffect(() => {
    if (!open) return
    let cancelled = false
    listProductComments(productId, { page: 1, limit: 10 })
      .then((data) => {
        if (cancelled) return
        setItems(data.items)
        setHasNext(data.pagination.has_next)
        setPage(1)
        setError(null)
      })
      .catch((err: unknown) => { if (!cancelled) setError(err) })
    return () => { cancelled = true }
  }, [productId, open])

  const reload = useCallback(() => { void load(1, false) }, [load])

  const submit = async () => {
    if (!draft || draft.body.trim() === '' || busy) return
    if (status === 'anonymous') {
      navigate(signInPath(window.location.pathname))
      return
    }
    setBusy(true)
    try {
      if (draft.id === null) {
        await createProductComment(productId, draft.body.trim())
        toast('Comment posted.', 'success')
      } else {
        await updateProductComment(draft.id, draft.body.trim())
        toast('Comment updated.', 'success')
      }
      setDraft(null)
      reload()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.commentFailed, 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (comment: SocialComment) => {
    if (busy) return
    setBusy(true)
    try {
      await deleteProductComment(comment.id)
      toast(COPY.commentDeleted, 'info')
      reload()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.commentFailed, 'error')
    } finally {
      setBusy(false)
    }
  }

  const isOwn = (comment: SocialComment) => user !== null && comment.author.user_id === user.id

  return (
    <section aria-label={COPY.commentsTitle} className="comments-entry">
      <button type="button" className="engage-btn" onClick={() => setOpen(true)}>
        <Icon name="chat" size={17} />
        <span>{COPY.commentsTitle}</span>{commentCount !== null ? <span className="engage-btn__count nums">{commentCount}</span> : null}
      </button>
      <EngagementSheet open={open} onClose={() => { if (!busy) setOpen(false) }} title={COPY.commentsTitle}>
        <div className="comments-sheet">
          {items === null && error === null ? <LoadingBlock label={COPY.loading} /> : null}
          {error !== null ? <p className="comments-sheet__message" role="alert">{error instanceof ApiError ? error.message : COPY.commentFailed}</p> : null}
          {items !== null && items.length === 0 ? <p className="comments-sheet__message">No comments yet. Start the conversation.</p> : null}
          {items !== null && items.length > 0 ? (
            <ul className="comments-sheet__list">
              {items.map((comment) => (
                <li key={comment.id} className="comments-sheet__item">
                  <div className="comments-sheet__header">
                    <Avatar name={comment.author.display_name || COPY.anonymous} size={32} />
                    <div className="comments-sheet__meta">
                      <span>{comment.author.display_name || COPY.anonymous}</span>
                      <time>{formatDate(comment.created_at)}</time>
                    </div>
                  </div>
                  <p>{comment.body}</p>
                  {isOwn(comment) && comment.status !== 'removed' ? (
                    <div className="comments-sheet__actions">
                      <button type="button" onClick={() => setDraft({ id: comment.id, body: comment.body })}>{COPY.commentEdit}</button>
                      <button type="button" onClick={() => void remove(comment)} disabled={busy}>{COPY.commentDelete}</button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
          {hasNext ? <button type="button" className="comments-sheet__more" onClick={() => void load(page + 1, true)}>{COPY.loadMore}</button> : null}
          {status === 'anonymous' ? (
            <Link to={signInPath(window.location.pathname)} className="comments-sheet__sign-in">{COPY.signInToEngage}</Link>
          ) : (
            <div className="comments-sheet__composer">
              <Textarea
                label={draft?.id ? COPY.commentEdit : COPY.commentPlaceholder}
                rows={2}
                value={draft?.body ?? ''}
                placeholder={COPY.commentPlaceholder}
                onChange={(e) => setDraft({ id: draft?.id ?? null, body: e.target.value })}
              />
              <div>
                {draft?.id ? <button type="button" onClick={() => setDraft(null)} disabled={busy}>{COPY.commentCancel}</button> : null}
                <button type="button" className="comments-sheet__post" onClick={submit} disabled={(draft?.body ?? '').trim() === '' || busy}>
                  {busy ? COPY.loading : draft?.id ? COPY.commentSave : COPY.commentPost}
                </button>
              </div>
            </div>
          )}
        </div>
      </EngagementSheet>
    </section>
  )
}

/* ---------- Reviews ---------- */

interface ReviewDraft {
  id: string | null
  rating: number
  title: string
  body: string
}

const RATING_FILTERS = [0, 1, 2, 3, 4, 5] as const

export function ReviewsSection({
  target,
  targetId,
  inline = false,
}: {
  target: 'product' | 'store'
  targetId: string
  /** Render the list in place (store Reviews tab) instead of behind a sheet. */
  inline?: boolean
}) {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status, user } = useAuth()
  const [data, setData] = useState<SocialReviewsPage | null>(null)
  const [items, setItems] = useState<SocialReview[]>([])
  const [hasNext, setHasNext] = useState(false)
  const [page, setPage] = useState(1)
  const [minRating, setMinRating] = useState(0)
  const [error, setError] = useState<unknown>(null)
  const [draft, setDraft] = useState<ReviewDraft | null>(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  const fetchPage = useCallback(
    (targetPage: number, rating: number, append: boolean) => {
      const params = { page: targetPage, limit: 10, ...(rating > 0 ? { min_rating: rating } : {}) }
      const request = target === 'product'
        ? listProductReviews(targetId, params)
        : listStoreReviews(targetId, params)
      return request
        .then((result) => {
          setData((prev) => (append && prev ? { ...result, aggregate: prev.aggregate } : result))
          setItems((prev) => (append ? [...prev, ...result.items] : result.items))
          setHasNext(result.pagination.has_next)
          setPage(targetPage)
          setError(null)
        })
        .catch((err: unknown) => setError(err))
    },
    [target, targetId],
  )

  useEffect(() => {
    if (!open && !inline) return
    let cancelled = false
    const params = { page: 1, limit: 10, ...(minRating > 0 ? { min_rating: minRating } : {}) }
    const request = target === 'product'
      ? listProductReviews(targetId, params)
      : listStoreReviews(targetId, params)
    request
      .then((result) => {
        if (cancelled) return
        setData(result)
        setItems(result.items)
        setHasNext(result.pagination.has_next)
        setPage(1)
        setError(null)
      })
      .catch((err: unknown) => { if (!cancelled) setError(err) })
    return () => { cancelled = true }
  }, [target, targetId, minRating, open, inline])

  const reload = useCallback(() => { void fetchPage(1, minRating, false) }, [fetchPage, minRating])

  const submit = async () => {
    if (!draft || draft.rating === 0 || busy) return
    if (status === 'anonymous') {
      navigate(signInPath(window.location.pathname))
      return
    }
    setBusy(true)
    const input = {
      rating: draft.rating,
      title: draft.title.trim() === '' ? null : draft.title.trim(),
      body: draft.body.trim() === '' ? null : draft.body.trim(),
    }
    try {
      if (draft.id === null) {
        if (target === 'product') await createProductReview(targetId, input)
        else await createStoreReview(targetId, input)
        toast('Review submitted.', 'success')
      } else {
        if (target === 'product') await updateProductReview(targetId, draft.id, input)
        else await updateStoreReview(targetId, draft.id, input)
        toast('Review updated.', 'success')
      }
      setDraft(null)
      reload()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.reviewFailed, 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (review: SocialReview) => {
    if (busy) return
    setBusy(true)
    try {
      if (target === 'product') await deleteProductReview(targetId, review.id)
      else await deleteStoreReview(targetId, review.id)
      toast(COPY.reviewDeleted, 'info')
      reload()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.reviewFailed, 'error')
    } finally {
      setBusy(false)
    }
  }

  const isOwn = (review: SocialReview) => user !== null && review.author.user_id === user.id
  const aggregate = data?.aggregate ?? null

  const body = (
    <div className="review-sheet">
      <div className="row row--wrap" style={{ gap: '0.5rem', justifyContent: 'flex-end' }}>
        <Select
          value={String(minRating)}
          onChange={(e) => setMinRating(Number(e.target.value))}
          aria-label={COPY.filterLabel}
          style={{ width: 'auto' }}
        >
          {RATING_FILTERS.map((r) => (
            <option key={r} value={r}>
              {r === 0 ? COPY.allRatings : `${r}★ ${COPY.starsLabel(r)}`}
            </option>
          ))}
        </Select>
      </div>

      {aggregate !== null && aggregate.rating_visible && aggregate.review_count > 0 ? (
        <div className="review-sheet__summary">
          <RatingStars value={aggregate.review_average ?? 0} size={20} label={COPY.ratingCount(aggregate.review_average ?? 0, aggregate.review_count)} />
          <span>{COPY.ratingCount(aggregate.review_average ?? 0, aggregate.review_count)}</span>
        </div>
      ) : null}

      {status === 'anonymous' ? (
        <p className="small muted">
          <Link to={signInPath(window.location.pathname)}>{COPY.reviewSignIn}</Link>
        </p>
      ) : draft === null ? (
        <div>
          <Button variant="secondary" size="sm" onClick={() => setDraft({ id: null, rating: 0, title: '', body: '' })}>
            {COPY.writeReview}
          </Button>
        </div>
      ) : (
        <div className="review-sheet__composer stack" style={{ gap: '0.75rem' }}>
            <div>
              <span className="small" style={{ fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
                {draft.id === null ? COPY.writeReview : COPY.editReview}
              </span>
              <RatingStars
                value={draft.rating}
                size={22}
                onChange={(value) => setDraft({ ...draft, rating: value })}
                label={COPY.filterLabel}
              />
            </div>
            <Input
              label={COPY.reviewTitleLabel}
              placeholder={COPY.reviewTitlePlaceholder}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            <Textarea
              label={COPY.reviewBodyLabel}
              placeholder={COPY.reviewBodyPlaceholder}
              rows={3}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
            <div className="row" style={{ gap: '0.5rem', justifyContent: 'flex-end' }}>
              <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={busy}>{COPY.commentCancel}</Button>
              <Button size="sm" onClick={submit} loading={busy} disabled={draft.rating === 0}>
                {draft.id === null ? COPY.reviewSubmit : COPY.reviewUpdate}
              </Button>
            </div>
        </div>
      )}

      {data === null && error === null ? <LoadingBlock label={COPY.loading} /> : null}
      {error !== null ? (
        <p className="small" role="alert">{error instanceof ApiError ? error.message : COPY.reviewFailed}</p>
      ) : null}
      {data !== null && items.length === 0 ? <p className="comments-sheet__message">No reviews yet. Be the first to share your experience.</p> : null}

      {items.length > 0 ? (
        <ul className="stack" style={{ gap: '0.75rem', listStyle: 'none', padding: 0, margin: 0 }}>
          {items.map((review) => (
            <li key={review.id} className="review-sheet__item">
                <div className="stack" style={{ gap: '0.375rem' }}>
                  <div className="row row--wrap row--between" style={{ gap: '0.5rem' }}>
                    <div className="row" style={{ gap: '0.5rem', alignItems: 'center' }}>
                      <Avatar name={review.author.display_name || COPY.anonymous} size={28} />
                      <div>
                        <div className="small" style={{ fontWeight: 600 }}>
                          {review.author.display_name || COPY.anonymous}
                        </div>
                        <RatingStars value={review.rating} size={12} label={COPY.starsLabel(review.rating)} />
                      </div>
                    </div>
                    <span className="small faint">
                      {formatDate(review.created_at)}
                      {review.edited_at ? ` · ${COPY.edited}` : ''}
                    </span>
                  </div>
                  {review.title ? <p style={{ margin: 0, fontWeight: 600 }}>{review.title}</p> : null}
                  {review.body ? <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{review.body}</p> : null}
                  {review.status !== 'visible' ? <span className="review-sheet__status">{review.status}</span> : null}
                  {isOwn(review) && review.status !== 'removed' ? (
                    <div className="row" style={{ gap: '0.5rem' }}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDraft({ id: review.id, rating: review.rating, title: review.title ?? '', body: review.body ?? '' })}
                      >
                        {COPY.editReview}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void remove(review)} disabled={busy}>
                        {COPY.reviewDelete}
                      </Button>
                    </div>
                  ) : !isOwn(review) ? (
                    <div className="row" style={{ gap: '0.5rem' }}>
                      <ReportContentButton
                        targetType={target === 'product' ? 'product_review' : 'store_review'}
                        targetId={review.id}
                      />
                    </div>
                  ) : null}
                </div>
            </li>
          ))}
        </ul>
      ) : null}

      {hasNext ? (
        <Button variant="secondary" size="sm" onClick={() => void fetchPage(page + 1, minRating, true)}>
          {COPY.loadMore}
        </Button>
      ) : null}
    </div>
  )

  if (inline) {
    return <section aria-label={COPY.reviewsTitle} className="reviews-inline">{body}</section>
  }
  return (
    <section aria-label={COPY.reviewsTitle} className="reviews-entry">
      <button type="button" className="engage-btn" onClick={() => setOpen(true)}>
        <Icon name="star" size={17} /> <span>Reviews</span>
      </button>
      <EngagementSheet open={open} onClose={() => { if (!busy) setOpen(false) }} title={COPY.reviewsTitle}>
        {body}
      </EngagementSheet>
    </section>
  )
}
