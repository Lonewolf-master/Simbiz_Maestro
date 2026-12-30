import type { Request, Response } from 'express'
import { collectMatchingIds, readBulkTarget, readReason } from '../../platform/http/bulk.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type { MediaProvider, UploadTicket } from './media.provider.ts'
import type { MediaRepository, MediaStatus } from './media.repository.ts'
import { mediaAssetView, publicMediaView } from './media.view.ts'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Cloudinary public_ids allow letters, digits, '_', '-', '/', '.', and folders.
const PUBLIC_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_\-/.]{0,199}$/
const MEDIA_STATUSES: readonly MediaStatus[] = ['pending', 'approved', 'rejected', 'removed']
const ALLOWED_CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
])
const ALLOWED_VIDEO_CONTENT_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
])
// Reels/video uploads get a larger cap than images (still bounded; binaries
// go straight to the provider, never through this API).
const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024
const UPLOAD_KINDS = new Set(['image', 'video'])
// Containers and encoders round a little: a phone clip shown as 0:30 can be
// 30.04 s long, so the limit allows half a second over (DEC-0037).
const VIDEO_DURATION_TOLERANCE_SECONDS = 0.5
const MAX_FILENAME_LENGTH = 255
const MAX_REASON_LENGTH = 500
const DEFAULT_LIST_LIMIT = 50
const MAX_LIST_LIMIT = 100

export interface MediaControllerDeps {
  repository: MediaRepository
  provider: MediaProvider
  maxUploadBytes: number
  uploadTtlSeconds: number
  /** Longest accepted video in seconds (posts and statuses, DEC-0037). */
  maxVideoSeconds: number
  autoApprove: boolean
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function createMediaController(deps: MediaControllerDeps) {
  const { repository, provider, maxUploadBytes, uploadTtlSeconds, maxVideoSeconds, autoApprove } = deps

  function videoTooLong(durationSec: number): boolean {
    return durationSec > maxVideoSeconds + VIDEO_DURATION_TOLERANCE_SECONDS
  }

  function videoTooLongMessage(durationSec: number): string {
    return `Videos can be at most ${maxVideoSeconds} seconds long. This one is ${durationSec.toFixed(1)} seconds.`
  }

  function sendError(response: Response, request: Request, status: number, code: string, message: string) {
    sendApiError(response, status, code, message, request.requestId)
  }

  function authUserId(request: Request): string | null {
    return request.auth?.userId ?? null
  }

  async function audit(
    actorUserId: string | null,
    action: string,
    targetId: string | null,
    metadata: Record<string, unknown> = {},
  ) {
    try {
      await repository.insertAudit({ actorUserId, action, targetType: 'media_asset', targetId, metadata })
    } catch (error) {
      // Audit must not fail the request; logged structurally by the caller path.
      console.warn(JSON.stringify({
        event: 'media_audit_failed',
        action,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      }))
    }
  }

  function uploadTicketView(ticket: UploadTicket) {
    return {
      provider: ticket.provider,
      public_id: ticket.publicId,
      upload_url: ticket.uploadUrl,
      params: ticket.params,
      expires_at: ticket.expiresAt.toISOString(),
    }
  }

  // ------------------------------------------------------------------
  // POST /media/upload-url — issue a signed upload ticket
  // ------------------------------------------------------------------

  async function createUploadUrl(request: Request, response: Response) {
    const userId = authUserId(request)
    if (userId === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return
    }

    const body = (request.body ?? {}) as Record<string, unknown>
    if (!isPlainObject(body)) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'Request body must be a JSON object.')
      return
    }

    // SRS FR-MEDIA-005: the uploader must explicitly confirm they hold the
    // rights to the media. No implicit consent.
    if (body.rights_confirmed !== true) {
      sendError(response, request, 400, 'RIGHTS_NOT_CONFIRMED', 'rights_confirmed must be true to attest media rights.')
      return
    }

    const kind = body.kind
    if (typeof kind !== 'string' || !UPLOAD_KINDS.has(kind)) {
      sendError(response, request, 400, 'VALIDATION_ERROR', "kind must be 'image' or 'video'.")
      return
    }
    const uploadKind = kind as 'image' | 'video'

    const filename = body.filename
    if (typeof filename !== 'string' || filename.trim() === '' || filename.length > MAX_FILENAME_LENGTH) {
      sendError(response, request, 400, 'VALIDATION_ERROR', `filename must be a non-empty string of at most ${MAX_FILENAME_LENGTH} characters.`)
      return
    }

    const contentType = body.content_type
    const allowedTypes = uploadKind === 'video' ? ALLOWED_VIDEO_CONTENT_TYPES : ALLOWED_CONTENT_TYPES
    if (typeof contentType !== 'string' || !allowedTypes.has(contentType)) {
      sendError(response, request, 400, 'VALIDATION_ERROR', `content_type must be one of: ${[...allowedTypes].join(', ')}.`)
      return
    }

    const bytes = body.bytes
    if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 1) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'bytes must be a positive integer.')
      return
    }
    const byteCap = uploadKind === 'video' ? Math.max(maxUploadBytes, MAX_VIDEO_UPLOAD_BYTES) : maxUploadBytes
    if (bytes > byteCap) {
      sendError(response, request, 400, 'PAYLOAD_TOO_LARGE', `File exceeds the maximum upload size of ${byteCap} bytes.`)
      return
    }

    // Optional client-measured video length: lets an over-long video fail
    // before it is uploaded. Not trusted — confirm re-checks the length the
    // provider measured.
    let durationSec: number | null = null
    if (body.duration_sec !== undefined && body.duration_sec !== null) {
      if (typeof body.duration_sec !== 'number' || !Number.isFinite(body.duration_sec) || body.duration_sec < 0) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'duration_sec must be a non-negative number of seconds.')
        return
      }
      durationSec = body.duration_sec
    }
    if (uploadKind === 'video' && durationSec !== null && videoTooLong(durationSec)) {
      sendError(response, request, 400, 'VIDEO_TOO_LONG', videoTooLongMessage(durationSec))
      return
    }

    try {
      const ticket = await provider.createUploadTicket(
        { kind: uploadKind, filename: filename.trim(), contentType, bytes, durationSec },
        uploadTtlSeconds,
      )
      response.status(200).json({
        ...uploadTicketView(ticket),
        kind: uploadKind,
        content_type: contentType,
        max_bytes: byteCap,
        ...(uploadKind === 'video' ? { max_duration_sec: maxVideoSeconds } : {}),
      })
    } catch (error) {
      console.error(JSON.stringify({
        event: 'media_upload_ticket_failed',
        provider: provider.name,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      }))
      sendError(response, request, 502, 'MEDIA_PROVIDER_ERROR', 'The media provider could not issue an upload ticket.')
    }
  }

  // ------------------------------------------------------------------
  // POST /media/confirm — register an uploaded asset (moderation pending)
  // ------------------------------------------------------------------

  async function confirmUpload(request: Request, response: Response) {
    const userId = authUserId(request)
    if (userId === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return
    }

    const body = (request.body ?? {}) as Record<string, unknown>
    if (!isPlainObject(body)) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'Request body must be a JSON object.')
      return
    }

    const publicId = body.public_id
    if (typeof publicId !== 'string' || !PUBLIC_ID_PATTERN.test(publicId)) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'public_id must be a non-empty provider asset identifier.')
      return
    }
    // Only ids this API issued (its own folder) can be registered, so other
    // assets in the same provider account can never be claimed.
    if (!publicId.startsWith(provider.publicIdPrefix)) {
      sendError(response, request, 404, 'UPLOAD_NOT_FOUND', 'No uploaded asset was found for the given public_id.')
      return
    }

    // Optional kind hint selects the provider resource type for verification.
    // Defaults to 'image' for backward compatibility with image-only clients.
    let confirmKind: 'image' | 'video' = 'image'
    if (body.kind !== undefined && body.kind !== null) {
      if (typeof body.kind !== 'string' || !UPLOAD_KINDS.has(body.kind)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', "kind must be 'image' or 'video'.")
        return
      }
      confirmKind = body.kind as 'image' | 'video'
    }

    let storeId: string | null = null
    if (body.store_id !== undefined && body.store_id !== null) {
      if (typeof body.store_id !== 'string' || !UUID_PATTERN.test(body.store_id)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'store_id must be a UUID when provided.')
        return
      }
      // Ownership is verified against stores→vendors→users (read-only cross-
      // module SQL). Foreign or missing stores resolve to 404, not 403.
      if (!(await repository.storeBelongsToUser(body.store_id, userId))) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      storeId = body.store_id
    }

    let verified
    try {
      verified = await provider.verifyAsset(publicId, confirmKind)
    } catch (error) {
      console.error(JSON.stringify({
        event: 'media_verify_failed',
        provider: provider.name,
        errorType: error instanceof Error ? error.name : 'UnknownError',
      }))
      sendError(response, request, 502, 'MEDIA_PROVIDER_ERROR', 'The media provider could not verify the upload.')
      return
    }
    if (verified === null || verified.secureUrl === '') {
      sendError(response, request, 404, 'UPLOAD_NOT_FOUND', 'No uploaded asset was found for the given public_id.')
      return
    }

    // Video length limit, on the provider's own measurement (DEC-0037). A
    // rejected video is removed from the provider so it is not left behind.
    if (verified.kind === 'video') {
      if (verified.durationSec === null && provider.name === 'cloudinary') {
        await provider.destroyAsset(verified.publicId, 'video')
        sendError(response, request, 400, 'VIDEO_DURATION_UNKNOWN', 'The length of this video could not be read. Try an MP4 or WebM file.')
        return
      }
      if (verified.durationSec !== null && videoTooLong(verified.durationSec)) {
        await provider.destroyAsset(verified.publicId, 'video')
        await audit(userId, 'media.video_too_long', null, {
          provider: provider.name,
          duration_sec: verified.durationSec,
          max_duration_sec: maxVideoSeconds,
        })
        sendError(response, request, 400, 'VIDEO_TOO_LONG', videoTooLongMessage(verified.durationSec))
        return
      }
    }

    const status: MediaStatus = autoApprove ? 'approved' : 'pending'
    try {
      const asset = await repository.createMediaAsset({
        provider: provider.name,
        providerPublicId: verified.publicId,
        url: verified.url,
        secureUrl: verified.secureUrl,
        ownerUserId: userId,
        storeId,
        kind: verified.kind,
        mimeType: verified.format === null
          ? null
          : `${verified.kind}/${verified.format === 'jpg' ? 'jpeg' : verified.format === 'qt' || verified.format === 'mov' ? 'quicktime' : verified.format}`,
        widthPx: verified.widthPx,
        heightPx: verified.heightPx,
        fileSizeBytes: verified.bytes,
        durationSec: verified.durationSec,
        status,
      })
      await audit(userId, 'media.upload_confirmed', asset.id, {
        provider: provider.name,
        status: asset.status,
        store_id: storeId,
      })
      response.status(201).json({ media: mediaAssetView(asset) })
    } catch (error) {
      // UNIQUE (provider, provider_public_id) → duplicate confirm.
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        sendError(response, request, 409, 'MEDIA_ALREADY_REGISTERED', 'This upload has already been registered.')
        return
      }
      throw error
    }
  }

  // ------------------------------------------------------------------
  // GET /media/mine — caller's own uploads, any status
  // ------------------------------------------------------------------

  async function listMine(request: Request, response: Response) {
    const userId = authUserId(request)
    if (userId === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return
    }

    const statusParam = request.query.status
    let status: MediaStatus | undefined
    if (statusParam !== undefined) {
      if (typeof statusParam !== 'string' || !MEDIA_STATUSES.includes(statusParam as MediaStatus)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `status must be one of: ${MEDIA_STATUSES.join(', ')}.`)
        return
      }
      status = statusParam as MediaStatus
    }

    const limit = parseBoundedInt(request.query.limit, DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT)
    const offset = parseBoundedInt(request.query.offset, 0, Number.MAX_SAFE_INTEGER)
    if (limit === null || offset === null) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'limit/offset must be non-negative integers within bounds.')
      return
    }

    const items = await repository.listMediaAssetsByOwner(userId, { status, limit, offset })
    response.status(200).json({ items: items.map(mediaAssetView) })
  }

  // ------------------------------------------------------------------
  // GET /media/:id — public metadata for approved assets only
  // ------------------------------------------------------------------

  async function getPublic(request: Request, response: Response) {
    const id = request.params.id
    if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }
    const asset = await repository.findMediaAssetById(id)
    // Pending/rejected/removed assets are indistinguishable from missing ones.
    if (asset === null || asset.status !== 'approved') {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }
    response.status(200).json({ media: publicMediaView(asset) })
  }

  // ------------------------------------------------------------------
  // DELETE /media/:id — owner (or media.moderate) soft delete
  // ------------------------------------------------------------------

  async function remove(request: Request, response: Response) {
    const userId = authUserId(request)
    if (userId === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return
    }
    const id = request.params.id
    if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }

    const asset = await repository.findMediaAssetById(id)
    if (asset === null) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }

    const isOwner = asset.owner_user_id === userId
    const isModerator = !isOwner && request.auth?.permissions.includes('media.moderate') === true
    if (!isOwner && !isModerator) {
      // Do not leak existence of other users' assets.
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }

    const removed = await repository.softDeleteMediaAsset(id)
    if (removed === null) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }

    const linkedCount = await repository.countLinkedProducts(id)
    await audit(userId, 'media.deleted', id, {
      provider: asset.provider,
      by_owner: isOwner,
      linked_products: linkedCount,
    })

    // Best-effort remote cleanup; never fails the request.
    await provider.destroyAsset(asset.provider_public_id, asset.kind === 'video' ? 'video' : 'image')

    response.status(200).json({ media: mediaAssetView(removed) })
  }

  // ------------------------------------------------------------------
  // GET /admin/media — moderation queue (media.moderate)
  // ------------------------------------------------------------------

  async function listForModeration(request: Request, response: Response) {
    const statusParam = request.query.status
    let status: MediaStatus | undefined
    if (statusParam !== undefined) {
      if (typeof statusParam !== 'string' || !MEDIA_STATUSES.includes(statusParam as MediaStatus)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `status must be one of: ${MEDIA_STATUSES.join(', ')}.`)
        return
      }
      status = statusParam as MediaStatus
    }
    const limit = parseBoundedInt(request.query.limit, DEFAULT_LIST_LIMIT, MAX_LIST_LIMIT)
    const offset = parseBoundedInt(request.query.offset, 0, Number.MAX_SAFE_INTEGER)
    if (limit === null || offset === null) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'limit/offset must be non-negative integers within bounds.')
      return
    }
    const [items, total] = await Promise.all([
      repository.listMediaAssetsForModeration({ status, limit, offset }),
      repository.countMediaAssetsForModeration(status),
    ])
    response.status(200).json({ items: items.map(mediaAssetView), total })
  }

  // ------------------------------------------------------------------
  // POST /admin/media/delete — delete several assets (DEC-0055)
  // ------------------------------------------------------------------

  async function deleteForModeration(request: Request, response: Response) {
    const moderatorId = authUserId(request)
    if (moderatorId === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return
    }
    const body = (request.body ?? {}) as Record<string, unknown>
    const target = readBulkTarget(body)
    if ('error' in target) {
      sendError(response, request, 400, 'VALIDATION_ERROR', target.error)
      return
    }
    const reason = readReason(body)
    if ('error' in reason) {
      sendError(response, request, 400, 'VALIDATION_ERROR', reason.error)
      return
    }
    // Every file the review list shows with its status filter (DEC-0060).
    let ids: { ids: string[] }
    if ('all' in target) {
      const statusFilter = target.all.filters.status
      if (statusFilter !== undefined && !MEDIA_STATUSES.includes(statusFilter as MediaStatus)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `filters.status must be one of: ${MEDIA_STATUSES.join(', ')}.`)
        return
      }
      const status = statusFilter as MediaStatus | undefined
      const found = await collectMatchingIds(target.all, async (page, limit) => {
        const [items, total] = await Promise.all([
          repository.listMediaAssetsForModeration({ status, limit, offset: (page - 1) * limit }),
          repository.countMediaAssetsForModeration(status),
        ])
        return { ids: items.map((asset) => asset.id), total }
      })
      if ('code' in found) {
        sendError(response, request, found.status, found.code, found.message)
        return
      }
      ids = found
    } else {
      ids = target
    }
    const deleted: string[] = []
    const skipped: { id: string; reason: string }[] = []
    const cleanup: { publicId: string; kind: 'image' | 'video' }[] = []
    for (const id of ids.ids) {
      const asset = await repository.findMediaAssetById(id)
      const removed = asset === null ? null : await repository.softDeleteMediaAsset(id)
      if (asset === null || removed === null) {
        skipped.push({ id, reason: 'This file no longer exists.' })
        continue
      }
      deleted.push(id)
      const linkedCount = await repository.countLinkedProducts(id)
      await audit(moderatorId, 'media.deleted', id, { provider: asset.provider, by_owner: false, by: 'admin', reason: reason.reason, linked_products: linkedCount })
      cleanup.push({ publicId: asset.provider_public_id, kind: asset.kind === 'video' ? 'video' : 'image' })
    }
    response.status(200).json({ deleted, skipped })
    // Best-effort remote cleanup after answering, four at a time, so a large
    // delete does not wait on the media host; it never fails the request.
    void (async () => {
      for (let start = 0; start < cleanup.length; start += 4) {
        await Promise.allSettled(cleanup.slice(start, start + 4).map((file) => provider.destroyAsset(file.publicId, file.kind)))
      }
    })()
  }

  // ------------------------------------------------------------------
  // PATCH /admin/media/:id — approve/reject (media.moderate)
  // ------------------------------------------------------------------

  async function moderate(request: Request, response: Response) {
    const moderatorId = authUserId(request)
    if (moderatorId === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return
    }
    const id = request.params.id
    if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }

    const body = (request.body ?? {}) as Record<string, unknown>
    if (!isPlainObject(body)) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'Request body must be a JSON object.')
      return
    }
    const action = body.action
    if (action !== 'approve' && action !== 'reject') {
      sendError(response, request, 400, 'VALIDATION_ERROR', "action must be 'approve' or 'reject'.")
      return
    }

    let reason: string | null = null
    if (body.reason !== undefined && body.reason !== null) {
      if (typeof body.reason !== 'string' || body.reason.length > MAX_REASON_LENGTH) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `reason must be a string of at most ${MAX_REASON_LENGTH} characters.`)
        return
      }
      reason = body.reason.trim() === '' ? null : body.reason.trim()
    }
    // Rejections must carry a reason so owners can act on them.
    if (action === 'reject' && reason === null) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'reason is required when rejecting media.')
      return
    }

    const existing = await repository.findMediaAssetById(id)
    if (existing === null) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }
    if (existing.status === 'removed') {
      sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', 'Cannot moderate a removed media asset.')
      return
    }

    const nextStatus: MediaStatus = action === 'approve' ? 'approved' : 'rejected'
    const updated = await repository.updateMediaStatus(id, nextStatus, reason)
    if (updated === null) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return
    }
    await audit(moderatorId, `media.${action === 'approve' ? 'approved' : 'rejected'}`, id, {
      previous_status: existing.status,
      reason,
    })
    response.status(200).json({ media: mediaAssetView(updated) })
  }

  return {
    createUploadUrl,
    confirmUpload,
    listMine,
    getPublic,
    remove,
    listForModeration,
    deleteForModeration,
    moderate,
  }
}

export type MediaController = ReturnType<typeof createMediaController>

function parseBoundedInt(value: unknown, defaultValue: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return defaultValue
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > max) return null
  return parsed
}

