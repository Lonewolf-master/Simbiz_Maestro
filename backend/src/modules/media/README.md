# Media Module

Media upload backend (task T10, DEC-0016 — **Cloudinary**). Physical-goods
imagery only for now; **no binaries in PostgreSQL** and **no video
processing** (deferred). The API never proxies file bytes: clients upload
directly to the provider with signed parameters, then confirm by
`public_id`.

## Files

| File | Responsibility |
|------|----------------|
| `media.provider.ts` | `MediaProvider` interface + Cloudinary (zero-dep signed) and mock adapters + selection |
| `media.repository.ts` | All SQL for `media_assets` + documented cross-module reads (`stores`/`vendors`, `product_media`, `audit_log`) |
| `media.controller.ts` | HTTP handlers, validation, ownership/moderation gates |
| `media.view.ts` | JSON serializers (owner vs public views) |
| `media.routes.ts` | Route mounting + auth/permission guards + per-user rate limits |
| `index.ts` | Module factory + public exports |

## Provider design

`createMediaProvider(config)` resolves once at startup:

- `MEDIA_PROVIDER=cloudinary`, or `auto` (default) with all three
  `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET`
  set → `CloudinaryProvider`.
- Otherwise → `MockMediaProvider` (**non-production only**; throws when
  `NODE_ENV=production`). Mock issues tickets and fabricates metadata
  in memory; rows are labeled `provider='mock'` (migration `0015` widened
  the CHECK) and delivery URLs use the reserved `.invalid` TLD.

Cloudinary signing is implemented with `node:crypto` SHA-1 — the documented
signature is `SHA1(sorted key=value params joined by '&' + api_secret)`.
The `cloudinary` npm SDK was deliberately not added: signed upload params,
the signed Upload API `explicit` lookup (verification plus measured video
length, DEC-0037), and destroy cover the whole flow with zero new
dependencies. `api_secret` never leaves the server; clients receive only
`api_key` + per-upload `signature`.

## Endpoints

| Method & path | Guard | Notes |
|---------------|-------|-------|
| `POST /api/v1/media/upload-url` | auth, 30/min/user | `{kind, filename, content_type, bytes, duration_sec?, rights_confirmed:true}` → signed ticket `{provider, public_id, upload_url, params, expires_at, max_bytes, max_duration_sec?}`. Images (jpeg/png/webp/gif) ≤ `MEDIA_MAX_UPLOAD_BYTES` (default 10 MiB); videos (mp4/webm/mov) ≤ 100 MiB and ≤ `MEDIA_MAX_VIDEO_SECONDS` (default 30 s). A declared `duration_sec` over the limit → 400 `VIDEO_TOO_LONG`. `rights_confirmed` required (SRS FR-MEDIA-005) |
| `POST /api/v1/media/confirm` | auth, 30/min/user | `{public_id, kind?, store_id?}` → only ids from the provider's folder; verifies the asset at the provider (Cloudinary `explicit`), enforces the video length on the measured duration (over → deleted at the provider, 400 `VIDEO_TOO_LONG`), inserts `media_assets` (`pending`, or `approved` when `MEDIA_AUTO_APPROVE=true`). `store_id` must belong to the caller's vendor (else 404). Duplicate `public_id` → 409 |
| `GET /api/v1/media/mine` | auth | Own uploads, any status; `?status=`, `?limit=`, `?offset=` |
| `GET /api/v1/media/:id` | public | Approved assets only; delivery metadata, no owner/moderation internals |
| `DELETE /api/v1/media/:id` | auth | Owner soft-delete (`status='removed'`, `deleted_at`); `media.moderate` may delete others'. Best-effort provider destroy |
| `GET /api/v1/admin/media` | `media.moderate` | Moderation queue; `?status=` (default all live assets, oldest first) |
| `PATCH /api/v1/admin/media/:id` | `media.moderate` | `{action:'approve'\|'reject', reason?}`; `reason` required for reject; removed assets → 409 |

## Moderation gate

Confirmed uploads start `pending`. `PUT /vendor/products/:id/media`
(catalogue module) already requires `status='approved'` **and** vendor
ownership, so unmoderated media cannot attach to products. Product publish
readiness counts linked media; storefront/discovery queries filter
`media_assets.status='approved'`.

## Delivery URLs & transformations

Clients build Cloudinary transformation URLs from `secure_url` themselves —
see `docs/03-interfaces/media-content.md` (implementation notes) for the
recommended `w_`, `q_auto`, `f_auto` patterns. The backend stores the
original `secure_url`/`url` only.

## Deferred

- Video/other kinds (`kind` accepts only `'image'` today).
- Real-binary verification of declared `bytes`/dimensions for the mock
  provider (fabricated).
- Media analytics events (no registry entries yet).
- Orphan cleanup for issued-but-never-confirmed tickets.
