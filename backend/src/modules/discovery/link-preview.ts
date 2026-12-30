/**
 * Link previews for shared product and store links (DEC-0059).
 *
 * WhatsApp, Facebook, X, Telegram and similar apps read a page's Open Graph
 * tags to draw the card under a pasted link. They do not run the web app's
 * JavaScript, so the web server asks this endpoint what a link shows and puts
 * the tags in the page (tooling/vite/link-preview.ts).
 *
 * Only public data is returned, through the same visibility gates as the
 * public product and store pages. Anything else answers 404, like a missing
 * page.
 */

import type { PublicProductRow, StorePreviewRow } from './discovery.repository.ts'

export interface PreviewImage {
  url: string
  width: number | null
  height: number | null
  alt: string
}

export interface LinkPreview {
  kind: 'product' | 'store'
  /** The page path this preview is for (`/product/{slug}` or `/store/{slug}`). */
  path: string
  title: string
  description: string
  /** Null when the item has no approved image: the web server uses the SiMBBiZ card. */
  image: PreviewImage | null
}

/** `/product/{slug}` or `/store/{slug}`, with an optional trailing slash. */
const PATH_PATTERN = /^\/(product|store)\/([^/?#]+)\/?$/
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,199}$/i
const DESCRIPTION_MAX = 180

export function parsePreviewPath(raw: unknown): { kind: 'product' | 'store'; slug: string } | null {
  if (typeof raw !== 'string' || raw.length > 260) return null
  const match = PATH_PATTERN.exec(raw)
  if (match === null) return null
  let slug: string
  try {
    slug = decodeURIComponent(match[2] ?? '')
  } catch {
    return null
  }
  if (!SLUG_PATTERN.test(slug)) return null
  return { kind: match[1] as 'product' | 'store', slug }
}

/**
 * Wide card (1200 × 630, the Open Graph size) or square (600 × 600, for logos)
 * from a Cloudinary image, as JPEG: WhatsApp does not show WebP previews
 * reliably, and its limit is about 300 KB, which q_auto keeps under. Transparent
 * logos get a white background. Other image hosts are passed through unsized.
 */
export function previewImageUrl(url: string, shape: 'wide' | 'square'): { url: string; width: number | null; height: number | null } {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { url, width: null, height: null }
  }
  const marker = '/image/upload/'
  const at = parsed.pathname.indexOf(marker)
  if (parsed.hostname !== 'res.cloudinary.com' || at < 0) return { url, width: null, height: null }
  const [width, height] = shape === 'wide' ? [1200, 630] : [600, 600]
  const transform = `c_fill,g_auto,w_${width},h_${height},b_white,q_auto:good,f_jpg`
  parsed.pathname = `${parsed.pathname.slice(0, at + marker.length)}${transform}/${parsed.pathname.slice(at + marker.length)}`
  return { url: parsed.toString(), width, height }
}

function clip(text: string, max = DESCRIPTION_MAX): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  if (flat.length <= max) return flat
  const cut = flat.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s.,;:–—-]+$/, '')}…`
}

/** Same rule as the web app's formatPrice: XAF has no minor unit, others have 100. */
export function formatPrice(amountMinor: number, currency: string): string {
  const exponent = currency === 'XAF' ? 1 : 100
  const formatted = new Intl.NumberFormat('en-US', { maximumFractionDigits: exponent === 1 ? 0 : 2 })
    .format(amountMinor / exponent)
    .replace(/,/g, ' ')
  return `${formatted} ${currency}`
}

function countryName(code: string | null): string | null {
  if (code === null || code.trim() === '') return null
  if (!/^[A-Za-z]{2}$/.test(code)) return code
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(code.toUpperCase()) ?? code
  } catch {
    return code
  }
}

export function productPreview(product: PublicProductRow, store: StorePreviewRow | null): LinkPreview {
  const facts = [formatPrice(product.price_minor_units, product.currency)]
  if (product.availability === 'out_of_stock') facts.push('Out of stock')
  if (product.store_name !== null) facts.push(product.store_name)
  const lead = facts.join(' · ')
  const about = product.description === null ? '' : clip(product.description, DESCRIPTION_MAX - lead.length - 3)
  const source = product.image_url !== null && product.image_kind === 'image'
    ? { url: product.image_url, shape: 'wide' as const }
    : store?.banner_url != null
      ? { url: store.banner_url, shape: 'wide' as const }
      : (store?.logo_url ?? product.store_logo_url) != null
        ? { url: (store?.logo_url ?? product.store_logo_url) as string, shape: 'square' as const }
        : null
  return {
    kind: 'product',
    path: `/product/${product.slug}`,
    title: product.name,
    description: about === '' ? lead : `${lead} — ${about}`,
    image: source === null ? null : { ...previewImageUrl(source.url, source.shape), alt: product.name },
  }
}

export function storePreview(store: StorePreviewRow): LinkPreview {
  const place = [store.city, countryName(store.country)].filter((part): part is string => part !== null && part !== '').join(', ')
  const count = store.published_product_count
  const facts = [count === 1 ? '1 product' : `${count} products`, ...(place === '' ? [] : [place])].join(' · ')
  const about = store.description === null || store.description.trim() === ''
    ? `Browse ${store.name} on SiMBBiZ and contact the store directly.`
    : clip(store.description, DESCRIPTION_MAX - facts.length - 3)
  const source = store.banner_url !== null
    ? { url: store.banner_url, shape: 'wide' as const }
    : store.logo_url !== null
      ? { url: store.logo_url, shape: 'square' as const }
      : null
  return {
    kind: 'store',
    path: `/store/${store.slug}`,
    title: store.name,
    description: `${facts} — ${about}`,
    image: source === null ? null : { ...previewImageUrl(source.url, source.shape), alt: store.name },
  }
}
