/**
 * Paginated feeds: one hook + one sentinel component for every list.
 *
 * `<InfiniteSentinel>` (see use-infinite-feed.ts for the hook) loads the next page when it scrolls into view and
 * always renders a real "Load more" button as the accessible fallback, so
 * keyboard and screen-reader users are never stuck behind an observer.
 */

import { useEffect, useRef } from 'react'

export function InfiniteSentinel({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  label = 'Load more',
}: {
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => unknown
  label?: string
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (node === null || !hasNextPage || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) void fetchNextPage()
      },
      { rootMargin: '480px 0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, fetchNextPage])

  if (!hasNextPage) return null
  return (
    <div ref={ref} className="load-more">
      <button type="button" className="btn btn--secondary btn--sm" onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
        {isFetchingNextPage ? <span className="btn__spinner" aria-hidden="true" /> : null}
        {isFetchingNextPage ? 'Loading…' : label}
      </button>
    </div>
  )
}
