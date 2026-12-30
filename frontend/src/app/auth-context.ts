/**
 * Auth context value, types, and `useAuth()` hook — split from `auth.tsx`
 * so that file only exports components (react-refresh/only-export-components).
 */

import { createContext, useContext } from 'react'

/* ---------- API view types (snake_case, mirror identity.view.ts) ---------- */

export interface UserView {
  id: string
  email: string | null
  phone: string | null
  display_name: string
  avatar_media_id: string | null
  status: string
  locale: string
  email_verified: boolean
  phone_verified: boolean
  preferred_currency: string
  privacy: Record<string, unknown>
  created_at: string
  last_login_at: string | null
}

export interface Me extends UserView {
  /** Approved avatar image URL, or null. */
  avatar_url?: string | null
  is_vendor: boolean
  vendor_status: string | null
  permissions: string[]
}

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated'

export interface AuthContextValue {
  status: AuthStatus
  user: Me | null
  isVendor: boolean
  vendorStatus: string | null
  permissions: string[]
  /** Signs in; or, when the email still needs confirming (DEC-0057), the check to show. */
  login: (identifier: string, password: string) => Promise<import('./email-verification.ts').EmailVerification | null>
  register: (input: RegisterInput) => Promise<import('./email-verification.ts').EmailVerification | null>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  updateMe: (patch: UpdateMeInput) => Promise<Me>
  /** Stores a rotated token pair (e.g. after a password change) and reloads /me. */
  adoptTokens: (tokens: import('./api.ts').TokenPair) => Promise<void>
  deactivate: () => Promise<void>
  deleteAccount: () => Promise<void>
}

export interface RegisterInput {
  email: string
  password: string
  phone?: string
  display_name: string
  locale?: 'en' | 'fr'
}

export interface UpdateMeInput {
  display_name?: string
  locale?: 'en' | 'fr'
  preferred_currency?: string
  privacy?: Record<string, unknown>
  avatar_media_id?: string | null
}

/**
 * Whether this visitor may be offered "Open a store". Guests may (they sign
 * in first); signed-in accounts need the vendor.onboard permission, which
 * ambassador accounts do not have (DEC-0041). The API enforces the same rule.
 */
export function canOpenStore(auth: Pick<AuthContextValue, 'status' | 'isVendor' | 'permissions'>): boolean {
  if (auth.status !== 'authenticated') return true
  return auth.isVendor || auth.permissions.includes('vendor.onboard')
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useCanOpenStore(): boolean {
  return canOpenStore(useAuth())
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}
