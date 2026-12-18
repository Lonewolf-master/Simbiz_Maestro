# Social Module (T8)

Follows, likes, saves, product comments, product/store reviews, engagement
summaries, and vendor-owner notifications.

## Routes (mounted under `/api/v1`)

| Method | Path | Auth | Permission |
|--------|------|------|------------|
| PUT | `/stores/:id/follow` | yes | `social.engage` |
| DELETE | `/stores/:id/follow` | yes | `social.engage` |
| GET | `/users/me/following` | yes | — |
| POST | `/likes` `{target_type,target_id}` | yes | `social.engage` |
| DELETE | `/likes` (same body) | yes | `social.engage` |
| PUT | `/saves` `{target_type,target_id,folder?}` | yes | `social.engage` |
| DELETE | `/saves` (same body) | yes | `social.engage` |
| GET | `/users/me/saved` | yes | — |
| GET | `/products/:id/comments` | anonymous | — |
| POST | `/products/:id/comments` | yes | `social.engage` |
| PATCH | `/comments/:id` | yes | author or `moderation.review` |
| DELETE | `/comments/:id` | yes | author or `moderation.review` |
| GET | `/products|stores/:id/reviews` | anonymous | — |
| POST | `/products|stores/:id/reviews` | yes | `review.create` |
| PUT/DELETE | `/products|stores/:id/reviews/:reviewId` | yes | author only |
| GET | `/products|stores/:id/engagement` | anonymous | — |

Rate limits: engagement writes 60/min/IP, review writes 20/min/IP.

## Rules enforced

- **Public visibility**: every target resolves through the same SQL gate as
  discovery (published product / active store + active vendor + active
  physical category; sub-stores behind `feature.substores`). Non-public →
  404, existence never leaks.
- **Uniqueness**: partial unique indexes on `follows`/`likes`/`saves`
  (`deleted_at IS NULL`) and one-active-review-per-user indexes; duplicates
  return 200 (engagement) or 409 `REVIEW_EXISTS` (reviews).
- **BR-0017**: vendors cannot review their own store/products → 403
  `REVIEW_NOT_ALLOWED`.
- **FR-SOC-007**: `product_reviews` and `store_reviews` are separate tables
  with separate endpoints; aggregates never cross.
- **FR-SOC-009**: aggregates show `review_count` always; `review_average`
  is `null` + `rating_visible:false` until `social.min_reviews_for_rating`
  (platform_config, default **3**) visible reviews exist.
- **FR-SOC-010**: rate limits + DB uniqueness (above).
- **No verified purchase**: review payloads carry no `is_verified_purchase`
  flag — WhatsApp contact is not proof of purchase and no approved
  verification method exists.
- **`post` target type**: schema-reserved; returns 400 `TARGET_UNSUPPORTED`
  until a post entity exists.
- **Notifications** (minimal, deduped per recipient+target+UTC day via
  `notifications.dedupe_key`): `store.followed`, `product.review_created`,
  `store.review_created`, `product.comment_created` → vendor owner
  (`vendors.user_id`). Self-actions are not notified. No
  `notification_preferences` table exists yet — preference checks are
  deferred (FR-SOC-011 partial).

## Cross-module notes

Read-only SQL over `products`, `stores`, `vendors`, `categories`,
`media_assets`, `users`, `platform_config` mirrors the discovery public
visibility invariant — documented in `social.repository.ts`. No imports of
other modules (boundary check enforced).
