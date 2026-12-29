/**
 * Saved (`/saved`, signed-in only): products the user bookmarked, as product
 * cards in numbered pages (FR-0188). Removing un-saves through the shared engagement
 * toggle so every other screen's bookmark state stays in step.
 */

import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { EmptyBlock, ErrorBlock, ProductGridSkeleton } from '../../components/ui.tsx'
import { useToast } from '../../components/toast-context.ts'
import { qk } from '../../app/query.ts'
import { usePagedList } from '../../app/use-paged-list.ts'
import { PagedListFooter } from '../../components/PagedListFooter.tsx'
import { listSaved } from '../api.ts'
import { AVAILABILITY_LABELS, formatPrice, type SavedItem } from '../types.ts'
import { useEngagementToggle } from '../social/engagement.ts'

function SavedCard({ item }: { item: SavedItem }) {
  const { toast } = useToast()
  const toggle = useEngagementToggle()
  const [failed, setFailed] = useState(false)
  const product = item.product
  const name = product?.name ?? 'Unavailable product'
  const href = product && product.listed !== false ? `/product/${product.slug}` : null
  const price = product?.price_minor_units !== null && product?.price_minor_units !== undefined && product.currency
    ? formatPrice({ amount_minor: product.price_minor_units, currency: product.currency })
    : null

  const remove = () => {
    toggle.mutate(
      { kind: 'save-product', id: item.target_id, on: false },
      {
        onSuccess: () => toast('Removed from saved', 'success'),
        onError: () => toast('Could not update saved items.', 'error'),
      },
    )
  }

  const media = product?.image_url && !failed
    ? <img src={product.image_url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
    : <span className="pcard__placeholder"><Icon name="image" size={28} /></span>

  return (
    <article className={`pcard${href ? '' : ' pcard--muted'}`}>
      {href ? <Link to={href} className="pcard__media" tabIndex={-1} aria-label={name}>{media}</Link> : <div className="pcard__media">{media}</div>}
      <button
        type="button"
        className="pcard__save"
        aria-pressed={true}
        aria-label={`Remove ${name} from saved`}
        onClick={remove}
        disabled={toggle.isPending}
      >
        <Icon name="bookmark" size={17} />
      </button>
      <div className="pcard__body">
        {href ? <Link to={href} className="pcard__title">{name}</Link> : <span className="pcard__title">{name}</span>}
        {price ? <span className="pcard__price">{price}</span> : null}
        {product?.store_slug && product.store_name ? (
          <Link to={`/store/${product.store_slug}`} className="pcard__store"><span>{product.store_name}</span></Link>
        ) : null}
        <div className="pcard__meta">
          {href && product?.availability ? (
            <span className="pcard__avail" data-state={product.availability}>{AVAILABILITY_LABELS[product.availability] ?? product.availability}</span>
          ) : (
            <span className="pcard__avail" data-state="out_of_stock">No longer listed</span>
          )}
        </div>
      </div>
    </article>
  )
}

export function SavedPage() {
  const anchor = useRef<HTMLDivElement>(null)
  const feed = usePagedList<SavedItem>({
    queryKey: [...qk.saved, 'list'],
    fetchPage: (page) => listSaved(page, 24),
  })
  const total = feed.data !== undefined ? feed.total : undefined

  return (
    <div className="saved-page">
      <header className="page-head">
        <div>
          <h1>Saved</h1>
          <p>{total !== undefined && total > 0 ? `${total} ${total === 1 ? 'product' : 'products'} saved for later.` : 'Products you bookmark appear here.'}</p>
        </div>
      </header>

      {feed.isPending ? <ProductGridSkeleton count={8} /> : null}
      {feed.isError ? <ErrorBlock message="Your saved items could not be loaded." onRetry={() => void feed.refetch()} /> : null}
      {feed.isSuccess && feed.items.length === 0 ? (
        <EmptyBlock
          icon="bookmark"
          title="Nothing saved yet"
          body="Tap the bookmark on any product to keep it here."
          action={<Link to="/explore" className="btn btn--secondary btn--sm">Start exploring</Link>}
        />
      ) : null}
      {feed.items.length > 0 ? (
        <>
          <div ref={anchor} className="product-grid paged-list" aria-busy={feed.isPlaceholderData || undefined}>
            {feed.items.map((item) => <SavedCard key={item.id} item={item} />)}
          </div>
          <PagedListFooter
            page={feed.page}
            totalPages={feed.totalPages}
            total={feed.total}
            pageSize={feed.pageSize}
            shown={feed.items.length}
            noun="saved products"
            onChange={feed.setPage}
            anchor={anchor}
            busy={feed.isPlaceholderData}
          />
        </>
      ) : null}
    </div>
  )
}
