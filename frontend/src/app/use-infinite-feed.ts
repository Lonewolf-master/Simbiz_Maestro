/**
 * `useInfiniteFeed` normalises both pagination envelopes the API returns
 * (`Page<T>` with `has_next`, and `{ items, pagination: { has_next } }`) on top
 * of TanStack `useInfiniteQuery`. Pair it with `<InfiniteSentinel>`.
 */

import { useInfiniteQuery, type QueryKey } from '@tanstack/react-query'

interface PageLike<T> {
  items: T[]
  has_next?: boolean
  pagination?: { has_next: boolean }
}

export function useInfiniteFeed<T>(options: {
  queryKey: QueryKey
  fetchPage: (page: number) => Promise<PageLike<T>>
  enabled?: boolean
  /** Hard cap on pages kept in memory (prevents endless DOM growth). */
  maxPages?: number
}) {
  const query = useInfiniteQuery({
    queryKey: options.queryKey,
    queryFn: ({ pageParam }) => options.fetchPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => {
      const hasNext = last.has_next ?? last.pagination?.has_next ?? false
      if (!hasNext) return undefined
      if (options.maxPages !== undefined && pages.length >= options.maxPages) return undefined
      return pages.length + 1
    },
    enabled: options.enabled ?? true,
  })
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  return { ...query, items }
}
