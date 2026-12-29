/**
 * Footer for a numbered list (FR-0188): "Showing 13–24 of 57" and the
 * numbered pager. Changing page scrolls back to the top of the list (the
 * `anchor` element) so the reader starts the new page at its first item.
 */

import type { RefObject } from 'react'
import { Pagination } from './Navigation.tsx'

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true
  return document.documentElement.dataset.reduceMotion === 'true'
    || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function PagedListFooter({
  page,
  totalPages,
  total,
  pageSize,
  shown,
  noun,
  onChange,
  anchor,
  busy = false,
}: {
  page: number
  totalPages: number
  total: number
  pageSize: number
  /** Items rendered on the current page. */
  shown: number
  /** Plural noun for the summary, e.g. "products". */
  noun: string
  onChange: (page: number) => void
  anchor?: RefObject<HTMLElement | null>
  /** The requested page is still loading. */
  busy?: boolean
}) {
  if (total === 0) return null
  const first = (page - 1) * pageSize + 1
  const last = Math.min(total, first + shown - 1)

  const go = (next: number) => {
    if (next === page) return
    onChange(next)
    anchor?.current?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }

  return (
    <div className="paged-footer" aria-busy={busy || undefined}>
      <p className="paged-footer__summary nums" aria-live="polite">
        {totalPages > 1 ? `Showing ${first}–${last} of ${total} ${noun}` : `${total} ${noun}`}
      </p>
      <Pagination page={page} totalPages={totalPages} onChange={go} />
    </div>
  )
}
