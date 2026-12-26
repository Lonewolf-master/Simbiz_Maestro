import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from './auth-context.ts'
import { qk } from './query.ts'
import { VendorContext, type VendorContextValue } from './vendor-context.ts'
import { getVendorDashboard } from '../features/api.ts'

const ACTIVE_STORE_KEY = 'simbiz-active-store'

function readActiveStore(userId: string | undefined): string | null {
  if (userId === undefined) return null
  try {
    const raw = window.localStorage.getItem(ACTIVE_STORE_KEY)
    const map = raw === null ? {} : (JSON.parse(raw) as Record<string, string>)
    return typeof map[userId] === 'string' ? map[userId] : null
  } catch {
    return null
  }
}

function writeActiveStore(userId: string, storeId: string): void {
  try {
    const raw = window.localStorage.getItem(ACTIVE_STORE_KEY)
    const map = raw === null ? {} : (JSON.parse(raw) as Record<string, string>)
    map[userId] = storeId
    window.localStorage.setItem(ACTIVE_STORE_KEY, JSON.stringify(map))
  } catch {
    /* storage unavailable — selection stays in memory */
  }
}

export function VendorProvider({ children }: { children: ReactNode }) {
  const { user, isVendor, status: authStatus } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id
  const enabled = authStatus === 'authenticated' && isVendor

  const dashboard = useQuery({
    queryKey: [...qk.vendorDashboard, userId],
    queryFn: getVendorDashboard,
    enabled,
    staleTime: 60_000,
  })

  // Selection is keyed by user so switching accounts never leaks a store id.
  const [selection, setSelection] = useState<{ userId: string | undefined; storeId: string | null }>(() => ({
    userId,
    storeId: readActiveStore(userId),
  }))
  if (selection.userId !== userId) {
    setSelection({ userId, storeId: readActiveStore(userId) })
  }

  const stores = useMemo(() => (enabled ? dashboard.data?.stores ?? [] : []), [enabled, dashboard.data])

  const activeStore = useMemo(() => {
    if (stores.length === 0) return null
    return stores.find((store) => store.id === selection.storeId)
      ?? stores.find((store) => store.is_main)
      ?? stores[0]
      ?? null
  }, [stores, selection.storeId])

  const setActiveStoreId = useCallback((storeId: string) => {
    setSelection({ userId, storeId })
    if (userId !== undefined) writeActiveStore(userId, storeId)
  }, [userId])

  const ownedStore = useCallback(
    (storeId: string | null | undefined) => (storeId ? stores.find((store) => store.id === storeId) ?? null : null),
    [stores],
  )

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: qk.vendorDashboard })
  }, [queryClient])

  const value = useMemo<VendorContextValue>(() => ({
    isVendor: enabled,
    status: !enabled ? 'idle' : dashboard.isPending ? 'loading' : dashboard.isError ? 'error' : 'ready',
    vendor: enabled ? dashboard.data?.vendor ?? null : null,
    stores,
    totals: enabled ? dashboard.data?.totals ?? null : null,
    activeStore,
    setActiveStoreId,
    ownedStore,
    refresh,
  }), [enabled, dashboard.isPending, dashboard.isError, dashboard.data, stores, activeStore, setActiveStoreId, ownedStore, refresh])

  return <VendorContext.Provider value={value}>{children}</VendorContext.Provider>
}
