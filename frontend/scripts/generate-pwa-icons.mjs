/**
 * Generates the PWA PNG icons (TP-0706) by rasterizing the same artwork as
 * public/app-icon.svg: brand-green rounded square, white house, green door.
 * Supersampled 4x for smooth edges; maskable variant keeps all glyph pixels
 * inside the central 80% safe zone (the artwork already satisfies this).
 *
 * Usage: node scripts/generate-pwa-icons.mjs
 */
import { deflateSync } from 'node:zlib'
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, 'public', 'icons')

const BRAND = [0x23, 0x67, 0x47, 0xff] // #236747
const WHITE = [0xff, 0xff, 0xff, 0xff]
const TRANSPARENT = [0, 0, 0, 0]

const SS = 4 // supersample factor

/* ---------- geometry (512-viewBox coordinates) ---------- */

const HOUSE = [
  [110, 226],
  [256, 112],
  [366, 226],
  [366, 400],
  [110, 400],
]
const DOOR_LEFT = [182, 276, 54, 124]   // x, y, w, h
const DOOR_RIGHT = [276, 276, 54, 124]
const LINTEL = [154, 226, 204, 34]
const CORNER_R = 112

function pointInPolygon(x, y, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function inRect(x, y, [rx, ry, rw, rh]) {
  return x >= rx && x < rx + rw && y >= ry && y < ry + rh
}

function inRoundedRect(x, y, size, radius) {
  if (x < 0 || y < 0 || x >= size || y >= size) return false
  const cx = Math.min(Math.max(x, radius), size - radius)
  const cy = Math.min(Math.max(y, radius), size - radius)
  const dx = x - cx
  const dy = y - cy
  return dx * dx + dy * dy <= radius * radius
}

function pixelAt(x, y) {
  // x, y in 512-space (may be fractional after downsample averaging handled by caller)
  if (!inRoundedRect(x, y, 512, CORNER_R)) return TRANSPARENT
  if (inRect(x, y, LINTEL)) return BRAND
  if (inRect(x, y, DOOR_LEFT) || inRect(x, y, DOOR_RIGHT)) return BRAND
  if (pointInPolygon(x, y, HOUSE)) return WHITE
  return BRAND
}

/* ---------- PNG encoding ---------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buf) {
  let crc = 0xffffffff
  for (const byte of buf) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // RGBA
  const raw = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 4)
    raw[rowStart] = 0 // filter: none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/* ---------- render ---------- */

function renderIcon(size) {
  const big = size * SS
  const rgba = Buffer.alloc(big * big * 4)
  for (let y = 0; y < big; y += 1) {
    for (let x = 0; x < big; x += 1) {
      // Map supersampled pixel to 512-space coordinates.
      const gx = ((x + 0.5) / big) * 512
      const gy = ((y + 0.5) / big) * 512
      const [r, g, b, a] = pixelAt(gx, gy)
      const idx = (y * big + x) * 4
      rgba[idx] = r
      rgba[idx + 1] = g
      rgba[idx + 2] = b
      rgba[idx + 3] = a
    }
  }
  // Box-downsample to target size.
  const out = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0, g = 0, b = 0, a = 0
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const si = (((y * SS + sy) * big) + (x * SS + sx)) * 4
          r += rgba[si]
          g += rgba[si + 1]
          b += rgba[si + 2]
          a += rgba[si + 3]
        }
      }
      const n = SS * SS
      const di = (y * size + x) * 4
      out[di] = Math.round(r / n)
      out[di + 1] = Math.round(g / n)
      out[di + 2] = Math.round(b / n)
      out[di + 3] = Math.round(a / n)
    }
  }
  return encodePng(size, size, out)
}

mkdirSync(OUT, { recursive: true })
for (const size of [192, 512]) {
  writeFileSync(join(OUT, `icon-${size}.png`), renderIcon(size))
  writeFileSync(join(OUT, `icon-maskable-${size}.png`), renderIcon(size))
}
console.log('Wrote public/icons/icon-{192,512}.png and icon-maskable-{192,512}.png')
