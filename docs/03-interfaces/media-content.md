# Media & Content Specification

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

---

## 1. Overview

This document defines the media handling, content management, and delivery specifications for the Local Goods Discovery & Vendor Commerce Platform. It covers image/video processing, CDN strategy, upload pipelines, and AI-generated content handling.

### 1.1 Media Scope

| Media Type | Use Cases | Max Size | Formats |
|------------|-----------|----------|---------|
| **Product Images** | Product gallery, feed cards, thumbnails | 10 MB | JPEG, WebP, PNG, AVIF |
| **Product Videos** | Feed videos, product demos (short) | 50 MB | MP4 (H.264), WebM (VP9) |
| **Store Media** | Store banner, logo, profile | 5 MB | JPEG, WebP, PNG, SVG (logo) |
| **User Avatars** | Profile pictures | 2 MB | JPEG, WebP, PNG |
| **AI-Generated** | Posters, presenter video frames, scripts | 20 MB | PNG, MP4, TXT/MD |
| **Category Icons** | Category chips, navigation | 500 KB | SVG, PNG, WebP |

### 1.2 Key Requirements (from SRS & Master Prompt)

| Requirement | Reference | Implementation |
|-------------|-----------|----------------|
| **CDN Delivery** | CON-0009, NFR-0001 | All media served via CDN with signed URLs |
| **Upload Pipeline** | FR-0031, FR-0032 | Direct-to-object-storage with presigned URLs |
| **Optimization** | NFR-0001 | Auto-resize, compress, transcode on upload |
| **AI Content Labeling** | BR-0023, DEC-0012 | Watermark + metadata labeling mandatory |
| **Content Moderation** | FR-0024, FR-0025 | Pre-publish scan + post-publish reporting |
| **Accessibility** | NFR-0004 | Alt text required; captions for video |

---

## 2. Object Storage & CDN Architecture

### 2.1 Storage Layout

```
s3://simbiz-media/
├── products/
│   ├── {product_id}/
│   │   ├── original/          # Vendor upload (preserved)
│   │   ├── optimized/         # WebP/AVIF, multiple sizes
│   │   │   ├── thumbnail_160x160.webp
│   │   │   ├── card_400x300.webp
│   │   │   ├── detail_800x600.webp
│   │   │   └── full_1600x1200.webp
│   │   ├── video/
│   │   │   ├── original.mp4
│   │   │   ├── hls/           # HLS segments for streaming
│   │   │   │   ├── master.m3u8
│   │   │   │   ├── 360p.m3u8
│   │   │   │   ├── 720p.m3u8
│   │   │   │   └── segments/
│   │   │   └── dash/          # DASH segments
│   │   └── metadata.json      # Dimensions, format, processing info
│
├── stores/
│   ├── {store_id}/
│   │   ├── logo/
│   │   │   ├── original.svg
│   │   │   └── optimized/
│   │   ├── banner/
│   │   │   ├── original.jpg
│   │   │   └── optimized/
│   │   └── metadata.json
│
├── users/
│   ├── {user_id}/
│   │   ├── avatar/
│   │   │   ├── original.jpg
│   │   │   └── optimized/
│   │   └── metadata.json
│
├── ai-generated/
│   ├── {vendor_id}/
│   │   ├── {content_id}/
│   │   │   ├── poster_1024x1024.png
│   │   │   ├── script.md
│   │   │   ├── voiceover.mp3
│   │   │   ├── presenter_video.mp4
│   │   │   └── metadata.json  # Includes AI provider, prompt, rights verification
│
├── categories/
│   ├── {category_id}/
│   │   ├── icon.svg
│   │   └── metadata.json
│
└── temp/
    └── {upload_session_id}/   # Temporary uploads (TTL 24h)
```

### 2.2 CDN Configuration

| Setting | Value | Purpose |
|---------|-------|---------|
| **Provider** | CloudFront / Cloud CDN / Azure CDN (ODP-0004) | Global edge delivery |
| **Origin** | Object storage bucket (private) | Secure origin |
| **Cache Behavior** | | |
| - Static assets (JS, CSS, fonts) | `Cache-Control: public, max-age=31536000, immutable` | Long-term caching |
| - Product images (optimized) | `Cache-Control: public, max-age=2592000` | 30 days |
| - Product videos (HLS/DASH) | `Cache-Control: public, max-age=86400` | 1 day (manifest), segments longer |
| - AI-generated content | `Cache-Control: public, max-age=604800` | 7 days |
| - Signed URLs | `Cache-Control: private, max-age=300` | 5 min for auth'd content |
| **Compression** | Brotli + Gzip at edge | Automatic |
| **Image Optimization** | CDN-level (if supported) or origin | WebP/AVIF auto-convert |
| **Geo-Restriction** | None initially (ODP-0006) | Future: restrict by market |
| **WAF** | Enabled (rate limiting, bot protection) | NFR-0011, NFR-0012 |

### 2.3 Signed URL Pattern

```typescript
// All media URLs are signed with short TTL
interface MediaUrl {
  url: string;           // https://cdn.simbiz.com/products/{id}/optimized/card_400x300.webp?sig=...
  expiresAt: string;     // ISO 8601 UTC (typically 5-15 minutes)
  transformations?: string[]; // Applied: ['resize:400x300', 'format:webp', 'quality:80']
}

// Generation (backend)
function generateSignedUrl(key: string, ttlSeconds: number = 900): MediaUrl {
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
  const signature = signUrl(key, expiresAt); // HMAC-SHA256 with secret
  return {
    url: `https://${CDN_DOMAIN}/${key}?exp=${expiresAt.getTime()}&sig=${signature}`,
    expiresAt: expiresAt.toISOString()
  };
}
```

---

## 3. Upload Pipeline

### 3.1 Direct Upload Flow (Presigned URLs)

```
Vendor Dashboard / Product Create
         │
         ▼
Request presigned upload URL (POST /api/media/presigned-url)
         │
         ▼
Backend validates:
  - User has vendor role
  - Store ownership
  - File type in whitelist
  - Size within limits
         │
         ▼
Returns: { uploadUrl, key, fields, expiresAt }
         │
         ▼
Client uploads directly to object storage (PUT)
         │
         ▼
Object storage triggers EventBridge/SNS → Processing Lambda
         │
         ▼
Processing Pipeline (async):
  1. Virus scan (ClamAV)
  2. MIME validation (magic bytes)
  3. Image: Sharp → resize, compress, WebP/AVIF
  4. Video: FFmpeg → transcode, HLS/DASH, thumbnails
  5. Generate metadata.json
  6. Update DB media record (status: ready)
  7. Invalidate CDN cache for key prefix
         │
         ▼
Webhook/notification to client (polling or WebSocket)
```

### 3.2 Presigned URL API

```typescript
// POST /api/media/presigned-url
interface PresignedUrlRequest {
  purpose: 'product_image' | 'product_video' | 'store_logo' | 'store_banner' | 'avatar' | 'ai_generated';
  storeId?: string;          // Required for product/store media
  productId?: string;        // Required for product media
  fileName: string;          // Original filename
  contentType: string;       // MIME type
  fileSize: number;          // Bytes
}

interface PresignedUrlResponse {
  uploadUrl: string;         // PUT URL for direct upload
  key: string;               // Object key in bucket
  fields?: Record<string, string>; // Additional form fields (if multipart)
  expiresAt: string;         // ISO 8601 (typically 15 minutes)
  maxFileSize: number;       // Enforced limit
  allowedTypes: string[];    // Whitelist
}

// Example response for product image
{
  "uploadUrl": "https://simbiz-media.s3.region.amazonaws.com/products/abc123/original/upload.jpg?X-Amz-Algorithm=...",
  "key": "products/abc123/original/upload.jpg",
  "expiresAt": "2025-01-15T10:30:00Z",
  "maxFileSize": 10485760,
  "allowedTypes": ["image/jpeg", "image/png", "image/webp", "image/avif"]
}
```

### 3.3 Client-Side Upload (Resumable for Large Files)

```typescript
// For videos > 20MB: multipart upload
async function uploadLargeFile(file: File, presigned: PresignedUrlResponse) {
  const chunkSize = 5 * 1024 * 1024; // 5MB parts
  const uploadId = await initiateMultipartUpload(presigned.key);
  
  const parts = [];
  for (let start = 0; start < file.size; start += chunkSize) {
    const chunk = file.slice(start, start + chunkSize);
    const partNumber = parts.length + 1;
    const partUrl = getPartUploadUrl(presigned.uploadUrl, uploadId, partNumber);
    
    const response = await fetch(partUrl, {
      method: 'PUT',
      body: chunk,
      headers: { 'Content-Type': file.type }
    });
    
    parts.push({ PartNumber: partNumber, ETag: response.headers.get('ETag') });
    
    // Progress update
    onProgress((start + chunk.size) / file.size);
  }
  
  await completeMultipartUpload(presigned.key, uploadId, parts);
}
```

---

## 4. Image Processing Pipeline

### 4.1 Transformation Specifications

| Output Variant | Dimensions | Format | Quality | Use Case |
|----------------|------------|--------|---------|----------|
| **thumbnail** | 160×160 (1:1) | WebP | 75 | Feed cards, search results, related products |
| **card** | 400×300 (4:3) | WebP | 80 | Product grid cards, category pages |
| **detail** | 800×600 (4:3) | WebP | 85 | Product detail gallery |
| **full** | 1600×1200 (4:3) | WebP | 90 | Zoom/view full size |
| **og:image** | 1200×630 (1.91:1) | WebP (implemented as JPEG, `q_auto:good`: WhatsApp does not show WebP previews reliably; DEC-0059) | 85 | Social sharing preview |
| **store_logo** | 200×200 (1:1) | WebP/PNG | 90 | Store header, vendor profile |
| **store_banner** | 1200×400 (3:1) | WebP | 85 | Store page header |
| **avatar** | 128×128 (1:1) | WebP | 85 | User profile, reviews, inquiries |

### 4.2 Processing Rules

```typescript
interface ImageProcessingConfig {
  // Input validation
  maxInputDimensions: { width: 4096, height: 4096 };
  maxInputFileSize: 10 * 1024 * 1024; // 10 MB
  allowedInputFormats: ['jpeg', 'png', 'webp', 'avif', 'heic'];
  
  // Output variants (generated in parallel)
  variants: [
    { name: 'thumbnail', width: 160, height: 160, fit: 'cover', format: 'webp', quality: 75 },
    { name: 'card', width: 400, height: 300, fit: 'cover', format: 'webp', quality: 80 },
    { name: 'detail', width: 800, height: 600, fit: 'inside', format: 'webp', quality: 85 },
    { name: 'full', width: 1600, height: 1200, fit: 'inside', format: 'webp', quality: 90 },
    { name: 'og', width: 1200, height: 630, fit: 'cover', format: 'webp', quality: 85 }
  ];
  
  // Processing options
  stripMetadata: true;           // Remove EXIF, GPS, etc. (privacy)
  autoOrient: true;              // Rotate based on EXIF orientation
  progressive: true;             // Progressive JPEG / interlaced PNG
  mozjpeg: true;                 // Use mozjpeg encoder for JPEG fallback
  
  // AI-generated content handling
  aiContent: {
    addWatermark: true;          // Visible watermark "AI Generated"
    embedMetadata: true;         // C2PA / IPTC metadata
    watermarkPosition: 'bottom-right';
    watermarkOpacity: 0.3;
  };
}
```

### 4.3 Sharp Processing Example

```javascript
// Image processing with Sharp (Node.js)
const sharp = require('sharp');

async function processImage(inputBuffer, config, isAIContent = false) {
  const pipeline = sharp(inputBuffer, { failOnError: false })
    .rotate() // Auto-orient from EXIF
    .withMetadata({ orientation: 0 }); // Strip orientation tag
  
  // Strip all metadata for privacy (EXIF, ICC, XMP, IPTC)
  if (config.stripMetadata) {
    pipeline.withMetadata({});
  }
  
  const variants = await Promise.all(
    config.variants.map(async (variant) => {
      let variantPipeline = pipeline.clone()
        .resize(variant.width, variant.height, {
          fit: variant.fit,
          withoutEnlargement: true
        });
      
      // Format-specific options
      if (variant.format === 'webp') {
        variantPipeline = variantPipeline.webp({ 
          quality: variant.quality,
          effort: 4,
          smartSubsample: true
        });
      } else if (variant.format === 'avif') {
        variantPipeline = variantPipeline.avif({ 
          quality: variant.quality,
          effort: 4
        });
      }
      
      // AI content watermarking
      if (isAIContent && config.aiContent.addWatermark) {
        const watermark = await generateWatermark(config.aiContent);
        variantPipeline = variantPipeline.composite([{
          input: watermark,
          gravity: config.aiContent.watermarkPosition,
          blend: 'over'
        }]);
      }
      
      const outputBuffer = await variantPipeline.toBuffer();
      
      // Embed C2PA metadata for AI content
      if (isAIContent && config.aiContent.embedMetadata) {
        await embedC2PAMetadata(outputBuffer, {
          generator: 'simbiz-ai-studio',
          provider: 'openai|anthropic|stability|runway',
          prompt: '...', // truncated
          timestamp: new Date().toISOString()
        });
      }
      
      return { variant: variant.name, buffer: outputBuffer };
    })
  );
  
  return variants;
}
```

---

## 5. Video Processing Pipeline

### 5.1 Transformation Specifications

| Output | Resolution | Bitrate | Codec | Use Case |
|--------|------------|---------|-------|----------|
| **360p** | 640×360 | 800 kbps | H.264 | Mobile 3G/low bandwidth |
| **720p** | 1280×720 | 2.5 Mbps | H.264 | Standard WiFi |
| **1080p** | 1920×1080 | 5 Mbps | H.264 | High-quality (optional) |
| **Thumbnail** | 400×225 | — | JPEG | Poster image, feed preview |
| **GIF Preview** | 320×180 | — | GIF | Auto-play preview (muted) |

### 5.2 HLS/DASH Packaging

```bash
# FFmpeg command for HLS packaging
ffmpeg -i input.mp4 \
  -filter_complex "[v:0]split=3[v1][v2][v3];[v1]scale=640:360[v1out];[v2]scale=1280:720[v2out];[v3]scale=1920:1080[v3out]" \
  -map "[v1out]" -c:v:0 libx264 -b:v:0 800k -maxrate:v:0 800k -bufsize:v:0 1600k \
  -map "[v2out]" -c:v:1 libx264 -b:v:1 2500k -maxrate:v:1 2500k -bufsize:v:1 5000k \
  -map "[v3out]" -c:v:2 libx264 -b:v:2 5000k -maxrate:v:2 5000k -bufsize:v:2 10000k \
  -map a:0 -c:a aac -b:a 128k -ac 2 \
  -f hls -hls_time 6 -hls_playlist_type vod -hls_segment_filename "segments/%v/%03d.ts" \
  -master_pl_name master.m3u8 \
  -var_stream_map "v:0,a:0 v:1,a:0 v:2,a:0" \
  "output/%v.m3u8"
```

### 5.3 Video Processing Rules

```typescript
interface VideoProcessingConfig {
  maxInputDuration: 60; // seconds (feed videos)
  maxInputFileSize: 50 * 1024 * 1024; // 50 MB
  allowedInputFormats: ['mp4', 'webm', 'mov', 'mkv'];
  
  // Output profiles
  hls: {
    segmentDuration: 6, // seconds
    playlistType: 'vod',
    variants: [
      { name: '360p', width: 640, height: 360, videoBitrate: 800, audioBitrate: 96 },
      { name: '720p', width: 1280, height: 720, videoBitrate: 2500, audioBitrate: 128 },
      { name: '1080p', width: 1920, height: 1080, videoBitrate: 5000, audioBitrate: 192 }
    ]
  };
  
  dash: {
    // Similar to HLS, segmented for DASH
  };
  
  // Poster/thumbnails
  thumbnails: {
    count: 10, // Extract 10 frames across duration
    format: 'jpeg',
    quality: 80,
    width: 400
  };
  
  // AI-generated video handling
  aiVideo: {
    addWatermark: true,
    watermarkText: 'AI Generated',
    embedMetadata: true
  };
}
```

---

## 6. AI-Generated Content Handling

### 6.1 Governance Requirements (BR-0023, DEC-0012)

| Requirement | Implementation |
|-------------|----------------|
| **Rights Verification** | Pre-generation check: vendor confirms rights to product images/brand assets used |
| **Visible Labeling** | "AI Generated" watermark on all visual outputs (posters, videos) |
| **Metadata Embedding** | C2PA/IPTC metadata with generator, provider, prompt hash, timestamp |
| **Vendor Review** | All AI content requires vendor approval before publish |
| **Reporting** | Platform logs: generation request, provider, output, vendor action, publish status |
| **Audit Trail** | Stored in `ai_content_generations` table (see data-model.md) |

### 6.2 AI Content Metadata Schema

```json
{
  "contentId": "uuidv7",
  "vendorId": "uuidv7",
  "storeId": "uuidv7",
  "productId": "uuidv7|null",
  "type": "poster|script|voiceover|presenter_video",
  "status": "draft|pending_review|approved|rejected|published|archived",
  "provider": "openai|anthropic|stability|runway|other",
  "model": "gpt-4o|dall-e-3|stable-diffusion-xl|cogvideo|...",
  "prompt": "Create a promotional poster for...",
  "promptHash": "sha256:...",
  "inputAssets": [
    { "type": "product_image", "mediaId": "uuidv7", "rightsConfirmed": true },
    { "type": "brand_logo", "mediaId": "uuidv7", "rightsConfirmed": true }
  ],
  "outputFiles": [
    { "variant": "poster_1024x1024", "mediaKey": "ai-generated/.../poster_1024x1024.png", "watermarked": true },
    { "variant": "poster_2048x2048", "mediaKey": "ai-generated/.../poster_2048x2048.png", "watermarked": true }
  ],
  "c2paMetadata": {
    "generator": "simbiz-ai-studio",
    "provider": "openai",
    "model": "dall-e-3",
    "timestamp": "2025-01-15T10:30:00Z",
    "rightsVerified": true,
    "vendorApproved": true
  },
  "vendorReview": {
    "reviewedAt": "2025-01-15T11:00:00Z",
    "action": "approved",
    "feedback": "Looks good, publish"
  },
  "publishStatus": {
    "publishedAt": "2025-01-15T11:05:00Z",
    "publishedBy": "vendor_id",
    "channels": ["whatsapp_share", "store_page", "feed_promotion"]
  },
  "createdAt": "2025-01-15T10:29:45Z",
  "updatedAt": "2025-01-15T11:05:00Z"
}
```

### 6.3 AI Generation Flow

```
Vendor opens AI Studio
       │
       ▼
Select content type (Poster / Script / Voiceover / Presenter Video)
       │
       ▼
Configure: Product, style, language, brand assets, key messages
       │
       ▼
Pre-flight check:
  - Vendor has AI credits (CON-0051)
  - Product/store exists and owned
  - Input assets rights confirmed (checkbox)
       │
       ▼
Submit generation request → Queue (async)
       │
       ▼
AI Provider API call (with timeout, retry)
       │
       ▼
Receive output → Process (watermark, metadata, optimize)
       │
       ▼
Store in ai-generated/ bucket + DB record (status: draft)
       │
       ▼
Notify vendor: "Content ready for review"
       │
       ▼
Vendor reviews → Approve / Request Changes / Reject
       │
       ▼
If Approved: status → published, available for sharing
       │
       ▼
Vendor shares via WhatsApp / adds to store / promotes in feed
```

---

## 7. Content Moderation

### 7.1 Moderation Layers

| Layer | Trigger | Action | Tools |
|-------|---------|--------|-------|
| **Pre-upload** | Client-side validation | Block invalid types/sizes | File API, MIME check |
| **Upload-time** | Virus scan, magic bytes | Quarantine/reject | ClamAV, libmagic |
| **Pre-publish** | AI content review | Vendor approval required | AI Studio workflow |
| **Post-publish** | User report, automated scan | Flag, review, remove | Moderation queue, hash matching |
| **Periodic** | Batch scan | Detect policy violations | ML classifiers, hash DB |

### 7.2 Moderation Categories

| Category | Policy | Action |
|----------|--------|--------|
| **Illegal Goods** | Weapons, drugs, counterfeit, prohibited | Immediate removal + account review |
| **Adult Content** | Pornography, explicit sexual content | Immediate removal |
| **Hate Speech** | In media metadata, overlays | Removal + warning |
| **Misleading** | Fake products, bait-and-switch | Removal + vendor education |
| **IP Violation** | Trademark, copyright infringement | DMCA process |
| **AI Misuse** | Unlabeled AI content, deepfakes | Removal + label enforcement |
| **Spam** | Duplicate listings, keyword stuffing | Derank + warning |

### 7.3 Automated Detection

```typescript
// Moderation scan pipeline (async, post-upload)
async function moderateMedia(mediaRecord: MediaRecord) {
  const results = await Promise.all([
    // Image classification (NSFW, violence, etc.)
    classifyImage(mediaRecord.optimizedKeys.card),
    
    // Text detection (OCR for watermarks, prohibited text)
    detectText(mediaRecord.optimizedKeys.card),
    
    // Hash matching (known bad content)
    checkHashDatabase(mediaRecord.originalHash),
    
    // AI content detection (if not declared)
    detectAIGeneration(mediaRecord.optimizedKeys.card),
    
    // Logo/brand detection (counterfeit check)
    detectBrands(mediaRecord.optimizedKeys.card)
  ]);
  
  const violations = results.flat().filter(r => r.confidence > 0.8);
  
  if (violations.length > 0) {
    await flagForReview(mediaRecord.id, violations);
    // If critical (illegal, CSAM), auto-hide immediately
    if (violations.some(v => v.severity === 'critical')) {
      await hideMedia(mediaRecord.id, 'automated_moderation');
    }
  }
  
  return { mediaId: mediaRecord.id, violations, status: violations.length > 0 ? 'flagged' : 'clear' };
}
```

---

## 8. Accessibility & Alt Text

### 8.1 Alt Text Requirements

| Media Context | Alt Text Source | Required |
|---------------|-----------------|----------|
| **Product Image (feed)** | Vendor-provided (product title + key attributes) | Yes (FR-0033) |
| **Product Image (detail)** | Vendor-provided (detailed description) | Yes |
| **Store Banner** | Vendor-provided (store name + tagline) | Yes |
| **Store Logo** | Store name (auto-generated) | Yes |
| **User Avatar** | User name (auto-generated) | Yes |
| **Category Icon** | Category name (auto-generated) | Yes |
| **AI Poster** | "AI-generated promotional poster for [product]" + vendor review text | Yes |
| **Video** | Caption file (WebVTT) + poster alt text | Yes (WCAG) |

### 8.2 Alt Text Guidelines

```markdown
# Good Alt Text Examples

## Product Images
- ❌ "Image of phone"
- ✅ "Red Samsung Galaxy S24, 128GB, front and back view on white background"

## AI-Generated Poster
- ❌ "AI poster"
- ✅ "AI-generated promotional poster for FreshFarm Tomatoes showing ripe red tomatoes in a wooden crate with 'Farm Fresh Daily' text"

## Store Banner
- ❌ "Banner"
- ✅ "Mama's Kitchen store banner showing assorted spices and grains with store logo"

# Guidelines
1. Be descriptive but concise (≤125 characters for screen readers)
2. Include key distinguishing features (color, model, condition)
3. Mention "AI-generated" for AI content
4. Don't start with "Image of" or "Picture of"
5. Include text visible in image if relevant
6. For decorative only: empty alt (alt="") + role="presentation"
```

---

## 9. Performance & Optimization

### 9.1 Image Delivery Optimization

| Technique | Implementation | Savings |
|-----------|----------------|---------|
| **Responsive Images** | `<picture>` with `srcset` + `sizes` | 40-60% bandwidth |
| **Modern Formats** | WebP/AVIF via `Accept` header negotiation | 25-35% vs JPEG |
| **Lazy Loading** | `loading="lazy"` + IntersectionObserver | Defer offscreen |
| **Priority Hints** | `fetchpriority="high"` for LCP images | Faster LCP |
| **Preload Critical** | `<link rel="preload" as="image">` for hero | Eliminate delay |
| **CDN Edge Resize** | On-demand resize via CDN (if supported) | Origin offload |

### 9.2 Client-Side Image Component

```tsx
// React component for optimized images
interface OptimizedImageProps {
  srcSet: Record<string, string>; // { '160w': url, '400w': url, ... }
  sizes: string;                  // e.g., "(max-width: 768px) 100vw, 33vw"
  alt: string;
  priority?: boolean;             // For LCP images
  placeholder?: 'blur' | 'empty'; // Blur-up placeholder
  className?: string;
}

function OptimizedImage({ srcSet, sizes, alt, priority, placeholder, className }: OptimizedImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  
  // Generate blur placeholder from tiny base64
  const blurDataUrl = placeholder === 'blur' ? generateBlurDataUrl(srcSet['160w']) : undefined;
  
  return (
    <picture>
      {Object.entries(srcSet).map(([width, url]) => (
        <source
          key={width}
          srcSet={url}
          type="image/webp"
          media={width.includes('w') ? undefined : `(min-width: ${width.replace('px', '')})`}
        />
      ))}
      <img
        src={srcSet['400w']} // Fallback
        srcSet={Object.entries(srcSet).map(([w, u]) => `${u} ${w}`).join(', ')}
        sizes={sizes}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : 'auto'}
        style={{
          opacity: loaded || error ? 1 : 0,
          transition: 'opacity 0.2s ease',
          backgroundImage: blurDataUrl ? `url(${blurDataUrl})` : 'none',
          backgroundSize: 'cover'
        }}
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
        className={className}
      />
    </picture>
  );
}
```

---

## 10. Storage Lifecycle & Cost Management

### 10.1 Lifecycle Policies

| Storage Class | Transition | Expiration | Applies To |
|---------------|------------|------------|------------|
| **Standard** | — | — | Active media (products, stores, avatars) |
| **Intelligent-Tiering** | 30 days no access | — | Older product media |
| **Glacier Instant Retrieval** | 90 days no access | — | Archived products, old AI content |
| **Glacier Deep Archive** | 365 days no access | 7 years | Audit logs, deleted user media |
| **Delete Incomplete Multipart** | — | 1 day | Temp uploads |

### 10.2 Orphaned Media Cleanup

```sql
-- Daily job: Find media not referenced by any entity
WITH referenced_media AS (
  SELECT media_id FROM products WHERE media_id IS NOT NULL
  UNION
  SELECT media_id FROM stores WHERE media_id IS NOT NULL
  UNION
  SELECT media_id FROM users WHERE media_id IS NOT NULL
  UNION
  SELECT entity_id FROM media WHERE entity_type IN ('product', 'store', 'user') AND entity_id IS NOT NULL
)
SELECT m.id, m.key, m.created_at
FROM media m
LEFT JOIN referenced_media r ON m.id = r.media_id
WHERE r.media_id IS NULL
  AND m.created_at < NOW() - INTERVAL '30 days'
  AND m.vendor_id IS NOT NULL; -- Don't delete system-generated
```

---

## 11. Implementation Status — Backend (Task T10)

> **Status: implemented (backend).** The sections above remain the draft target
> design (S3 + self-managed pipeline). The shipped pilot implementation uses
> **Cloudinary** per DEC-0016 and lives in `backend/src/modules/media/`
> (see its README for the authoritative endpoint list). Deviations from the
> draft above are noted inline below.

### 11.1 Implemented flow

1. `POST /api/v1/media/upload-url` (authenticated, 30/min **per user**) —
   body `{kind, filename, content_type, bytes, duration_sec?, rights_confirmed:true}`.
   `rights_confirmed` is mandatory (SRS FR-MEDIA-005). `kind` is `'image'`
   (`image/jpeg|png|webp|gif`, up to `MEDIA_MAX_UPLOAD_BYTES`, default 10 MiB)
   or `'video'` (`video/mp4|webm|quicktime`, up to 100 MiB, at most
   `MEDIA_MAX_VIDEO_SECONDS`, default 30 s; DEC-0037). An optional
   client-measured `duration_sec` over the limit fails here with
   `400 VIDEO_TOO_LONG` before any upload. Returns `{provider, public_id,
   upload_url, params, expires_at, max_bytes, max_duration_sec?}` where
   `params` are the Cloudinary signed-upload fields (`allowed_formats`,
   `timestamp`, `public_id`, `api_key`, `signature`, `cloud_name`); the signed
   `allowed_formats` makes Cloudinary refuse any other file type.
   **The API secret is never sent to clients.**
2. Client POSTs the binary **directly to Cloudinary**
   (`https://api.cloudinary.com/v1_1/{cloud}/{image|video}/upload`) as
   `multipart/form-data` with `file` + the returned `params`. No binary ever
   touches this API or PostgreSQL.
3. `POST /api/v1/media/confirm` — body `{public_id, kind?, store_id?}`. Only
   public ids under the provider's own folder (`simbiz/`, or `mock/`) are
   accepted. The server verifies the asset with Cloudinary's signed Upload API
   `explicit` call (`type=upload`, plus `media_metadata=true` for video), which
   returns 404 for a missing asset and reports the measured video duration
   (DEC-0037). A video over the limit (0.5 s tolerance) is deleted from
   Cloudinary and refused with `400 VIDEO_TOO_LONG`; a Cloudinary video with
   no readable length is refused with `400 VIDEO_DURATION_UNKNOWN`. The
   server then inserts `media_assets` with
   `status='pending'` (or `'approved'` when `MEDIA_AUTO_APPROVE=true`, a
   dev/test flag — production default is moderation-gated),
   `rights_attested=true`, and provider `secure_url`/dimensions/size/duration
   (`duration_sec numeric(8,3)`, migration `0021`).
   Duplicate `public_id` → `409 MEDIA_ALREADY_REGISTERED`.
4. Moderation: `GET /api/v1/admin/media?status=pending` and
   `PATCH /api/v1/admin/media/:id` `{action:'approve'|'reject', reason?}`
   guarded by the new **`media.moderate`** permission (migration `0015`,
   granted to `moderator`/`admin`/`super_admin`). Rejections require `reason`.
5. Owner management: `GET /api/v1/media/mine` (any status incl. `removed`),
   `DELETE /api/v1/media/:id` (owner soft-delete → `status='removed'` +
   `deleted_at`, best-effort provider `destroy`; `media.moderate` may delete
   others' assets).
6. Public read: `GET /api/v1/media/:id` returns delivery metadata for
   **approved** assets only (404 otherwise); no owner/moderation internals.

### 11.2 Provider adapters

`createMediaProvider(config)` in `media.provider.ts` selects at startup:

- All `CLOUDINARY_*` credentials present (or `MEDIA_PROVIDER=cloudinary`) →
  `CloudinaryProvider`: zero-dependency signed uploads using `node:crypto`
  SHA-1 (`SHA1(sorted key=value params + api_secret)` — Cloudinary's
  documented signature scheme). The `cloudinary` npm SDK was deliberately not
  added; signed upload params, the signed `explicit` lookup and destroy cover
  the flow. (Until DEC-0037 the lookup used the Admin API with an upload-style
  signature, which the Admin API rejects with 401, so no upload could be
  confirmed. The Admin API also has an hourly rate limit that `explicit` does
  not.)
- Credentials absent → `MockMediaProvider` (**non-production only**;
  `NODE_ENV=production` refuses it). The mock issues tickets and fabricates
  metadata in memory — no binaries, no network. Its rows are labeled
  `provider='mock'` (migration `0015` widened the CHECK constraint) and its
  URLs use the reserved `.invalid` TLD. In mock mode `upload_url` is `null`:
  there is nothing to upload to, so `confirm` accepts the issued `public_id`
  directly. This keeps the entire flow testable end-to-end locally.

### 11.3 Attach gate

`PUT /api/v1/vendor/products/:id/media` (catalogue module, T6) already
enforces **approved + vendor-owned** (`owner_user_id` or one of the vendor's
stores) before linking — verified in `catalogue.controller.ts`
(`MEDIA_NOT_ELIGIBLE`). Discovery/storefront queries filter
`media_assets.status='approved'`, so pending/rejected/removed assets never
reach public surfaces.

### 11.4 Recommended Cloudinary delivery transformations

The backend stores only the original `secure_url`. The frontend composes
transformation URLs by inserting `/upload/` segments — recommended patterns:

| Use | Transformation |
|-----|----------------|
| Thumbnail / feed card | `w_400,h_400,c_fill,f_auto,q_auto` |
| Product detail | `w_800,c_limit,f_auto,q_auto` |
| Hero / large display | `w_1600,c_limit,f_auto,q_auto` |
| Avatar-sized | `w_200,h_200,c_fill,f_auto,q_auto` |

Example: `https://res.cloudinary.com/{cloud}/image/upload/w_800,c_limit,f_auto,q_auto/simbiz/{id}.jpg`

`f_auto` serves WebP/AVIF where supported; `q_auto` applies Cloudinary's
adaptive quality. These replace the draft multi-size derivative pipeline in
§4 — Cloudinary generates variants on delivery, so no server-side resize
jobs exist in the pilot.

### 11.5 Deferred / not yet implemented

- **Video** (`kind='video'`) and `kind='other'` — rejected at upload-url;
  pipeline in §5 remains future work.
- Automatic content moderation (CSAM/hash checks in §7) — the pilot gate is
  manual `media.moderate` review only.
- AI-generated content labeling (§6), C2PA, orphan-media GC job (§10),
  presigned-S3 flow — all superseded by the Cloudinary decision for the
  pilot or deferred.
- Media analytics events (no event-registry entries yet).
- Verifying declared `bytes`/dimensions for mock-provider uploads
  (fabricated metadata by design).

## 12. Cross-References

| Document | Purpose |
|----------|---------|
| [ux-ui.md](ux-ui.md) | Component specs for media display (cards, galleries) |
| [responsive-pwa.md](responsive-pwa.md) | Caching strategy, offline images |
| [api.md](api.md) | Media upload, presigned URLs, AI generation endpoints |
| [../04-capabilities/ai-capabilities.md](../04-capabilities/ai-capabilities.md) | AI Studio features, governance |
| [../04-capabilities/product-catalogue-and-storefronts.md](../04-capabilities/product-catalogue-and-storefronts.md) | Product media requirements |
| [../02-domain-design/data-model.md](../02-domain-design/data-model.md) | Media entity, AI content generation table |
| [../02-domain-design/database-schema.md](../02-domain-design/database-schema.md) | Media table definition |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0031–FR-0033, FR-0084–FR-0086 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-0023 (AI content governance) |
| [../01-product/constraints.md](../01-product/constraints.md) | CON-0006 (MIME), CON-0009 (CDN), CON-0029 (AI labeling) |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0009 (AI provider), ODP-0004 (hosting/CDN) |

---

*Media & Content specification evolves with format support, CDN capabilities, and AI governance requirements. Update when new formats, providers, or moderation policies are approved.*