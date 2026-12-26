export type NodeEnv = 'development' | 'test' | 'production'

export interface AppConfig {
  nodeEnv: NodeEnv
  port: number
  databaseUrl: string
  jwtSecret?: string
  accessTokenTtlSeconds?: number
  refreshTokenTtlSeconds?: number
  cloudinaryCloudName?: string
  cloudinaryApiKey?: string
  cloudinaryApiSecret?: string
  /**
   * Media module (T10, DEC-0016). `mediaProvider` selects the storage adapter:
   * 'auto' (default) uses Cloudinary when all CLOUDINARY_* credentials are set
   * and the labelled non-production mock otherwise; 'cloudinary'/'mock' force
   * a choice. The mock provider is refused when nodeEnv is 'production'.
   */
  mediaProvider?: 'auto' | 'cloudinary' | 'mock'
  /** Maximum accepted upload size in bytes (default 10 MiB). */
  mediaMaxUploadBytes?: number
  /** Lifetime of an issued upload ticket in seconds (default 900). */
  mediaUploadTtlSeconds?: number
  /** Longest accepted video in seconds (default 30, DEC-0037). */
  mediaMaxVideoSeconds?: number
  /**
   * Dev/test convenience: when true, confirmed uploads are stored as
   * 'approved' instead of 'pending', skipping the moderation gate. Defaults
   * to false — production moderation is required before media can attach to
   * products.
   */
  mediaAutoApprove?: boolean
  /**
   * Mounts /api-docs (Swagger UI) and /openapi.json. Defaults to enabled
   * outside production; set API_DOCS_ENABLED=true/false to override.
   */
  apiDocsEnabled: boolean
}

export type Environment = Record<string, string | undefined>

const NODE_ENVS: readonly NodeEnv[] = ['development', 'test', 'production']
const DEFAULT_PORT = 4001
const MIN_PORT = 1
const MAX_PORT = 65_535
const MAX_MEDIA_MAX_UPLOAD_BYTES = 500 * 1024 * 1024
const MAX_MEDIA_UPLOAD_TTL_SECONDS = 86_400
const MAX_MEDIA_MAX_VIDEO_SECONDS = 600

function isNodeEnv(value: string): value is NodeEnv {
  return (NODE_ENVS as readonly string[]).includes(value)
}

function parsePort(raw: string | undefined, errors: string[]): number | undefined {
  if (raw === undefined || raw.trim() === '') {
    return DEFAULT_PORT
  }

  const port = Number(raw)
  if (!Number.isInteger(port) || port < MIN_PORT || port > MAX_PORT) {
    errors.push(`PORT must be an integer between ${MIN_PORT} and ${MAX_PORT}.`)
    return undefined
  }

  return port
}

function parseTtlSeconds(name: string, raw: string | undefined, errors: string[]): number | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined
  }

  if (!/^\d+$/.test(raw.trim())) {
    errors.push(`${name} must be a positive integer number of seconds.`)
    return undefined
  }

  const seconds = Number(raw.trim())
  if (seconds < 1) {
    errors.push(`${name} must be at least 1 second.`)
    return undefined
  }

  return seconds
}

function parsePositiveInteger(name: string, raw: string | undefined, errors: string[]): number | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined
  }

  if (!/^\d+$/.test(raw.trim())) {
    errors.push(`${name} must be a positive integer.`)
    return undefined
  }

  const value = Number(raw.trim())
  if (value < 1) {
    errors.push(`${name} must be at least 1.`)
    return undefined
  }

  return value
}

function parseMediaProvider(raw: string | undefined, errors: string[]): AppConfig['mediaProvider'] {
  if (raw === undefined || raw.trim() === '') {
    return 'auto'
  }

  const value = raw.trim().toLowerCase()
  if (value === 'auto' || value === 'cloudinary' || value === 'mock') {
    return value
  }

  errors.push('MEDIA_PROVIDER must be one of: auto, cloudinary, mock.')
  return undefined
}

function parseDatabaseUrl(raw: string | undefined, errors: string[]): string | undefined {
  if (raw === undefined || raw.trim() === '') {
    errors.push('DATABASE_URL is required.')
    return undefined
  }

  const value = raw.trim()
  try {
    const url = new URL(value)
    if (url.protocol !== 'postgres:' && url.protocol !== 'postgresql:') {
      errors.push('DATABASE_URL must use the postgres:// or postgresql:// scheme.')
      return undefined
    }
  } catch {
    errors.push('DATABASE_URL must be a valid connection URL.')
    return undefined
  }

  return value
}

function parseBooleanFlag(name: string, raw: string | undefined, errors: string[]): boolean | undefined {
  if (raw === undefined || raw.trim() === '') {
    return undefined
  }

  const value = raw.trim().toLowerCase()
  if (value === 'true') return true
  if (value === 'false') return false

  errors.push(`${name} must be 'true' or 'false'.`)
  return undefined
}

function optionalString(name: string, raw: string | undefined): string | undefined {
  const value = raw?.trim()
  return value === undefined || value === '' ? undefined : value
}

export function loadConfig(environment: Environment = process.env): AppConfig {
  const errors: string[] = []

  const rawNodeEnv = optionalString('NODE_ENV', environment.NODE_ENV) ?? 'development'
  if (!isNodeEnv(rawNodeEnv)) {
    errors.push(`NODE_ENV must be one of: ${NODE_ENVS.join(', ')}.`)
  }

  const port = parsePort(environment.PORT, errors)
  const databaseUrl = parseDatabaseUrl(environment.DATABASE_URL, errors)
  const accessTokenTtlSeconds = parseTtlSeconds('ACCESS_TOKEN_TTL', environment.ACCESS_TOKEN_TTL, errors)
  const refreshTokenTtlSeconds = parseTtlSeconds('REFRESH_TOKEN_TTL', environment.REFRESH_TOKEN_TTL, errors)

  // Media module (T10, DEC-0016). Credentials stay server-side only; clients
  // receive signed upload parameters, never the API secret.
  const mediaProvider = parseMediaProvider(environment.MEDIA_PROVIDER, errors)
  const mediaMaxUploadBytes = parsePositiveInteger('MEDIA_MAX_UPLOAD_BYTES', environment.MEDIA_MAX_UPLOAD_BYTES, errors)
  if (mediaMaxUploadBytes !== undefined && mediaMaxUploadBytes > MAX_MEDIA_MAX_UPLOAD_BYTES) {
    errors.push(`MEDIA_MAX_UPLOAD_BYTES must not exceed ${MAX_MEDIA_MAX_UPLOAD_BYTES}.`)
  }
  const mediaUploadTtlSeconds = parsePositiveInteger('MEDIA_UPLOAD_TTL_SECONDS', environment.MEDIA_UPLOAD_TTL_SECONDS, errors)
  if (mediaUploadTtlSeconds !== undefined && mediaUploadTtlSeconds > MAX_MEDIA_UPLOAD_TTL_SECONDS) {
    errors.push(`MEDIA_UPLOAD_TTL_SECONDS must not exceed ${MAX_MEDIA_UPLOAD_TTL_SECONDS}.`)
  }
  const mediaMaxVideoSeconds = parsePositiveInteger('MEDIA_MAX_VIDEO_SECONDS', environment.MEDIA_MAX_VIDEO_SECONDS, errors)
  if (mediaMaxVideoSeconds !== undefined && mediaMaxVideoSeconds > MAX_MEDIA_MAX_VIDEO_SECONDS) {
    errors.push(`MEDIA_MAX_VIDEO_SECONDS must not exceed ${MAX_MEDIA_MAX_VIDEO_SECONDS}.`)
  }

  const apiDocsEnabledFlag = parseBooleanFlag('API_DOCS_ENABLED', environment.API_DOCS_ENABLED, errors)

  if (errors.length > 0) {
    throw new Error(`Invalid configuration: ${errors.join(' ')}`)
  }

  const nodeEnv = isNodeEnv(rawNodeEnv) ? rawNodeEnv : 'development'
  const config: AppConfig = {
    nodeEnv,
    port: port ?? DEFAULT_PORT,
    databaseUrl: databaseUrl ?? '',
    // Docs surface is a development convenience; production must opt in.
    apiDocsEnabled: apiDocsEnabledFlag ?? nodeEnv !== 'production',
  }

  const jwtSecret = optionalString('JWT_SECRET', environment.JWT_SECRET)
  if (jwtSecret !== undefined) config.jwtSecret = jwtSecret

  if (accessTokenTtlSeconds !== undefined) config.accessTokenTtlSeconds = accessTokenTtlSeconds
  if (refreshTokenTtlSeconds !== undefined) config.refreshTokenTtlSeconds = refreshTokenTtlSeconds

  const cloudinaryCloudName = optionalString('CLOUDINARY_CLOUD_NAME', environment.CLOUDINARY_CLOUD_NAME)
  const cloudinaryApiKey = optionalString('CLOUDINARY_API_KEY', environment.CLOUDINARY_API_KEY)
  const cloudinaryApiSecret = optionalString('CLOUDINARY_API_SECRET', environment.CLOUDINARY_API_SECRET)
  if (cloudinaryCloudName !== undefined) config.cloudinaryCloudName = cloudinaryCloudName
  if (cloudinaryApiKey !== undefined) config.cloudinaryApiKey = cloudinaryApiKey
  if (cloudinaryApiSecret !== undefined) config.cloudinaryApiSecret = cloudinaryApiSecret

  if (mediaProvider !== undefined) config.mediaProvider = mediaProvider
  if (mediaMaxUploadBytes !== undefined) config.mediaMaxUploadBytes = mediaMaxUploadBytes
  if (mediaUploadTtlSeconds !== undefined) config.mediaUploadTtlSeconds = mediaUploadTtlSeconds
  if (mediaMaxVideoSeconds !== undefined) config.mediaMaxVideoSeconds = mediaMaxVideoSeconds

  if (environment.MEDIA_AUTO_APPROVE?.trim().toLowerCase() === 'true') {
    config.mediaAutoApprove = true
  }

  // Hard safety rule: the mock provider stores no real binaries and fabricates
  // metadata, so it must never serve production traffic when explicitly
  // selected. In 'auto' mode production without credentials resolves to mock
  // too, so the module factory also refuses to build it there.
  if (config.nodeEnv === 'production' && config.mediaProvider === 'mock') {
    throw new Error('Invalid configuration: MEDIA_PROVIDER=mock is not allowed when NODE_ENV=production.')
  }

  return config
}
