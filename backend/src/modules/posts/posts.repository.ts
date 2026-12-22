import { createHash } from 'node:crypto'
import type { Pool } from 'pg'

/**
 * Data access for the posts module (vendor status updates + reels feed).
 *
 * Owns writes against `posts` and `post_media` (migration 0016). Reuses the
 * existing engagement tables (`likes`, `saves`, `comments`, `notifications`)
 * with target_type='post' — schema-reserved since migration 0005.
 *
 * Documented cross-module READ-ONLY queries (monolith pattern):
 * - `stores`, `vendors`, `users`, `media_assets` — public visibility gates,
 *   ownership resolution, and media joins. The public gate requires an
 *   approved/published post on an active store of an active vendor; anything
 *   else resolves to null (404), never leaking existence.
 * - `user_profiles` — notification preference check before inserting
 *   in-app notifications (same contract as the social module).
 */

export type PostStatus = 'published' | 'hidden' | 'removed'
export type PostMediaKind = 'image' | 'video' | 'other'

export interface PostMediaItem {
  id: string
  kind: PostMediaKind
  url: string | null
  secure_url: string
  mime_type: string | null
  width_px: number | null
  height_px: number | null
  duration_sec: number | null
  sort_order: number
  is_primary: boolean
}

export interface PostRow {
  id: string
  store_id: string
  store_slug: string | null
  store_name: string | null
  store_logo_url: string | null
  body: string
  status: PostStatus
  created_at: Date
  updated_at: Date
  media: PostMediaItem[]
  like_count: number
  save_count: number
  comment_count: number
}

export interface PostCommentRow {
  id: string
  user_id: string
  author_name: string | null
  body: string
  status: string
  created_at: Date
  updated_at: Date
}

export interface ListPostsOptions {
  storeId?: string
  /** When set, only posts having at least one media item of this kind. */
  mediaKind?: PostMediaKind
  page: number
  limit: number
}

export interface PostsRepository {
  listPublished(options: ListPostsOptions): Promise<{ items: PostRow[]; total: number }>
  findPublishedById(id: string): Promise<PostRow | null>
  /** Vendor-scoped lookup (any lifecycle status, non-deleted). */
  findForVendor(storeId: string, postId: string, userId: string): Promise<PostRow | null>
  storeBelongsToUser(storeId: string, userId: string): Promise<boolean>
  /** All non-deleted posts for a vendor-owned store (any status). */
  listVendorPosts(storeId: string, page: number, limit: number): Promise<{ items: PostRow[]; total: number }>
  /** Vendor owner user id for a store (for notifications); null when unknown. */
  findVendorOwnerForStore(storeId: string): Promise<string | null>
  /** Approved media attachable by this user (owner or store-scoped upload). */
  findAttachableMedia(mediaIds: string[], userId: string, storeId: string): Promise<string[]>
  createPost(input: {
    storeId: string
    authorUserId: string
    body: string
    mediaIds: string[]
  }): Promise<PostRow>
  updatePost(input: {
    storeId: string
    postId: string
    body: string
    mediaIds: string[]
  }): Promise<PostRow | null>
  softDeletePost(storeId: string, postId: string): Promise<boolean>
  setPostStatus(storeId: string, postId: string, status: PostStatus): Promise<boolean>

  listComments(postId: string, page: number, limit: number): Promise<{ items: PostCommentRow[]; total: number }>
  createComment(input: { postId: string; userId: string; body: string }): Promise<string>
  insertNotification(input: {
    userId: string
    type: string
    title: Record<string, string>
    body?: Record<string, string>
    link?: string | null
    dedupeSeed: string
  }): Promise<void>
}

/**
 * Public visibility gate: published post + active store + active vendor.
 * Mirrors the discovery/social invariant — non-public resolves to null.
 */
const PUBLIC_POST_FROM = `
  FROM posts p
  JOIN stores s ON s.id = p.store_id
  JOIN vendors v ON v.id = s.vendor_id
  LEFT JOIN media_assets logo
    ON logo.id = s.logo_media_id AND logo.status = 'approved' AND logo.deleted_at IS NULL
  WHERE p.deleted_at IS NULL
    AND p.status = 'published'
    AND s.status = 'active' AND s.deleted_at IS NULL
    AND v.status = 'active' AND v.deleted_at IS NULL
`

const POST_SELECT = `
  SELECT p.id, p.store_id, s.slug AS store_slug, s.name AS store_name,
         logo.secure_url AS store_logo_url,
         p.body, p.status, p.created_at, p.updated_at,
         (SELECT count(*) FROM likes l
           WHERE l.target_type = 'post' AND l.target_id = p.id AND l.deleted_at IS NULL) AS like_count,
         (SELECT count(*) FROM saves sv
           WHERE sv.target_type = 'post' AND sv.target_id = p.id AND sv.deleted_at IS NULL) AS save_count,
         (SELECT count(*) FROM comments c
           WHERE c.target_type = 'post' AND c.target_id = p.id
             AND c.deleted_at IS NULL AND c.status = 'visible') AS comment_count
  ${PUBLIC_POST_FROM}
`

const VENDOR_POST_FROM = `
  FROM posts p
  JOIN stores s ON s.id = p.store_id
  JOIN vendors v ON v.id = s.vendor_id
  WHERE p.deleted_at IS NULL
    AND s.id = $1 AND v.user_id = $2
    AND s.deleted_at IS NULL AND v.deleted_at IS NULL
`

function toMediaItem(row: Record<string, unknown>): PostMediaItem {
  return {
    id: row.id as string,
    kind: row.kind as PostMediaKind,
    url: (row.url as string | null) ?? null,
    secure_url: row.secure_url as string,
    mime_type: (row.mime_type as string | null) ?? null,
    width_px: (row.width_px as number | null) ?? null,
    height_px: (row.height_px as number | null) ?? null,
    duration_sec: row.duration_sec === null || row.duration_sec === undefined
      ? null
      : Number(row.duration_sec),
    sort_order: Number(row.sort_order),
    is_primary: row.is_primary === true,
  }
}

function toPostRow(row: Record<string, unknown>, media: PostMediaItem[]): PostRow {
  return {
    id: row.id as string,
    store_id: row.store_id as string,
    store_slug: (row.store_slug as string | null) ?? null,
    store_name: (row.store_name as string | null) ?? null,
    store_logo_url: (row.store_logo_url as string | null) ?? null,
    body: row.body as string,
    status: row.status as PostStatus,
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
    media,
    like_count: Number(row.like_count ?? 0),
    save_count: Number(row.save_count ?? 0),
    comment_count: Number(row.comment_count ?? 0),
  }
}

async function loadMedia(pool: Pick<Pool, 'query'>, postIds: string[]): Promise<Map<string, PostMediaItem[]>> {
  const map = new Map<string, PostMediaItem[]>()
  if (postIds.length === 0) return map
  const result = await pool.query<Record<string, unknown>>(
    `SELECT pm.post_id, m.id, m.kind, m.url, m.secure_url, m.mime_type,
            m.width_px, m.height_px, m.duration_sec, pm.sort_order, pm.is_primary
     FROM post_media pm
     JOIN media_assets m ON m.id = pm.media_id
     WHERE pm.post_id = ANY($1::uuid[]) AND m.status = 'approved' AND m.deleted_at IS NULL
     ORDER BY pm.post_id, pm.sort_order ASC, pm.created_at ASC`,
    [postIds],
  )
  for (const row of result.rows) {
    const postId = row.post_id as string
    const list = map.get(postId) ?? []
    list.push(toMediaItem(row))
    map.set(postId, list)
  }
  return map
}

export function createPostsRepository(pool: Pick<Pool, 'query' | 'connect'>): PostsRepository {
  async function hydrate(rows: Record<string, unknown>[]): Promise<PostRow[]> {
    const mediaMap = await loadMedia(pool, rows.map((row) => row.id as string))
    return rows.map((row) => toPostRow(row, mediaMap.get(row.id as string) ?? []))
  }

  return {
    async listPublished(options) {
      const clauses: string[] = []
      const params: unknown[] = []
      if (options.storeId !== undefined) {
        params.push(options.storeId)
        clauses.push(`p.store_id = $${params.length}`)
      }
      if (options.mediaKind !== undefined) {
        params.push(options.mediaKind)
        clauses.push(
          `EXISTS (SELECT 1 FROM post_media pmk JOIN media_assets mk ON mk.id = pmk.media_id
            WHERE pmk.post_id = p.id AND mk.kind = $${params.length}
              AND mk.status = 'approved' AND mk.deleted_at IS NULL)`,
        )
      }
      const where = clauses.length === 0 ? '' : `AND ${clauses.join(' AND ')}`
      params.push(options.limit, (options.page - 1) * options.limit)
      const result = await pool.query<Record<string, unknown>>(
        `${POST_SELECT} ${where}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      const countResult = await pool.query<{ total: string }>(
        `SELECT count(*) AS total ${PUBLIC_POST_FROM} ${where}`,
        params.slice(0, -2),
      )
      return { items: await hydrate(result.rows), total: Number(countResult.rows[0]?.total ?? 0) }
    },

    async findPublishedById(id) {
      const result = await pool.query<Record<string, unknown>>(
        `${POST_SELECT} AND p.id = $1 LIMIT 1`,
        [id],
      )
      const rows = await hydrate(result.rows)
      return rows[0] ?? null
    },

    async findForVendor(storeId, postId, userId) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT p.id, p.store_id, s.slug AS store_slug, s.name AS store_name,
                NULL AS store_logo_url,
                p.body, p.status, p.created_at, p.updated_at,
                0 AS like_count, 0 AS save_count, 0 AS comment_count
         ${VENDOR_POST_FROM} AND p.id = $3
         LIMIT 1`,
        [storeId, userId, postId],
      )
      const rows = await hydrate(result.rows)
      return rows[0] ?? null
    },

    async storeBelongsToUser(storeId, userId) {
      const result = await pool.query<{ id: string }>(
        `SELECT s.id FROM stores s
         JOIN vendors v ON v.id = s.vendor_id
         WHERE s.id = $1 AND v.user_id = $2
           AND s.deleted_at IS NULL AND v.deleted_at IS NULL
         LIMIT 1`,
        [storeId, userId],
      )
      return result.rows.length > 0
    },

    async listVendorPosts(storeId, page, limit) {
      const where = `WHERE p.store_id = $1 AND p.deleted_at IS NULL`
      const result = await pool.query<Record<string, unknown>>(
        `SELECT p.id, p.store_id, s.slug AS store_slug, s.name AS store_name,
                NULL AS store_logo_url,
                p.body, p.status, p.created_at, p.updated_at,
                (SELECT count(*) FROM likes l
                  WHERE l.target_type = 'post' AND l.target_id = p.id AND l.deleted_at IS NULL) AS like_count,
                (SELECT count(*) FROM saves sv
                  WHERE sv.target_type = 'post' AND sv.target_id = p.id AND sv.deleted_at IS NULL) AS save_count,
                (SELECT count(*) FROM comments c
                  WHERE c.target_type = 'post' AND c.target_id = p.id
                    AND c.deleted_at IS NULL AND c.status = 'visible') AS comment_count
         FROM posts p
         JOIN stores s ON s.id = p.store_id
         ${where}
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $2 OFFSET $3`,
        [storeId, limit, (page - 1) * limit],
      )
      const countResult = await pool.query<{ total: string }>(
        `SELECT count(*) AS total FROM posts p ${where}`,
        [storeId],
      )
      return { items: await hydrate(result.rows), total: Number(countResult.rows[0]?.total ?? 0) }
    },

    async findVendorOwnerForStore(storeId) {
      const result = await pool.query<{ user_id: string }>(
        `SELECT v.user_id FROM stores s
         JOIN vendors v ON v.id = s.vendor_id
         WHERE s.id = $1 AND s.deleted_at IS NULL AND v.deleted_at IS NULL
         LIMIT 1`,
        [storeId],
      )
      return result.rows[0]?.user_id ?? null
    },

    async findAttachableMedia(mediaIds, userId, storeId) {
      if (mediaIds.length === 0) return []
      const result = await pool.query<{ id: string }>(
        `SELECT id FROM media_assets
         WHERE id = ANY($1::uuid[]) AND status = 'approved' AND deleted_at IS NULL
           AND (owner_user_id = $2 OR store_id = $3)`,
        [mediaIds, userId, storeId],
      )
      return result.rows.map((row) => row.id)
    },

    async createPost(input) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const inserted = await client.query<Record<string, unknown>>(
          `INSERT INTO posts (store_id, author_user_id, body, status)
           VALUES ($1, $2, $3, 'published')
           RETURNING id`,
          [input.storeId, input.authorUserId, input.body],
        )
        const postId = inserted.rows[0]?.id as string
        for (const [index, mediaId] of input.mediaIds.entries()) {
          await client.query(
            `INSERT INTO post_media (post_id, media_id, sort_order, is_primary)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (post_id, media_id) DO NOTHING`,
            [postId, mediaId, index, index === 0],
          )
        }
        await client.query('COMMIT')
        const post = await this.findPublishedById(postId)
        if (post === null) throw new Error('post insert returned no public row')
        return post
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },

    async updatePost(input) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const updated = await client.query<{ id: string }>(
          `UPDATE posts SET body = $3
           WHERE id = $1 AND store_id = $2 AND deleted_at IS NULL
           RETURNING id`,
          [input.postId, input.storeId, input.body],
        )
        if (updated.rows.length === 0) {
          await client.query('ROLLBACK')
          return null
        }
        await client.query(`DELETE FROM post_media WHERE post_id = $1`, [input.postId])
        for (const [index, mediaId] of input.mediaIds.entries()) {
          await client.query(
            `INSERT INTO post_media (post_id, media_id, sort_order, is_primary)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (post_id, media_id) DO NOTHING`,
            [input.postId, mediaId, index, index === 0],
          )
        }
        await client.query('COMMIT')
        return await this.findPublishedById(input.postId)
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },

    async softDeletePost(storeId, postId) {
      const result = await pool.query(
        `UPDATE posts SET deleted_at = now()
         WHERE id = $1 AND store_id = $2 AND deleted_at IS NULL`,
        [postId, storeId],
      )
      return (result.rowCount ?? 0) > 0
    },

    async setPostStatus(storeId, postId, status) {
      const result = await pool.query(
        `UPDATE posts SET status = $3
         WHERE id = $1 AND store_id = $2 AND deleted_at IS NULL`,
        [postId, storeId, status],
      )
      return (result.rowCount ?? 0) > 0
    },

    async listComments(postId, page, limit) {
      const where = `WHERE c.target_type = 'post' AND c.target_id = $1
        AND c.deleted_at IS NULL AND c.status = 'visible'`
      const result = await pool.query<Record<string, unknown>>(
        `SELECT c.id, c.user_id, u.display_name AS author_name, c.body, c.status,
                c.created_at, c.updated_at
         FROM comments c
         LEFT JOIN users u ON u.id = c.user_id
         ${where}
         ORDER BY c.created_at ASC
         LIMIT $2 OFFSET $3`,
        [postId, limit, (page - 1) * limit],
      )
      const countResult = await pool.query<{ total: string }>(
        `SELECT count(*) AS total FROM comments c ${where}`,
        [postId],
      )
      return {
        items: result.rows.map((row) => ({
          id: row.id as string,
          user_id: row.user_id as string,
          author_name: (row.author_name as string | null) ?? null,
          body: row.body as string,
          status: row.status as string,
          created_at: row.created_at as Date,
          updated_at: row.updated_at as Date,
        })),
        total: Number(countResult.rows[0]?.total ?? 0),
      }
    },

    async createComment(input) {
      const result = await pool.query<{ id: string }>(
        `INSERT INTO comments (user_id, target_type, target_id, body)
         VALUES ($1, 'post', $2, $3)
         RETURNING id`,
        [input.userId, input.postId, input.body],
      )
      const id = result.rows[0]?.id
      if (id === undefined) throw new Error('comment insert returned no id')
      return id
    },

    async insertNotification(input) {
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
  }
}
