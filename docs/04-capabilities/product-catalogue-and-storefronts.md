# Product Catalogue & Storefronts Capability

## Document Information
- **Status**: Draft
- **SRS Version**: v0.1
- **Last Updated**: 2025-01-15

> **Implementation status (tasks T6+T7, backend slices):** The physical-goods catalogue backend is implemented in `backend/src/modules/catalogue/` and the anonymous public read surface (product browse/detail, store catalogue, search, collections) in `backend/src/modules/discovery/` — see those modules' READMEs for the authoritative contracts. Implemented: category attribute engine (DEC-0013), public taxonomy reads (`GET /categories`, `/categories/{slug}`, `/categories/{slug}/attributes`), admin taxonomy seed endpoints (`admin.catalogue_manage`), vendor product CRUD with ownership, category attribute validation, physical-goods enforcement (`CATEGORY_NOT_ALLOWED`), configurable listing limits, variants, approved-media linking, product reporting intake, publication state machine with audit history, a seeded demo taxonomy (migration `0011`), and public discovery endpoints (`GET /products`, `GET /products/{slug-or-id}`, `GET /search`, `GET /stores/{slug}/products`, `GET /collections/{new,trending}`) restricted to `published` products of active stores/vendors in active physical categories. Deliberately deferred: media upload pipeline (T10), moderator approval of `pending_review` (Wave K), stock quantities/fulfilment (out of scope, DEC-0002), tags/featuring/bulk import, real trending ranking (TODO-0051), reviews (T8). The JSON shapes in §2 are design intent; the implemented API uses snake_case fields (`price_minor_units`, `category_id`, etc.) per `docs/03-interfaces/api.md` §4.3/§4.4 notes.

---

## 1. Overview

This document defines the product catalogue and storefronts capability for the Local Goods Discovery & Vendor Commerce Platform. It covers product data model, variants, media, storefront management, inventory, and the vendor-facing product management workflow.

### 1.1 Scope

| In Scope | Out of Scope |
|----------|--------------|
| Product CRUD (create, read, update, archive) | Shopping cart / checkout / payments |
| Variant management (SKU, attributes, pricing) | Order management / fulfillment |
| Media management (images, video, 3D) | Multi-vendor marketplace (single vendor per store) |
| Storefront profiles (main + sub-stores) | Dropshipping / consignment |
| Inventory tracking (stock levels, status) | B2B wholesale pricing tiers |
| Product status workflow | Auctions / bidding |
| Vendor dashboard product management | Subscription boxes |

### 1.2 Key Requirements (from SRS)

| Requirement | Description |
|-------------|-------------|
| **FR-0015** | Vendor creates/edits products with title, description, category, price, stock |
| **FR-0016** | Product variants (size, color, etc.) with individual SKU/price/stock |
| **FR-0017** | Media upload: images (multiple), video (1 per product), 3D (future) |
| **FR-0018** | Product status: draft, active, archived, pending_review |
| **FR-0019** | Storefront: main store + up to 5 sub-stores per vendor |
| **FR-0020** | PWA-responsive product detail (mobile feed card, desktop side panel) |
| **FR-0021** | Stock status: in_stock, low_stock, out_of_stock, pre_order |
| **FR-0022** | Product attributes (key-value, category-specific) |
| **FR-0023** | Product tags for discovery |
| **FR-0024** | Featured product pinning (platform + vendor) |
| **FR-0025** | Product duplication for similar listings |

---

## 2. Product Data Model

### 2.1 Core Entity: Product

```json
{
  "product_id": "prd_abc123def456",
  "store_id": "sto_xyz789",
  "vendor_id": "ven_abc123",
  "title": "Handwoven Cotton Dashiki - Blue/Gold",
  "description": "Authentic handwoven cotton dashiki...",
  "category": "fashion",
  "subcategory": "mens_clothing",
  "category_path": ["fashion", "mens_clothing", "traditional_wear"],
  "base_price_cents": 15000,
  "currency": "XAF",
  "status": "active",
  "stock_status": "in_stock",
  "total_stock_quantity": 25,
  "low_stock_threshold": 5,
  "attributes": {
    "material": "100% Cotton",
    "pattern": "Woven",
    "occasion": "Traditional, Ceremony",
    "care": "Hand wash cold"
  },
  "tags": ["handmade", "cotton", "traditional", "cameroon"],
  "variants": [
    {
      "variant_id": "var_001",
      "sku": "DASH-BLU-M",
      "title": "Medium",
      "price_cents": 15000,
      "stock_quantity": 10,
      "attributes": { "size": "M" },
      "media_ids": ["med_001", "med_002"]
    },
    {
      "variant_id": "var_002",
      "sku": "DASH-BLU-L",
      "title": "Large",
      "price_cents": 15000,
      "stock_quantity": 8,
      "attributes": { "size": "L" },
      "media_ids": ["med_003"]
    }
  ],
  "media": [
    { "media_id": "med_001", "type": "image", "url": "...", "is_primary": true, "sort_order": 1 },
    { "media_id": "med_002", "type": "image", "url": "...", "is_primary": false, "sort_order": 2 },
    { "media_id": "med_003", "type": "video", "url": "...", "is_primary": false, "sort_order": 3 }
  ],
  "is_featured": false,
  "featured_until": null,
  "seo_slug": "handwoven-cotton-dashiki-blue-gold",
  "created_at": "2025-01-10T08:30:00Z",
  "updated_at": "2025-01-15T14:22:00Z",
  "published_at": "2025-01-10T09:00:00Z",
  "archived_at": null,
  "moderation_status": "approved",
  "has_ai_content": false,
  "ai_content_disclosure": null
}
```

### 2.2 Product Status State Machine

```
                    ┌─────────────┐
                    │   DRAFT     │◄──────────────────┐
                    └──────┬──────┘                   │
                           │ publish                  │
                           ▼                          │
                    ┌─────────────┐                   │
         ┌─────────►│   ACTIVE    │◄────────────────┐ │
         │          └──────┬──────┘                 │ │
         │                 │                        │ │
    archive           archive                      │ │
         │                 │                        │ │
         ▼                 ▼                        │ │
┌────────────────┐  ┌─────────────┐                │ │
│   ARCHIVED     │  │PENDING_REVIEW│───────────────┘ │
└────────────────┘  └─────────────┘    moderation   │
                                                 │
                    reject                        │
                      │                           │
                      ▼                           │
               ┌─────────────┐                    │
               │   REJECTED  │────────────────────┘
               └─────────────┘
```

| Status | Description | Visible in Feed | Editable by Vendor |
|--------|-------------|-----------------|-------------------|
| **draft** | Work in progress | No | Yes |
| **pending_review** | Submitted for moderation | No | No (read-only) |
| **active** | Live and discoverable | Yes | Yes |
| **archived** | Hidden, retained for history | No | Yes (can republish) |
| **rejected** | Failed moderation | No | Yes (can edit + resubmit) |

### 2.3 Stock Status

| Status | Condition | Display | Feed Behavior |
|--------|-----------|---------|---------------|
| **in_stock** | `total_stock > low_stock_threshold` | "In Stock" | Normal ranking |
| **low_stock** | `0 < total_stock ≤ low_stock_threshold` | "Only X left" | Slight urgency boost |
| **out_of_stock** | `total_stock = 0` | "Out of Stock" | Excluded from feed (configurable) |
| **pre_order** | `product.is_pre_order = true` | "Pre-order: ships in X days" | Included, labeled |

---

## 3. Variants & Attributes

### 3.1 Variant Model

```json
{
  "variant_id": "var_abc123",
  "product_id": "prd_xyz789",
  "sku": "DASH-BLU-M",
  "title": "Medium",
  "price_cents": 15000,
  "compare_at_price_cents": 18000,
  "stock_quantity": 10,
  "low_stock_threshold": 3,
  "attributes": {
    "size": "M",
    "color": "Blue/Gold"
  },
  "media_ids": ["med_001", "med_002"],
  "weight_grams": 350,
  "dimensions_cm": { "length": 80, "width": 60, "height": 2 },
  "barcode": "1234567890123",
  "is_default": true,
  "sort_order": 1,
  "created_at": "2025-01-10T08:30:00Z",
  "updated_at": "2025-01-15T14:22:00Z"
}
```

### 3.2 Variant Rules

| Rule | Specification |
|------|---------------|
| **Max Variants** | 50 per product |
| **Required Fields** | `sku`, `price_cents`, `stock_quantity` |
| **SKU Uniqueness** | Unique per vendor (not global) |
| **Attribute Consistency** | All variants must share same attribute keys |
| **Default Variant** | Exactly one variant marked `is_default = true` |
| **Price Override** | Variant price overrides base price when set |
| **Stock Aggregation** | Product `total_stock = SUM(variant.stock_quantity)` |

### 3.3 Category-Specific Attributes

| Category | Required Attributes | Optional Attributes |
|----------|-------------------|---------------------|
| **Electronics** | `brand`, `model`, `condition` | `warranty`, `specs`, `color` |
| **Fashion** | `size`, `color`, `material` | `pattern`, `occasion`, `care` |
| **Home & Garden** | `material`, `dimensions` | `color`, `style`, `assembly_required` |
| **Vehicles** | `make`, `model`, `year`, `condition` | `mileage`, `fuel_type`, `transmission` |
| **Health & Beauty** | `volume_ml`, `ingredients` | `skin_type`, `certifications`, `expiry` |

*Attributes defined in `category_attributes.json` configuration (versioned)*

---

## 4. Media Management

### 4.1 Media Types & Limits

| Media Type | Max Count | Max Size | Formats | Processing |
|------------|-----------|----------|---------|------------|
| **Images** | 20 per product | 20MB each | JPEG, PNG, WebP, HEIC | Resize, WebP/AVIF, thumbnails |
| **Video** | 1 per product | 500MB | MP4, MOV, WebM | Transcode (H.264/H.265), thumbnail, preview |
| **3D Models** | 1 per product | 100MB | GLTF/GLB, USDZ | Validation, compression (future) |

### 4.2 Media Processing Pipeline

```mermaid
flowchart TD
    A[Vendor Uploads Media] --> B[Presigned URL → Object Storage]
    B --> C[Media Upload Completed Event]
    C --> D[Validation: MIME, Size, Magic Bytes]
    D --> E[Virus Scan]
    E --> F{Type}
    F -->|Image| G[Sharp: Resize variants<br/>WebP/AVIF convert<br/>Thumbnails<br/>EXIF strip]
    F -->|Video| H[FFmpeg: Transcode<br/>H.264/H.265<br/>Thumbnail sprite<br/>Preview GIF]
    F -->|3D| I[GLTF Validator<br/>Draco Compression]
    G --> J[Moderation: NSFW/Policy]
    H --> J
    I --> J
    J --> K{Approved?}
    K -->|Yes| L[Generate C2PA Manifest (if AI)]
    K -->|No| M[Flag for Review]
    L --> N[Media Processing Completed Event]
    M --> N
    N --> O[Update Product Media Array]
```

### 4.3 Media Variants (Generated)

| Variant | Dimensions | Use Case |
|---------|------------|----------|
| **original** | As uploaded | Archive, zoom |
| **large** | 1200px max | Desktop product detail |
| **medium** | 800px max | Tablet, feed cards |
| **small** | 400px max | Mobile feed, thumbnails |
| **tiny** | 150px max | Placeholders, skeletons |
| **webp/** | All above in WebP | Modern browsers |
| **avif/** | All above in AVIF | Cutting-edge browsers |

---

## 5. Storefront Management

### 5.1 Storefront Types

| Type | Limit | Description |
|------|-------|-------------|
| **Main Store** | 1 per vendor | Primary storefront; inherits vendor identity |
| **Sub-store** | Up to 5 per vendor | Category-specific, location-specific, or brand-specific |
| **Featured Storefront** | Platform-managed | Curated collections for campaigns |

### 5.2 Storefront Data Model

```json
{
  "store_id": "sto_abc123",
  "vendor_id": "ven_xyz789",
  "name": "Mama Afrique Fashion",
  "slug": "mama-afrique-fashion",
  "description": "Authentic Cameroonian fashion...",
  "is_main": true,
  "categories": ["fashion", "accessories"],
  "logo_media_id": "med_logo_001",
  "banner_media_id": "med_banner_001",
  "location": {
    "address": "Marché Central, Douala",
    "city": "Douala",
    "region": "Littoral",
    "country": "CM",
    "coordinates": { "lat": 4.0511, "lon": 9.7679 }
  },
  "hours": {
    "monday": { "open": "08:00", "close": "18:00", "closed": false },
    "tuesday": { "open": "08:00", "close": "18:00", "closed": false },
    "wednesday": { "open": "08:00", "close": "18:00", "closed": false },
    "thursday": { "open": "08:00", "close": "18:00", "closed": false },
    "friday": { "open": "08:00", "close": "18:00", "closed": false },
    "saturday": { "open": "09:00", "close": "16:00", "closed": false },
    "sunday": { "open": null, "close": null, "closed": true }
  },
  "contact": {
    "whatsapp": "+2376XXXXXXXX",
    "email": "mamaafrique@example.com",
    "phone": "+2376XXXXXXXX"
  },
  "social_links": {
    "facebook": "https://facebook.com/mamaafrique",
    "instagram": "https://instagram.com/mamaafrique"
  },
  "verification_status": "verified",
  "certification_status": "certified",
  "follower_count": 1247,
  "product_count": 89,
  "rating_average": 4.7,
  "rating_count": 234,
  "response_time_minutes": 15,
  "status": "active",
  "created_at": "2024-06-15T10:00:00Z",
  "updated_at": "2025-01-10T12:00:00Z"
}
```

### 5.3 Sub-Store Use Cases

| Use Case | Example | Configuration |
|----------|---------|---------------|
| **Category Focus** | "Mama Afrique - Men's Wear" | Filter products by category |
| **Location Focus** | "Mama Afrique - Yaoundé Boutique" | Filter by location + local inventory |
| **Brand Focus** | "Mama Afrique - Premium Line" | Filter by tag/price tier |
| **Outlet** | "Mama Afrique - Clearance" | Filter by discount tag |

---

## 6. Vendor Product Management Workflow

### 6.1 Product Creation Flow

```mermaid
sequenceDiagram
    participant Vendor
    participant Dashboard
    participant API
    participant Media
    participant Search
    participant Feed
    
    Vendor->>Dashboard: Clicks "Add Product"
    Dashboard->>API: GET /categories (for dropdown)
    Vendor->>Dashboard: Fills form (title, desc, category, price, stock)
    Vendor->>Dashboard: Uploads images/video
    Dashboard->>Media: POST /media/upload/initiate (per file)
    Media-->>Dashboard: Presigned URLs
    Dashboard->>Media: PUT files to presigned URLs
    Dashboard->>Media: POST /media/upload/complete
    Vendor->>Dashboard: Clicks "Save as Draft" or "Publish"
    Dashboard->>API: POST /products (status: draft/pending_review)
    API->>API: Validate, create product, emit product.created
    API->>Search: Index product (async via event)
    API->>Feed: Invalidate vendor's product cache
    API-->>Dashboard: Product created
    Dashboard-->>Vendor: Success, redirect to product list
```

### 6.2 Product Editing

| Action | API | Events | Search/Feed Impact |
|--------|-----|--------|-------------------|
| **Update Details** | `PATCH /products/{id}` | `product.updated` | Re-index, re-rank |
| **Update Variants** | `PATCH /products/{id}/variants` | `product.variant_updated` | Re-index |
| **Add Media** | `POST /products/{id}/media` | `product.media_attached` | Re-index |
| **Remove Media** | `DELETE /products/{id}/media/{media_id}` | `product.media_detached` | Re-index |
| **Change Status** | `PATCH /products/{id}/status` | `product.status_changed` | Add/remove from feed |
| **Feature/Unfeature** | `PATCH /products/{id}/feature` | `product.featured_changed` | Re-rank (pin) |
| **Duplicate** | `POST /products/{id}/duplicate` | `product.created` | New product indexed |

### 6.3 Bulk Operations

| Operation | Endpoint | Limits |
|-----------|----------|--------|
| **Bulk Status Change** | `POST /products/bulk/status` | Max 100 products |
| **Bulk Category Move** | `POST /products/bulk/category` | Max 100 products |
| **Bulk Price Update** | `POST /products/bulk/price` | Max 100 products |
| **Bulk Archive** | `POST /products/bulk/archive` | Max 100 products |
| **CSV Import** | `POST /products/import` | Max 500 rows, async |

---

## 7. Inventory Management

### 7.1 Stock Operations

| Operation | Endpoint | Event | Validation |
|-----------|----------|-------|------------|
| **Adjust Stock** | `POST /products/{id}/stock/adjust` | `product.stock_adjusted` | `new_quantity ≥ 0` |
| **Set Low Stock Threshold** | `PATCH /products/{id}` | `product.updated` | `threshold ≥ 0` |
| **Bulk Stock Update** | `POST /variants/bulk/stock` | `product.variant_updated` | Per variant |
| **Stock Reservation** | Internal (inquiry) | `product.stock_reserved` | Temporary hold (configurable TTL) |

### 7.2 Low Stock Alerts

| Trigger | Notification | Channel |
|---------|--------------|---------|
| **Variant ≤ Threshold** | "Low stock: {variant_title} ({quantity} left)" | Push, Email, In-app |
| **Product Out of Stock** | "Out of stock: {product_title}" | Push, Email, In-app |
| **Daily Summary** | "5 products low on stock" | Email (daily digest) |

---

## 8. Product Discovery Features

### 8.1 Product Detail Views

| Platform | View Type | Key Elements |
|----------|-----------|--------------|
| **Mobile** | Full-screen modal (swipeable gallery) | Image carousel, title, price, vendor, WhatsApp FAB, description, variants, reviews |
| **Desktop** | Side panel (520px) | Gallery thumbnails, title, price, vendor info, variants selector, attributes, reviews, WhatsApp button |
| **Storefront** | Dedicated page | Full description, all media, vendor story, related products, store info |

### 8.2 Related Products

| Algorithm | Signal | Weight |
|-----------|--------|--------|
| **Same Category** | Category match | 0.40 |
| **Same Vendor** | Vendor's other products | 0.25 |
| **Co-viewed** | "Customers also viewed" | 0.20 |
| **Similar Attributes** | Attribute overlap | 0.10 |
| **Price Proximity** | Similar price range | 0.05 |

---

## 9. SEO & Sharing

### 9.1 SEO Fields

| Field | Source | Max Length |
|-------|--------|------------|
| **Title Tag** | `product.title` + " | SiMBBiZ Vitrigo" | 60 chars |
| **Meta Description** | First 160 chars of description | 160 chars |
| **Canonical URL** | `https://simbiz-vitrigo.com/p/{seo_slug}` | — |
| **OG Title** | `product.title` | 60 chars |
| **OG Description** | Truncated description | 200 chars |
| **OG Image** | Primary product image (large) | 1200×630 |
| **Twitter Card** | `summary_large_image` | — |
| **JSON-LD** | Product schema.org markup | — |

### 9.2 Share Features

| Platform | Deep Link | Prefill |
|----------|-----------|---------|
| **WhatsApp** | `wa.me/?text=...` | Product title, price, link |
| **Native Share** | Web Share API | Title, URL |
| **Copy Link** | Clipboard | Short URL (`simbiz.link/prd_abc`) |
| **QR Code** | Generated on demand | Product URL |

---

## 10. Moderation & Compliance

### 10.1 Moderation Triggers

| Trigger | Action | SLA |
|---------|--------|-----|
| **New Product** | Auto-scan (media, text) → queue if flags | < 5 min |
| **Vendor Unverified** | All products → pending_review | Immediate |
| **User Report** | Flag → human review | < 24 hours |
| **AI Content** | Mandatory C2PA + vendor approval | Before publish |
| **Keyword Filter** | Prohibited terms → auto-reject | Immediate |

### 10.2 Prohibited Content

| Category | Examples |
|----------|----------|
| **Illegal Goods** | Weapons, drugs, counterfeit, stolen |
| **Services** | Any service listing (per scope) |
| **Digital Goods** | Software, courses, digital downloads |
| **Adult Content** | Pornography, adult toys |
| **Harmful** | Weapons, hazardous materials |
| **Misleading** | False claims, bait-and-switch |
| **IP Violation** | Unauthorized brands, replicas |

---

## 11. Analytics & Metrics

### 11.1 Product Performance

| Metric | Definition | Target |
|--------|------------|--------|
| **View Count** | Product detail opens | Track per product |
| **Inquiry Count** | WhatsApp clicks initiated | Track per product |
| **Conversion Proxy** | Inquiries / Views | > 2% |
| **Save Rate** | Saves / Views | > 3% |
| **Share Rate** | Shares / Views | > 1% |
| **Time to First Inquiry** | Days from publish to first inquiry | < 7 days |

### 11.2 Catalogue Health

| Metric | Definition | Target |
|--------|------------|--------|
| **Active Products per Vendor** | Count of active products | > 10 (avg) |
| **Media Completeness** | % products with ≥3 images | > 80% |
| **Variant Coverage** | % applicable products with variants | > 60% |
| **Description Completeness** | % products with description > 100 chars | > 90% |
| **Attribute Completeness** | % products with category attributes | > 70% |

---

## 12. Cross-References

| Document | Purpose |
|----------|---------|
| [api.md](../03-interfaces/api.md) | Product, variant, media, storefront endpoints |
| [events.md](../03-interfaces/events.md) | `product.*`, `store.*`, `media.*` events |
| [integrations.md](../03-interfaces/integrations.md) | Media storage, search indexing |
| [media-content.md](../03-interfaces/media-content.md) | Media processing pipeline details |
| [ux-ui.md](../03-interfaces/ux-ui.md) | Product card, detail panel, storefront UI |
| [discovery-feed-ranking.md](discovery-feed-ranking.md) | Product ranking in feeds/search |
| [../01-product/requirements.md](../01-product/requirements.md) | FR-0015–FR-0025 |
| [../01-product/business-rules.md](../01-product/business-rules.md) | BR-XXXX product rules |
| [../05-security-quality/validation-and-errors.md](../05-security-quality/validation-and-errors.md) | Input validation |
| [../07-decisions/open-decisions.md](../07-decisions/open-decisions.md) | ODP-0005 (verification evidence) |

---

*Product Catalogue & Storefronts specification evolves with vendor feedback, category expansions, and approved product decisions. Update when data model, workflows, or limits change.*