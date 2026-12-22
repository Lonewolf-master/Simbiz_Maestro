import type { PostCommentRow, PostMediaItem, PostRow } from './posts.repository.ts'

export interface PageInfo {
  page: number
  limit: number
  total: number
  has_next: boolean
}

export function pageInfo(page: number, limit: number, total: number): PageInfo {
  return { page, limit, total, has_next: page * limit < total }
}

/**
 * Response views (snake_case). Posts are store-attributed: the vendor's
 * store is the public author; `author_user_id` stays internal.
 */

export function postMediaView(item: PostMediaItem) {
  return {
    id: item.id,
    kind: item.kind,
    url: item.url,
    secure_url: item.secure_url,
    mime_type: item.mime_type,
    width_px: item.width_px,
    height_px: item.height_px,
    duration_sec: item.duration_sec,
    is_primary: item.is_primary,
  }
}

export function postView(row: PostRow) {
  return {
    id: row.id,
    store: {
      id: row.store_id,
      slug: row.store_slug,
      name: row.store_name,
      logo_url: row.store_logo_url,
    },
    body: row.body,
    status: row.status,
    media: row.media.map(postMediaView),
    engagement: {
      like_count: row.like_count,
      save_count: row.save_count,
      comment_count: row.comment_count,
    },
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  }
}

export function postCommentView(row: PostCommentRow) {
  return {
    id: row.id,
    author: { user_id: row.user_id, display_name: row.author_name },
    body: row.body,
    status: row.status,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  }
}
