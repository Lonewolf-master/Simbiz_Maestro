import { createHash } from 'node:crypto'
import type { Pool } from 'pg'

/**
 * Data access for the social module (T8: follows, likes, saves, comments,
 * reviews, engagement counts, in-app notifications).
 *
 * Owns writes against `follows`, `likes`, `saves`, `comments`,
 * `product_reviews`, `store_reviews`, and `notifications` (migration 0005).
 *
 * Documented cross-module READ-ONLY queries (monolith pattern, same as
 * discovery/vendor/catalogue):
 * - `products`, `stores`, `vendors`, `categories`, `media_assets` — public
 *   visibility gates and ownership resolution. The product gate mirrors
 *   discovery.repository's PRODUCT_FROM invariant exactly:
 *   published + not deleted + active physical non-services category +
 *   active store + active vendor. Non-public targets resolve to null (404),
 *   never leaking existence.
 * - `platform_config` — `social.min_reviews_for_rating` threshold
 *   (FR-SOC-009; default 3 when unset).
 * - `users` — public display_name for comment/review author rendering.
 * - `audit_log` — append-only report-intake audit records.
 *
 * Hard rules honoured in SQL/logic:
 * - A WhatsApp/contact click is NEVER treated as an inquiry or sale here;
 *   `inquiries` live in the contact module and are vendor-recorded only.
 * - No verified-purchase flag exists on reviews (SRS §reviews: WhatsApp
 *   contact is not proof of purchase; no approved verification method yet).
 * - BR-0017: a vendor owner cannot review their own store/products
 *   (enforced in the controller via `vendorOwnerUserIdFor*`).
 */

export type EngagementTargetType = 'product' | 'post'
export type CommentStatus = 'visible' | 'hidden' | 'removed'
export type ReviewStatus = 'visible' | 'hidden' | 'removed'

export interface PublicProductGate {
  id: string
  slug: string
  name: string
  store_id: string
  store_slug: string | null
  store_name: string | null
  vendor_user_id: string
}

export interface PublicStoreGate {
  id: string
  slug: string
  name: string
  is_main: boolean
  vendor_id: string
  vendor_user_id: string
}

export interface FollowedStoreRow {
  store_id: string
  slug: string
  name: string
  logo_url: string | null
  followed_at: Date
}

export interface SavedItemRow {
  id: string
  target_type: string
  target_id: string
  folder: string | null
  created_at: Date
  product_slug: string | null
  product_name: string | null
  store_slug: string | null
  store_name: string | null
  /** Card fields so the Saved screen can render product cards. */
  price_minor_units: number | null
  currency: string | null
  availability: string | null
  image_url: string | null
  /** True while the product is published and visible to buyers. */
  product_listed: boolean
}

export interface CommentRow {
  id: string
  user_id: string
  author_name: string | null
  target_type: string
  target_id: string
  body: string
  status: CommentStatus
  /** Top-level comment this reply belongs to; null for top-level comments. */
  parent_id: string | null
  /** Visible replies under a top-level comment; 0 for replies. */
  reply_count: number
  created_at: Date
  updated_at: Date
}

export interface ReviewRow {
  id: string
  user_id: string
  author_name: string | null
  rating: number
  title: string | null
  body: string | null
  status: ReviewStatus
  edited_at: Date | null
  created_at: Date
  updated_at: Date
}

export interface ReviewAggregate {
  review_count: number
  /** null when count < social.min_reviews_for_rating (FR-SOC-009). */
  review_average: number | null
  rating_visible: boolean
}

export interface EngagementSummary {
  like_count: number
  save_count: number
  comment_count: number
  follower_count: number
  review_count: number
  review_average: number | null
  rating_visible: boolean
}

export interface NotificationInput {
  userId: string
  type: string
  title: Record<string, string>
  body?: Record<string, string> | undefined
  link?: string | null
  /** Logical event seed; combined with recipient + UTC day for dedupe. */
  dedupeSeed: string
}

const MIN_REVIEWS_CONFIG_KEY = 'social.min_reviews_for_rating'
const DEFAULT_MIN_REVIEWS = 3

function mapCommentRow(row: Record<string, unknown>): CommentRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    author_name: (row.author_name as string | null) ?? null,
    target_type: row.target_type as string,
    target_id: row.target_id as string,
    body: row.body as string,
    status: row.status as CommentStatus,
    parent_id: (row.parent_id as string | null) ?? null,
    reply_count: Number(row.reply_count ?? 0),
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

/** Visible, non-deleted replies under comment `c`. */
const REPLY_COUNT_SQL = `(SELECT count(*) FROM comments r
  WHERE r.parent_id = c.id AND r.status = 'visible' AND r.deleted_at IS NULL)::int AS reply_count`

const COMMENT_SELECT = `c.id, c.user_id, c.target_type, c.target_id, c.body, c.status, c.parent_id,
  c.created_at, c.updated_at, u.display_name AS author_name, ${REPLY_COUNT_SQL}`

function mapReviewRow(row: Record<string, unknown>): ReviewRow {
  return {
    id: row.id as string,
    user_id: row.user_id as string,
    author_name: (row.author_name as string | null) ?? null,
    rating: Number(row.rating),
    title: (row.title as string | null) ?? null,
    body: (row.body as string | null) ?? null,
    status: row.status as ReviewStatus,
    edited_at: (row.edited_at as Date | null) ?? null,
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

export interface SocialRepository {
  /** Public-visibility gate for a product (mirrors discovery PRODUCT_FROM). */
  findPublicProduct(id: string): Promise<PublicProductGate | null>
  /** Public-visibility gate for a store (active store+vendor; sub-stores
   * gated by feature.substores, same as the public storefront). */
  findPublicStore(id: string): Promise<PublicStoreGate | null>
  /** Public-visibility gate for a post (published + active store/vendor;
   * same invariant as the posts module public feed). */
  findPublicPost(id: string): Promise<{ id: string; store_id: string } | null>
  /** Owning vendor's user id for a store (any status — used for ownership
   * checks like self-review blocking where the store need not be public). */
  findStoreVendorUserId(storeId: string): Promise<string | null>

  followStore(userId: string, storeId: string): Promise<'created' | 'exists'>
  unfollowStore(userId: string, storeId: string): Promise<boolean>
  listFollowing(userId: string, page: number, limit: number): Promise<{ items: FollowedStoreRow[]; total: number }>
  followerCount(storeId: string): Promise<number>

  like(userId: string, targetType: EngagementTargetType, targetId: string): Promise<'created' | 'exists'>
  unlike(userId: string, targetType: EngagementTargetType, targetId: string): Promise<boolean>
  save(userId: string, targetType: EngagementTargetType, targetId: string, folder: string | null): Promise<'created' | 'exists'>
  unsave(userId: string, targetType: EngagementTargetType, targetId: string): Promise<boolean>
  listSaved(userId: string, page: number, limit: number): Promise<{ items: SavedItemRow[]; total: number }>
  likeCount(targetType: string, targetId: string): Promise<number>
  saveCount(targetType: string, targetId: string): Promise<number>

  listComments(targetType: string, targetId: string, page: number, limit: number): Promise<{ items: CommentRow[]; total: number }>
  createComment(userId: string, targetType: string, targetId: string, body: string, parentId?: string | null): Promise<string>
  /** Visible replies of a top-level comment, oldest first. */
  listReplies(parentId: string, page: number, limit: number): Promise<{ items: CommentRow[]; total: number }>
  findComment(id: string): Promise<CommentRow | null>
  updateCommentBody(id: string, body: string): Promise<void>
  setCommentStatus(id: string, status: CommentStatus): Promise<void>
  softDeleteComment(id: string): Promise<void>
  commentCount(targetType: string, targetId: string): Promise<number>

  createProductReview(input: { userId: string; productId: string; rating: number; title: string | null; body: string | null }): Promise<'created' | 'duplicate'>
  createStoreReview(input: { userId: string; storeId: string; rating: number; title: string | null; body: string | null }): Promise<'created' | 'duplicate'>
  findProductReview(id: string, productId: string): Promise<ReviewRow | null>
  findStoreReview(id: string, storeId: string): Promise<ReviewRow | null>
  findOwnProductReview(userId: string, productId: string): Promise<ReviewRow | null>
  findOwnStoreReview(userId: string, storeId: string): Promise<ReviewRow | null>
  updateProductReview(id: string, fields: { rating: number; title: string | null; body: string | null }): Promise<void>
  updateStoreReview(id: string, fields: { rating: number; title: string | null; body: string | null }): Promise<void>
  softDeleteProductReview(id: string): Promise<void>
  softDeleteStoreReview(id: string): Promise<void>
  listProductReviews(productId: string, page: number, limit: number, minRating: number | null): Promise<{ items: ReviewRow[]; total: number }>
  listStoreReviews(storeId: string, page: number, limit: number, minRating: number | null): Promise<{ items: ReviewRow[]; total: number }>
  reviewAggregate(table: 'product' | 'store', id: string): Promise<ReviewAggregate>

  minReviewsForRating(): Promise<number>
  productEngagement(productId: string): Promise<EngagementSummary | null>
  storeEngagement(storeId: string): Promise<EngagementSummary | null>

  /** Vendor owner (vendors.user_id) for a store; null when unknown. */
  vendorOwnerUserIdForStore(storeId: string): Promise<string | null>
  /** The viewer's own like/save/follow state for a batch of targets. */
  viewerState(
    userId: string,
    targets: { productIds: string[]; postIds: string[]; storeIds: string[] },
  ): Promise<{
    liked: { product: string[]; post: string[] }
    saved: { product: string[]; post: string[] }
    following: string[]
  }>
  /** Vendor owner for the store that owns a product. */
  vendorOwnerUserIdForProduct(productId: string): Promise<string | null>
  /** Store slug/name for notification links (any visibility). */
  storeRef(storeId: string): Promise<{ slug: string; name: string } | null>
  productRef(productId: string): Promise<{ slug: string; name: string; store_id: string } | null>

  /** Deduped in-app notification insert (notifications.dedupe_key unique). */
  insertNotification(input: NotificationInput): Promise<void>

  /** User report against a social content row (reports table is generic). */
  insertReport(input: {
    reporterUserId: string
    targetType: string
    targetId: string
    reason: string
    details: string | null
  }): Promise<string>
  /** Append-only audit record for a social-content report submission. */
  insertAudit(input: {
    actorUserId: string
    action: string
    targetType: string
    targetId: string
    metadata: Record<string, unknown>
  }): Promise<void>
  /** Minimal lookup for report validation: any non-deleted comment/review. */
  findReportableContent(
    type: 'comment' | 'product_review' | 'store_review',
    id: string,
  ): Promise<{ id: string; user_id: string; status: string } | null>
  /** Vendor profile id owned by a user (any non-deleted status). */
  vendorIdByUserId(userId: string): Promise<string | null>
  /**
   * BR-0019 reciprocity probe: has `ownerUserId` (the reviewed store's vendor
   * owner) authored a review on any product/store belonging to
   * `reviewerVendorId`? Flag-only signal — never blocks the review.
   */
  hasVendorReviewReciprocity(input: { ownerUserId: string; reviewerVendorId: string }): Promise<boolean>
}

export function createSocialRepository(pool: Pick<Pool, 'query'>): SocialRepository {
  async function minReviewsForRating(): Promise<number> {
    const result = await pool.query<{ value: unknown }>(
      `SELECT value FROM platform_config WHERE key = $1 LIMIT 1`,
      [MIN_REVIEWS_CONFIG_KEY],
    )
    const raw = result.rows[0]?.value
    const parsed = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN
    return Number.isInteger(parsed) && parsed >= 1 ? parsed : DEFAULT_MIN_REVIEWS
  }

  async function reviewAggregate(table: 'product' | 'store', id: string): Promise<ReviewAggregate> {
    const reviewTable = table === 'product' ? 'product_reviews' : 'store_reviews'
    const column = table === 'product' ? 'product_id' : 'store_id'
    const threshold = await minReviewsForRating()
    const result = await pool.query<{ count: string; avg: string | null }>(
      `SELECT count(*)::text AS count,
              round(avg(rating)::numeric, 1)::text AS avg
       FROM ${reviewTable}
       WHERE ${column} = $1 AND status = 'visible' AND deleted_at IS NULL`,
      [id],
    )
    const count = Number(result.rows[0]?.count ?? 0)
    const visible = count >= threshold
    return {
      review_count: count,
      review_average: visible ? Number(result.rows[0]?.avg ?? 0) : null,
      rating_visible: visible,
    }
  }

  return {
    async findPublicProduct(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT p.id, p.slug, p.name, p.store_id,
                s.slug AS store_slug, s.name AS store_name,
                v.user_id AS vendor_user_id
         FROM products p
         JOIN categories cat
           ON cat.id = p.category_id
          AND cat.is_active
          AND cat.is_physical_goods
          AND NOT cat.allows_services
         JOIN stores s
           ON s.id = p.store_id
          AND s.deleted_at IS NULL
          AND s.status = 'active' AND s.visibility = 'published'
         JOIN vendors v
           ON v.id = s.vendor_id
          AND v.deleted_at IS NULL
          AND v.status = 'active'
         WHERE p.id = $1
           AND p.status = 'published'
           AND p.deleted_at IS NULL
         LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        id: row.id as string,
        slug: row.slug as string,
        name: row.name as string,
        store_id: row.store_id as string,
        store_slug: (row.store_slug as string | null) ?? null,
        store_name: (row.store_name as string | null) ?? null,
        vendor_user_id: row.vendor_user_id as string,
      }
    },

    async findPublicPost(id) {
      // Same placement gate as the posts module (migration 0017): a
      // status-only post is public only while its 24-hour window is open.
      const result = await pool.query<{ id: string; store_id: string }>(
        `SELECT p.id, p.store_id
         FROM posts p
         JOIN stores s ON s.id = p.store_id AND s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
         WHERE p.id = $1 AND p.status = 'published' AND p.deleted_at IS NULL
           AND (p.placements && ARRAY['community', 'reels']::text[]
             OR (p.status_expires_at IS NOT NULL AND p.status_expires_at > now()))
         LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : { id: row.id, store_id: row.store_id }
    },

    async findPublicStore(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT s.id, s.slug, s.name, s.is_main,
                s.vendor_id, v.user_id AS vendor_user_id
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL AND v.status = 'active'
         WHERE s.id = $1 AND s.deleted_at IS NULL AND s.status = 'active' AND s.visibility = 'published'
         LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      const gate = {
        id: row.id as string,
        slug: row.slug as string,
        name: row.name as string,
        is_main: Boolean(row.is_main),
        vendor_id: row.vendor_id as string,
        vendor_user_id: row.vendor_user_id as string,
      }
      // Sub-stores are only public when feature.substores is enabled —
      // same gate as the public storefront endpoints.
      if (!gate.is_main) {
        const flag = await pool.query<{ value: unknown }>(
          `SELECT value FROM platform_config WHERE key = 'feature.substores' LIMIT 1`,
        )
        if (flag.rows[0]?.value !== true) return null
      }
      return gate
    },

    async findStoreVendorUserId(storeId) {
      const result = await pool.query<{ user_id: string }>(
        `SELECT v.user_id
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
         WHERE s.id = $1 AND s.deleted_at IS NULL
         LIMIT 1`,
        [storeId],
      )
      return result.rows[0]?.user_id ?? null
    },

    async followStore(userId, storeId) {
      const result = await pool.query(
        `INSERT INTO follows (user_id, store_id)
         VALUES ($1, $2)
         ON CONFLICT (user_id, store_id) WHERE deleted_at IS NULL DO NOTHING
         RETURNING id`,
        [userId, storeId],
      )
      return result.rows.length > 0 ? 'created' : 'exists'
    },

    async unfollowStore(userId, storeId) {
      const result = await pool.query(
        `UPDATE follows SET deleted_at = now()
         WHERE user_id = $1 AND store_id = $2 AND deleted_at IS NULL`,
        [userId, storeId],
      )
      return (result.rowCount ?? 0) > 0
    },

    async listFollowing(userId, page, limit) {
      const where = 'WHERE f.user_id = $1 AND f.deleted_at IS NULL'
      // Count only stores that still exist, as the list below shows them.
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM follows f
         JOIN stores s ON s.id = f.store_id AND s.deleted_at IS NULL
         ${where}`,
        [userId],
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT f.store_id, f.created_at AS followed_at,
                s.slug, s.name,
                logo.secure_url AS logo_url
         FROM follows f
         JOIN stores s ON s.id = f.store_id AND s.deleted_at IS NULL
         LEFT JOIN media_assets logo
           ON logo.id = s.logo_media_id AND logo.status = 'approved' AND logo.deleted_at IS NULL
         ${where}
         ORDER BY f.created_at DESC, f.id DESC
         LIMIT $2 OFFSET $3`,
        [userId, limit, (page - 1) * limit],
      )
      return {
        total,
        items: itemsResult.rows.map((row) => ({
          store_id: row.store_id as string,
          slug: row.slug as string,
          name: row.name as string,
          logo_url: (row.logo_url as string | null) ?? null,
          followed_at: row.followed_at as Date,
        })),
      }
    },

    async followerCount(storeId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM follows
         WHERE store_id = $1 AND deleted_at IS NULL`,
        [storeId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async like(userId, targetType, targetId) {
      const result = await pool.query(
        `INSERT INTO likes (user_id, target_type, target_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, target_type, target_id) WHERE deleted_at IS NULL DO NOTHING
         RETURNING id`,
        [userId, targetType, targetId],
      )
      return result.rows.length > 0 ? 'created' : 'exists'
    },

    async unlike(userId, targetType, targetId) {
      const result = await pool.query(
        `UPDATE likes SET deleted_at = now()
         WHERE user_id = $1 AND target_type = $2 AND target_id = $3 AND deleted_at IS NULL`,
        [userId, targetType, targetId],
      )
      return (result.rowCount ?? 0) > 0
    },

    async save(userId, targetType, targetId, folder) {
      const result = await pool.query(
        `INSERT INTO saves (user_id, target_type, target_id, folder)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (user_id, target_type, target_id) WHERE deleted_at IS NULL DO NOTHING
         RETURNING id`,
        [userId, targetType, targetId, folder],
      )
      return result.rows.length > 0 ? 'created' : 'exists'
    },

    async unsave(userId, targetType, targetId) {
      const result = await pool.query(
        `UPDATE saves SET deleted_at = now()
         WHERE user_id = $1 AND target_type = $2 AND target_id = $3 AND deleted_at IS NULL`,
        [userId, targetType, targetId],
      )
      return (result.rowCount ?? 0) > 0
    },

    async listSaved(userId, page, limit) {
      // Saves of deleted products leave the list and its count. A product that
      // still exists but is not listed stays, shown as unavailable.
      const where = `WHERE s.user_id = $1 AND s.deleted_at IS NULL
        AND (s.target_type <> 'product' OR EXISTS (SELECT 1 FROM products live WHERE live.id = s.target_id AND live.deleted_at IS NULL))`
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM saves s ${where}`,
        [userId],
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT s.id, s.target_type, s.target_id, s.folder, s.created_at,
                p.slug AS product_slug, p.name AS product_name,
                p.price_minor_units, p.currency, p.availability,
                (p.status = 'published') AS product_listed,
                st.slug AS store_slug, st.name AS store_name,
                img.image_url
         FROM saves s
         LEFT JOIN products p
           ON s.target_type = 'product' AND p.id = s.target_id AND p.deleted_at IS NULL
         LEFT JOIN stores st ON st.id = p.store_id AND st.deleted_at IS NULL
         LEFT JOIN LATERAL (
           SELECT ma.secure_url AS image_url
           FROM product_media pm
           JOIN media_assets ma ON ma.id = pm.media_id
           WHERE pm.product_id = p.id
             AND ma.status = 'approved'
             AND ma.deleted_at IS NULL
             AND ma.kind = 'image'
           ORDER BY pm.is_primary DESC, pm.sort_order ASC, pm.created_at ASC
           LIMIT 1
         ) img ON p.id IS NOT NULL
         ${where}
         ORDER BY s.created_at DESC, s.id DESC
         LIMIT $2 OFFSET $3`,
        [userId, limit, (page - 1) * limit],
      )
      return {
        total,
        items: itemsResult.rows.map((row) => ({
          id: row.id as string,
          target_type: row.target_type as string,
          target_id: row.target_id as string,
          folder: (row.folder as string | null) ?? null,
          created_at: row.created_at as Date,
          product_slug: (row.product_slug as string | null) ?? null,
          product_name: (row.product_name as string | null) ?? null,
          store_slug: (row.store_slug as string | null) ?? null,
          store_name: (row.store_name as string | null) ?? null,
          price_minor_units: row.price_minor_units === null || row.price_minor_units === undefined ? null : Number(row.price_minor_units),
          currency: (row.currency as string | null) ?? null,
          availability: (row.availability as string | null) ?? null,
          image_url: (row.image_url as string | null) ?? null,
          product_listed: row.product_listed === true,
        })),
      }
    },

    async likeCount(targetType, targetId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM likes
         WHERE target_type = $1 AND target_id = $2 AND deleted_at IS NULL`,
        [targetType, targetId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async saveCount(targetType, targetId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM saves
         WHERE target_type = $1 AND target_id = $2 AND deleted_at IS NULL`,
        [targetType, targetId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async listComments(targetType, targetId, page, limit) {
      // Top-level comments only; replies are read per thread (0018).
      const where = `WHERE c.target_type = $1 AND c.target_id = $2 AND c.parent_id IS NULL
                     AND c.status = 'visible' AND c.deleted_at IS NULL`
      const params: unknown[] = [targetType, targetId]
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM comments c ${where}`,
        params,
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      params.push(limit, (page - 1) * limit)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT ${COMMENT_SELECT}
         FROM comments c
         LEFT JOIN users u ON u.id = c.user_id AND u.deleted_at IS NULL
         ${where}
         ORDER BY c.created_at DESC, c.id DESC
         LIMIT $3 OFFSET $4`,
        params,
      )
      return { total, items: itemsResult.rows.map(mapCommentRow) }
    },

    async listReplies(parentId, page, limit) {
      const where = `WHERE c.parent_id = $1 AND c.status = 'visible' AND c.deleted_at IS NULL`
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM comments c ${where}`,
        [parentId],
      )
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT ${COMMENT_SELECT}
         FROM comments c
         LEFT JOIN users u ON u.id = c.user_id AND u.deleted_at IS NULL
         ${where}
         ORDER BY c.created_at ASC, c.id ASC
         LIMIT $2 OFFSET $3`,
        [parentId, limit, (page - 1) * limit],
      )
      return { total: Number(countResult.rows[0]?.count ?? 0), items: itemsResult.rows.map(mapCommentRow) }
    },

    async createComment(userId, targetType, targetId, body, parentId = null) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO comments (user_id, target_type, target_id, body, parent_id)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [userId, targetType, targetId, body, parentId],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('comment insert returned no id')
      return id
    },

    async findComment(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${COMMENT_SELECT}
         FROM comments c
         LEFT JOIN users u ON u.id = c.user_id AND u.deleted_at IS NULL
         WHERE c.id = $1 AND c.deleted_at IS NULL
         LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapCommentRow(row)
    },

    async updateCommentBody(id, body) {
      await pool.query(
        `UPDATE comments SET body = $2 WHERE id = $1 AND deleted_at IS NULL`,
        [id, body],
      )
    },

    async setCommentStatus(id, status) {
      await pool.query(
        `UPDATE comments SET status = $2 WHERE id = $1 AND deleted_at IS NULL`,
        [id, status],
      )
    },

    async softDeleteComment(id) {
      await pool.query(
        // Deleting a top-level comment removes its thread too (0018).
        `UPDATE comments SET deleted_at = now()
         WHERE (id = $1 OR parent_id = $1) AND deleted_at IS NULL`,
        [id],
      )
    },

    async commentCount(targetType, targetId) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM comments
         WHERE target_type = $1 AND target_id = $2
           AND status = 'visible' AND deleted_at IS NULL`,
        [targetType, targetId],
      )
      return Number(result.rows[0]?.count ?? 0)
    },

    async createProductReview(input) {
      try {
        const result = await pool.query<{ id: string }>(
          `INSERT INTO product_reviews (user_id, product_id, rating, title, body)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [input.userId, input.productId, input.rating, input.title, input.body],
        )
        return result.rows.length > 0 ? 'created' : 'duplicate'
      } catch (error) {
        if (isUniqueViolation(error)) return 'duplicate'
        throw error
      }
    },

    async createStoreReview(input) {
      try {
        const result = await pool.query<{ id: string }>(
          `INSERT INTO store_reviews (user_id, store_id, rating, title, body)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING id`,
          [input.userId, input.storeId, input.rating, input.title, input.body],
        )
        return result.rows.length > 0 ? 'created' : 'duplicate'
      } catch (error) {
        if (isUniqueViolation(error)) return 'duplicate'
        throw error
      }
    },

    async findProductReview(id, productId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT r.id, r.user_id, r.rating, r.title, r.body, r.status,
                r.edited_at, r.created_at, r.updated_at,
                u.display_name AS author_name
         FROM product_reviews r
         LEFT JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
         WHERE r.id = $1 AND r.product_id = $2 AND r.deleted_at IS NULL
         LIMIT 1`,
        [id, productId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapReviewRow(row)
    },

    async findStoreReview(id, storeId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT r.id, r.user_id, r.rating, r.title, r.body, r.status,
                r.edited_at, r.created_at, r.updated_at,
                u.display_name AS author_name
         FROM store_reviews r
         LEFT JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
         WHERE r.id = $1 AND r.store_id = $2 AND r.deleted_at IS NULL
         LIMIT 1`,
        [id, storeId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapReviewRow(row)
    },

    async findOwnProductReview(userId, productId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT r.id, r.user_id, r.rating, r.title, r.body, r.status,
                r.edited_at, r.created_at, r.updated_at,
                u.display_name AS author_name
         FROM product_reviews r
         LEFT JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
         WHERE r.user_id = $1 AND r.product_id = $2 AND r.deleted_at IS NULL
           AND r.status <> 'removed'
         ORDER BY r.created_at DESC
         LIMIT 1`,
        [userId, productId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapReviewRow(row)
    },

    async findOwnStoreReview(userId, storeId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT r.id, r.user_id, r.rating, r.title, r.body, r.status,
                r.edited_at, r.created_at, r.updated_at,
                u.display_name AS author_name
         FROM store_reviews r
         LEFT JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
         WHERE r.user_id = $1 AND r.store_id = $2 AND r.deleted_at IS NULL
           AND r.status <> 'removed'
         ORDER BY r.created_at DESC
         LIMIT 1`,
        [userId, storeId],
      )
      const row = result.rows[0]
      return row === undefined ? null : mapReviewRow(row)
    },

    async updateProductReview(id, fields) {
      await pool.query(
        `UPDATE product_reviews
         SET rating = $2, title = $3, body = $4, edited_at = now()
         WHERE id = $1 AND deleted_at IS NULL`,
        [id, fields.rating, fields.title, fields.body],
      )
    },

    async updateStoreReview(id, fields) {
      await pool.query(
        `UPDATE store_reviews
         SET rating = $2, title = $3, body = $4, edited_at = now()
         WHERE id = $1 AND deleted_at IS NULL`,
        [id, fields.rating, fields.title, fields.body],
      )
    },

    async softDeleteProductReview(id) {
      await pool.query(
        `UPDATE product_reviews SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      )
    },

    async softDeleteStoreReview(id) {
      await pool.query(
        `UPDATE store_reviews SET deleted_at = now() WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      )
    },

    async listProductReviews(productId, page, limit, minRating) {
      const params: unknown[] = [productId]
      let ratingClause = ''
      if (minRating !== null) {
        params.push(minRating)
        ratingClause = `AND r.rating >= $${params.length}`
      }
      const where = `WHERE r.product_id = $1 AND r.status = 'visible' AND r.deleted_at IS NULL ${ratingClause}`
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM product_reviews r ${where}`,
        params,
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      params.push(limit, (page - 1) * limit)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT r.id, r.user_id, r.rating, r.title, r.body, r.status,
                r.edited_at, r.created_at, r.updated_at,
                u.display_name AS author_name
         FROM product_reviews r
         LEFT JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
         ${where}
         ORDER BY r.created_at DESC, r.id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return { total, items: itemsResult.rows.map(mapReviewRow) }
    },

    async listStoreReviews(storeId, page, limit, minRating) {
      const params: unknown[] = [storeId]
      let ratingClause = ''
      if (minRating !== null) {
        params.push(minRating)
        ratingClause = `AND r.rating >= $${params.length}`
      }
      const where = `WHERE r.store_id = $1 AND r.status = 'visible' AND r.deleted_at IS NULL ${ratingClause}`
      const countResult = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM store_reviews r ${where}`,
        params,
      )
      const total = Number(countResult.rows[0]?.count ?? 0)
      params.push(limit, (page - 1) * limit)
      const itemsResult = await pool.query<Record<string, unknown>>(
        `SELECT r.id, r.user_id, r.rating, r.title, r.body, r.status,
                r.edited_at, r.created_at, r.updated_at,
                u.display_name AS author_name
         FROM store_reviews r
         LEFT JOIN users u ON u.id = r.user_id AND u.deleted_at IS NULL
         ${where}
         ORDER BY r.created_at DESC, r.id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return { total, items: itemsResult.rows.map(mapReviewRow) }
    },

    minReviewsForRating,
    reviewAggregate,

    async productEngagement(productId) {
      const product = await this.findPublicProduct(productId)
      if (product === null) return null
      const [likes, saves, comments, aggregate] = await Promise.all([
        this.likeCount('product', productId),
        this.saveCount('product', productId),
        this.commentCount('product', productId),
        reviewAggregate('product', productId),
      ])
      return {
        like_count: likes,
        save_count: saves,
        comment_count: comments,
        follower_count: 0,
        review_count: aggregate.review_count,
        review_average: aggregate.review_average,
        rating_visible: aggregate.rating_visible,
      }
    },

    async storeEngagement(storeId) {
      const store = await this.findPublicStore(storeId)
      if (store === null) return null
      const [followers, reviews] = await Promise.all([
        this.followerCount(storeId),
        reviewAggregate('store', storeId),
      ])
      return {
        like_count: 0,
        save_count: 0,
        comment_count: 0,
        follower_count: followers,
        review_count: reviews.review_count,
        review_average: reviews.review_average,
        rating_visible: reviews.rating_visible,
      }
    },

    async viewerState(userId, targets) {
      const ids = [...targets.productIds, ...targets.postIds]
      const [likes, saves, follows] = await Promise.all([
        ids.length === 0
          ? Promise.resolve({ rows: [] as { target_type: string; target_id: string }[] })
          : pool.query<{ target_type: string; target_id: string }>(
            `SELECT target_type, target_id FROM likes
             WHERE user_id = $1 AND target_id = ANY($2::uuid[]) AND deleted_at IS NULL`,
            [userId, ids],
          ),
        ids.length === 0
          ? Promise.resolve({ rows: [] as { target_type: string; target_id: string }[] })
          : pool.query<{ target_type: string; target_id: string }>(
            `SELECT target_type, target_id FROM saves
             WHERE user_id = $1 AND target_id = ANY($2::uuid[]) AND deleted_at IS NULL`,
            [userId, ids],
          ),
        targets.storeIds.length === 0
          ? Promise.resolve({ rows: [] as { store_id: string }[] })
          : pool.query<{ store_id: string }>(
            `SELECT store_id FROM follows
             WHERE user_id = $1 AND store_id = ANY($2::uuid[]) AND deleted_at IS NULL`,
            [userId, targets.storeIds],
          ),
      ])
      const pick = (rows: { target_type: string; target_id: string }[], type: string) =>
        [...new Set(rows.filter((row) => row.target_type === type).map((row) => row.target_id))]
      return {
        liked: { product: pick(likes.rows, 'product'), post: pick(likes.rows, 'post') },
        saved: { product: pick(saves.rows, 'product'), post: pick(saves.rows, 'post') },
        following: [...new Set(follows.rows.map((row) => row.store_id))],
      }
    },

    async vendorOwnerUserIdForStore(storeId) {
      const result = await pool.query<{ user_id: string }>(
        `SELECT v.user_id
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
         WHERE s.id = $1 AND s.deleted_at IS NULL
         LIMIT 1`,
        [storeId],
      )
      return result.rows[0]?.user_id ?? null
    },

    async vendorOwnerUserIdForProduct(productId) {
      const result = await pool.query<{ user_id: string }>(
        `SELECT v.user_id
         FROM products p
         JOIN stores s ON s.id = p.store_id AND s.deleted_at IS NULL
         JOIN vendors v ON v.id = s.vendor_id AND v.deleted_at IS NULL
         WHERE p.id = $1 AND p.deleted_at IS NULL
         LIMIT 1`,
        [productId],
      )
      return result.rows[0]?.user_id ?? null
    },

    async storeRef(storeId) {
      const result = await pool.query<{ slug: string; name: string }>(
        `SELECT slug, name FROM stores WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
        [storeId],
      )
      const row = result.rows[0]
      return row === undefined ? null : { slug: row.slug, name: row.name }
    },

    async productRef(productId) {
      const result = await pool.query<{ slug: string; name: string; store_id: string }>(
        `SELECT slug, name, store_id FROM products WHERE id = $1 AND deleted_at IS NULL LIMIT 1`,
        [productId],
      )
      const row = result.rows[0]
      return row === undefined
        ? null
        : { slug: row.slug, name: row.name, store_id: row.store_id }
    },

    async insertNotification(input) {
      // Honor user_profiles.notification_preferences (migration 0014, T9):
      // {"in_app": false} disables all in-app notifications; "disabled_types"
      // mutes specific notification types. Read-only cross-module query.
      const prefs = await pool.query<{ notification_preferences: unknown }>(
        `SELECT notification_preferences FROM user_profiles WHERE user_id = $1`,
        [input.userId],
      )
      const raw = prefs.rows[0]?.notification_preferences
      if (typeof raw === 'object' && raw !== null && !Array.isArray(raw)) {
        const record = raw as Record<string, unknown>
        if (record.in_app === false) return
        if (Array.isArray(record.disabled_types)
          && record.disabled_types.includes(input.type)) return
      }

      const day = new Date().toISOString().slice(0, 10)
      const dedupeKey = createHash('sha256')
        .update(`${input.type}:${input.dedupeSeed}:${input.userId}:${day}`)
        .digest('hex')
      await pool.query(
        `INSERT INTO notifications (user_id, type, title, body, link, dedupe_key)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
        [
          input.userId,
          input.type,
          JSON.stringify(input.title),
          JSON.stringify(input.body ?? {}),
          input.link ?? null,
          dedupeKey,
        ],
      )
    },

    async insertReport(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO reports (reporter_user_id, target_type, target_id, reason, details)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id`,
        [input.reporterUserId, input.targetType, input.targetId, input.reason, input.details],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('report insert returned no id')
      return id
    },

    async insertAudit(input) {
      await pool.query(
        `INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata)
         VALUES ($1, $2, $3, $4, $5::jsonb)`,
        [
          input.actorUserId,
          input.action,
          input.targetType,
          input.targetId,
          JSON.stringify(input.metadata),
        ],
      )
    },

    async findReportableContent(type, id) {
      const table = type === 'comment'
        ? 'comments'
        : type === 'product_review'
          ? 'product_reviews'
          : 'store_reviews'
      const result = await pool.query<Record<string, unknown>>(
        `SELECT id, user_id, status FROM ${table}
         WHERE id = $1 AND deleted_at IS NULL
         LIMIT 1`,
        [id],
      )
      const row = result.rows[0]
      if (row === undefined) return null
      return {
        id: row.id as string,
        user_id: row.user_id as string,
        status: row.status as string,
      }
    },

    async vendorIdByUserId(userId) {
      const result = await pool.query<{ id: string }>(
        `SELECT id FROM vendors
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY created_at
         LIMIT 1`,
        [userId],
      )
      return result.rows[0]?.id ?? null
    },

    async hasVendorReviewReciprocity(input) {
      const result = await pool.query<{ reciprocal: boolean }>(
        `SELECT (
           EXISTS (
             SELECT 1 FROM product_reviews pr
             JOIN products p ON p.id = pr.product_id
             JOIN stores s ON s.id = p.store_id
             WHERE pr.user_id = $1 AND s.vendor_id = $2 AND pr.deleted_at IS NULL
           )
           OR EXISTS (
             SELECT 1 FROM store_reviews sr
             JOIN stores s ON s.id = sr.store_id
             WHERE sr.user_id = $1 AND s.vendor_id = $2 AND sr.deleted_at IS NULL
           )
         ) AS reciprocal`,
        [input.ownerUserId, input.reviewerVendorId],
      )
      return result.rows[0]?.reciprocal === true
    },
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === '23505'
  )
}
