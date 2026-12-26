import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import type { AnalyticsEventInput, EventEmitter } from '../../platform/events.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type {
  CommentStatus,
  EngagementTargetType,
  SocialRepository,
} from './social.repository.ts'
import {
  COMMENT_BODY_MAX_LENGTH,
  FOLDER_MAX_LENGTH,
  REVIEW_BODY_MAX_LENGTH,
  REVIEW_TITLE_MAX_LENGTH,
  boundedString,
  isValidUuid,
  optionalBoundedString,
  parseRating,
} from './social.validators.ts'
import {
  commentView,
  engagementView,
  followedStoreView,
  pageInfo,
  reviewAggregateView,
  reviewView,
  savedItemView,
} from './social.view.ts'

/**
 * Social engagement endpoints (T8). Reads of comments/reviews/engagement are
 * public; every mutation requires auth + a permission key:
 * - social.engage: follows, likes, saves, comments
 * - review.create: product/store reviews
 * - moderation.review: moderator comment status/delete overrides
 *
 * Hard rules: engagement targets must be publicly visible products (the
 * 'post' target type is reserved — no post entity exists yet, so it is
 * rejected); vendors cannot review their own store/products (BR-0017);
 * no verified-purchase claims are emitted anywhere.
 */

const MAX_PAGE = 10_000
const COMMENT_STATUSES: readonly CommentStatus[] = ['visible', 'hidden', 'removed']
const REPORT_REASON_MAX_LENGTH = 500
const REPORT_DETAILS_MAX_LENGTH = 2000
const REPORT_TARGET_TYPES = ['comment', 'product_review', 'store_review'] as const
type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number]

export interface SocialControllerDeps {
  repository: SocialRepository
  authz: AuthzService
  /** Optional analytics emitter (T9); absent in tests that don't wire it. */
  events?: EventEmitter
}

type Body = Record<string, unknown>

function bodyOf(request: Request): Body {
  const body = request.body
  return typeof body === 'object' && body !== null ? (body as Body) : {}
}

function parsePageParams(request: Request): { page: number; limit: number } | null {
  const page = Number(request.query.page ?? 1)
  const limit = Number(request.query.limit ?? 20)
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return null
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return null
  return { page, limit }
}

function parseMinRating(request: Request): number | null | undefined {
  const raw = request.query.min_rating
  if (raw === undefined || raw === null || raw === '') return null
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 5 ? parsed : undefined
}

function parseTargetType(value: unknown): EngagementTargetType | null {
  if (value === 'product' || value === 'post') return value
  return null
}

function isCommentStatus(value: unknown): value is CommentStatus {
  return typeof value === 'string' && (COMMENT_STATUSES as readonly string[]).includes(value)
}

export function createSocialController(deps: SocialControllerDeps) {
  const { repository, authz, events } = deps

  /** Fire-and-forget analytics event for an authenticated actor (T9). */
  function track(userId: string, input: AnalyticsEventInput): void {
    events?.emit({ ...input, actor_user_id: userId, source_surface: 'web' })
  }

  async function notifyVendorOwner(
    storeId: string,
    actorUserId: string,
    input: {
      type: string
      title: { en: string; fr: string }
      body?: { en: string; fr: string }
      link?: string | null
      dedupeSeed: string
    },
  ): Promise<void> {
    const ownerId = await repository.vendorOwnerUserIdForStore(storeId)
    // Never notify the actor about their own action.
    if (ownerId === null || ownerId === actorUserId) return
    await repository.insertNotification({
      userId: ownerId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link ?? null,
      dedupeSeed: input.dedupeSeed,
    })
  }

  /**
   * Resolves the thread a reply joins: the visible top-level comment for
   * `id` (a reply resolves to its own parent), plus the public target it
   * sits on. Null when any part is missing or not public — callers answer
   * 404 so nothing leaks about hidden content.
   */
  async function resolveThread(id: string) {
    const comment = await repository.findComment(id)
    if (comment === null || comment.status !== 'visible') return null
    const root = comment.parent_id === null ? comment : await repository.findComment(comment.parent_id)
    if (root === null || root.status !== 'visible') return null
    if (root.target_type === 'product') {
      const product = await repository.findPublicProduct(root.target_id)
      if (product === null) return null
      return { comment, root, storeId: product.store_id, link: `/product/${product.slug}` }
    }
    if (root.target_type === 'post') {
      const post = await repository.findPublicPost(root.target_id)
      if (post === null) return null
      return { comment, root, storeId: post.store_id, link: '/updates' }
    }
    return null
  }

  /**
   * BR-0019 reciprocity flag (TP-0805): when the reviewer is themselves a
   * vendor owner and the reviewed store's vendor owner has previously
   * reviewed the reviewer's catalogue, emit SOCIAL_ABUSE_SIGNAL for the
   * Wave K moderation queue. Flag-only — never blocks or hides the review.
   */
  async function flagReviewReciprocity(
    reviewerUserId: string,
    ownerUserId: string,
    subject: 'product' | 'store',
    reviewId: string,
  ): Promise<void> {
    try {
      if (ownerUserId === reviewerUserId) return
      const reviewerVendorId = await repository.vendorIdByUserId(reviewerUserId)
      if (reviewerVendorId === null) return
      const reciprocal = await repository.hasVendorReviewReciprocity({
        ownerUserId,
        reviewerVendorId,
      })
      if (!reciprocal) return
      events?.emit({
        event_name: 'SOCIAL_ABUSE_SIGNAL',
        actor_user_id: reviewerUserId,
        target_type: subject === 'product' ? 'product_review' : 'store_review',
        target_id: reviewId,
        source_surface: 'web',
        properties: { signal: 'review_reciprocity' },
      })
    } catch {
      // Abuse flagging must never fail the review request.
    }
  }

  /** Shared review-field parser for create (PUT-style full body). */
  function parseReviewFields(
    body: Body,
    requireRating: boolean,
  ): { ok: true; rating: number; title: string | null; body: string | null } | { ok: false; message: string } {
    let rating: number
    if ('rating' in body) {
      const parsed = parseRating(body.rating)
      if (parsed === null) return { ok: false, message: 'rating must be an integer between 1 and 5.' }
      rating = parsed
    } else if (requireRating) {
      return { ok: false, message: 'rating is required.' }
    } else {
      return { ok: false, message: 'rating is required.' }
    }

    let title: string | null = null
    if ('title' in body && body.title !== null && body.title !== undefined && body.title !== '') {
      const parsed = optionalBoundedString(body.title, REVIEW_TITLE_MAX_LENGTH)
      if (parsed === null || parsed === undefined) {
        return { ok: false, message: `title must be a string up to ${REVIEW_TITLE_MAX_LENGTH} characters.` }
      }
      title = parsed
    }

    let reviewBody: string | null = null
    if ('body' in body && body.body !== null && body.body !== undefined && body.body !== '') {
      const parsed = optionalBoundedString(body.body, REVIEW_BODY_MAX_LENGTH)
      if (parsed === null || parsed === undefined) {
        return { ok: false, message: `body must be a string up to ${REVIEW_BODY_MAX_LENGTH} characters.` }
      }
      reviewBody = parsed
    } else if ('content' in body && body.content !== null && body.content !== undefined && body.content !== '') {
      // Accept the SRS-doc alias `content` for the review text.
      const parsed = optionalBoundedString(body.content, REVIEW_BODY_MAX_LENGTH)
      if (parsed === null || parsed === undefined) {
        return { ok: false, message: `body must be a string up to ${REVIEW_BODY_MAX_LENGTH} characters.` }
      }
      reviewBody = parsed
    }

    return { ok: true, rating, title, body: reviewBody }
  }

  return {
    // ---- Follows -----------------------------------------------------------

    async followStore(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeId = String(request.params.id ?? '')
      if (!isValidUuid(storeId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const store = await repository.findPublicStore(storeId)
      if (store === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      // Owners cannot follow their own store (2026-12-26 owner-actions rule, FR-0179).
      if (store.vendor_user_id === auth.userId) {
        sendApiError(response, 403, 'FOLLOW_NOT_ALLOWED', 'You cannot follow your own store.', request.requestId)
        return
      }
      const result = await repository.followStore(auth.userId, store.id)
      if (result === 'created') {
        track(auth.userId, {
          event_name: 'USER_FOLLOWED_STORE',
          target_type: 'store',
          target_id: store.id,
        })
        await notifyVendorOwner(store.id, auth.userId, {
          type: 'store.followed',
          title: { en: 'New follower', fr: 'Nouvel abonné' },
          body: { en: `Someone started following ${store.name}.`, fr: `Quelqu'un suit désormais ${store.name}.` },
          link: `/store/${store.slug}`,
          dedupeSeed: `store_follow:${store.id}`,
        })
      }
      response.status(result === 'created' ? 201 : 200).json({
        following: true,
        store_id: store.id,
        follower_count: await repository.followerCount(store.id),
      })
    },

    async unfollowStore(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeId = String(request.params.id ?? '')
      if (!isValidUuid(storeId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const removed = await repository.unfollowStore(auth.userId, storeId)
      if (!removed) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json({ following: false, store_id: storeId })
    },

    async listFollowing(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const { items, total } = await repository.listFollowing(auth.userId, paging.page, paging.limit)
      response.status(200).json({
        items: items.map(followedStoreView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    // ---- Likes -------------------------------------------------------------

    async like(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = bodyOf(request)
      const targetType = parseTargetType(body.target_type)
      if (targetType === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_type must be "product" or "post".', request.requestId)
        return
      }
      if (!isValidUuid(body.target_id)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_id must be a UUID.', request.requestId)
        return
      }
      const product = targetType === 'product' ? await repository.findPublicProduct(String(body.target_id)) : null
      const target = targetType === 'product' ? product : await repository.findPublicPost(String(body.target_id))
      if (target === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const result = await repository.like(auth.userId, targetType, target.id)
      if (result === 'created') {
        track(auth.userId, {
          event_name: targetType === 'product' ? 'USER_LIKED_PRODUCT' : 'USER_LIKED_POST',
          target_type: targetType,
          target_id: target.id,
        })
        // Likes land on the store's content and notify its vendor owner at
        // most once per item per day (users themselves are never liked).
        if (product !== null) {
          await notifyVendorOwner(product.store_id, auth.userId, {
            type: 'product.liked',
            title: { en: 'Your product got a new like', fr: 'Votre produit a reçu un nouveau j’aime' },
            body: { en: `People are liking ${product.name}.`, fr: `${product.name} plaît aux visiteurs.` },
            link: `/product/${product.slug}`,
            dedupeSeed: `product_like:${product.id}`,
          })
        } else {
          await notifyVendorOwner(target.store_id, auth.userId, {
            type: 'post.liked',
            title: { en: 'Your post got a new like', fr: 'Votre publication a reçu un nouveau j’aime' },
            link: '/vendor/posts',
            dedupeSeed: `post_like:${target.id}`,
          })
        }
      }
      response.status(result === 'created' ? 201 : 200).json({
        liked: true,
        target_type: targetType,
        target_id: target.id,
        like_count: await repository.likeCount(targetType, target.id),
      })
    },

    async unlike(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = bodyOf(request)
      const targetType = parseTargetType(body.target_type)
      if (targetType === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_type must be "product" or "post".', request.requestId)
        return
      }
      if (!isValidUuid(body.target_id)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const removed = await repository.unlike(auth.userId, targetType, String(body.target_id))
      if (!removed) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json({ liked: false, target_type: targetType, target_id: body.target_id })
    },

    // ---- Saves -------------------------------------------------------------

    async save(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = bodyOf(request)
      const targetType = parseTargetType(body.target_type)
      if (targetType === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_type must be "product" or "post".', request.requestId)
        return
      }
      if (!isValidUuid(body.target_id)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_id must be a UUID.', request.requestId)
        return
      }
      const target = targetType === 'product'
        ? await repository.findPublicProduct(String(body.target_id))
        : await repository.findPublicPost(String(body.target_id))
      if (target === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      let folder: string | null = null
      if ('folder' in body && body.folder !== null && body.folder !== undefined && body.folder !== '') {
        const parsed = optionalBoundedString(body.folder, FOLDER_MAX_LENGTH)
        if (parsed === null || parsed === undefined) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `folder must be a string up to ${FOLDER_MAX_LENGTH} characters.`, request.requestId)
          return
        }
        folder = parsed
      }
      const result = await repository.save(auth.userId, targetType, target.id, folder)
      if (result === 'created') {
        track(auth.userId, {
          event_name: targetType === 'product' ? 'USER_SAVED_PRODUCT' : 'USER_SAVED_POST',
          target_type: targetType,
          target_id: target.id,
        })
      }
      response.status(result === 'created' ? 201 : 200).json({
        saved: true,
        target_type: targetType,
        target_id: target.id,
        folder,
      })
    },

    async unsave(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = bodyOf(request)
      const targetType = parseTargetType(body.target_type)
      if (targetType === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_type must be "product" or "post".', request.requestId)
        return
      }
      if (!isValidUuid(body.target_id)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const removed = await repository.unsave(auth.userId, targetType, String(body.target_id))
      if (!removed) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json({ saved: false, target_type: targetType, target_id: body.target_id })
    },

    async listSaved(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const { items, total } = await repository.listSaved(auth.userId, paging.page, paging.limit)
      response.status(200).json({
        items: items.map(savedItemView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    // ---- Comments ----------------------------------------------------------

    async listComments(request: Request, response: Response) {
      const productId = String(request.params.id ?? '')
      if (!isValidUuid(productId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const product = await repository.findPublicProduct(productId)
      if (product === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const { items, total } = await repository.listComments('product', product.id, paging.page, paging.limit)
      response.status(200).json({
        items: items.map(commentView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    async createComment(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const productId = String(request.params.id ?? '')
      if (!isValidUuid(productId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const product = await repository.findPublicProduct(productId)
      if (product === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const body = bodyOf(request)
      const text = boundedString(body.body, COMMENT_BODY_MAX_LENGTH)
      if (text === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `body must be a non-empty string up to ${COMMENT_BODY_MAX_LENGTH} characters.`, request.requestId)
        return
      }
      const commentId = await repository.createComment(auth.userId, 'product', product.id, text)
      track(auth.userId, {
        event_name: 'USER_COMMENTED',
        target_type: 'product',
        target_id: product.id,
      })
      const created = await repository.findComment(commentId)
      await notifyVendorOwner(product.store_id, auth.userId, {
        type: 'product.comment_created',
        title: { en: 'New comment', fr: 'Nouveau commentaire' },
        body: { en: `Someone commented on ${product.name}.`, fr: `Quelqu'un a commenté ${product.name}.` },
        link: `/product/${product.slug}`,
        dedupeSeed: `product_comment:${product.id}`,
      })
      response.status(201).json(created === null ? { id: commentId } : commentView(created))
    },

    async listReplies(request: Request, response: Response) {
      const commentId = String(request.params.id ?? '')
      if (!isValidUuid(commentId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const thread = await resolveThread(commentId)
      if (thread === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const { items, total } = await repository.listReplies(thread.root.id, paging.page, paging.limit)
      response.status(200).json({
        items: items.map(commentView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    async createReply(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const commentId = String(request.params.id ?? '')
      if (!isValidUuid(commentId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const thread = await resolveThread(commentId)
      if (thread === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const text = boundedString(bodyOf(request).body, COMMENT_BODY_MAX_LENGTH)
      if (text === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `body must be a non-empty string up to ${COMMENT_BODY_MAX_LENGTH} characters.`, request.requestId)
        return
      }
      const { root, comment } = thread
      const replyId = await repository.createComment(auth.userId, root.target_type, root.target_id, text, root.id)
      track(auth.userId, {
        event_name: 'USER_COMMENTED',
        target_type: root.target_type,
        target_id: root.target_id,
      })
      // Tell the people being answered: the thread starter and, when replying
      // to a reply, that reply's author. Never the replier themselves.
      const recipients = new Set([root.user_id, comment.user_id])
      recipients.delete(auth.userId)
      const excerpt = text.length > 140 ? `${text.slice(0, 139)}…` : text
      for (const userId of recipients) {
        await repository.insertNotification({
          userId,
          type: 'comment.reply_created',
          title: { en: 'New reply to your comment', fr: 'Nouvelle réponse à votre commentaire' },
          body: { en: excerpt, fr: excerpt },
          link: thread.link,
          dedupeSeed: `comment_reply:${root.id}:${auth.userId}`,
        })
      }
      await notifyVendorOwner(thread.storeId, auth.userId, {
        type: root.target_type === 'product' ? 'product.comment_created' : 'post_comment',
        title: { en: 'New comment', fr: 'Nouveau commentaire' },
        body: { en: excerpt, fr: excerpt },
        link: thread.link,
        dedupeSeed: `${root.target_type}_comment:${root.target_id}`,
      })
      const created = await repository.findComment(replyId)
      response.status(201).json(created === null ? { id: replyId } : commentView(created))
    },

    async updateComment(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const commentId = String(request.params.id ?? '')
      if (!isValidUuid(commentId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const comment = await repository.findComment(commentId)
      if (comment === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const isAuthor = comment.user_id === auth.userId
      const isModerator = await authz.hasPermission(auth.userId, PERMISSIONS.moderationReview)
      if (!isAuthor && !isModerator) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }

      const body = bodyOf(request)
      const touched: string[] = []
      if ('body' in body) {
        if (!isAuthor) {
          sendApiError(response, 403, 'FORBIDDEN', 'Only the author can edit the comment text.', request.requestId)
          return
        }
        const text = boundedString(body.body, COMMENT_BODY_MAX_LENGTH)
        if (text === null) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `body must be a non-empty string up to ${COMMENT_BODY_MAX_LENGTH} characters.`, request.requestId)
          return
        }
        await repository.updateCommentBody(comment.id, text)
        touched.push('body')
      }
      if ('status' in body) {
        if (!isModerator) {
          sendApiError(response, 403, 'FORBIDDEN', 'Only moderators can change moderation status.', request.requestId)
          return
        }
        if (!isCommentStatus(body.status)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'status must be one of: visible, hidden, removed.', request.requestId)
          return
        }
        await repository.setCommentStatus(comment.id, body.status)
        touched.push('status')
      }
      if (touched.length === 0) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'No updatable fields provided.', request.requestId)
        return
      }
      const updated = await repository.findComment(comment.id)
      response.status(200).json(updated === null ? commentView(comment) : commentView(updated))
    },

    async deleteComment(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const commentId = String(request.params.id ?? '')
      if (!isValidUuid(commentId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const comment = await repository.findComment(commentId)
      if (comment === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const isAuthor = comment.user_id === auth.userId
      const isModerator = await authz.hasPermission(auth.userId, PERMISSIONS.moderationReview)
      if (!isAuthor && !isModerator) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      await repository.softDeleteComment(comment.id)
      response.status(200).json({ deleted: true, comment_id: comment.id })
    },

    // ---- Product reviews ---------------------------------------------------

    async listProductReviews(request: Request, response: Response) {
      const productId = String(request.params.id ?? '')
      if (!isValidUuid(productId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const product = await repository.findPublicProduct(productId)
      if (product === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const minRating = parseMinRating(request)
      if (minRating === undefined) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'min_rating must be an integer between 1 and 5.', request.requestId)
        return
      }
      const [page, aggregate] = await Promise.all([
        repository.listProductReviews(product.id, paging.page, paging.limit, minRating),
        repository.reviewAggregate('product', product.id),
      ])
      response.status(200).json({
        items: page.items.map(reviewView),
        aggregate: reviewAggregateView(aggregate),
        pagination: pageInfo(paging.page, paging.limit, page.total),
      })
    },

    async createProductReview(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const productId = String(request.params.id ?? '')
      if (!isValidUuid(productId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const product = await repository.findPublicProduct(productId)
      if (product === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      // BR-0017: a vendor cannot review their own products.
      if (product.vendor_user_id === auth.userId) {
        sendApiError(response, 403, 'REVIEW_NOT_ALLOWED', 'You cannot review your own products or stores.', request.requestId)
        return
      }
      const parsed = parseReviewFields(bodyOf(request), true)
      if (!parsed.ok) {
        sendApiError(response, 400, 'VALIDATION_ERROR', parsed.message, request.requestId)
        return
      }
      const result = await repository.createProductReview({
        userId: auth.userId,
        productId: product.id,
        rating: parsed.rating,
        title: parsed.title,
        body: parsed.body,
      })
      if (result === 'duplicate') {
        sendApiError(response, 409, 'REVIEW_EXISTS', 'You already have a review for this product.', request.requestId)
        return
      }
      track(auth.userId, {
        event_name: 'USER_SUBMITTED_REVIEW',
        target_type: 'product',
        target_id: product.id,
        properties: { subject: 'product' },
      })
      await notifyVendorOwner(product.store_id, auth.userId, {
        type: 'product.review_created',
        title: { en: 'New product review', fr: 'Nouvel avis produit' },
        body: { en: `Someone reviewed ${product.name} (${parsed.rating}/5).`, fr: `Quelqu'un a noté ${product.name} (${parsed.rating}/5).` },
        link: `/product/${product.slug}`,
        dedupeSeed: `product_review:${product.id}`,
      })
      const mine = await repository.findOwnProductReview(auth.userId, product.id)
      if (mine !== null) {
        await flagReviewReciprocity(auth.userId, product.vendor_user_id, 'product', mine.id)
      }
      response.status(201).json(mine === null ? { created: true } : reviewView(mine))
    },

    async updateProductReview(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const productId = String(request.params.id ?? '')
      const reviewId = String(request.params.reviewId ?? '')
      if (!isValidUuid(productId) || !isValidUuid(reviewId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const product = await repository.findPublicProduct(productId)
      if (product === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const review = await repository.findProductReview(reviewId, product.id)
      // 404 for foreign reviews — never leak existence.
      if (review === null || review.user_id !== auth.userId) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      if (review.status === 'removed') {
        sendApiError(response, 409, 'REVIEW_REMOVED', 'This review was removed and cannot be edited.', request.requestId)
        return
      }
      const parsed = parseReviewFields(bodyOf(request), true)
      if (!parsed.ok) {
        sendApiError(response, 400, 'VALIDATION_ERROR', parsed.message, request.requestId)
        return
      }
      await repository.updateProductReview(review.id, {
        rating: parsed.rating,
        title: parsed.title,
        body: parsed.body,
      })
      const updated = await repository.findProductReview(review.id, product.id)
      response.status(200).json(updated === null ? reviewView(review) : reviewView(updated))
    },

    async deleteProductReview(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const productId = String(request.params.id ?? '')
      const reviewId = String(request.params.reviewId ?? '')
      if (!isValidUuid(productId) || !isValidUuid(reviewId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const review = await repository.findProductReview(reviewId, productId)
      if (review === null || review.user_id !== auth.userId) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      await repository.softDeleteProductReview(review.id)
      response.status(200).json({ deleted: true, review_id: review.id })
    },

    // ---- Store reviews -----------------------------------------------------

    async listStoreReviews(request: Request, response: Response) {
      const storeId = String(request.params.id ?? '')
      if (!isValidUuid(storeId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const store = await repository.findPublicStore(storeId)
      if (store === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const minRating = parseMinRating(request)
      if (minRating === undefined) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'min_rating must be an integer between 1 and 5.', request.requestId)
        return
      }
      const [page, aggregate] = await Promise.all([
        repository.listStoreReviews(store.id, paging.page, paging.limit, minRating),
        repository.reviewAggregate('store', store.id),
      ])
      response.status(200).json({
        items: page.items.map(reviewView),
        aggregate: reviewAggregateView(aggregate),
        pagination: pageInfo(paging.page, paging.limit, page.total),
      })
    },

    async createStoreReview(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeId = String(request.params.id ?? '')
      if (!isValidUuid(storeId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const store = await repository.findPublicStore(storeId)
      if (store === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      // BR-0017: a vendor cannot review their own store.
      if (store.vendor_user_id === auth.userId) {
        sendApiError(response, 403, 'REVIEW_NOT_ALLOWED', 'You cannot review your own products or stores.', request.requestId)
        return
      }
      const parsed = parseReviewFields(bodyOf(request), true)
      if (!parsed.ok) {
        sendApiError(response, 400, 'VALIDATION_ERROR', parsed.message, request.requestId)
        return
      }
      const result = await repository.createStoreReview({
        userId: auth.userId,
        storeId: store.id,
        rating: parsed.rating,
        title: parsed.title,
        body: parsed.body,
      })
      if (result === 'duplicate') {
        sendApiError(response, 409, 'REVIEW_EXISTS', 'You already have a review for this store.', request.requestId)
        return
      }
      track(auth.userId, {
        event_name: 'USER_SUBMITTED_REVIEW',
        target_type: 'store',
        target_id: store.id,
        properties: { subject: 'store' },
      })
      await notifyVendorOwner(store.id, auth.userId, {
        type: 'store.review_created',
        title: { en: 'New store review', fr: 'Nouvel avis boutique' },
        body: { en: `Someone reviewed ${store.name} (${parsed.rating}/5).`, fr: `Quelqu'un a noté ${store.name} (${parsed.rating}/5).` },
        link: `/store/${store.slug}`,
        dedupeSeed: `store_review:${store.id}`,
      })
      const mine = await repository.findOwnStoreReview(auth.userId, store.id)
      if (mine !== null) {
        await flagReviewReciprocity(auth.userId, store.vendor_user_id, 'store', mine.id)
      }
      response.status(201).json(mine === null ? { created: true } : reviewView(mine))
    },

    async updateStoreReview(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeId = String(request.params.id ?? '')
      const reviewId = String(request.params.reviewId ?? '')
      if (!isValidUuid(storeId) || !isValidUuid(reviewId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const review = await repository.findStoreReview(reviewId, storeId)
      if (review === null || review.user_id !== auth.userId) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      if (review.status === 'removed') {
        sendApiError(response, 409, 'REVIEW_REMOVED', 'This review was removed and cannot be edited.', request.requestId)
        return
      }
      const parsed = parseReviewFields(bodyOf(request), true)
      if (!parsed.ok) {
        sendApiError(response, 400, 'VALIDATION_ERROR', parsed.message, request.requestId)
        return
      }
      await repository.updateStoreReview(review.id, {
        rating: parsed.rating,
        title: parsed.title,
        body: parsed.body,
      })
      const updated = await repository.findStoreReview(review.id, storeId)
      response.status(200).json(updated === null ? reviewView(review) : reviewView(updated))
    },

    async deleteStoreReview(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeId = String(request.params.id ?? '')
      const reviewId = String(request.params.reviewId ?? '')
      if (!isValidUuid(storeId) || !isValidUuid(reviewId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const review = await repository.findStoreReview(reviewId, storeId)
      if (review === null || review.user_id !== auth.userId) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      await repository.softDeleteStoreReview(review.id)
      response.status(200).json({ deleted: true, review_id: review.id })
    },

    // ---- Reports ------------------------------------------------------------

    /**
     * POST /reports — user report against social content (TP-0805 report
     * integration). Targets: comment | product_review | store_review. The
     * reports table is generic; Wave K owns the moderation queue that
     * consumes these rows.
     */
    async reportContent(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = bodyOf(request)
      const targetType = typeof body.target_type === 'string'
        && (REPORT_TARGET_TYPES as readonly string[]).includes(body.target_type)
        ? (body.target_type as ReportTargetType)
        : null
      const targetId = isValidUuid(body.target_id) ? body.target_id : null
      if (targetType === null || targetId === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_type must be comment|product_review|store_review and target_id a UUID.', request.requestId)
        return
      }
      const reason = boundedString(body.reason, REPORT_REASON_MAX_LENGTH)
      if (reason === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `reason is required (max ${REPORT_REASON_MAX_LENGTH} characters).`, request.requestId)
        return
      }
      const details = optionalBoundedString(body.details, REPORT_DETAILS_MAX_LENGTH)
      if (details === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `details must be a string (max ${REPORT_DETAILS_MAX_LENGTH} characters).`, request.requestId)
        return
      }
      const target = await repository.findReportableContent(targetType, targetId)
      if (target === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      if (target.user_id === auth.userId) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'You cannot report your own content.', request.requestId)
        return
      }
      const reportId = await repository.insertReport({
        reporterUserId: auth.userId,
        targetType,
        targetId,
        reason,
        details: details ?? null,
      })
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'social_content.reported',
        targetType,
        targetId,
        metadata: { report_id: reportId },
      })
      response.status(201).json({ id: reportId, target_type: targetType, target_id: targetId, status: 'open' })
    },

    // ---- Engagement summaries ----------------------------------------------

    /**
     * GET /users/me/engagement-state?products=&posts=&stores= — the caller's
     * own like/save/follow state for up to 100 ids per list (comma-separated
     * UUIDs). Lets cards render true toggle state without N requests.
     */
    async engagementState(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const parseIds = (raw: unknown): string[] | null => {
        if (raw === undefined || raw === '') return []
        if (typeof raw !== 'string') return null
        const ids = [...new Set(raw.split(',').map((part) => part.trim()).filter((part) => part !== ''))]
        if (ids.length > 100 || !ids.every((id) => isValidUuid(id))) return null
        return ids
      }
      const productIds = parseIds(request.query.products)
      const postIds = parseIds(request.query.posts)
      const storeIds = parseIds(request.query.stores)
      if (productIds === null || postIds === null || storeIds === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'products, posts and stores must be comma-separated UUID lists (max 100 each).', request.requestId)
        return
      }
      const state = await repository.viewerState(auth.userId, { productIds, postIds, storeIds })
      response.status(200).json({
        liked_products: state.liked.product,
        liked_posts: state.liked.post,
        saved_products: state.saved.product,
        saved_posts: state.saved.post,
        following_stores: state.following,
      })
    },

    async productEngagement(request: Request, response: Response) {
      const productId = String(request.params.id ?? '')
      if (!isValidUuid(productId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const summary = await repository.productEngagement(productId)
      if (summary === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json(engagementView({ kind: 'product', id: productId, ...summary }))
    },

    async storeEngagement(request: Request, response: Response) {
      const storeId = String(request.params.id ?? '')
      if (!isValidUuid(storeId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const summary = await repository.storeEngagement(storeId)
      if (summary === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json(engagementView({ kind: 'store', id: storeId, ...summary }))
    },
  }
}

export type SocialController = ReturnType<typeof createSocialController>
