import type { Request } from 'express'
import type { AppConfig } from '../config/config.ts'

/**
 * Where and when an account message is read (DEC-0057).
 *
 * - timeZone: the person's own zone, sent by both apps as `X-Time-Zone`
 *   (the browser's Intl zone). It picks the bright (day) or dark (night)
 *   email. Unknown or missing → DEFAULT_TIME_ZONE.
 * - appUrl: where links in the message open. WEB_APP_URL / ADMIN_APP_URL win;
 *   otherwise the address the request came from, but only when it is trusted
 *   (CORS_ALLOWED_ORIGINS, localhost outside production, a live ngrok tunnel),
 *   so nobody can make SiMBBiZ email a link to another site.
 * - assetBaseUrl: where the logo images are fetched (EMAIL_ASSET_BASE_URL or appUrl).
 */
export type Surface = 'web' | 'admin'

export interface DeliveryContext {
  surface: Surface
  timeZone: string
  appUrl: string
  assetBaseUrl: string
}

export type DeliveryContextFor = (request: Request, surface: Surface) => Promise<DeliveryContext>

const LOCAL_DEFAULTS: Record<Surface, string> = { web: 'http://localhost:5173', admin: 'http://localhost:5174' }
const ZONE_PATTERN = /^[A-Za-z][A-Za-z0-9_+\-/]{0,63}$/

export function validTimeZone(value: unknown): string | null {
  if (typeof value !== 'string' || !ZONE_PATTERN.test(value)) return null
  try {
    return new Intl.DateTimeFormat('en', { timeZone: value }).resolvedOptions().timeZone
  } catch {
    return null
  }
}

function originOf(value: string | undefined): string | null {
  if (value === undefined || value === '' || value === 'null') return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null
  } catch {
    return null
  }
}

export function createDeliveryContexts(
  config: Pick<AppConfig, 'nodeEnv' | 'corsAllowedOrigins' | 'defaultTimeZone'> & Partial<Pick<AppConfig, 'webAppUrl' | 'adminAppUrl' | 'emailAssetBaseUrl'>>,
  trustsOrigin?: (origin: string) => Promise<boolean>,
): DeliveryContextFor {
  async function trusted(origin: string): Promise<boolean> {
    if (config.corsAllowedOrigins.includes(origin)) return true
    const host = new URL(origin).hostname
    if (config.nodeEnv !== 'production' && (host === 'localhost' || host === '127.0.0.1')) return true
    return trustsOrigin !== undefined ? trustsOrigin(origin).catch(() => false) : false
  }

  return async (request, surface) => {
    const configured = surface === 'admin' ? config.adminAppUrl : config.webAppUrl
    let appUrl = configured
    if (appUrl === undefined) {
      const origin = originOf(request.get('origin')) ?? originOf(request.get('referer'))
      appUrl = origin !== null && (await trusted(origin)) ? origin : LOCAL_DEFAULTS[surface]
    }
    return {
      surface,
      timeZone: validTimeZone(request.get('x-time-zone')) ?? config.defaultTimeZone,
      appUrl,
      assetBaseUrl: config.emailAssetBaseUrl ?? appUrl,
    }
  }
}

/** For messages sent without a request (or in tests). */
export function defaultDeliveryContext(config: Pick<AppConfig, 'defaultTimeZone'> & Partial<Pick<AppConfig, 'webAppUrl' | 'adminAppUrl' | 'emailAssetBaseUrl'>>, surface: Surface): DeliveryContext {
  const appUrl = (surface === 'admin' ? config.adminAppUrl : config.webAppUrl) ?? LOCAL_DEFAULTS[surface]
  return { surface, timeZone: config.defaultTimeZone, appUrl, assetBaseUrl: config.emailAssetBaseUrl ?? appUrl }
}
