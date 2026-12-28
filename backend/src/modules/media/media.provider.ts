import { createHash, randomUUID } from 'node:crypto'
import type { AppConfig } from '../../platform/config/config.ts'

/**
 * Media storage provider abstraction (task T10, DEC-0016: Cloudinary).
 *
 * Two implementations:
 * - `CloudinaryProvider` — zero-dependency signed-upload flow. Cloudinary's
 *   upload signature is SHA-1 of the alphabetically-sorted `key=value` params
 *   concatenated with the API secret (documented at
 *   https://cloudinary.com/documentation/upload_images#generating_authentication_signatures).
 *   The `cloudinary` npm SDK was deliberately NOT added: the signed-parameter
 *   flow covers every operation this module needs (upload ticket, resource
 *   verification, destroy) with `node:crypto` + `fetch`, keeping the
 *   dependency surface unchanged.
 *
 *   Verification uses the signed Upload API `explicit` call with
 *   `media_metadata=true` (DEC-0037). It is signed like an upload, is not
 *   subject to the Admin API's hourly rate limit, returns 404 for a missing
 *   asset, and reports the video duration from Cloudinary's own analysis, so
 *   the 30-second video limit never relies on a client-supplied value. (The
 *   Admin API does not accept upload-style signatures at all; it needs HTTP
 *   Basic auth, which the previous lookup did not send, so every confirm
 *   failed with 401.)
 * - `MockMediaProvider` — NON-PRODUCTION development adapter used when
 *   Cloudinary credentials are absent (or MEDIA_PROVIDER=mock). It issues
 *   tickets and fabricates asset metadata in memory; no binaries are stored
 *   and no network calls are made. Rows it produces are labeled
 *   provider='mock' in `media_assets`.
 *
 * Credentials (CLOUDINARY_API_SECRET) never leave the server: clients receive
 * only the publishable api_key plus a per-upload signature.
 */

export type MediaProviderName = 'cloudinary' | 'mock'

export type UploadKind = 'image' | 'video'

export interface UploadTicketInput {
  kind: UploadKind
  filename: string
  contentType: string
  bytes: number
  /** Client-measured video length, used only by the mock provider (Cloudinary measures it). */
  durationSec?: number | null
}

export interface UploadTicket {
  provider: MediaProviderName
  /** Provider-side asset identifier the client must echo back at confirm. */
  publicId: string
  /**
   * Where the client POSTs the binary. `null` for the mock provider: mock mode
   * performs no real upload — confirm accepts the issued public_id directly.
   */
  uploadUrl: string | null
  /** Form fields the client must send with the upload (never includes secrets). */
  params: Record<string, string>
  expiresAt: Date
}

export interface VerifiedAsset {
  publicId: string
  kind: UploadKind
  secureUrl: string
  url: string | null
  widthPx: number | null
  heightPx: number | null
  bytes: number | null
  /** Provider-reported duration in seconds (video only). */
  durationSec: number | null
  /** Provider-reported format, e.g. 'jpg', 'png', 'webp', 'mp4'. */
  format: string | null
}

export interface MediaProvider {
  readonly name: MediaProviderName
  /** Every public_id this provider issues starts with this folder prefix. */
  readonly publicIdPrefix: string
  createUploadTicket(input: UploadTicketInput, ttlSeconds: number): Promise<UploadTicket>
  /** Returns null when the provider has no such asset of the given kind. */
  verifyAsset(publicId: string, kind: UploadKind): Promise<VerifiedAsset | null>
  /** Best-effort remote delete; implementations must not throw. */
  destroyAsset(publicId: string, kind: UploadKind): Promise<void>
}

// ---------------------------------------------------------------------------
// Cloudinary (signed, zero-dependency)
// ---------------------------------------------------------------------------

const CLOUDINARY_API_BASE = 'https://api.cloudinary.com/v1_1'
const REQUEST_TIMEOUT_MS = 10_000

/** Cloudinary resource_type per upload kind ('image' assets use 'image'). */
function cloudinaryResourceType(kind: UploadKind): string {
  return kind === 'video' ? 'video' : 'image'
}

/**
 * Formats Cloudinary accepts per kind. Signed into every upload ticket, so
 * Cloudinary itself refuses any other file, whatever the client claims.
 */
const CLOUDINARY_ALLOWED_FORMATS: Record<UploadKind, string> = {
  image: 'jpg,jpeg,png,webp,gif',
  video: 'mp4,webm,mov',
}

function cloudinarySignature(params: Record<string, string>, apiSecret: string): string {
  // Cloudinary signature: SHA-1 hex of the sorted `key=value` pairs
  // concatenated (no separator) with the API secret appended at the end.
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key] ?? ''}`)
    .join('&') + apiSecret
  return createHash('sha1').update(payload, 'utf8').digest('hex')
}

async function cloudinaryFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
}

export interface CloudinaryProviderOptions {
  cloudName: string
  apiKey: string
  apiSecret: string
}

export function createCloudinaryProvider(options: CloudinaryProviderOptions): MediaProvider {
  const { cloudName, apiKey, apiSecret } = options
  const base = `${CLOUDINARY_API_BASE}/${encodeURIComponent(cloudName)}`

  return {
    name: 'cloudinary',
    publicIdPrefix: 'simbiz/',

    async createUploadTicket(input, ttlSeconds) {
      const timestamp = Math.floor(Date.now() / 1000)
      const publicId = `simbiz/${randomUUID()}`
      const signed = {
        allowed_formats: CLOUDINARY_ALLOWED_FORMATS[input.kind],
        public_id: publicId,
        timestamp: String(timestamp),
      }
      const signature = cloudinarySignature(signed, apiSecret)
      return {
        provider: 'cloudinary',
        publicId,
        uploadUrl: `${base}/${cloudinaryResourceType(input.kind)}/upload`,
        params: {
          ...signed,
          api_key: apiKey,
          signature,
          cloud_name: cloudName,
        },
        expiresAt: new Date((timestamp + ttlSeconds) * 1000),
      }
    },

    async verifyAsset(publicId, kind) {
      // Signed Upload API `explicit` with no transformations: reads the asset
      // without changing it. media_metadata adds the measured video duration.
      const params: Record<string, string> = {
        public_id: publicId,
        timestamp: String(Math.floor(Date.now() / 1000)),
        type: 'upload',
        ...(kind === 'video' ? { media_metadata: 'true' } : {}),
      }
      const signature = cloudinarySignature(params, apiSecret)
      const response = await cloudinaryFetch(`${base}/${cloudinaryResourceType(kind)}/explicit`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
        body: new URLSearchParams({ ...params, api_key: apiKey, signature }).toString(),
      })
      // 404: nothing was uploaded under this id (or it is the other kind).
      if (response.status === 404) return null
      if (!response.ok) {
        throw new Error(`Cloudinary verification failed with status ${response.status}.`)
      }
      const resource = (await response.json()) as Record<string, unknown>
      const width = resource.width
      const height = resource.height
      const bytes = resource.bytes
      const duration = resource.duration
      return {
        publicId: String(resource.public_id ?? publicId),
        kind,
        secureUrl: String(resource.secure_url ?? ''),
        url: typeof resource.url === 'string' ? resource.url : null,
        widthPx: typeof width === 'number' && width > 0 ? width : null,
        heightPx: typeof height === 'number' && height > 0 ? height : null,
        bytes: typeof bytes === 'number' && bytes >= 0 ? bytes : null,
        durationSec: typeof duration === 'number' && duration >= 0 ? duration : null,
        format: typeof resource.format === 'string' ? resource.format : null,
      }
    },

    async destroyAsset(publicId, kind) {
      try {
        const params: Record<string, string> = {
          public_id: publicId,
          timestamp: String(Math.floor(Date.now() / 1000)),
        }
        const signature = cloudinarySignature(params, apiSecret)
        const body = new URLSearchParams({ ...params, api_key: apiKey, signature })
        const response = await cloudinaryFetch(`${base}/${cloudinaryResourceType(kind)}/destroy`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        })
        if (!response.ok) {
          console.warn(JSON.stringify({
            event: 'media_provider_destroy_failed',
            provider: 'cloudinary',
            status: response.status,
          }))
        }
      } catch (error) {
        // Best-effort: the local row is already soft-deleted; remote cleanup
        // can be retried operationally. Never block the delete on the provider.
        console.warn(JSON.stringify({
          event: 'media_provider_destroy_failed',
          provider: 'cloudinary',
          errorType: error instanceof Error ? error.name : 'UnknownError',
        }))
      }
    },
  }
}

// ---------------------------------------------------------------------------
// Mock provider — NON-PRODUCTION development adapter
// ---------------------------------------------------------------------------

interface MockUploadRecord {
  kind: UploadKind
  filename: string
  contentType: string
  bytes: number
  durationSec: number | null
  createdAt: Date
}

/**
 * In-memory stand-in for Cloudinary used in development/test when real
 * credentials are unavailable. It simulates the two-step contract:
 * upload-url issues a ticket + public_id; confirm "verifies" the id and gets
 * fabricated metadata. Nothing is persisted to disk or the database beyond
 * the normal media_assets row, and no binaries ever exist. Clearly labeled:
 * provider name is 'mock', delivery URLs use the reserved `.invalid` TLD.
 */
export function createMockMediaProvider(): MediaProvider {
  const uploads = new Map<string, MockUploadRecord>()

  return {
    name: 'mock',
    publicIdPrefix: 'mock/',

    async createUploadTicket(input, ttlSeconds) {
      const publicId = `mock/${randomUUID()}`
      uploads.set(publicId, {
        kind: input.kind,
        filename: input.filename,
        contentType: input.contentType,
        bytes: input.bytes,
        durationSec: input.kind === 'video' ? (input.durationSec ?? null) : null,
        createdAt: new Date(),
      })
      const timestamp = Math.floor(Date.now() / 1000)
      return {
        provider: 'mock',
        publicId,
        uploadUrl: null,
        params: {},
        expiresAt: new Date((timestamp + ttlSeconds) * 1000),
      }
    },

    async verifyAsset(publicId, kind) {
      const record = uploads.get(publicId)
      if (record === undefined || record.kind !== kind) return null
      const resourcePath = kind === 'video' ? 'video' : 'image'
      return {
        publicId,
        kind,
        secureUrl: `https://mock-media.invalid/${resourcePath}/upload/${encodeURIComponent(publicId)}`,
        url: `http://mock-media.invalid/${resourcePath}/upload/${encodeURIComponent(publicId)}`,
        widthPx: null,
        heightPx: null,
        bytes: record.bytes,
        // The mock has no binary to measure: it echoes the declared length.
        durationSec: record.durationSec,
        format: record.contentType.split('/')[1] ?? null,
      }
    },

    async destroyAsset(publicId) {
      uploads.delete(publicId)
    },
  }
}

// ---------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------

export const DEFAULT_MEDIA_MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const DEFAULT_MEDIA_UPLOAD_TTL_SECONDS = 900
/** Longest video accepted for posts and statuses (DEC-0037). */
export const DEFAULT_MEDIA_MAX_VIDEO_SECONDS = 30

/**
 * Resolves the configured provider. 'auto' uses Cloudinary only when ALL three
 * credentials are present; anything else falls back to the mock. The mock is
 * refused outright in production — media would be fabricated metadata with no
 * real binaries.
 */
export function createMediaProvider(config: AppConfig): MediaProvider {
  const mode = config.mediaProvider ?? 'auto'
  const hasCredentials =
    config.cloudinaryCloudName !== undefined &&
    config.cloudinaryApiKey !== undefined &&
    config.cloudinaryApiSecret !== undefined

  if (mode === 'cloudinary' || (mode === 'auto' && hasCredentials)) {
    if (!hasCredentials) {
      throw new Error('MEDIA_PROVIDER=cloudinary requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.')
    }
    return createCloudinaryProvider({
      cloudName: config.cloudinaryCloudName ?? '',
      apiKey: config.cloudinaryApiKey ?? '',
      apiSecret: config.cloudinaryApiSecret ?? '',
    })
  }

  if (config.nodeEnv === 'production') {
    throw new Error('Media provider resolved to mock in production; configure CLOUDINARY_* credentials.')
  }
  return createMockMediaProvider()
}
