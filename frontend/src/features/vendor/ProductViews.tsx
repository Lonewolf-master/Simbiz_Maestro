/**
 * Studio product layouts shared by the Products page and the Overview:
 * the grid/table switch and the product grid (cards with photo, price,
 * availability and status).
 */

import { Link } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { timeAgo } from '../../components/format.ts'
import { AVAILABILITY_LABELS, formatPrice, PRODUCT_STATUS_LABELS, type VendorProduct } from '../types.ts'
import type { ListView } from './view-preference.ts'

export function ViewToggle({ value, onChange, label = 'Layout' }: { value: ListView; onChange: (view: ListView) => void; label?: string }) {
  return (
    <div className="viz-switch view-toggle" role="group" aria-label={label}>
      <button type="button" aria-pressed={value === 'grid'} onClick={() => onChange('grid')} title="Grid view">
        <Icon name="grid" size={14} /> <span>Grid</span>
      </button>
      <button type="button" aria-pressed={value === 'table'} onClick={() => onChange('table')} title="Table view">
        <Icon name="list" size={14} /> <span>Table</span>
      </button>
    </div>
  )
}

/**
 * Table layout. `compact` (Overview card) drops the Availability and Updated
 * columns; on phones those columns fold into a line under the name anyway.
 */
export function ProductTable({ products, compact = false, label = 'Products' }: { products: VendorProduct[]; compact?: boolean; label?: string }) {
  return (
    <div className={`studio-table${compact ? ' studio-table--compact' : ''}`} role="table" aria-label={label}>
      <div className="studio-table__head" role="row">
        <span role="columnheader">Product</span>
        <span role="columnheader">Price</span>
        {compact ? null : <span role="columnheader">Availability</span>}
        <span role="columnheader">Status</span>
        {compact ? null : <span role="columnheader">Updated</span>}
      </div>
      {products.map((product) => (
        <Link key={product.id} to={`/vendor/products/${product.id}`} className="studio-table__row" role="row">
          <span role="cell" className="studio-table__product">
            <span className="studio-thumb">
              {product.image_url ? <img src={product.image_url} alt="" loading="lazy" /> : <Icon name="image" size={18} />}
              {product.image_status === 'pending' ? <span className="studio-thumb__badge" title="Photo awaiting review"><Icon name="clock" size={11} /></span> : null}
            </span>
            <span className="studio-row__main">
              <strong>{product.name}</strong>
              <small className={compact ? undefined : 'studio-table__mobile-meta'}>
                {compact ? (
                  <>
                    <span className="studio-table__phone-price">{formatPrice({ amount_minor: product.price_minor_units, currency: product.currency })} · </span>
                    {AVAILABILITY_LABELS[product.availability]} · updated {timeAgo(product.updated_at)}
                  </>
                ) : `${formatPrice({ amount_minor: product.price_minor_units, currency: product.currency })} · ${AVAILABILITY_LABELS[product.availability]}`}
              </small>
            </span>
          </span>
          <span role="cell" className={compact ? 'nums studio-table__price' : 'nums studio-table__desk'}>{formatPrice({ amount_minor: product.price_minor_units, currency: product.currency })}</span>
          {compact ? null : <span role="cell" className="studio-table__desk">{AVAILABILITY_LABELS[product.availability]}</span>}
          <span role="cell"><span className={`chip chip--${product.status}`}>{PRODUCT_STATUS_LABELS[product.status] ?? product.status}</span></span>
          {compact ? null : <span role="cell" className="text-faint text-sm studio-table__desk">{timeAgo(product.updated_at)}</span>}
        </Link>
      ))}
    </div>
  )
}

export function ProductGrid({ products, compact = false, label = 'Products' }: { products: VendorProduct[]; compact?: boolean; label?: string }) {
  return (
    <ul className={`studio-grid${compact ? ' studio-grid--compact' : ''}`} aria-label={label}>
      {products.map((product) => (
        <li key={product.id}>
          <Link to={`/vendor/products/${product.id}`} className="studio-grid__card">
            <span className="studio-grid__media">
              {product.image_url ? <img src={product.image_url} alt="" loading="lazy" /> : <Icon name="image" size={28} />}
              <span className={`chip chip--${product.status} studio-grid__status`}>{PRODUCT_STATUS_LABELS[product.status] ?? product.status}</span>
              {product.image_status === 'pending' ? <span className="studio-thumb__badge" title="Photo awaiting review"><Icon name="clock" size={11} /></span> : null}
            </span>
            <span className="studio-grid__body">
              <strong className="studio-grid__name">{product.name}</strong>
              <span className="studio-grid__price nums">{formatPrice({ amount_minor: product.price_minor_units, currency: product.currency })}</span>
              <small className="studio-grid__meta">
                {AVAILABILITY_LABELS[product.availability]} · {timeAgo(product.updated_at)}
              </small>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function ProductGridSkeleton({ count, compact = false }: { count: number; compact?: boolean }) {
  return (
    <div className={`studio-grid${compact ? ' studio-grid--compact' : ''}`} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <div key={index} className="studio-grid__card shimmer" style={{ aspectRatio: '3 / 4' }} />)}
    </div>
  )
}
