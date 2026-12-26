/**
 * Server-state cache (TanStack Query) and the shared query-key registry.
 * Keys are centralised so mutations anywhere can invalidate the right lists
 * (e.g. publishing a product refreshes the studio, Home and the store page).
 */

import { QueryClient } from '@tanstack/react-query'
import { ApiError } from './api.ts'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // Never retry client errors (auth, validation, not found).
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false
        return failureCount < 2
      },
    },
  },
})


export const qk = {
  me: ['me'] as const,
  vendorDashboard: ['vendor', 'dashboard'] as const,
  vendorStore: (id: string) => ['vendor', 'store', id] as const,
  vendorProducts: (storeId: string, status?: string) => ['vendor', 'products', storeId, status ?? 'all'] as const,
  vendorPosts: (storeId: string, placement?: string) => ['vendor', 'posts', storeId, placement ?? 'all'] as const,
  categories: ['categories'] as const,
  collection: (kind: string) => ['collection', kind] as const,
  products: (params: Record<string, unknown>) => ['products', params] as const,
  stores: (sort: string) => ['stores', sort] as const,
  reels: ['reels'] as const,
  communityPosts: ['posts', 'community'] as const,
  followingPosts: ['feed', 'posts'] as const,
  followingProducts: ['feed', 'products'] as const,
  followingStatuses: ['statuses', 'following'] as const,
  storeStatuses: (storeId: string) => ['statuses', 'store', storeId] as const,
  following: ['following'] as const,
  saved: ['saved'] as const,
  notifications: ['notifications'] as const,
  sessions: ['sessions'] as const,
  engagementState: ['engagement-state'] as const,
}
