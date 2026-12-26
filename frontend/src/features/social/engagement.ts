/**
 * Viewer engagement state shared by cards, reels and detail pages.
 *
 * One batched request (`GET /users/me/engagement-state`) per rendered list
 * replaces the old per-card session guesses, so like/save/follow toggles show
 * the viewer's real state. Toggles update every cached state optimistically
 * and roll back on failure.
 */

import { useCallback, useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../app/auth-context.ts'
import { qk } from '../../app/query.ts'
import {
  followStore,
  getEngagementState,
  likePost,
  likeProduct,
  savePost,
  saveProduct,
  unfollowStore,
  unlikePost,
  unlikeProduct,
  unsavePost,
  unsaveProduct,
} from '../api.ts'
import type { EngagementState } from '../types.ts'

const EMPTY: EngagementState = {
  liked_products: [],
  liked_posts: [],
  saved_products: [],
  saved_posts: [],
  following_stores: [],
}

function chunkKey(ids: string[]): string {
  return [...new Set(ids)].sort().join(',')
}

export function useEngagementState(ids: { products?: string[]; posts?: string[]; stores?: string[] }) {
  const { status } = useAuth()
  const products = chunkKey((ids.products ?? []).slice(0, 100))
  const posts = chunkKey((ids.posts ?? []).slice(0, 100))
  const stores = chunkKey((ids.stores ?? []).slice(0, 100))
  const enabled = status === 'authenticated' && (products !== '' || posts !== '' || stores !== '')
  const query = useQuery({
    queryKey: [...qk.engagementState, products, posts, stores],
    queryFn: () => getEngagementState({
      products: products === '' ? [] : products.split(','),
      posts: posts === '' ? [] : posts.split(','),
      stores: stores === '' ? [] : stores.split(','),
    }),
    enabled,
    staleTime: 60_000,
  })
  const data = query.data ?? EMPTY
  return useMemo(() => ({
    likedProduct: (id: string) => data.liked_products.includes(id),
    likedPost: (id: string) => data.liked_posts.includes(id),
    savedProduct: (id: string) => data.saved_products.includes(id),
    savedPost: (id: string) => data.saved_posts.includes(id),
    following: (id: string) => data.following_stores.includes(id),
  }), [data])
}

type ToggleKind = 'like-product' | 'like-post' | 'save-product' | 'save-post' | 'follow-store'

const FIELD: Record<ToggleKind, keyof EngagementState> = {
  'like-product': 'liked_products',
  'like-post': 'liked_posts',
  'save-product': 'saved_products',
  'save-post': 'saved_posts',
  'follow-store': 'following_stores',
}

async function runToggle(kind: ToggleKind, id: string, on: boolean): Promise<unknown> {
  switch (kind) {
    case 'like-product': return on ? likeProduct(id) : unlikeProduct(id)
    case 'like-post': return on ? likePost(id) : unlikePost(id)
    case 'save-product': return on ? saveProduct(id) : unsaveProduct(id)
    case 'save-post': return on ? savePost(id) : unsavePost(id)
    case 'follow-store': return on ? followStore(id) : unfollowStore(id)
  }
}

/** Optimistic toggle across every cached engagement-state entry. */
export function useEngagementToggle() {
  const queryClient = useQueryClient()

  const patchCache = useCallback((kind: ToggleKind, id: string, on: boolean) => {
    const field = FIELD[kind]
    queryClient.setQueriesData<EngagementState>({ queryKey: qk.engagementState }, (current) => {
      if (current === undefined) return current
      const set = new Set(current[field])
      if (on) set.add(id)
      else set.delete(id)
      return { ...current, [field]: [...set] }
    })
  }, [queryClient])

  const mutation = useMutation({
    mutationFn: ({ kind, id, on }: { kind: ToggleKind; id: string; on: boolean }) => runToggle(kind, id, on),
    onMutate: ({ kind, id, on }) => patchCache(kind, id, on),
    onError: (_error, { kind, id, on }) => patchCache(kind, id, !on),
    onSettled: (_data, _error, { kind }) => {
      if (kind === 'follow-store') {
        void queryClient.invalidateQueries({ queryKey: qk.following })
        void queryClient.invalidateQueries({ queryKey: qk.followingStatuses })
        void queryClient.invalidateQueries({ queryKey: qk.followingPosts })
        void queryClient.invalidateQueries({ queryKey: qk.followingProducts })
      }
      if (kind === 'save-product' || kind === 'save-post') void queryClient.invalidateQueries({ queryKey: qk.saved })
    },
  })

  return mutation
}
