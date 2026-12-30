import type { Pool } from 'pg'

/**
 * Media module repository (task T10).
 *
 * Owns `media_assets` rows created through the upload flow. Cross-module
 * access is read-only SQL only (same monolith pattern as catalogue):
 * - `stores`/`vendors`: verifies an optional store_id belongs to the
 *   confirming user's vendor before stamping it on the asset.
 * - `product_media`: read-only count for owner visibility.
 * - `audit_log`: append-only moderation/delete history.
 */

export type MediaStatus = 'pending' | 'approved' | 'rejected' | 'removed'
export type MediaKind = 'image' | 'video' | 'other'

export interface MediaAssetRecord {
  id: string
  provider: string
  provider_public_id: string
  url: string | null
  secure_url: string
  owner_user_id: string | null
  store_id: string | null
  kind: MediaKind
  mime_type: string | null
  width_px: number | null
  height_px: number | null
  file_size_bytes: number | null
  status: MediaStatus
  rights_attested: boolean
  rights_attested_at: Date | null
  moderation_reason: string | null
  created_at: Date
  updated_at: Date
}

export interface CreateMediaAssetInput {
  provider: string
  providerPublicId: string
  url: string | null
  secureUrl: string
  ownerUserId: string
  storeId: string | null
  kind: MediaKind
  mimeType: string | null
  widthPx: number | null
  heightPx: number | null
  fileSizeBytes: number | null
  durationSec?: number | null
  status: MediaStatus
}

export interface MediaListOptions {
  status?: MediaStatus | undefined
  limit: number
  offset: number
}

export interface AuditEntryInput {
  actorUserId: string | null
  action: string
  targetType: string
  targetId?: string | null
  metadata?: Record<string, unknown>
}

export interface MediaRepository {
  createMediaAsset(input: CreateMediaAssetInput): Promise<MediaAssetRecord>
  findMediaAssetById(id: string): Promise<MediaAssetRecord | null>
  listMediaAssetsByOwner(userId: string, options: MediaListOptions): Promise<MediaAssetRecord[]>
  listMediaAssetsForModeration(options: MediaListOptions): Promise<MediaAssetRecord[]>
  /** How many live assets the moderation queue holds for a status (all when undefined). */
  countMediaAssetsForModeration(status: MediaStatus | undefined): Promise<number>
  /** Returns true when the store exists, is live, and belongs to the user's vendor. */
  storeBelongsToUser(storeId: string, userId: string): Promise<boolean>
  /** Sets status + moderation_reason; returns the updated row or null. */
  updateMediaStatus(id: string, status: MediaStatus, moderationReason: string | null): Promise<MediaAssetRecord | null>
  /** Owner/moderator soft delete: status='removed' + deleted_at. Returns row or null. */
  softDeleteMediaAsset(id: string): Promise<MediaAssetRecord | null>
  countLinkedProducts(mediaId: string): Promise<number>
  insertAudit(input: AuditEntryInput): Promise<void>
}

const ASSET_COLUMNS = `
  id, provider, provider_public_id, url, secure_url, owner_user_id, store_id,
  kind, mime_type, width_px, height_px, file_size_bytes, status,
  rights_attested, rights_attested_at, moderation_reason,
  created_at, updated_at
`

function toRecord(row: Record<string, unknown>): MediaAssetRecord {
  return {
    id: row.id as string,
    provider: row.provider as string,
    provider_public_id: row.provider_public_id as string,
    url: (row.url as string | null) ?? null,
    secure_url: row.secure_url as string,
    owner_user_id: (row.owner_user_id as string | null) ?? null,
    store_id: (row.store_id as string | null) ?? null,
    kind: row.kind as MediaKind,
    mime_type: (row.mime_type as string | null) ?? null,
    width_px: (row.width_px as number | null) ?? null,
    height_px: (row.height_px as number | null) ?? null,
    file_size_bytes: row.file_size_bytes === null || row.file_size_bytes === undefined
      ? null
      : Number(row.file_size_bytes),
    status: row.status as MediaStatus,
    rights_attested: row.rights_attested === true,
    rights_attested_at: (row.rights_attested_at as Date | null) ?? null,
    moderation_reason: (row.moderation_reason as string | null) ?? null,
    created_at: row.created_at as Date,
    updated_at: row.updated_at as Date,
  }
}

export function createMediaRepository(pool: Pick<Pool, 'query'>): MediaRepository {
  return {
    async createMediaAsset(input) {
      const result = await pool.query<Record<string, unknown>>(
        `INSERT INTO media_assets (
           provider, provider_public_id, url, secure_url, owner_user_id, store_id,
           kind, mime_type, width_px, height_px, duration_sec, file_size_bytes, status,
           rights_attested, rights_attested_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,true,now())
         RETURNING ${ASSET_COLUMNS}`,
        [
          input.provider,
          input.providerPublicId,
          input.url,
          input.secureUrl,
          input.ownerUserId,
          input.storeId,
          input.kind,
          input.mimeType,
          input.widthPx,
          input.heightPx,
          input.durationSec ?? null,
          input.fileSizeBytes,
          input.status,
        ],
      )
      const row = result.rows[0]
      if (row === undefined) throw new Error('media_assets insert returned no row')
      return toRecord(row)
    },

    async findMediaAssetById(id) {
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${ASSET_COLUMNS} FROM media_assets WHERE id = $1 AND deleted_at IS NULL`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : toRecord(row)
    },

    async listMediaAssetsByOwner(userId, options) {
      // Owners see every lifecycle state including 'removed' (soft-deleted)
      // rows — "my uploads, any status" per the task contract.
      const clauses = ['owner_user_id = $1']
      const params: unknown[] = [userId]
      if (options.status !== undefined) {
        params.push(options.status)
        clauses.push(`status = $${params.length}`)
      }
      params.push(options.limit, options.offset)
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${ASSET_COLUMNS} FROM media_assets
         WHERE ${clauses.join(' AND ')}
         ORDER BY created_at DESC, id DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return result.rows.map(toRecord)
    },

    async listMediaAssetsForModeration(options) {
      const clauses = ['deleted_at IS NULL']
      const params: unknown[] = []
      if (options.status !== undefined) {
        params.push(options.status)
        clauses.push(`status = $${params.length}`)
      }
      params.push(options.limit, options.offset)
      const result = await pool.query<Record<string, unknown>>(
        `SELECT ${ASSET_COLUMNS} FROM media_assets
         WHERE ${clauses.join(' AND ')}
         ORDER BY created_at ASC, id ASC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      )
      return result.rows.map(toRecord)
    },

    async countMediaAssetsForModeration(status) {
      const result = await pool.query<{ count: string }>(
        `SELECT count(*)::text AS count FROM media_assets
         WHERE deleted_at IS NULL${status === undefined ? '' : ' AND status = $1'}`,
        status === undefined ? [] : [status],
      )
      return Number(result.rows[0]?.count ?? '0')
    },

    async storeBelongsToUser(storeId, userId) {
      const result = await pool.query<{ id: string }>(
        `SELECT s.id
         FROM stores s
         JOIN vendors v ON v.id = s.vendor_id
         WHERE s.id = $1 AND v.user_id = $2
           AND s.deleted_at IS NULL AND v.deleted_at IS NULL
         LIMIT 1`,
        [storeId, userId],
      )
      return result.rows.length > 0
    },

    async updateMediaStatus(id, status, moderationReason) {
      const result = await pool.query<Record<string, unknown>>(
        `UPDATE media_assets
         SET status = $2, moderation_reason = $3
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING ${ASSET_COLUMNS}`,
        [id, status, moderationReason],
      )
      const row = result.rows[0]
      return row === undefined ? null : toRecord(row)
    },

    async softDeleteMediaAsset(id) {
      const result = await pool.query<Record<string, unknown>>(
        `UPDATE media_assets
         SET status = 'removed', deleted_at = now()
         WHERE id = $1 AND deleted_at IS NULL
         RETURNING ${ASSET_COLUMNS}`,
        [id],
      )
      const row = result.rows[0]
      return row === undefined ? null : toRecord(row)
    },

    async countLinkedProducts(mediaId) {
      const result = await pool.query<{ count: string }>(
        'SELECT count(*)::text AS count FROM product_media WHERE media_id = $1',
        [mediaId],
      )
      return Number(result.rows[0]?.count ?? '0')
    },

    async insertAudit(input) {
      await pool.query(
        `INSERT INTO audit_log (actor_user_id, action, target_type, target_id, metadata)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          input.actorUserId,
          input.action,
          input.targetType,
          input.targetId ?? null,
          JSON.stringify(input.metadata ?? {}),
        ],
      )
    },
  }
}
