/**
 * "Is this mine?" for storefront screens.
 *
 * Owners never follow, review, contact or report their own store or products
 * (BR-0017 and the 2026-12-26 owner-actions request), so those controls are
 * removed rather than disabled. Ownership comes from the vendor context,
 * which lists every store the signed-in vendor owns; the API enforces the
 * same rules server-side.
 */

import { useVendor } from './vendor-context.ts'

export function useIsOwnStore(ref: { id?: string | null; slug?: string | null } | null | undefined): boolean {
  const vendor = useVendor()
  if (!ref) return false
  return vendor.stores.some((store) => (ref.id != null && store.id === ref.id) || (ref.slug != null && store.slug === ref.slug))
}
