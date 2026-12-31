import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import type { Connect, Plugin } from 'vite'

/**
 * Link previews for shared product and store links (DEC-0059).
 *
 * WhatsApp, Facebook, X, Telegram, LinkedIn and similar apps draw the card
 * under a pasted link from the page's Open Graph tags. They read the HTML
 * only and never run the web app, so this plugin serves `/product/{slug}` and
 * `/store/{slug}` with those tags already in the page: it asks the API
 * (`GET /api/v1/link-preview?path=…`) for the title, description and image
 * (the product photo, else the store cover, else the store logo), and falls
 * back to the SiMBBiZ card (`/brand/share-card.png`) when there is no image
 * or the item is not public. People get the same page; the app then runs as
 * usual.
 *
 * Works on the dev server (also through an ngrok tunnel) and on
 * `vite preview`. A production host that serves `dist/` some other way must do
 * the same (see docs/06-operations/configuration.md).
 *
 * Absolute links in the tags use SIMBIZ_PUBLIC_WEB_URL when set, otherwise the
 * address the request came to (Vite's host check, with ngrokAccess, has already
 * accepted it).
 */

const PREVIEW_PATH = /^\/(product|store)\/[^/?#]+\/?$/
const API_TIMEOUT_MS = 2500
const SITE_NAME = 'SiMBBiZ'
const DEFAULT_TITLE = 'SiMBBiZ — Local stores, one place'
const DEFAULT_DESCRIPTION = 'Discover products from local stores. Browse, follow your favourite stores and contact vendors directly.'
const DEFAULT_IMAGE = { path: '/brand/share-card.png', width: 1200, height: 630, alt: 'SiMBBiZ — Local stores, one place' }

export interface PreviewImage { url: string; width: number | null; height: number | null; alt: string }
export interface Preview { kind: 'product' | 'store'; path: string; title: string; description: string; image: PreviewImage | null }

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function firstHeader(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name]
  const text = Array.isArray(value) ? value[0] : value
  return text?.split(',')[0]?.trim() || undefined
}

function originOf(request: IncomingMessage): string {
  const configured = process.env.SIMBIZ_PUBLIC_WEB_URL?.trim().replace(/\/+$/, '')
  if (configured) return configured
  const host = firstHeader(request, 'x-forwarded-host') ?? firstHeader(request, 'host') ?? 'localhost:5173'
  const forwarded = firstHeader(request, 'x-forwarded-proto')
  const proto = forwarded === 'https' || forwarded === 'http' ? forwarded : 'encrypted' in request.socket ? 'https' : 'http'
  return `${proto}://${host}`
}

async function fetchPreview(apiTarget: string, pagePath: string): Promise<Preview | null> {
  try {
    const response = await fetch(`${apiTarget.replace(/\/+$/, '')}/api/v1/link-preview?path=${encodeURIComponent(pagePath)}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    })
    if (!response.ok) return null
    const body = await response.json() as Partial<Preview>
    return typeof body.title === 'string' && typeof body.description === 'string' && typeof body.path === 'string'
      ? body as Preview
      : null
  } catch {
    return null
  }
}

/** The tags for one page; `preview` null means the SiMBBiZ card. */
export function previewTags(preview: Preview | null, origin: string, pagePath: string): { title: string; head: string } {
  const title = preview === null ? DEFAULT_TITLE : `${preview.title} · ${SITE_NAME}`
  const description = preview?.description ?? DEFAULT_DESCRIPTION
  const url = `${origin}${preview?.path ?? pagePath}`
  const image = preview?.image ?? { url: `${origin}${DEFAULT_IMAGE.path}`, width: DEFAULT_IMAGE.width, height: DEFAULT_IMAGE.height, alt: DEFAULT_IMAGE.alt }
  const wide = image.width !== null && image.height !== null && image.width > image.height
  const meta = (key: 'property' | 'name', name: string, content: string) => `<meta ${key}="${name}" content="${escapeAttr(content)}" />`
  const lines = [
    meta('name', 'description', description),
    `<link rel="canonical" href="${escapeAttr(url)}" />`,
    meta('property', 'og:site_name', SITE_NAME),
    meta('property', 'og:type', preview?.kind === 'product' ? 'product' : 'website'),
    meta('property', 'og:title', preview?.title ?? DEFAULT_TITLE),
    meta('property', 'og:description', description),
    meta('property', 'og:url', url),
    meta('property', 'og:image', image.url),
    ...(image.url.startsWith('https://') ? [meta('property', 'og:image:secure_url', image.url)] : []),
    ...(image.width !== null && image.height !== null
      ? [meta('property', 'og:image:width', String(image.width)), meta('property', 'og:image:height', String(image.height))]
      : []),
    meta('property', 'og:image:alt', image.alt),
    meta('name', 'twitter:card', wide ? 'summary_large_image' : 'summary'),
    meta('name', 'twitter:title', preview?.title ?? DEFAULT_TITLE),
    meta('name', 'twitter:description', description),
    meta('name', 'twitter:image', image.url),
  ]
  return { title, head: lines.map((line) => `    ${line}`).join('\n') }
}

/** Puts the tags in index.html: replaces the title and description, adds the rest. */
export function injectPreview(html: string, tags: { title: string; head: string }): string {
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeAttr(tags.title)}</title>`)
    .replace(/\s*<meta\s+name="description"[\s\S]*?\/?>/, '')
    .replace('</head>', `${tags.head}\n  </head>`)
}

function wantsPage(request: IncomingMessage): string | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  const pagePath = (request.url ?? '').split('?')[0] ?? ''
  return PREVIEW_PATH.test(pagePath) ? pagePath.replace(/\/$/, '') : null
}

function previewMiddleware(apiTarget: string, renderIndex: (request: IncomingMessage) => Promise<string>): Connect.NextHandleFunction {
  return (request, response: ServerResponse, next) => {
    const pagePath = wantsPage(request)
    if (pagePath === null) {
      next()
      return
    }
    void (async () => {
      try {
        const [html, preview] = await Promise.all([renderIndex(request), fetchPreview(apiTarget, pagePath)])
        const page = injectPreview(html, previewTags(preview, originOf(request), pagePath))
        response.statusCode = 200
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.setHeader('Cache-Control', 'no-cache')
        response.end(request.method === 'HEAD' ? undefined : page)
      } catch (error) {
        next(error instanceof Error ? error : undefined)
      }
    })()
  }
}

export function linkPreview({ apiTarget }: { apiTarget: string }): Plugin {
  return {
    name: 'simbiz-link-preview',
    configureServer(server) {
      const indexFile = path.resolve(server.config.root, 'index.html')
      server.middlewares.use(previewMiddleware(apiTarget, async (request) =>
        server.transformIndexHtml(request.url ?? '/', await readFile(indexFile, 'utf8'), (request as Connect.IncomingMessage).originalUrl)))
    },
    configurePreviewServer(server) {
      const indexFile = path.resolve(server.config.root, server.config.build.outDir, 'index.html')
      server.middlewares.use(previewMiddleware(apiTarget, () => readFile(indexFile, 'utf8')))
    },
  }
}
