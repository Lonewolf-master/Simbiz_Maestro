/**
 * `usePagedList`: numbered pagination for long lists (FR-0188).
 *
 * - The current page lives in the URL (`?page=3`, or a custom param), so a
 *   reload, a shared link and the Back button all return to the same page.
 * - The previous page stays on screen while the next one loads
 *   (`keepPreviousData`), and the following page is prefetched.
 * - Both API envelopes are normalised: `Page<T>` (`total`, `limit`,
 *   `total_pages`) and `{ items, pagination: { total, limit, has_next } }`.
 * - A page number past the end (stale link, items removed) falls back to the
 *   last page that exists.
 *
 * Pair it with `<PagedListFooter>` (components/PagedListFooter.tsx), which
 * renders the numbered pager and scrolls back to the top of the list.
 */

import { useCallback, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'

export interface PageEnvelope<T> {
  items: T[]
  total?: number
  limit?: number
  total_pages?: number
  has_next?: boolean
  pagination?: { total: number; limit: number; has_next: boolean }
}

export function readPageParam(params: URLSearchParams, param = 'page'): number {
  const value = Number(params.get(param) ?? '1')
  return Number.isInteger(value) && value >= 1 ? value : 1
}

export function usePagedList<T>(options: {
  queryKey: QueryKey
  fetchPage: (page: number) => Promise<PageEnvelope<T>>
  /** URL search param that holds the page number. */
  param?: string
  enabled?: boolean
}) {
  const { queryKey, fetchPage, param = 'page', enabled = true } = options
  const [params, setParams] = useSearchParams()
  const page = readPageParam(params, param)
  const queryClient = useQueryClient()

  const query = useQuery({
    queryKey: [...queryKey, 'page', page],
    queryFn: () => fetchPage(page),
    placeholderData: keepPreviousData,
    enabled,
  })

  const data = query.data
  const total = data?.total ?? data?.pagination?.total ?? 0
  const pageSize = data?.limit ?? data?.pagination?.limit ?? 0
  const hasNext = data?.has_next ?? data?.pagination?.has_next ?? false
  const totalPages = data?.total_pages ?? (pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1)

  const setPage = useCallback(
    (next: number) => {
      setParams((current) => {
        const updated = new URLSearchParams(current)
        if (next <= 1) updated.delete(param)
        else updated.set(param, String(next))
        return updated
      })
    },
    [param, setParams],
  )

  // Prefetch the next page so "Next" feels instant.
  const keyHash = JSON.stringify(queryKey)
  useEffect(() => {
    if (!enabled || !hasNext || query.isPlaceholderData) return
    void queryClient.prefetchQuery({ queryKey: [...queryKey, 'page', page + 1], queryFn: () => fetchPage(page + 1) })
    // queryKey is compared by value through keyHash.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, hasNext, page, keyHash, query.isPlaceholderData, queryClient])

  // A page past the end (e.g. an old link) falls back to the last page.
  useEffect(() => {
    if (query.isSuccess && !query.isPlaceholderData && page > 1 && page > totalPages) setPage(totalPages)
  }, [query.isSuccess, query.isPlaceholderData, page, totalPages, setPage])

  return {
    ...query,
    items: data?.items ?? [],
    page,
    total,
    totalPages,
    pageSize,
    hasNext,
    setPage,
  }
}
