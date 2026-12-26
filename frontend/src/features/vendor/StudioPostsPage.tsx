/**
 * Studio posts & statuses (`/vendor/posts`) — everything the active store has
 * published, filterable by placement, with engagement / view counts and
 * hide, show and delete controls. Paginated.
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { Icon } from '../../components/icons.tsx'
import { EmptyBlock, ErrorBlock } from '../../components/ui.tsx'
import { compactNumber, timeAgo } from '../../components/format.ts'
import { useToast } from '../../components/toast-context.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { qk, queryClient } from '../../app/query.ts'
import { useInfiniteFeed } from '../../app/use-infinite-feed.ts'
import { InfiniteSentinel } from '../../app/infinite.tsx'
import { deleteVendorPost, listVendorPosts, setVendorPostStatus } from '../api.ts'
import { PLACEMENT_LABELS, type Post, type PostPlacement } from '../types.ts'

const FILTERS: { value: PostPlacement | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'community', label: 'Community' },
  { value: 'reels', label: 'Reels' },
  { value: 'status', label: 'Status' },
]

function PostRow({ post, storeId }: { post: Post; storeId: string }) {
  const { toast } = useToast()
  const [now] = useState(() => Date.now())
  const media = post.media.find((item) => item.kind === 'image' || item.kind === 'video')
  const isStatus = post.placements?.includes('status') ?? false
  const expired = isStatus && post.status_expires_at != null && new Date(post.status_expires_at).getTime() < now
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['vendor', 'posts', storeId] })
    void queryClient.invalidateQueries({ queryKey: qk.communityPosts })
    void queryClient.invalidateQueries({ queryKey: qk.reels })
    void queryClient.invalidateQueries({ queryKey: qk.storeStatuses(storeId) })
  }

  const visibility = useMutation({
    mutationFn: (next: 'published' | 'hidden') => setVendorPostStatus(storeId, post.id, next),
    onSuccess: (_data, next) => { refresh(); toast(next === 'hidden' ? 'Post hidden from shoppers.' : 'Post visible again.', 'success') },
    onError: () => toast('Could not change visibility.', 'error'),
  })
  const remove = useMutation({
    mutationFn: () => deleteVendorPost(storeId, post.id),
    onSuccess: () => { refresh(); toast('Post deleted.', 'success') },
    onError: () => toast('Could not delete the post.', 'error'),
  })

  return (
    <li className="studio-post">
      <span className={`studio-post__media${media ? '' : ` status-bg--${post.background ?? 'graphite'}`}`}>
        {media?.kind === 'video' ? <video src={media.secure_url} muted preload="metadata" /> : media ? <img src={media.secure_url} alt="" loading="lazy" /> : <span className="studio-post__text">{post.body.slice(0, 60)}</span>}
        {media?.kind === 'video' ? <span className="upload-tile__kind"><Icon name="video" size={12} /></span> : null}
      </span>
      <div className="studio-post__main">
        <p className="studio-post__body">{post.body.trim() || <span className="text-faint">No caption</span>}</p>
        <div className="studio-post__tags">
          {(post.placements ?? ['community']).map((placement) => <span key={placement} className="chip">{PLACEMENT_LABELS[placement]}</span>)}
          {post.status === 'hidden' ? <span className="chip chip--archived">Hidden</span> : null}
          {expired ? <span className="chip chip--archived">Expired</span> : null}
        </div>
        <p className="studio-post__meta">
          <span>{timeAgo(post.created_at)}</span>
          <span><Icon name="heart" size={13} /> {compactNumber(post.engagement.like_count)}</span>
          <span><Icon name="chat" size={13} /> {compactNumber(post.engagement.comment_count)}</span>
          {isStatus ? <span><Icon name="eye" size={13} /> {compactNumber(post.view_count ?? 0)}</span> : null}
        </p>
      </div>
      <div className="studio-post__actions">
        <button
          type="button"
          className="btn btn--secondary btn--sm"
          disabled={visibility.isPending}
          onClick={() => visibility.mutate(post.status === 'hidden' ? 'published' : 'hidden')}
        >
          <Icon name={post.status === 'hidden' ? 'eye' : 'eye-off'} size={14} /> {post.status === 'hidden' ? 'Show' : 'Hide'}
        </button>
        <button
          type="button"
          className="btn btn--danger btn--sm"
          disabled={remove.isPending}
          onClick={() => { if (window.confirm('Delete this post permanently?')) remove.mutate() }}
          aria-label="Delete post"
        >
          <Icon name="trash" size={14} />
        </button>
      </div>
    </li>
  )
}

export function StudioPostsPage() {
  const vendor = useVendor()
  const store = vendor.activeStore
  const storeId = store?.id ?? ''
  const [filter, setFilter] = useState<PostPlacement | ''>('')
  const feed = useInfiniteFeed<Post>({
    queryKey: qk.vendorPosts(storeId, filter || undefined),
    fetchPage: (page) => listVendorPosts(storeId, page, 12, filter ? { placement: filter } : {}),
    enabled: storeId !== '',
  })

  return (
    <div className="studio-page">
      <header className="studio-head">
        <div>
          <p className="eyebrow">Audience</p>
          <h1>Posts & status</h1>
          <p>Photos, videos and announcements from {store?.name ?? 'your store'} — choose where each one shows.</p>
        </div>
        <div className="studio-head__actions">
          <Link to="/create/status" className="btn btn--secondary btn--md"><Icon name="circle-dashed" size={16} /> Status</Link>
          <Link to="/create/post" className="btn btn--primary btn--md"><Icon name="plus" size={16} /> New post</Link>
        </div>
      </header>

      <div className="pill-row studio-filters" role="tablist" aria-label="Filter by placement">
        {FILTERS.map((option) => (
          <button key={option.value || 'all'} type="button" role="tab" className="pill" aria-selected={filter === option.value} onClick={() => setFilter(option.value)}>
            {option.label}
          </button>
        ))}
      </div>

      <section className="studio-card studio-card--flush">
        {feed.isPending ? (
          <div className="studio-list">{Array.from({ length: 4 }, (_, index) => <div key={index} className="studio-row shimmer" style={{ height: 96 }} />)}</div>
        ) : feed.isError ? (
          <ErrorBlock message="Posts could not be loaded." onRetry={() => void feed.refetch()} />
        ) : feed.items.length === 0 ? (
          <EmptyBlock icon="megaphone" title="Nothing posted yet" body="Share new arrivals, offers or behind-the-scenes moments. Followers see them in Updates." action={<Link to="/create/post" className="btn btn--primary btn--sm">Create a post</Link>} />
        ) : (
          <ul className="studio-posts">
            {feed.items.map((post) => <PostRow key={post.id} post={post} storeId={storeId} />)}
          </ul>
        )}
        <InfiniteSentinel hasNextPage={feed.hasNextPage} isFetchingNextPage={feed.isFetchingNextPage} fetchNextPage={feed.fetchNextPage} />
      </section>
    </div>
  )
}
