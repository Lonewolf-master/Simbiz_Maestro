/**
 * Seeds a demo catalogue: 100 published products with images, spread across
 * six demo vendor stores, so a development or demo environment is not empty
 * (DEC-0033).
 *
 * Source: DummyJSON (https://dummyjson.com), a free mock e-commerce API whose
 * images on cdn.dummyjson.com are meant to be used by demo apps. Images are
 * linked, not copied: media_assets rows use provider 'mock' and point at the
 * DummyJSON CDN. Replace them with Cloudinary uploads once that pipeline lands.
 *
 * Safe to rerun: demo users, vendors and stores are matched by their
 * demo.simbiz.test email, products by (store, name), images by provider id.
 * Nothing outside the demo accounts is changed.
 *
 *   npm run db:seed-demo
 */
import type { PoolClient } from 'pg'
import { loadConfig } from '../../config/config.ts'
import { createDatabasePool } from '../pool.ts'

const SOURCE_URL =
  'https://dummyjson.com/products?limit=0&select=title,description,category,price,images,availabilityStatus'
const PRODUCT_COUNT = 100
const IMAGES_PER_PRODUCT = 3
const XAF_PER_USD = 600
const DEMO_EMAIL_DOMAIN = 'demo.simbiz.test'

interface SourceProduct {
  id: number
  title: string
  description: string
  category: string
  price: number
  images: string[]
  availabilityStatus?: string
}

interface DemoStore {
  key: string
  name: string
  slug: string
  owner: string
  description: string
  city: string
  area: string
  categorySlug: string
  sources: string[]
}

/** Invented businesses; none of them exists. */
const STORES: DemoStore[] = [
  {
    key: 'tech',
    name: 'Akwa Tech Hub',
    slug: 'akwa-tech-hub',
    owner: 'Akwa Tech Hub',
    description: 'Demo store: phones, laptops, tablets and accessories. Mock catalogue data.',
    city: 'Douala',
    area: 'Akwa',
    categorySlug: 'electronics',
    sources: ['smartphones', 'laptops', 'tablets', 'mobile-accessories'],
  },
  {
    key: 'fashion',
    name: 'Bonamoussadi Style House',
    slug: 'bonamoussadi-style-house',
    owner: 'Bonamoussadi Style House',
    description: 'Demo store: clothing, shoes and bags. Mock catalogue data.',
    city: 'Douala',
    area: 'Bonamoussadi',
    categorySlug: 'clothing',
    sources: ['mens-shirts', 'tops', 'womens-dresses', 'mens-shoes', 'womens-shoes', 'womens-bags'],
  },
  {
    key: 'beauty',
    name: 'Bastos Beauty Bar',
    slug: 'bastos-beauty-bar',
    owner: 'Bastos Beauty Bar',
    description: 'Demo store: makeup, fragrance and skincare. Mock catalogue data.',
    city: 'Yaoundé',
    area: 'Bastos',
    categorySlug: 'beauty',
    sources: ['beauty', 'fragrances', 'skin-care'],
  },
  {
    key: 'grocery',
    name: 'Mokolo Fresh Market',
    slug: 'mokolo-fresh-market',
    owner: 'Mokolo Fresh Market',
    description: 'Demo store: fresh produce and everyday groceries. Mock catalogue data.',
    city: 'Yaoundé',
    area: 'Mokolo',
    categorySlug: 'groceries',
    sources: ['groceries'],
  },
  {
    key: 'home',
    name: 'Bonapriso Home & Living',
    slug: 'bonapriso-home-living',
    owner: 'Bonapriso Home & Living',
    description: 'Demo store: furniture, decor and kitchenware. Mock catalogue data.',
    city: 'Douala',
    area: 'Bonapriso',
    categorySlug: 'household',
    sources: ['furniture', 'home-decoration', 'kitchen-accessories'],
  },
  {
    key: 'accessories',
    name: 'Melen Watches & Jewels',
    slug: 'melen-watches-jewels',
    owner: 'Melen Watches & Jewels',
    description: 'Demo store: watches, jewellery and sunglasses. Mock catalogue data.',
    city: 'Yaoundé',
    area: 'Melen',
    categorySlug: 'accessories',
    sources: ['mens-watches', 'womens-watches', 'womens-jewellery', 'sunglasses'],
  },
]

/** DummyJSON category -> SiMBBiZ category slug. Unlisted categories are skipped. */
const CATEGORY_MAP: Record<string, string> = {
  beauty: 'makeup',
  fragrances: 'fragrance',
  'skin-care': 'skincare',
  furniture: 'furniture',
  'home-decoration': 'home-decor',
  'kitchen-accessories': 'kitchenware',
  laptops: 'computers',
  tablets: 'computers',
  smartphones: 'smartphones',
  'mobile-accessories': 'phone-accessories',
  'mens-shirts': 'menswear',
  tops: 'womenswear',
  'womens-dresses': 'womenswear',
  'mens-shoes': 'footwear',
  'womens-shoes': 'footwear',
  'womens-bags': 'bags',
  'mens-watches': 'watches',
  'womens-watches': 'watches',
  'womens-jewellery': 'jewelry',
  sunglasses: 'accessories',
  groceries: 'groceries',
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

/** USD -> whole XAF, rounded to a shelf-friendly step (XAF has no subunit, DEC-0017). */
function toXaf(usd: number): number {
  const raw = usd * XAF_PER_USD
  const step = raw >= 5000 ? 500 : 50
  return Math.max(step, Math.round(raw / step) * step)
}

function mimeTypeOf(url: string): string | null {
  if (url.endsWith('.webp')) return 'image/webp'
  if (url.endsWith('.png')) return 'image/png'
  if (url.endsWith('.jpg') || url.endsWith('.jpeg')) return 'image/jpeg'
  return null
}

function isSourceProduct(value: unknown): value is SourceProduct {
  if (typeof value !== 'object' || value === null) return false
  const p = value as Record<string, unknown>
  return (
    typeof p.id === 'number' &&
    typeof p.title === 'string' &&
    typeof p.description === 'string' &&
    typeof p.category === 'string' &&
    typeof p.price === 'number' &&
    Array.isArray(p.images) &&
    p.images.every((image) => typeof image === 'string' && image.startsWith('https://cdn.dummyjson.com/'))
  )
}

async function fetchSourceProducts(): Promise<SourceProduct[]> {
  const response = await fetch(SOURCE_URL, { headers: { accept: 'application/json' } })
  if (!response.ok) throw new Error(`DummyJSON responded ${response.status}.`)
  const body = (await response.json()) as { products?: unknown }
  if (!Array.isArray(body.products)) throw new Error('DummyJSON response has no products array.')
  return body.products.filter(isSourceProduct)
}

/**
 * Picks PRODUCT_COUNT products, round-robin across source categories so every
 * store gets a varied shelf, skipping repeated titles.
 */
function pickProducts(all: SourceProduct[]): SourceProduct[] {
  const byCategory = new Map<string, SourceProduct[]>()
  for (const product of [...all].sort((a, b) => a.id - b.id)) {
    if (CATEGORY_MAP[product.category] === undefined || product.images.length === 0) continue
    const list = byCategory.get(product.category) ?? []
    list.push(product)
    byCategory.set(product.category, list)
  }
  const picked: SourceProduct[] = []
  const titles = new Set<string>()
  const queues = [...byCategory.values()]
  while (picked.length < PRODUCT_COUNT && queues.some((queue) => queue.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift()
      if (next === undefined) continue
      const title = next.title.trim().toLowerCase()
      if (titles.has(title)) continue
      titles.add(title)
      picked.push(next)
      if (picked.length === PRODUCT_COUNT) break
    }
  }
  return picked
}

async function categoryIds(client: PoolClient): Promise<Map<string, string>> {
  const slugs = [...new Set([...Object.values(CATEGORY_MAP), ...STORES.map((store) => store.categorySlug)])]
  const result = await client.query<{ id: string; slug: string }>(
    'SELECT id, slug FROM categories WHERE slug = ANY($1) AND is_active',
    [slugs],
  )
  const ids = new Map(result.rows.map((row) => [row.slug, row.id]))
  const missing = slugs.filter((slug) => !ids.has(slug))
  if (missing.length > 0) throw new Error(`Missing categories (run migrations first): ${missing.join(', ')}`)
  return ids
}

/** Creates or reactivates the demo owner, vendor and active main store. */
async function upsertStore(client: PoolClient, store: DemoStore, categoryId: string) {
  const email = `demo-${store.key}@${DEMO_EMAIL_DOMAIN}`
  const user = await client.query<{ id: string }>(
    `INSERT INTO users (email, display_name, locale)
     SELECT $1, $2, 'en'
     WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(email) = lower($1))
     RETURNING id`,
    [email, store.owner],
  )
  const userId =
    user.rows[0]?.id ??
    (await client.query<{ id: string }>('SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1', [email])).rows[0]?.id
  if (userId === undefined) throw new Error(`Could not create demo user ${email}.`)
  await client.query(
    `UPDATE users SET status = 'active', deleted_at = NULL, suspended_at = NULL, deactivated_at = NULL WHERE id = $1`,
    [userId],
  )
  await client.query('INSERT INTO user_profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [userId])

  let vendorId = (await client.query<{ id: string }>('SELECT id FROM vendors WHERE user_id = $1 LIMIT 1', [userId])).rows[0]?.id
  if (vendorId === undefined) {
    vendorId = (
      await client.query<{ id: string }>(
        `INSERT INTO vendors (user_id, status, business_name, business_description)
         VALUES ($1, 'active', $2, $3) RETURNING id`,
        [userId, store.name, store.description],
      )
    ).rows[0]?.id
  }
  if (vendorId === undefined) throw new Error(`Could not create demo vendor for ${store.name}.`)
  await client.query(`UPDATE vendors SET status = 'active', deleted_at = NULL WHERE id = $1`, [vendorId])

  let storeId = (
    await client.query<{ id: string }>('SELECT id FROM stores WHERE vendor_id = $1 AND is_main LIMIT 1', [vendorId])
  ).rows[0]?.id
  if (storeId === undefined) {
    const taken = await client.query('SELECT 1 FROM stores WHERE slug = $1 AND deleted_at IS NULL', [store.slug])
    const slug = taken.rowCount === 0 ? store.slug : `${store.slug}-demo`
    storeId = (
      await client.query<{ id: string }>(
        `INSERT INTO stores (vendor_id, is_main, name, slug, description, category_id, status, country, city, area)
         VALUES ($1, true, $2, $3, $4, $5, 'active', 'CM', $6, $7) RETURNING id`,
        [vendorId, store.name, slug, store.description, categoryId, store.city, store.area],
      )
    ).rows[0]?.id
  }
  if (storeId === undefined) throw new Error(`Could not create demo store ${store.name}.`)
  await client.query(
    `UPDATE stores SET status = 'active', deleted_at = NULL, suspended_at = NULL, closed_at = NULL WHERE id = $1`,
    [storeId],
  )
  return { userId, storeId }
}

async function freeProductSlug(client: PoolClient, title: string): Promise<string> {
  const root = slugify(title) || 'product'
  for (let attempt = 1; attempt <= 50; attempt += 1) {
    const candidate = attempt === 1 ? root : `${root}-${attempt}`
    const taken = await client.query('SELECT 1 FROM products WHERE slug = $1 AND deleted_at IS NULL', [candidate])
    if (taken.rowCount === 0) return candidate
  }
  return `${root}-${Date.now().toString(36)}`
}

/** Inserts the product unless the store already lists one with this name. */
async function upsertProduct(
  client: PoolClient,
  source: SourceProduct,
  owner: { userId: string; storeId: string },
  categoryId: string,
  publishedHoursAgo: number,
): Promise<{ created: boolean; primaryMediaId: string | null }> {
  const name = source.title.trim()
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM products
     WHERE store_id = $1 AND lower(btrim(name)) = lower(btrim($2)) AND deleted_at IS NULL LIMIT 1`,
    [owner.storeId, name],
  )
  let productId = existing.rows[0]?.id
  const created = productId === undefined
  if (productId === undefined) {
    const availability = source.availabilityStatus === 'Out of Stock' ? 'out_of_stock' : 'available'
    productId = (
      await client.query<{ id: string }>(
        `INSERT INTO products (store_id, category_id, name, slug, description, price_minor_units, currency,
                               status, availability, attributes, published_at, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'XAF', 'published', $7, '{}'::jsonb,
                 now() - make_interval(hours => $8), now() - make_interval(hours => $8))
         RETURNING id`,
        [owner.storeId, categoryId, name, await freeProductSlug(client, name), source.description.trim(),
          toXaf(source.price), availability, publishedHoursAgo],
      )
    ).rows[0]?.id
  }
  if (productId === undefined) throw new Error(`Could not create product ${name}.`)

  let primaryMediaId: string | null = null
  const images = source.images.slice(0, IMAGES_PER_PRODUCT)
  for (const [index, url] of images.entries()) {
    const publicId = `dummyjson/product/${source.id}/${index + 1}`
    await client.query(
      `INSERT INTO media_assets (provider, provider_public_id, url, secure_url, owner_user_id, store_id,
                                 kind, mime_type, status, rights_attested)
       VALUES ('mock', $1, $2, $2, $3, $4, 'image', $5, 'approved', false)
       ON CONFLICT (provider, provider_public_id) DO NOTHING`,
      [publicId, url, owner.userId, owner.storeId, mimeTypeOf(url)],
    )
    const mediaId = (
      await client.query<{ id: string }>(
        `SELECT id FROM media_assets WHERE provider = 'mock' AND provider_public_id = $1`,
        [publicId],
      )
    ).rows[0]?.id
    if (mediaId === undefined) throw new Error(`Could not record image ${publicId}.`)
    if (index === 0) primaryMediaId = mediaId
    await client.query(
      `INSERT INTO product_media (product_id, media_id, sort_order, is_primary)
       SELECT $1, $2, $3, $4
       WHERE NOT EXISTS (SELECT 1 FROM product_media WHERE product_id = $1 AND media_id = $2)
         AND NOT ($4 AND EXISTS (SELECT 1 FROM product_media WHERE product_id = $1 AND is_primary))`,
      [productId, mediaId, index, index === 0],
    )
  }
  return { created, primaryMediaId }
}

async function main(): Promise<void> {
  const sources = pickProducts(await fetchSourceProducts())
  if (sources.length < PRODUCT_COUNT) {
    throw new Error(`DummyJSON returned only ${sources.length} usable products; ${PRODUCT_COUNT} are needed.`)
  }

  const config = loadConfig()
  const pool = createDatabasePool(config.databaseUrl)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const categories = await categoryIds(client)
    const owners = new Map<string, { userId: string; storeId: string; bannerSet: boolean }>()
    for (const store of STORES) {
      const categoryId = categories.get(store.categorySlug)
      if (categoryId === undefined) throw new Error(`Missing category ${store.categorySlug}.`)
      for (const source of store.sources) {
        owners.set(source, { ...(await upsertStore(client, store, categoryId)), bannerSet: false })
      }
    }

    let created = 0
    for (const [index, source] of sources.entries()) {
      const owner = owners.get(source.category)
      const categoryId = categories.get(CATEGORY_MAP[source.category] ?? '')
      if (owner === undefined || categoryId === undefined) continue
      // Spread publication over the last ~3 weeks so "newest" ordering is varied.
      const result = await upsertProduct(client, source, owner, categoryId, index * 5)
      if (result.created) created += 1
      if (!owner.bannerSet && result.primaryMediaId !== null) {
        await client.query('UPDATE stores SET banner_media_id = COALESCE(banner_media_id, $2) WHERE id = $1', [
          owner.storeId,
          result.primaryMediaId,
        ])
        for (const entry of owners.values()) {
          if (entry.storeId === owner.storeId) entry.bannerSet = true
        }
      }
    }
    await client.query('COMMIT')
    console.log(
      JSON.stringify({ event: 'demo_catalogue_seeded', stores: STORES.length, products: sources.length, created }),
    )
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
})
