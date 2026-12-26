/**
 * Recently viewed products — kept on this device only (localStorage), never
 * sent to the server, so no viewing history is shared with vendors (BR-022).
 */

import type { ProductDetail, ProductListItem } from '../types.ts'

const KEY = 'simbiz-recent'
const MAX = 16

export function readRecentlyViewed(): ProductListItem[] {
  try {
    const raw = window.localStorage.getItem(KEY)
    const parsed = raw === null ? [] : (JSON.parse(raw) as ProductListItem[])
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item?.id === 'string') : []
  } catch {
    return []
  }
}

export function recordRecentlyViewed(product: ProductDetail): void {
  const snapshot: ProductListItem = {
    id: product.id,
    slug: product.slug,
    name: product.name,
    description_excerpt: null,
    price: product.price,
    currency: product.currency,
    availability: product.availability,
    image_url: product.image_url ?? product.media.find((media) => media.kind === 'image')?.url ?? null,
    category: product.category,
    store: product.store ? { slug: product.store.slug, name: product.store.name, logo_url: product.store.logo_url } : null,
    rating: product.rating,
    sponsored: false,
    share_url: product.share_url,
    published_at: product.published_at,
    created_at: product.created_at,
  }
  try {
    const next = [snapshot, ...readRecentlyViewed().filter((item) => item.id !== product.id)].slice(0, MAX)
    window.localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* storage unavailable */
  }
}

export function clearRecentlyViewed(): void {
  try {
    window.localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
