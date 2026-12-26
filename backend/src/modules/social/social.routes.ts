import { Router } from 'express'
import { requireAuth, requirePermission, type AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import { createRateLimiter } from '../../platform/http/rate-limit.ts'
import type { SocialController } from './social.controller.ts'

export interface SocialRouterDeps {
  controller: SocialController
  authz: AuthzService
}

/**
 * Mounts the social module (T8) under /api/v1:
 * - Follows: PUT/DELETE /stores/:id/follow, GET /users/me/following
 * - Likes:   POST/DELETE /likes {target_type,target_id}
 * - Saves:   PUT/DELETE /saves {target_type,target_id[,folder]}, GET /users/me/saved
 * - Comments: GET/POST /products/:id/comments, PATCH/DELETE /comments/:id,
 *   GET/POST /comments/:id/replies
 * - Reviews: GET/POST /products|stores/:id/reviews,
 *            PUT/DELETE /products|stores/:id/reviews/:reviewId
 * - Engagement: GET /products|stores/:id/engagement (public counts)
 *
 * Route-order note: mounted AFTER discovery — `/products/:slugOrId` there is
 * single-segment and cannot shadow the deeper social paths. Comment/review
 * reads are anonymous; all mutations require auth + permission keys and are
 * rate-limited (FR-SOC-010 anti-abuse basics; uniqueness is DB-enforced).
 */
export function createSocialRouter(deps: SocialRouterDeps) {
  const { controller, authz } = deps
  const router = Router()
  const authGuard = requireAuth(authz)

  const engageLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 60 })
  const reviewLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 20 })
  const reportLimiter = createRateLimiter({ windowMs: 60_000, maxRequests: 10 })

  const engageGuard = (handler: typeof controller.followStore) => [
    authGuard,
    requirePermission(authz, PERMISSIONS.socialEngage),
    engageLimiter('social-engage'),
    handler,
  ]
  const reviewGuard = (handler: typeof controller.createProductReview) => [
    authGuard,
    requirePermission(authz, PERMISSIONS.reviewCreate),
    reviewLimiter('review-write'),
    handler,
  ]

  // Follows (store must be publicly visible; vendor owner notified).
  router.put('/stores/:id/follow', ...engageGuard(controller.followStore))
  router.delete('/stores/:id/follow', ...engageGuard(controller.unfollowStore))
  router.get('/users/me/following', authGuard, controller.listFollowing)
  router.get('/users/me/engagement-state', authGuard, controller.engagementState)

  // Likes / saves (DELETE accepts a JSON body — fetch clients send one).
  router.post('/likes', ...engageGuard(controller.like))
  router.delete('/likes', ...engageGuard(controller.unlike))
  router.put('/saves', ...engageGuard(controller.save))
  router.delete('/saves', ...engageGuard(controller.unsave))
  router.get('/users/me/saved', authGuard, controller.listSaved)

  // Reports against social content (TP-0805; Wave K owns the queue).
  router.post('/reports', authGuard, reportLimiter('social-report'), controller.reportContent)

  // Comments on public products (moderation status visible by default;
  // reports/moderation actions are Wave K).
  router.get('/products/:id/comments', controller.listComments)
  router.post('/products/:id/comments', ...engageGuard(controller.createComment))
  // One-level reply threads (0018): replies join the top-level comment.
  router.get('/comments/:id/replies', controller.listReplies)
  router.post('/comments/:id/replies', ...engageGuard(controller.createReply))
  router.patch('/comments/:id', authGuard, engageLimiter('social-engage'), controller.updateComment)
  router.delete('/comments/:id', authGuard, engageLimiter('social-engage'), controller.deleteComment)

  // Product reviews (product_reviews only — never touches store_reviews).
  router.get('/products/:id/reviews', controller.listProductReviews)
  router.post('/products/:id/reviews', ...reviewGuard(controller.createProductReview))
  router.put('/products/:id/reviews/:reviewId', authGuard, reviewLimiter('review-write'), controller.updateProductReview)
  router.delete('/products/:id/reviews/:reviewId', authGuard, reviewLimiter('review-write'), controller.deleteProductReview)

  // Store reviews (store_reviews only — FR-SOC-007 separation).
  router.get('/stores/:id/reviews', controller.listStoreReviews)
  router.post('/stores/:id/reviews', ...reviewGuard(controller.createStoreReview))
  router.put('/stores/:id/reviews/:reviewId', authGuard, reviewLimiter('review-write'), controller.updateStoreReview)
  router.delete('/stores/:id/reviews/:reviewId', authGuard, reviewLimiter('review-write'), controller.deleteStoreReview)

  // Public engagement summaries (counts + threshold-gated rating).
  router.get('/products/:id/engagement', controller.productEngagement)
  router.get('/stores/:id/engagement', controller.storeEngagement)

  return router
}
