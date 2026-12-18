import type { MediaAssetRecord } from './media.repository.ts'

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString()
}

/** Owner/moderator view: full lifecycle metadata, no provider secrets. */
export function mediaAssetView(asset: MediaAssetRecord) {
  return {
    id: asset.id,
    provider: asset.provider,
    kind: asset.kind,
    status: asset.status,
    url: asset.url,
    secure_url: asset.secure_url,
    mime_type: asset.mime_type,
    width_px: asset.width_px,
    height_px: asset.height_px,
    file_size_bytes: asset.file_size_bytes,
    owner_user_id: asset.owner_user_id,
    store_id: asset.store_id,
    rights_attested: asset.rights_attested,
    rights_attested_at: iso(asset.rights_attested_at),
    moderation_reason: asset.moderation_reason,
    created_at: iso(asset.created_at),
    updated_at: iso(asset.updated_at),
  }
}

/**
 * Public view: approved assets only (enforced by the controller). Delivery
 * metadata only — no owner, moderation, or rights internals.
 */
export function publicMediaView(asset: MediaAssetRecord) {
  return {
    id: asset.id,
    kind: asset.kind,
    url: asset.url,
    secure_url: asset.secure_url,
    mime_type: asset.mime_type,
    width_px: asset.width_px,
    height_px: asset.height_px,
    created_at: iso(asset.created_at),
  }
}
