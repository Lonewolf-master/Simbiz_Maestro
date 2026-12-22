import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type { PostsRepository, PostStatus } from './posts.repository.ts'
import {
  boundedString,
  COMMENT_BODY_MAX_LENGTH,
  isValidUuid,
  parseMediaIds,
  POST_BODY_MAX_LENGTH,
} from './posts.validators.ts'
import { pageInfo, postCommentView, postView } from './posts.view.ts'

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
      const { items, total } = await repository.listPublished({
        ...(storeId !== undefined ? { storeId } : {}),
        ...(mediaKind !== undefined ? { mediaKind } : {}),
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
      const { items, total } = await repository.listPublished({
        mediaKind: 'video',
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
          link: `/updates`,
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
      const { items, total } = await repository.listVendorPosts(storeId, paging.page, paging.limit)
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
      const body = boundedString(bodyOf(request).body, POST_BODY_MAX_LENGTH)
      if (body === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `body must be a non-empty string of at most ${POST_BODY_MAX_LENGTH} characters.`)
        return
      }
      const mediaIds = await resolveMediaIds(request, response, bodyOf(request).media_ids, userId, storeId, false)
      if (mediaIds === null) return
      const post = await repository.createPost({ storeId, authorUserId: userId, body, mediaIds })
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
      const payload = bodyOf(request)
      const existing = await repository.findForVendor(storeId, postId, userId)
      if (existing === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const body = payload.body === undefined
        ? existing.body
        : boundedString(payload.body, POST_BODY_MAX_LENGTH)
      if (body === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `body must be a non-empty string of at most ${POST_BODY_MAX_LENGTH} characters.`)
        return
      }
      const mediaIds = payload.media_ids === undefined
        ? existing.media.map((item) => item.id)
        : await resolveMediaIds(request, response, payload.media_ids, userId, storeId, false)
      if (mediaIds === null) return
      const post = await repository.updatePost({ storeId, postId, body, mediaIds })
      if (post === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      response.status(200).json({ post: postView(post) })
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
