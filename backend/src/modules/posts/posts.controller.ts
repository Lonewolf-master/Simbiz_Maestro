import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type { PostRow, PostsRepository, PostStatus, PostWriteInput } from './posts.repository.ts'
import {
  boundedString,
  COMMENT_BODY_MAX_LENGTH,
  isPostPlacement,
  isValidUuid,
  optionalCaption,
  parseBackground,
  parseMediaIds,
  parsePlacements,
  POST_BODY_MAX_LENGTH,
  STATUS_WINDOW_MS,
  type PostPlacement,
} from './posts.validators.ts'
import { pageInfo, postCommentView, postView, statusGroupsView } from './posts.view.ts'

const MAX_ACTIVE_STATUSES = 300

/**
 * Posts controller — public feed/detail/comments plus vendor CRUD.
 *
 * Visibility rules (enforced in the repository SQL):
 * - Public reads see only status='published' posts on active stores of
 *   active vendors; anything else is a 404, never a leak.
 * - Vendor mutations require store ownership (stores→vendors→users);
 *   foreign stores resolve to 404, matching the vendor module convention.
 * - Attached media must be approved media_assets owned by the user or
 *   scoped to the store — pending/rejected media cannot be published.
 */

const MAX_PAGE = 10_000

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

function authUserId(request: Request): string | null {
  return request.auth?.userId ?? null
}

export interface PostsControllerDeps {
  repository: PostsRepository
  authz: AuthzService
}

export type PostsController = ReturnType<typeof createPostsController>

export function createPostsController(deps: PostsControllerDeps) {
  const { repository } = deps

  function sendError(response: Response, request: Request, status: number, code: string, message: string) {
    sendApiError(response, status, code, message, request.requestId)
  }

  async function ownedStoreOr404(request: Request, response: Response, storeId: string) {
    const userId = authUserId(request)
    if (userId === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return null
    }
    if (!(await repository.storeBelongsToUser(storeId, userId))) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return null
    }
    return userId
  }

  /**
   * Posts and statuses need an approved (active) store (DEC-0034). Returns
   * false after responding when the store is pending, suspended or closed.
   */
  async function storeActiveOr409(request: Request, response: Response, storeId: string, userId: string) {
    const status = await repository.ownedStoreStatus(storeId, userId)
    if (status === 'active') return true
    sendError(response, request, 409, 'STORE_NOT_ACTIVE', 'Posts and statuses can be shared once a platform administrator approves this store.')
    return false
  }

  /** Validates + resolves attachable media ids; sends error and returns null on failure. */
  async function resolveMediaIds(
    request: Request,
    response: Response,
    raw: unknown,
    userId: string,
    storeId: string,
    required: boolean,
  ): Promise<string[] | null> {
    const parsed = parseMediaIds(raw)
    if (parsed === 'invalid') {
      sendError(response, request, 400, 'VALIDATION_ERROR', `media_ids must be an array of at most ${10} UUIDs.`)
      return null
    }
    const ids = parsed ?? []
    if (required && ids.length === 0) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'media_ids must contain at least one approved media asset.')
      return null
    }
    const attachable = await repository.findAttachableMedia(ids, userId, storeId)
    if (attachable.length !== ids.length) {
      sendError(response, request, 400, 'MEDIA_NOT_ATTACHABLE', 'All media must be approved uploads owned by you or your store.')
      return null
    }
    return ids
  }

  /**
   * Validates a create/update payload into a repository write. Placement
   * rules (PO decision D4): reels need at least one image/video; a status
   * needs a caption or media and opens a 24-hour window; every post needs a
   * caption or media. When placements are omitted on create the post goes to
   * the community feed, plus reels when a video is attached.
   */
  async function resolveWrite(
    request: Request,
    response: Response,
    userId: string,
    storeId: string,
    existing: PostRow | null,
  ): Promise<PostWriteInput | null> {
    const payload = bodyOf(request)
    const body = payload.body === undefined && existing !== null
      ? existing.body
      : optionalCaption(payload.body, POST_BODY_MAX_LENGTH)
    if (body === null) {
      sendError(response, request, 400, 'VALIDATION_ERROR', `body must be a string of at most ${POST_BODY_MAX_LENGTH} characters.`)
      return null
    }
    const mediaIds = payload.media_ids === undefined && existing !== null
      ? existing.media.map((item) => item.id)
      : await resolveMediaIds(request, response, payload.media_ids, userId, storeId, false)
    if (mediaIds === null) return null

    const parsedPlacements = parsePlacements(payload.placements)
    if (parsedPlacements === 'invalid') {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'placements must be a non-empty array of: community, reels, status.')
      return null
    }
    const kinds = await repository.mediaKinds(mediaIds)
    const hasVisual = kinds.some((kind) => kind === 'image' || kind === 'video')
    let placements: PostPlacement[]
    if (parsedPlacements !== undefined) placements = parsedPlacements
    else if (existing !== null) placements = existing.placements
    else placements = kinds.includes('video') ? ['community', 'reels'] : ['community']

    if (body === '' && mediaIds.length === 0) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'A post needs a caption or at least one photo or video.')
      return null
    }
    if (placements.includes('reels') && !hasVisual) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'Reels need at least one approved photo or video.')
      return null
    }

    const background = parseBackground(payload.background)
    if (background === 'invalid') {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'background is not a supported status background.')
      return null
    }

    let statusExpiresAt: Date | null = null
    if (placements.includes('status')) {
      statusExpiresAt = existing?.placements.includes('status') && existing.status_expires_at !== null
        ? existing.status_expires_at
        : new Date(Date.now() + STATUS_WINDOW_MS)
    }

    return {
      storeId,
      body,
      mediaIds,
      placements,
      statusExpiresAt,
      background: background === undefined ? (existing?.background ?? null) : background,
    }
  }

  return {
    // ---- Public reads -----------------------------------------------------

    async listPosts(request: Request, response: Response) {
      const paging = parsePageParams(request)
      if (paging === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'page/limit are invalid.')
        return
      }
      let storeId: string | undefined
      if (request.query.store_id !== undefined && request.query.store_id !== '') {
        if (!isValidUuid(request.query.store_id)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'store_id must be a UUID.')
          return
        }
        storeId = request.query.store_id as string
      }
      let mediaKind: 'image' | 'video' | undefined
      if (request.query.media !== undefined && request.query.media !== '') {
        if (request.query.media !== 'image' && request.query.media !== 'video') {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'media must be "image" or "video".')
          return
        }
        mediaKind = request.query.media
      }
      let placement: PostPlacement = 'community'
      if (request.query.placement !== undefined && request.query.placement !== '') {
        if (!isPostPlacement(request.query.placement)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'placement must be community, reels or status.')
          return
        }
        placement = request.query.placement
      }
      const { items, total } = await repository.listPublished({
        ...(storeId !== undefined ? { storeId } : {}),
        ...(mediaKind !== undefined ? { mediaKind } : {}),
        placement,
        ...(placement === 'reels' ? { requireVisualMedia: true } : {}),
        page: paging.page,
        limit: paging.limit,
      })
      response.status(200).json({
        items: items.map(postView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    async listReels(request: Request, response: Response) {
      const paging = parsePageParams(request)
      if (paging === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'page/limit are invalid.')
        return
      }
      // Reels hold photo and video posts the vendor placed in reels (D4).
      const { items, total } = await repository.listPublished({
        placement: 'reels',
        requireVisualMedia: true,
        page: paging.page,
        limit: paging.limit,
      })
      response.status(200).json({
        items: items.map(postView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    /** GET /statuses?store_id= — a store's open statuses (public). */
    async listStoreStatuses(request: Request, response: Response) {
      const storeId = request.query.store_id
      if (!isValidUuid(storeId)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'store_id must be a UUID.')
        return
      }
      const rows = await repository.listActiveStatuses({ storeId, limit: MAX_ACTIVE_STATUSES })
      response.status(200).json({ items: rows.map(postView) })
    },

    /** GET /users/me/statuses — open statuses of followed stores, grouped. */
    async listFollowingStatuses(request: Request, response: Response) {
      const userId = authUserId(request)
      if (userId === null) {
        sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
        return
      }
      const rows = await repository.listActiveStatuses({
        followedBy: userId,
        viewerId: userId,
        limit: MAX_ACTIVE_STATUSES,
      })
      response.status(200).json({ groups: statusGroupsView(rows) })
    },

    /** POST /statuses/:id/view — marks an open status seen (idempotent). */
    async markStatusViewed(request: Request, response: Response) {
      const userId = authUserId(request)
      if (userId === null) {
        sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
        return
      }
      const id = request.params.id
      if (!isValidUuid(id)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'id must be a UUID.')
        return
      }
      if (!(await repository.isActiveStatus(id))) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      await repository.recordStatusView(id, userId)
      response.status(200).json({ post_id: id, seen: true })
    },

    /** GET /users/me/feed/posts — community posts from followed stores. */
    async listFollowingFeed(request: Request, response: Response) {
      const userId = authUserId(request)
      if (userId === null) {
        sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'page/limit are invalid.')
        return
      }
      const { items, total } = await repository.listPublished({
        placement: 'community',
        followedBy: userId,
        page: paging.page,
        limit: paging.limit,
      })
      response.status(200).json({
        items: items.map(postView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    async getPost(request: Request, response: Response) {
      const id = request.params.id
      if (!isValidUuid(id)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'id must be a UUID.')
        return
      }
      const post = await repository.findPublishedById(id)
      if (post === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      response.status(200).json({ post: postView(post) })
    },

    async listComments(request: Request, response: Response) {
      const id = request.params.id
      if (!isValidUuid(id)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'id must be a UUID.')
        return
      }
      const post = await repository.findPublishedById(id)
      if (post === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const paging = parsePageParams(request)
      if (paging === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'page/limit are invalid.')
        return
      }
      const { items, total } = await repository.listComments(id, paging.page, paging.limit)
      response.status(200).json({
        items: items.map(postCommentView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    async createComment(request: Request, response: Response) {
      const userId = authUserId(request)
      if (userId === null) {
        sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
        return
      }
      const id = request.params.id
      if (!isValidUuid(id)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'id must be a UUID.')
        return
      }
      const post = await repository.findPublishedById(id)
      if (post === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const body = boundedString(bodyOf(request).body, COMMENT_BODY_MAX_LENGTH)
      if (body === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `body must be a non-empty string of at most ${COMMENT_BODY_MAX_LENGTH} characters.`)
        return
      }
      const commentId = await repository.createComment({ postId: id, userId, body })
      // Notify the store's vendor owner (deduped per day via insertNotification).
      const owner = await repository.findVendorOwnerForStore(post.store_id)
      if (owner !== null && owner !== userId) {
        await repository.insertNotification({
          userId: owner,
          type: 'post_comment',
          title: { en: 'New comment on your post', fr: 'Nouveau commentaire sur votre publication' },
          body: { en: body.slice(0, 140), fr: body.slice(0, 140) },
          link: post.store_slug !== null ? `/store/${post.store_slug}` : '/updates',
          dedupeSeed: `post_comment:${id}:${userId}`,
        })
      }
      const comments = await repository.listComments(id, 1, 100)
      const created = comments.items.find((item) => item.id === commentId)
      response.status(201).json({ comment: created !== undefined ? postCommentView(created) : { id: commentId } })
    },

    // ---- Vendor reads -----------------------------------------------------

    async listVendorPosts(request: Request, response: Response) {
      const storeIdParam = request.params.storeId
      if (typeof storeIdParam !== 'string' || !isValidUuid(storeIdParam)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'storeId must be a UUID.')
        return
      }
      const storeId = storeIdParam
      const userId = await ownedStoreOr404(request, response, storeId)
      if (userId === null) return
      const paging = parsePageParams(request)
      if (paging === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'page/limit are invalid.')
        return
      }
      let placement: PostPlacement | undefined
      if (request.query.placement !== undefined && request.query.placement !== '') {
        if (!isPostPlacement(request.query.placement)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'placement must be community, reels or status.')
          return
        }
        placement = request.query.placement
      }
      const { items, total } = await repository.listVendorPosts(storeId, {
        ...(placement !== undefined ? { placement } : {}),
        activeOnly: request.query.active === 'true',
        page: paging.page,
        limit: paging.limit,
      })
      response.status(200).json({
        items: items.map(postView),
        pagination: pageInfo(paging.page, paging.limit, total),
      })
    },

    // ---- Vendor writes ----------------------------------------------------

    async createPost(request: Request, response: Response) {
      const storeId = request.params.storeId
      if (!isValidUuid(storeId)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'storeId must be a UUID.')
        return
      }
      const userId = await ownedStoreOr404(request, response, storeId)
      if (userId === null) return
      if (!(await storeActiveOr409(request, response, storeId, userId))) return
      const write = await resolveWrite(request, response, userId, storeId, null)
      if (write === null) return
      const post = await repository.createPost({ ...write, authorUserId: userId })
      // Followers hear about feed/reels posts at most once per store per day;
      // statuses alone never notify (they live on the rail).
      if (write.placements.some((placement) => placement !== 'status')) {
        const storeName = post.store_name ?? 'A store you follow'
        await repository.notifyStoreFollowers({
          storeId,
          type: 'store.new_post',
          title: { en: `${storeName} shared a new post`, fr: `${storeName} a publié du nouveau contenu` },
          body: post.body === '' ? undefined : { en: post.body.slice(0, 140), fr: post.body.slice(0, 140) },
          link: '/updates',
          dedupeSeed: `store_post:${storeId}`,
          excludeUserId: userId,
        })
      }
      response.status(201).json({ post: postView(post) })
    },

    async updatePost(request: Request, response: Response) {
      const storeId = request.params.storeId
      const postId = request.params.postId
      if (!isValidUuid(storeId) || !isValidUuid(postId)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'storeId and postId must be UUIDs.')
        return
      }
      const userId = await ownedStoreOr404(request, response, storeId)
      if (userId === null) return
      const existing = await repository.findForVendor(storeId, postId, userId)
      if (existing === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const write = await resolveWrite(request, response, userId, storeId, existing)
      if (write === null) return
      const post = await repository.updatePost({ ...write, postId })
      if (post === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      response.status(200).json({ post: postView(post) })
    },

    /**
     * Shares an expired status again: a new status with the same caption,
     * background and media, open for another 24 hours. The expired one stays
     * in the Studio list with its views. Statuses never notify followers.
     */
    async repostStatus(request: Request, response: Response) {
      const storeId = request.params.storeId
      const postId = request.params.postId
      if (!isValidUuid(storeId) || !isValidUuid(postId)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'storeId and postId must be UUIDs.')
        return
      }
      const userId = await ownedStoreOr404(request, response, storeId)
      if (userId === null) return
      const existing = await repository.findForVendor(storeId, postId, userId)
      if (existing === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      if (!existing.placements.includes('status') || existing.status_expires_at === null) {
        sendError(response, request, 400, 'NOT_A_STATUS', 'Only statuses can be reposted.')
        return
      }
      if (existing.status_expires_at.getTime() > Date.now()) {
        sendError(response, request, 409, 'STATUS_STILL_LIVE', 'This status is still live. It can be reposted once it expires.')
        return
      }
      if (!(await storeActiveOr409(request, response, storeId, userId))) return

      // The status as the vendor sees it: files deleted or no longer approved
      // are already left out of `existing.media`.
      const mediaIds = existing.media.map((item) => item.id)
      if (mediaIds.length === 0 && existing.body.trim() === '') {
        sendError(response, request, 409, 'NOTHING_TO_REPOST', 'The photos and videos in this status were removed and it has no caption, so there is nothing to repost.')
        return
      }
      const attachable = await repository.findAttachableMedia(mediaIds, userId, storeId)
      if (attachable.length !== mediaIds.length) {
        sendError(response, request, 409, 'MEDIA_NOT_ATTACHABLE', 'Some photos or videos in this status are no longer available, so it cannot be reposted.')
        return
      }

      const post = await repository.createPost({
        storeId,
        body: existing.body,
        mediaIds,
        placements: ['status'],
        statusExpiresAt: new Date(Date.now() + STATUS_WINDOW_MS),
        background: existing.background,
        authorUserId: userId,
      })
      response.status(201).json({ post: postView(post), reposted_from: postId })
    },

    async setPostStatus(request: Request, response: Response) {
      const storeId = request.params.storeId
      const postId = request.params.postId
      if (!isValidUuid(storeId) || !isValidUuid(postId)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'storeId and postId must be UUIDs.')
        return
      }
      const userId = await ownedStoreOr404(request, response, storeId)
      if (userId === null) return
      const status = bodyOf(request).status
      // Owners may hide/unpublish or restore their own posts; 'removed' is
      // reserved for moderation and cannot be set through this endpoint.
      if (status !== 'published' && status !== 'hidden') {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'status must be "published" or "hidden".')
        return
      }
      if (status === 'published' && !(await storeActiveOr409(request, response, storeId, userId))) return
      const updated = await repository.setPostStatus(storeId, postId, status as PostStatus)
      if (!updated) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      response.status(200).json({ post_id: postId, status })
    },

    async deletePost(request: Request, response: Response) {
      const storeId = request.params.storeId
      const postId = request.params.postId
      if (!isValidUuid(storeId) || !isValidUuid(postId)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'storeId and postId must be UUIDs.')
        return
      }
      const userId = await ownedStoreOr404(request, response, storeId)
      if (userId === null) return
      const deleted = await repository.softDeletePost(storeId, postId)
      if (!deleted) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      response.status(200).json({ deleted: true, post_id: postId })
    },
  }
}
