import type { IncomingMessage, ServerResponse } from 'node:http'
import { injectPreview, previewTags, type Preview } from '../../tooling/vite/link-preview.js'

const PAGE_PATH = /^\/(product|store)\/[a-z0-9]+(?:-[a-z0-9]+)*\/?$/
const API_TIMEOUT_MS = 2500

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name]
  const text = Array.isArray(value) ? value[0] : value
  return text?.split(',')[0]?.trim() || undefined
}

function originOf(request: IncomingMessage): string {
  const host = header(request, 'x-forwarded-host') ?? header(request, 'host')
  if (host === undefined || !/^[A-Za-z0-9.-]+(?::\d{1,5})?$/.test(host)) {
    throw new Error('The request host is missing or invalid.')
  }
  return `https://${host}`
}

function apiOrigin(): string {
  const configured = process.env.SIMBIZ_API_ORIGIN?.trim()
  if (configured === undefined || configured === '') throw new Error('SIMBIZ_API_ORIGIN is not configured.')
  const url = new URL(configured)
  if ((url.protocol !== 'https:' && url.protocol !== 'http:')
    || url.username !== ''
    || url.password !== ''
    || url.pathname !== '/'
    || url.search !== ''
    || url.hash !== '') {
    throw new Error('SIMBIZ_API_ORIGIN must be an API origin without a path.')
  }
  return url.origin
}

function isPreview(value: unknown): value is Preview {
  if (typeof value !== 'object' || value === null) return false
  const preview = value as Partial<Preview>
  return (preview.kind === 'product' || preview.kind === 'store')
    && typeof preview.path === 'string'
    && typeof preview.title === 'string'
    && typeof preview.description === 'string'
}

export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end()
    return
  }

  const origin = originOf(request)
  const url = new URL(request.url ?? '/', origin)
  const path = url.searchParams.get('path') ?? ''
  if (!PAGE_PATH.test(path)) {
    response.writeHead(404).end('Not found')
    return
  }

  const htmlResponse = await fetch(new URL('/index.html', origin), {
    signal: AbortSignal.timeout(API_TIMEOUT_MS),
  })
  if (!htmlResponse.ok) throw new Error('Could not load the public app shell for a share preview.')

  const previewUrl = new URL(`/api/v1/link-preview?path=${encodeURIComponent(path)}`, apiOrigin())
  let preview: Preview | null = null
  try {
    const previewResponse = await fetch(previewUrl, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    })
    if (previewResponse.ok) {
      const body: unknown = await previewResponse.json()
      if (isPreview(body)) preview = body
    }
  } catch {
    // The share card intentionally falls back to the app's generic metadata during API outages.
    console.warn(JSON.stringify({ event: 'link_preview_api_unavailable' }))
  }

  const tags = previewTags(preview, origin, path)
  const page = injectPreview(await htmlResponse.text(), tags)
  response.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
  })
  response.end(request.method === 'HEAD' ? undefined : page)
}
