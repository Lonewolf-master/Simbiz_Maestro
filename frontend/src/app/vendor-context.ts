/**
 * Vendor workspace state — who owns which store, shared app-wide.
 *
 * Before this context each studio screen fetched on its own and nothing knew
 * which store the signed-in vendor was working in (e.g. "Add a product" from
 * the create sheet had no store). `VendorProvider` loads the vendor dashboard
 * once per session (TanStack Query cache) and tracks the active store
 * (persisted per user), so every screen and create flow resolves the same
 * owner + store.
 */

import { createContext, useContext } from 'react'
import type { VendorDashboard, VendorProfile, VendorStore } from '../features/types.ts'

export interface VendorContextValue {
  /** True when the signed-in user is an active vendor. */
  isVendor: boolean
  status: 'idle' | 'loading' | 'ready' | 'error'
  vendor: VendorProfile | null
  stores: VendorStore[]
  totals: VendorDashboard['totals'] | null
  activeStore: VendorStore | null
  setActiveStoreId: (storeId: string) => void
  /** Store by id, only when the current vendor owns it. */
  ownedStore: (storeId: string | null | undefined) => VendorStore | null
  refresh: () => Promise<void>
}

export const VendorContext = createContext<VendorContextValue | null>(null)

export function useVendor(): VendorContextValue {
  const ctx = useContext(VendorContext)
  if (!ctx) throw new Error('useVendor must be used within <VendorProvider>')
  return ctx
}
