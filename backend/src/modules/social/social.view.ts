import type {
  CommentRow,
  EngagementSummary,
  FollowedStoreRow,
  ReviewAggregate,
  ReviewRow,
  SavedItemRow,
} from './social.repository.ts'

/**
 * Response views (snake_case, matching docs/03-interfaces/api.md).
 * Reviews deliberately expose NO verified-purchase flag: WhatsApp contact
 * is not proof of purchase and no approved verification method exists yet
 * (SRS reviews guidance; DEC-0005).
 */

export function followedStoreView(row: FollowedStoreRow) {
  return {
    store_id: row.store_id,
    slug: row.slug,
    name: row.name,
    logo_url: row.logo_url,
    followed_at: row.followed_at.toISOString(),
  }
}

export function savedItemView(row: SavedItemRow) {
  return {
    id: row.id,
    target_type: row.target_type,
    target_id: row.target_id,
    folder: row.folder,
    created_at: row.created_at.toISOString(),
    product: row.product_slug === null ? null : {
      slug: row.product_slug,
      name: row.product_name,
      store_slug: row.store_slug,
      store_name: row.store_name,
      price_minor_units: row.price_minor_units,
      currency: row.currency,
      availability: row.availability,
      image_url: row.image_url,
      listed: row.product_listed,
    },
  }
}

export function commentView(row: CommentRow) {
  return {
    id: row.id,
    author: { user_id: row.user_id, display_name: row.author_name },
    target_type: row.target_type,
    target_id: row.target_id,
    body: row.body,
    status: row.status,
    parent_id: row.parent_id,
    reply_count: row.reply_count,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  }
}

export function reviewView(row: ReviewRow) {
  return {
    id: row.id,
    author: { user_id: row.user_id, display_name: row.author_name },
    rating: row.rating,
    title: row.title,
    body: row.body,
    status: row.status,
    edited_at: row.edited_at?.toISOString() ?? null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  }
}

export function reviewAggregateView(aggregate: ReviewAggregate) {
  return {
    review_count: aggregate.review_count,
    review_average: aggregate.review_average,
    rating_visible: aggregate.rating_visible,
  }
}

export function engagementView(summary: EngagementSummary & { id: string; kind: 'product' | 'store' }) {
  return {
    kind: summary.kind,
    id: summary.id,
    like_count: summary.like_count,
    save_count: summary.save_count,
    comment_count: summary.comment_count,
    follower_count: summary.follower_count,
    review_count: summary.review_count,
    review_average: summary.review_average,
    rating_visible: summary.rating_visible,
  }
}

export interface PageInfo {
  page: number
  limit: number
  total: number
  has_next: boolean
}

export function pageInfo(page: number, limit: number, total: number): PageInfo {
  return { page, limit, total, has_next: page * limit < total }
}
