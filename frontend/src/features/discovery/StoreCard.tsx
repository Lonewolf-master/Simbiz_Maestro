/** Store directory card — logo, name, location, followers, products. */

import { Link } from 'react-router-dom'
import { Avatar } from '../../components/ui.tsx'
import { compactNumber } from '../../components/format.ts'
import type { StoreListItem } from '../types.ts'

export function StoreCard({ store }: { store: StoreListItem }) {
  const location = [store.area, store.city].filter(Boolean).join(', ')
  return (
    <Link to={`/store/${store.slug}`} className="scard">
      <div className="scard__top">
        <Avatar name={store.name} src={store.logo_url} size={46} />
        <div style={{ minWidth: 0 }}>
          <div className="scard__name">{store.name}</div>
          <div className="scard__loc">{location || 'Local store'}</div>
        </div>
      </div>
      <p className="scard__desc">{store.description ?? 'Browse this store’s latest products.'}</p>
      <div className="scard__stats">
        <span><strong className="nums">{compactNumber(store.follower_count)}</strong> followers</span>
        <span><strong className="nums">{compactNumber(store.published_product_count)}</strong> products</span>
      </div>
    </Link>
  )
}
