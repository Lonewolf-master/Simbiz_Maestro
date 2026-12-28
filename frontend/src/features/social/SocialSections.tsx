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

import { useCallback, useEffect, useState } from 'react'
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
import { CommentThread } from './CommentThread.tsx'
import {
  createProductComment,
  createProductReview,
  createStoreReview,
  deleteProductReview,
  deleteStoreReview,
  listProductComments,
  listProductReviews,
  listStoreReviews,
  updateProductReview,
  updateStoreReview,
  reportSocialContent,
  type SocialReportTargetType,
} from '../api.ts'
import type { SocialReview, SocialReviewsPage } from '../types.ts'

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
      <button type="button" onClick={show}>{COPY.report}</button>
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

export function CommentsSection({
  productId,
  commentCount = null,
  initialOpen = false,
  onChanged,
}: {
  productId: string
  commentCount?: number | null
  initialOpen?: boolean
  /** Called after comments or replies change, e.g. to refresh counts. */
  onChanged?: () => void
}) {
  const [open, setOpen] = useState(initialOpen)
  const [delta, setDelta] = useState(0)
  const shown = commentCount === null ? null : Math.max(0, commentCount + delta)

  return (
    <section aria-label={COPY.commentsTitle} className="comments-entry">
      <button type="button" className="engage-btn" onClick={() => setOpen(true)}>
        <Icon name="chat" size={17} />
        <span>{COPY.commentsTitle}</span>{shown !== null ? <span className="engage-btn__count nums">{shown}</span> : null}
      </button>
      <Drawer open={open} onClose={() => setOpen(false)} title={COPY.commentsTitle} side="responsive" className="thread-drawer">
        <CommentThread
          queryKey={['comments', 'product', productId]}
          fetchPage={(page) => listProductComments(productId, { page, limit: 15 })}
          createComment={(body) => createProductComment(productId, body)}
          enabled={open}
          emptyText="No comments yet. Ask a question or share what you think."
          onCountChange={(change) => {
            if (onChanged !== undefined) onChanged()
            else setDelta((value) => value + change)
          }}
        />
      </Drawer>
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
  open: controlledOpen,
  onOpenChange,
  onChanged,
  canWrite = true,
}: {
  target: 'product' | 'store'
  targetId: string
  /**
   * Controlled panel state. When given, the caller owns the trigger (e.g. the
   * storefront's Reviews tab) and no trigger button is rendered here.
   */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Called after a review is added, edited or deleted (refresh counts). */
  onChanged?: () => void
  /**
   * False for the owner of the store or product: they read their reviews but
   * can never write one (BR-0017), so no composer is shown at all.
   */
  canWrite?: boolean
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
  const [ownOpen, setOwnOpen] = useState(false)
  const controlled = controlledOpen !== undefined
  const open = controlled ? controlledOpen : ownOpen
  const setOpen = (next: boolean) => {
    if (!controlled) setOwnOpen(next)
    onOpenChange?.(next)
  }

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
    if (!open) return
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
  }, [target, targetId, minRating, open])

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
      onChanged?.()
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
      onChanged?.()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.reviewFailed, 'error')
    } finally {
      setBusy(false)
    }
  }

  const isOwn = (review: SocialReview) => user !== null && review.author.user_id === user.id
  const aggregate = data?.aggregate ?? null

  const toolbar = (
    <div className="review-toolbar">
      {aggregate !== null && aggregate.rating_visible && aggregate.review_count > 0 ? (
        <div className="review-toolbar__summary">
          <RatingStars value={aggregate.review_average ?? 0} size={16} label={COPY.ratingCount(aggregate.review_average ?? 0, aggregate.review_count)} />
          <span>{COPY.ratingCount(aggregate.review_average ?? 0, aggregate.review_count)}</span>
        </div>
      ) : (
        <span className="review-toolbar__summary review-toolbar__summary--muted">
          {aggregate !== null && aggregate.review_count > 0
            ? `${aggregate.review_count} ${aggregate.review_count === 1 ? 'review' : 'reviews'}`
            : 'No ratings yet'}
        </span>
      )}
      <select
        className="review-toolbar__filter"
        value={String(minRating)}
        onChange={(e) => setMinRating(Number(e.target.value))}
        aria-label={COPY.filterLabel}
      >
        {RATING_FILTERS.map((r) => (
          <option key={r} value={r}>{r === 0 ? COPY.allRatings : `${r}★ & up`}</option>
        ))}
      </select>
    </div>
  )

  const composer = !canWrite ? null : status === 'anonymous' ? (
    <Link to={signInPath(window.location.pathname)} className="thread__sign-in">{COPY.reviewSignIn}</Link>
  ) : draft === null ? (
    <Button variant="secondary" size="md" block onClick={() => setDraft({ id: null, rating: 0, title: '', body: '' })}>
      <Icon name="star" size={16} /> {COPY.writeReview}
    </Button>
  ) : (
    <div className="review-composer">
      <div className="review-composer__head">
        <span>{draft.id === null ? COPY.writeReview : COPY.editReview}</span>
        <RatingStars
          value={draft.rating}
          size={22}
          onChange={(value) => setDraft({ ...draft, rating: value })}
          label="Your rating"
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
      <div className="review-composer__actions">
        <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={busy}>{COPY.commentCancel}</Button>
        <Button size="sm" onClick={submit} loading={busy} disabled={draft.rating === 0}>
          {draft.id === null ? COPY.reviewSubmit : COPY.reviewUpdate}
        </Button>
      </div>
    </div>
  )

  const list = (
    <>
      {data === null && error === null ? <LoadingBlock label={COPY.loading} /> : null}
      {error !== null ? (
        <p className="thread__message" role="alert">{error instanceof ApiError ? error.message : COPY.reviewFailed}</p>
      ) : null}
      {data !== null && items.length === 0 ? (
        <div className="thread__empty">
          <Icon name="star" size={22} />
          <p>{minRating > 0 ? 'No reviews match this filter.' : canWrite ? 'No reviews yet. Be the first to share your experience.' : 'No reviews yet. Reviews from your customers will appear here.'}</p>
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="review-list">
          {items.map((review) => (
            <li key={review.id} className="review-item">
              <div className="review-item__head">
                <Avatar name={review.author.display_name || COPY.anonymous} size={32} />
                <div className="review-item__who">
                  <strong>{review.author.display_name || COPY.anonymous}</strong>
                  <span>
                    <RatingStars value={review.rating} size={12} label={COPY.starsLabel(review.rating)} />
                    <time dateTime={review.created_at}>{formatDate(review.created_at)}{review.edited_at ? ` · ${COPY.edited}` : ''}</time>
                  </span>
                </div>
              </div>
              {review.title ? <p className="review-item__title">{review.title}</p> : null}
              {review.body ? <p className="review-item__body">{review.body}</p> : null}
              {review.status !== 'visible' ? <span className="review-sheet__status">{review.status}</span> : null}
              <div className="tc__actions review-item__actions">
                {isOwn(review) && review.status !== 'removed' ? (
                  <>
                    <button type="button" onClick={() => setDraft({ id: review.id, rating: review.rating, title: review.title ?? '', body: review.body ?? '' })}>
                      {COPY.editReview}
                    </button>
                    <button type="button" onClick={() => void remove(review)} disabled={busy}>{COPY.reviewDelete}</button>
                  </>
                ) : !isOwn(review) ? (
                  <ReportContentButton
                    targetType={target === 'product' ? 'product_review' : 'store_review'}
                    targetId={review.id}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {hasNext ? (
        <div className="load-more">
          <Button variant="secondary" size="sm" onClick={() => void fetchPage(page + 1, minRating, true)}>
            {COPY.loadMore}
          </Button>
        </div>
      ) : null}
    </>
  )

  // In the panel the reviews scroll on top and the composer is pinned below.
  return (
    <section aria-label={COPY.reviewsTitle} className="reviews-entry">
      {controlled ? null : (
        <button type="button" className="engage-btn" onClick={() => setOpen(true)}>
          <Icon name="star" size={17} /> <span>Reviews</span>
        </button>
      )}
      <Drawer open={open} onClose={() => { if (!busy) setOpen(false) }} title={COPY.reviewsTitle} side="responsive" className="thread-drawer">
        <div className="thread">
          <div className="thread__scroll review-sheet">
            {toolbar}
            {list}
          </div>
          {composer !== null ? <div className="thread__composer">{composer}</div> : null}
        </div>
      </Drawer>
    </section>
  )
}
