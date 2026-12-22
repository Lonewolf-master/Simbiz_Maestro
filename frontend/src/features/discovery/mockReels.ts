import type { Post } from '../types.ts'

/*
 * Presentation-only fallbacks used until Cloudinary and the reels endpoint are
 * populated. Artwork is copied from simbiz-maestro-mobile-ui/public/products,
 * keeping the production shell visually aligned with the supplied reference.
 */
const mockReelDetails = [
  ['Winter Hoodie Dress', 'Mode Chic', 'mode-chic', '/mock-products/winter-hoodie.png'],
  ['A statement suit for your next big moment', 'Vitrigo Fashion', 'vitrigo-fashion', '/mock-products/purple-suit.png'],
  ['Street-ready comfort, made for the city', 'TechZone', 'tech-zone', '/mock-products/sneakers.png'],
  ['Sound that keeps your day moving', 'TechZone Cameroon', 'techzone-cameroon', '/mock-products/headphones.png'],
  ['Everyday layers with a bold edge', 'Mode Chic', 'mode-chic', '/mock-products/street-jacket.png'],
  ['A calmer, more beautiful home starts here', 'Home Decor Plus', 'home-decor-plus', '/mock-products/home-decor.png'],
  ['Your new favourite cold-weather look', 'Mode Chic', 'mode-chic', '/mock-products/winter-hoodie.png'],
  ['Tailored colour for confident days', 'Vitrigo Fashion', 'vitrigo-fashion', '/mock-products/purple-suit.png'],
  ['Fresh steps for wherever you are headed', 'TechZone', 'tech-zone', '/mock-products/sneakers.png'],
  ['Bring elevated comfort into your space', 'Home Decor Plus', 'home-decor-plus', '/mock-products/home-decor.png'],
] as const

export const DEFAULT_REELS: Post[] = mockReelDetails.map(([title, storeName, slug, secureUrl], index) => ({
  id: `mock-reel-${index + 1}`,
  store: { id: `mock-store-${slug}`, slug, name: storeName, logo_url: null },
  body: `${title}\nFind your next favourite, made close to home.`,
  status: 'published',
  media: [{
    id: `mock-media-${index + 1}`,
    kind: 'image',
    url: secureUrl,
    secure_url: secureUrl,
    mime_type: 'image/png',
    width_px: null,
    height_px: null,
    duration_sec: null,
    is_primary: true,
  }],
  engagement: { like_count: 248 + index * 137, save_count: 30 + index * 11, comment_count: 8 + index * 3 },
  created_at: '2026-12-20T00:00:00.000Z',
  updated_at: '2026-12-20T00:00:00.000Z',
}))
