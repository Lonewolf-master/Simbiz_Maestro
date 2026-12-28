/**
 * Product card — Google-Shopping-style: square image, two-line title, bold
 * price, store line, availability + compact like/comment actions.
 *
 * Engagement counts come with the list payload; the viewer's own like/save
 * state comes from one batched `useEngagementState` call per grid (no N+1).
 * Likes land on the product, which belongs to a store — never on a person.
 */

import { useState, type MouseEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { Avatar, ProductGridSkeleton } from '../../components/ui.tsx'
import { compactNumber } from '../../components/format.ts'
import { useToast } from '../../components/toast-context.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useIsOwnStore } from '../../app/ownership.ts'
import { useEngagementState, useEngagementToggle } from '../social/engagement.ts'
import { AVAILABILITY_LABELS, formatPrice, type ProductListItem } from '../types.ts'

type Engagement = ReturnType<typeof useEngagementState>

export function ProductCard({ item, state }: { item: ProductListItem; state: Engagement }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { status } = useAuth()
  const { toast } = useToast()
  const toggle = useEngagementToggle()
  const [imageFailed, setImageFailed] = useState(false)
  const liked = state.likedProduct(item.id)
  const saved = state.savedProduct(item.id)
  // Owners never save their own products, so the button is not shown.
  const isOwner = useIsOwnStore(item.store)
  // Local delta keeps the count in step with the optimistic toggle.
  const [likeDelta, setLikeDelta] = useState(0)
  const likeCount = Math.max(0, (item.engagement?.like_count ?? 0) + likeDelta)
  const commentCount = item.engagement?.comment_count ?? 0
  const href = `/product/${item.slug}`

  const requireAuth = (): boolean => {
    if (status === 'authenticated') return true
    navigate('/auth/sign-in', { state: { from: `${location.pathname}${location.search}` } })
    return false
  }

  const onLike = (event: MouseEvent) => {
    event.preventDefault()
    if (!requireAuth()) return
    const next = !liked
    setLikeDelta((value) => value + (next ? 1 : -1))
    toggle.mutate(
      { kind: 'like-product', id: item.id, on: next },
      { onError: () => { setLikeDelta((value) => value + (next ? -1 : 1)); toast('Could not update your like.', 'error') } },
    )
  }

  const onSave = (event: MouseEvent) => {
    event.preventDefault()
    if (!requireAuth()) return
    const next = !saved
    toggle.mutate(
      { kind: 'save-product', id: item.id, on: next },
      {
        onSuccess: () => toast(next ? 'Saved to your list' : 'Removed from saved', 'success'),
        onError: () => toast('Could not update saved items.', 'error'),
      },
    )
  }

  const availability = AVAILABILITY_LABELS[item.availability] ?? item.availability

  return (
    <article className="pcard">
      <Link to={href} className="pcard__media" aria-label={item.name} tabIndex={-1}>
        {item.image_url && !imageFailed ? (
          <img src={item.image_url} alt="" loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
        ) : (
          <span className="pcard__placeholder"><Icon name="image" size={28} /></span>
        )}
        {item.sponsored ? <span className="pcard__tag">Sponsored</span> : null}
      </Link>
      {isOwner ? null : (
        <button
          type="button"
          className="pcard__save"
          aria-pressed={saved}
          aria-label={saved ? `Remove ${item.name} from saved` : `Save ${item.name}`}
          onClick={onSave}
        >
          <Icon name="bookmark" size={17} />
        </button>
      )}
      <div className="pcard__body">
        <Link to={href} className="pcard__title">{item.name}</Link>
        <span className="pcard__price">{formatPrice(item.price)}</span>
        {item.store ? (
          <Link to={`/store/${item.store.slug}`} className="pcard__store">
            <Avatar name={item.store.name} src={item.store.logo_url} size={18} />
            <span>{item.store.name}</span>
          </Link>
        ) : null}
        <div className="pcard__meta">
          <span className="pcard__avail" data-state={item.availability}>{availability}</span>
          <span className="pcard__actions">
            <button
              type="button"
              className="mini-action"
              aria-pressed={liked}
              aria-label={`${liked ? 'Unlike' : 'Like'} ${item.name} (${likeCount} likes)`}
              onClick={onLike}
            >
              <Icon name="heart" size={15} />
              {likeCount > 0 ? compactNumber(likeCount) : null}
            </button>
            <Link
              to={href}
              state={{ openComments: true }}
              className="mini-action"
              aria-label={`Comments on ${item.name} (${commentCount})`}
            >
              <Icon name="message" size={15} />
              {commentCount > 0 ? compactNumber(commentCount) : null}
            </Link>
          </span>
        </div>
      </div>
    </article>
  )
}

/** Grid/rail of product cards with one batched viewer-state lookup. */
export function ProductGrid({ items, layout = 'grid' }: { items: ProductListItem[]; layout?: 'grid' | 'rail' }) {
  const state = useEngagementState({ products: items.map((item) => item.id) })
  return (
    <div className={layout === 'grid' ? 'product-grid' : 'rail rail--products'}>
      {items.map((item) => <ProductCard key={item.id} item={item} state={state} />)}
    </div>
  )
}

export { ProductGridSkeleton }
