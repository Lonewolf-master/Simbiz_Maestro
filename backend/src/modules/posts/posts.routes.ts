import { Router } from 'express'
import { requireAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { PostsController } from './posts.controller.ts'

export interface PostsRouterDeps {
  controller: PostsController
  authz: AuthzService
}

/**
 * Mounts the posts module under /api/v1:
 *
 * Public:
 * - GET /posts            community feed (optional store_id, media=image|video,
 *                         placement=community|reels|status; default community)
 * - GET /posts/reels      reels feed: posts placed in reels with a photo/video
 * - GET /statuses?store_id=  a store's open (24 h) statuses
 * - GET /posts/:id        post detail
 * - GET /posts/:id/comments
 *
 * Authenticated:
 * - POST /posts/:id/comments            (social.engage, 60/min)
 * - GET  /users/me/statuses             followed stores' open statuses, grouped
 * - POST /statuses/:id/view             mark a status seen (60/min)
 * - GET  /users/me/feed/posts           community posts from followed stores
 *
 * Vendor (store.manage + ownership enforced in controller):
 * - GET    /vendor/stores/:storeId/posts
 * - POST   /vendor/stores/:storeId/posts
 * - PATCH  /vendor/stores/:storeId/posts/:postId   (body/media_ids/status)
 * - POST   /vendor/stores/:storeId/posts/:postId/status  {published|hidden}
 * - POST   /vendor/stores/:storeId/posts/:postId/repost  expired status → new 24 h status
 * - DELETE /vendor/stores/:storeId/posts/:postId
 *
 * Route-order note: `/posts/reels` is registered BEFORE `/posts/:id` so the
 * literal segment wins. Likes/saves on posts reuse POST/DELETE /likes|/saves
 * with target_type='post' from the social module.
 */
export function createPostsRouter(deps: PostsRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)

  const engageLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 })
  const writeLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20 })

  const vendorGuard = (handler: typeof controller.createPost) => [
    authGuard,
    requirePermission(authz, PERMISSIONS.storeManage),
    writeLimiter('post-write'),
    handler,
  ]

  // Public reads — reels before :id.
  router.get('/posts/reels', controller.listReels)
  router.get('/posts', controller.listPosts)
  router.get('/posts/:id', controller.getPost)
  router.get('/posts/:id/comments', controller.listComments)
  router.post('/posts/:id/comments', authGuard, engageLimiter('post-comment'), controller.createComment)

  // Statuses (24 h, store-attributed) and the following feed.
  router.get('/statuses', controller.listStoreStatuses)
  router.post('/statuses/:id/view', authGuard, engageLimiter('status-view'), controller.markStatusViewed)
  router.get('/users/me/statuses', authGuard, controller.listFollowingStatuses)
  router.get('/users/me/feed/posts', authGuard, controller.listFollowingFeed)

  // Vendor management.
  router.get('/vendor/stores/:storeId/posts', authGuard, requirePermission(authz, PERMISSIONS.storeManage), controller.listVendorPosts)
  router.post('/vendor/stores/:storeId/posts', ...vendorGuard(controller.createPost))
  router.patch('/vendor/stores/:storeId/posts/:postId', authGuard, requirePermission(authz, PERMISSIONS.storeManage), writeLimiter('post-write'), controller.updatePost)
  router.post('/vendor/stores/:storeId/posts/:postId/status', authGuard, requirePermission(authz, PERMISSIONS.storeManage), writeLimiter('post-write'), controller.setPostStatus)
  router.post('/vendor/stores/:storeId/posts/:postId/repost', ...vendorGuard(controller.repostStatus))
  router.delete('/vendor/stores/:storeId/posts/:postId', authGuard, requirePermission(authz, PERMISSIONS.storeManage), writeLimiter('post-write'), controller.deletePost)

  return router
}
