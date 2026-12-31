export type NodeEnv = 'development' | 'test' | 'production'

import { existsSync } from 'node:fs'
import type { WhatsAppSettings } from '../messaging/whatsapp.ts'

/** Development convenience: the key file kept (git-ignored) next to the backend. */
const DEV_FIREBASE_SERVICE_ACCOUNT = 'firebase-admin/firebaseConfig.json'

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
  /**
   * Browser origins allowed to call the API from another site (CORS), from
   * CORS_ALLOWED_ORIGINS, comma-separated: for example an ngrok tunnel URL.
   * Exact origins only (scheme, host and optional port). Empty by default:
   * the web app reaches the API on its own origin through the Vite proxy.
   */
  corsAllowedOrigins: string[]
  /**
   * CORS_ALLOW_NGROK=true (development only): also allow the ngrok tunnels
   * live on this machine, read from the local ngrok agent, so a tunnel URL
   * that changes on every ngrok restart needs no configuration (DEC-0038).
   */
  corsAllowNgrok: boolean
  /**
   * Local ngrok agent APIs (NGROK_API_URL, comma-separated). Every ngrok
   * started separately runs its own agent on the next free port from 4040, so
   * the default reads 4040–4044.
   */
  ngrokApiUrls: string[]
  /**
   * TRUST_PROXY=loopback: take the client address from X-Forwarded-For when
   * the request comes from this machine (the Vite proxy or an ngrok agent),
   * so rate limits apply per visitor instead of to everyone at once.
   */
  trustProxy?: 'loopback'
  /**
   * AUTH_CODE_PEPPER: server-side key for the HMAC of one-time codes, MFA
   * recovery codes and sign-in identifiers. Required in production; a labelled
   * development fallback is used otherwise (see platform/security/keys.ts).
   */
  authCodePepper?: string
  /** MFA_ENCRYPTION_KEY: 32 bytes (base64 or 64 hex characters) sealing authenticator secrets. */
  mfaEncryptionKey?: Buffer
  /** Admin portal access-token lifetime (ADMIN_ACCESS_TOKEN_TTL, default 600 s). */
  adminAccessTokenTtlSeconds: number
  /** Absolute admin session length (ADMIN_SESSION_MAX_SECONDS, default 8 h). */
  adminSessionMaxSeconds: number
  /** Admin portal idle timeout (ADMIN_IDLE_TIMEOUT_SECONDS, default 30 min). */
  adminIdleTimeoutSeconds: number
  /**
   * ADMIN_MFA_REQUIRED: when true, every portal account must set up the
   * authenticator app at sign-in. Default false (DEC-0046): staff sign in with
   * email and password and may turn the app on in the Security page. Anyone who
   * has turned it on always needs a code.
   */
  adminMfaRequired: boolean
  /**
   * EMAIL_DELIVERY: how account emails (codes, verification links, welcome,
   * notices) are sent (DEC-0057).
   * 'brevo' sends through Brevo (needs BREVO_API_KEY; the default when the key
   * is set, except under NODE_ENV=test);
   * 'log' writes them to the server log (development and test only);
   * 'disabled' sends nothing and features that need email refuse politely.
   */
  emailDelivery: 'brevo' | 'log' | 'disabled'
  /** BREVO_API_KEY: Brevo API key for email and SMS. Server-side only. */
  brevoApiKey?: string
  /**
   * EMAIL_FROM_ADDRESS / EMAIL_FROM_NAME: the sender. The address must be a
   * verified sender in Brevo; without it the first active Brevo sender is used.
   * The name defaults to SiMBBiZ.
   */
  emailFromAddress?: string
  emailFromName: string
  /**
   * SMS_DELIVERY: 'brevo' (needs BREVO_API_KEY and SMS credits), 'log'
   * (development and test only) or 'disabled' (default). Off by default
   * because every SMS is paid.
   */
  smsDelivery: 'brevo' | 'log' | 'disabled'
  /** SMS_SENDER: sender name, up to 11 letters and digits (default SiMBBiZ). */
  smsSender: string
  /**
   * EMAIL_VERIFICATION: 'required' makes new email-and-password accounts
   * confirm their email (link + number match) before the first sign-in;
   * 'off' skips it. Default: required when EMAIL_DELIVERY is brevo.
   */
  emailVerificationRequired: boolean
  /**
   * WEB_APP_URL / ADMIN_APP_URL: where links in emails point. Without them the
   * links use the address the request came from, when it is a trusted origin
   * (CORS list, localhost in development, live ngrok tunnels).
   */
  webAppUrl?: string
  adminAppUrl?: string
  /** EMAIL_ASSET_BASE_URL: public base for the logo images in emails. */
  emailAssetBaseUrl?: string
  /**
   * DEFAULT_TIME_ZONE: IANA zone used to choose the bright or dark email when
   * the app did not send the person's own zone (default Africa/Douala).
   */
  defaultTimeZone: string
  /**
   * WhatsApp Cloud API for one-time codes and its delivery-status webhook
   * (DEC-0042). Present only when every required WHATSAPP_* value is set;
   * otherwise the WhatsApp channel stays off.
   */
  whatsapp?: WhatsAppSettings
  /**
   * FIREBASE_SERVICE_ACCOUNT_PATH: Firebase service-account key used to verify
   * Google sign-in tokens (DEC-0043). Without it Google sign-in answers 503.
   * In development only, firebase-admin/firebaseConfig.json is used when present.
   */
  firebaseServiceAccountPath?: string
  /** FIREBASE_SERVICE_ACCOUNT_JSON: service-account key stored as a secret environment variable. */
  firebaseServiceAccountJson?: string
  /** CRON_SECRET: bearer credential for protected scheduled maintenance endpoints. */
  cronSecret?: string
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

function parseCorsOrigins(raw: string | undefined, errors: string[]): string[] {
  if (raw === undefined || raw.trim() === '') {
    return []
  }

  const origins: string[] = []
  for (const entry of raw.split(',')) {
    const value = entry.trim()
    if (value === '') continue
    let url: URL
    try {
      url = new URL(value)
    } catch {
      errors.push(`CORS_ALLOWED_ORIGINS entry "${value}" is not a valid URL.`)
      continue
    }
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.pathname !== '/' || url.search !== '' || url.hash !== '') {
      errors.push(`CORS_ALLOWED_ORIGINS entry "${value}" must be an origin such as https://example.ngrok-free.app (no path).`)
      continue
    }
    if (!origins.includes(url.origin)) origins.push(url.origin)
  }
  return origins
}

const DEFAULT_NGROK_API_URLS = [4040, 4041, 4042, 4043, 4044].map((port) => `http://127.0.0.1:${port}`)

function parseNgrokApiUrls(raw: string | undefined, errors: string[]): string[] {
  const entries = (raw ?? '').split(',').map((value) => value.trim()).filter((value) => value !== '')
  if (entries.length === 0) return DEFAULT_NGROK_API_URLS
  const urls: string[] = []
  for (const entry of entries) {
    try {
      const url = new URL(entry)
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        if (!urls.includes(url.origin)) urls.push(url.origin)
        continue
      }
    } catch {
      // Reported below.
    }
    errors.push('NGROK_API_URL must be http(s) URLs such as http://127.0.0.1:4040, comma-separated.')
    return DEFAULT_NGROK_API_URLS
  }
  return urls
}

function parseTrustProxy(raw: string | undefined, errors: string[]): AppConfig['trustProxy'] {
  if (raw === undefined || raw.trim() === '' || raw.trim().toLowerCase() === 'false') {
    return undefined
  }
  if (raw.trim().toLowerCase() === 'loopback') {
    return 'loopback'
  }

  errors.push("TRUST_PROXY must be 'loopback' or 'false'.")
  return undefined
}

function parseEncryptionKey(raw: string | undefined, errors: string[]): Buffer | undefined {
  if (raw === undefined || raw.trim() === '') return undefined
  const value = raw.trim()
  const key = /^[0-9a-fA-F]{64}$/.test(value) ? Buffer.from(value, 'hex') : Buffer.from(value, 'base64')
  if (key.length !== 32) {
    errors.push('MFA_ENCRYPTION_KEY must be 32 bytes: 64 hex characters or base64 of 32 bytes.')
    return undefined
  }
  return key
}

type Delivery = 'brevo' | 'log' | 'disabled'

function parseDelivery(name: string, raw: string | undefined, fallback: Delivery, hasBrevoKey: boolean, errors: string[]): Delivery {
  if (raw === undefined || raw.trim() === '') return fallback
  const value = raw.trim().toLowerCase()
  if (value === 'brevo' || value === 'log' || value === 'disabled') {
    if (value === 'brevo' && !hasBrevoKey) errors.push(`${name}=brevo needs BREVO_API_KEY.`)
    return value
  }
  errors.push(`${name} must be 'brevo', 'log' or 'disabled'.`)
  return 'disabled'
}

function parseEmailDelivery(raw: string | undefined, nodeEnv: string, hasBrevoKey: boolean, errors: string[]): Delivery {
  const fallback: Delivery = hasBrevoKey && nodeEnv !== 'test' ? 'brevo' : nodeEnv === 'production' ? 'disabled' : 'log'
  return parseDelivery('EMAIL_DELIVERY', raw, fallback, hasBrevoKey, errors)
}

function parseAppUrl(name: string, raw: string | undefined, errors: string[]): string | undefined {
  const value = raw?.trim()
  if (value === undefined || value === '') return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('protocol')
    return url.toString().replace(/\/+$/, '')
  } catch {
    errors.push(`${name} must be a full http(s) URL such as https://app.example.com.`)
    return undefined
  }
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

const WHATSAPP_REQUIRED = [
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_APP_SECRET',
  'WHATSAPP_WEBHOOK_VERIFY_TOKEN',
] as const

/**
 * All-or-nothing: a partial WhatsApp setup is a configuration error, not a
 * silent off switch. WHATSAPP_OTP_TEMPLATE is required only when
 * WHATSAPP_CODE_DELIVERY=template (DEC-0052).
 */
function parseWhatsApp(environment: Environment, errors: string[]): WhatsAppSettings | undefined {
  const values = Object.fromEntries(WHATSAPP_REQUIRED.map((name) => [name, environment[name]?.trim() ?? ''])) as Record<typeof WHATSAPP_REQUIRED[number], string>
  const missing: string[] = WHATSAPP_REQUIRED.filter((name) => values[name] === '')
  const template = environment.WHATSAPP_OTP_TEMPLATE?.trim() ?? ''
  if (missing.length === WHATSAPP_REQUIRED.length) {
    if (template !== '') errors.push(`WhatsApp is partly configured; also set ${missing.join(', ')} (or clear every WHATSAPP_* value).`)
    return undefined
  }
  const rawDelivery = environment.WHATSAPP_CODE_DELIVERY?.trim().toLowerCase() || 'reply'
  const codeDelivery = rawDelivery === 'template' ? 'template' : 'reply'
  if (rawDelivery !== 'reply' && rawDelivery !== 'template') errors.push("WHATSAPP_CODE_DELIVERY must be 'reply' or 'template'.")
  if (codeDelivery === 'template' && template === '') missing.push('WHATSAPP_OTP_TEMPLATE')
  if (missing.length > 0) {
    errors.push(`WhatsApp is partly configured; also set ${missing.join(', ')} (or clear every WHATSAPP_* value).`)
    return undefined
  }
  const language = environment.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en'
  const graphVersion = environment.WHATSAPP_GRAPH_VERSION?.trim() || 'v23.0'
  const rawBusiness = environment.WHATSAPP_BUSINESS_NUMBER?.trim() ?? ''
  const businessNumber = rawBusiness.replace(/[\s().+-]/g, '')
  const before = errors.length
  if (!/^\d{5,32}$/.test(values.WHATSAPP_PHONE_NUMBER_ID)) errors.push('WHATSAPP_PHONE_NUMBER_ID must be the numeric phone number ID from Meta.')
  if (template !== '' && !/^[a-z0-9_]{1,512}$/.test(template)) errors.push('WHATSAPP_OTP_TEMPLATE must be a template name (lowercase letters, digits, underscores).')
  if (!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(language)) errors.push('WHATSAPP_TEMPLATE_LANGUAGE must be a template language code such as en or en_US.')
  if (!/^v\d{1,3}\.\d{1,2}$/.test(graphVersion)) errors.push('WHATSAPP_GRAPH_VERSION must look like v23.0.')
  if (values.WHATSAPP_WEBHOOK_VERIFY_TOKEN.length < 16) errors.push('WHATSAPP_WEBHOOK_VERIFY_TOKEN must be at least 16 characters.')
  if (values.WHATSAPP_APP_SECRET.length < 16) errors.push('WHATSAPP_APP_SECRET looks too short; copy the App Secret from the Meta app settings.')
  if (rawBusiness !== '' && !/^[1-9]\d{7,14}$/.test(businessNumber)) errors.push('WHATSAPP_BUSINESS_NUMBER must be the business phone number in international format, e.g. +237 6XX XXX XXX.')
  if (errors.length > before) return undefined
  return {
    accessToken: values.WHATSAPP_ACCESS_TOKEN,
    phoneNumberId: values.WHATSAPP_PHONE_NUMBER_ID,
    appSecret: values.WHATSAPP_APP_SECRET,
    verifyToken: values.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
    codeDelivery,
    ...(template !== '' ? { otpTemplate: template } : {}),
    templateLanguage: language,
    graphVersion,
    ...(rawBusiness !== '' ? { businessNumber } : {}),
  }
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
  const corsAllowedOrigins = parseCorsOrigins(environment.CORS_ALLOWED_ORIGINS, errors)
  const trustProxy = parseTrustProxy(environment.TRUST_PROXY, errors)
  const corsAllowNgrok = parseBooleanFlag('CORS_ALLOW_NGROK', environment.CORS_ALLOW_NGROK, errors) ?? false
  const ngrokApiUrls = parseNgrokApiUrls(environment.NGROK_API_URL, errors)
  const mfaEncryptionKey = parseEncryptionKey(environment.MFA_ENCRYPTION_KEY, errors)
  const adminAccessTokenTtlSeconds = parseTtlSeconds('ADMIN_ACCESS_TOKEN_TTL', environment.ADMIN_ACCESS_TOKEN_TTL, errors)
  const adminSessionMaxSeconds = parseTtlSeconds('ADMIN_SESSION_MAX_SECONDS', environment.ADMIN_SESSION_MAX_SECONDS, errors)
  const adminIdleTimeoutSeconds = parseTtlSeconds('ADMIN_IDLE_TIMEOUT_SECONDS', environment.ADMIN_IDLE_TIMEOUT_SECONDS, errors)
  const adminMfaRequired = parseBooleanFlag('ADMIN_MFA_REQUIRED', environment.ADMIN_MFA_REQUIRED, errors)
  const brevoApiKey = optionalString('BREVO_API_KEY', environment.BREVO_API_KEY)
  const emailDelivery = parseEmailDelivery(environment.EMAIL_DELIVERY, rawNodeEnv, brevoApiKey !== undefined, errors)
  const smsDelivery = parseDelivery('SMS_DELIVERY', environment.SMS_DELIVERY, 'disabled', brevoApiKey !== undefined, errors)
  const smsSender = optionalString('SMS_SENDER', environment.SMS_SENDER) ?? 'SiMBBiZ'
  if (!/^[A-Za-z0-9]{1,11}$/.test(smsSender) && !/^\d{1,15}$/.test(smsSender)) {
    errors.push('SMS_SENDER must be up to 11 letters and digits, or up to 15 digits.')
  }
  const emailFromAddress = optionalString('EMAIL_FROM_ADDRESS', environment.EMAIL_FROM_ADDRESS)
  if (emailFromAddress !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailFromAddress)) errors.push('EMAIL_FROM_ADDRESS must be an email address.')
  const emailFromName = (optionalString('EMAIL_FROM_NAME', environment.EMAIL_FROM_NAME) ?? 'SiMBBiZ').slice(0, 70)
  const rawVerification = optionalString('EMAIL_VERIFICATION', environment.EMAIL_VERIFICATION)?.toLowerCase()
  if (rawVerification !== undefined && rawVerification !== 'required' && rawVerification !== 'off') errors.push("EMAIL_VERIFICATION must be 'required' or 'off'.")
  const webAppUrl = parseAppUrl('WEB_APP_URL', environment.WEB_APP_URL, errors)
  const adminAppUrl = parseAppUrl('ADMIN_APP_URL', environment.ADMIN_APP_URL, errors)
  const emailAssetBaseUrl = parseAppUrl('EMAIL_ASSET_BASE_URL', environment.EMAIL_ASSET_BASE_URL, errors)
  const defaultTimeZone = optionalString('DEFAULT_TIME_ZONE', environment.DEFAULT_TIME_ZONE) ?? 'Africa/Douala'
  if (!isTimeZone(defaultTimeZone)) errors.push('DEFAULT_TIME_ZONE must be an IANA time zone such as Africa/Douala.')
  const whatsapp = parseWhatsApp(environment, errors)
  const firebaseServiceAccountPath = optionalString('FIREBASE_SERVICE_ACCOUNT_PATH', environment.FIREBASE_SERVICE_ACCOUNT_PATH)
    ?? (rawNodeEnv === 'development' && existsSync(DEV_FIREBASE_SERVICE_ACCOUNT) ? DEV_FIREBASE_SERVICE_ACCOUNT : undefined)
  const firebaseServiceAccountJson = optionalString('FIREBASE_SERVICE_ACCOUNT_JSON', environment.FIREBASE_SERVICE_ACCOUNT_JSON)
  const cronSecret = optionalString('CRON_SECRET', environment.CRON_SECRET)
  if (cronSecret !== undefined && cronSecret.length < 32) {
    errors.push('CRON_SECRET must be at least 32 characters.')
  }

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
    corsAllowedOrigins,
    corsAllowNgrok,
    ngrokApiUrls,
    adminAccessTokenTtlSeconds: adminAccessTokenTtlSeconds ?? 600,
    adminSessionMaxSeconds: adminSessionMaxSeconds ?? 8 * 60 * 60,
    adminIdleTimeoutSeconds: adminIdleTimeoutSeconds ?? 30 * 60,
    adminMfaRequired: adminMfaRequired ?? false,
    emailDelivery,
    emailFromName,
    smsDelivery,
    smsSender,
    emailVerificationRequired: rawVerification === undefined ? emailDelivery === 'brevo' : rawVerification === 'required',
    defaultTimeZone,
  }
  if (brevoApiKey !== undefined) config.brevoApiKey = brevoApiKey
  if (emailFromAddress !== undefined) config.emailFromAddress = emailFromAddress
  if (webAppUrl !== undefined) config.webAppUrl = webAppUrl
  if (adminAppUrl !== undefined) config.adminAppUrl = adminAppUrl
  if (emailAssetBaseUrl !== undefined) config.emailAssetBaseUrl = emailAssetBaseUrl
  if (mfaEncryptionKey !== undefined) config.mfaEncryptionKey = mfaEncryptionKey
  const authCodePepper = optionalString('AUTH_CODE_PEPPER', environment.AUTH_CODE_PEPPER)
  if (authCodePepper !== undefined) config.authCodePepper = authCodePepper
  if (trustProxy !== undefined) config.trustProxy = trustProxy
  if (whatsapp !== undefined) config.whatsapp = whatsapp
  if (firebaseServiceAccountPath !== undefined) config.firebaseServiceAccountPath = firebaseServiceAccountPath
  if (firebaseServiceAccountJson !== undefined) config.firebaseServiceAccountJson = firebaseServiceAccountJson
  if (cronSecret !== undefined) config.cronSecret = cronSecret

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

  // Email codes must never be written to production logs.
  if (config.nodeEnv === 'production' && config.emailDelivery === 'log') {
    throw new Error("Invalid configuration: EMAIL_DELIVERY=log is not allowed when NODE_ENV=production.")
  }
  if (config.nodeEnv === 'production' && config.smsDelivery === 'log') {
    throw new Error("Invalid configuration: SMS_DELIVERY=log is not allowed when NODE_ENV=production.")
  }

  // Tunnels are a testing aid; production lists its origins explicitly.
  if (config.nodeEnv === 'production' && config.corsAllowNgrok) {
    throw new Error('Invalid configuration: CORS_ALLOW_NGROK is not allowed when NODE_ENV=production.')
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
