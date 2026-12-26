/**
 * Product change history (TP-0506 frontend): vendor-facing audit trail from
 * GET /vendor/products/:id/history. Entries are append-only audit_log rows;
 * the UI renders action + timestamp + a compact metadata summary.
 */

import { useEffect, useState } from 'react'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { getVendorProductHistory } from '../api.ts'
import type { ProductAuditEntry } from '../types.ts'

const ACTION_LABELS: Record<string, string> = {
  'product.created': 'Product created',
  'product.updated': 'Product updated',
  'product.updated_requires_review': 'Edited — returned to review',
  'product.submitted_for_review': 'Submitted for review',
  'product.published': 'Published',
  'product.unpublished': 'Unpublished (archived)',
  'product.withdrawn': 'Withdrawn from review',
  'product.deleted': 'Deleted',
  'product.availability_changed': 'Availability changed',
  'product.variant_created': 'Variant added',
  'product.variant_updated': 'Variant updated',
  'product.variant_deleted': 'Variant removed',
  'product.media_replaced': 'Photos updated',
}

function describe(entry: ProductAuditEntry): string {
  const meta = entry.metadata ?? {}
  const parts: string[] = []
  if (typeof meta.from === 'string' && typeof meta.to === 'string') parts.push(`${meta.from} → ${meta.to}`)
  if (Array.isArray(meta.fields)) parts.push(`fields: ${meta.fields.join(', ')}`)
  if (typeof meta.slug === 'string') parts.push(`slug: ${meta.slug}`)
  if (typeof meta.sku === 'string') parts.push(`sku: ${meta.sku}`)
  if (typeof meta.count === 'number') parts.push(`${meta.count} item(s)`)
  if (parts.length === 0) return ''
  return parts.join(' · ')
}

export function ProductHistorySection({ productId }: { productId: string }) {
  const [entries, setEntries] = useState<ProductAuditEntry[] | null>(null)

  useEffect(() => {
    let cancelled = false
    getVendorProductHistory(productId)
      .then((res) => { if (!cancelled) setEntries(res.items) })
      .catch(() => { if (!cancelled) setEntries([]) })
    return () => { cancelled = true }
  }, [productId])

  return (
    <section aria-label="History" className="stack" style={{ gap: '0.75rem' }}>
      <h2 style={{ fontSize: 'var(--text-lg)' }}>History</h2>
      {entries === null ? (
        <LoadingBlock label="Loading history…" />
      ) : entries.length === 0 ? (
        <p className="muted small">No recorded changes yet.</p>
      ) : (
        <ul className="stack" style={{ gap: '0.5rem', listStyle: 'none', padding: 0, margin: 0 }}>
          {entries.map((entry) => (
            <li key={entry.id} className="row row--between row--wrap" style={{ gap: '0.25rem' }}>
              <div>
                <span className="small">{ACTION_LABELS[entry.action] ?? entry.action}</span>
                {describe(entry) !== '' ? <span className="muted small"> — {describe(entry)}</span> : null}
              </div>
              <time className="muted small" dateTime={entry.created_at}>
                {new Date(entry.created_at).toLocaleString()}
              </time>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
