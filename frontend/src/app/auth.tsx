/**
 * Auth context for the public app (T11).
 *
 * Session model: Bearer access JWT (~15 min) held in memory by `app/api.ts`;
 * rotating refresh token (30 d) persisted in localStorage (`lgp_refresh`).
 * On mount we attempt a silent refresh; concurrent API 401s share a single
 * refresh flight and a failed refresh flips the session to anonymous.
 *
 * `useAuth()` exposes { status, user, isVendor, vendorStatus, permissions,
 * login, register, logout, updateMe, deactivate, deleteAccount, refreshUser }.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { apiGet, apiPatch, apiPost, clearTokens, getStoredRefreshToken, onSessionExpired, refreshSession, storeTokens } from './api.ts'
import type { TokenPair } from './api.ts'
import { LoadingBlock } from '../components/Feedback.tsx'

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
  is_vendor: boolean
  vendor_status: string | null
  permissions: string[]
}

interface AuthResponse {
  user: UserView
  tokens: TokenPair
}

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated'

export interface AuthContextValue {
  status: AuthStatus
  user: Me | null
  isVendor: boolean
  vendorStatus: string | null
  permissions: string[]
  login: (identifier: string, password: string) => Promise<void>
  register: (input: RegisterInput) => Promise<void>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  updateMe: (patch: UpdateMeInput) => Promise<Me>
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
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>')
  return ctx
}

async function fetchMe(): Promise<Me> {
  return apiGet<Me>('/auth/me')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<Me | null>(null)
  const mounted = useRef(true)

  const refreshUser = useCallback(async () => {
    const me = await fetchMe()
    if (mounted.current) setUser(me)
  }, [])

  useEffect(() => {
    mounted.current = true
    const unsubscribe = onSessionExpired(() => {
      setUser(null)
      setStatus('anonymous')
    })

    // Silent session restore: rotate the stored refresh token, then load /me.
    const restore = async () => {
      if (getStoredRefreshToken() === null) {
        setStatus('anonymous')
        return
      }
      const ok = await refreshSession()
      if (!ok) {
        setStatus('anonymous')
        return
      }
      try {
        const me = await fetchMe()
        if (mounted.current) {
          setUser(me)
          setStatus('authenticated')
        }
      } catch {
        setStatus('anonymous')
      }
    }
    void restore()

    return () => {
      mounted.current = false
      unsubscribe()
    }
  }, [])

  const login = useCallback(async (identifier: string, password: string) => {
    const result = await apiPost<AuthResponse>('/auth/login', { identifier, password }, { auth: false })
    storeTokens(result.tokens)
    const me = await fetchMe()
    setUser(me)
    setStatus('authenticated')
  }, [])

  const register = useCallback(async (input: RegisterInput) => {
    const result = await apiPost<AuthResponse>('/auth/register', {
      email: input.email,
      password: input.password,
      display_name: input.display_name,
      ...(input.phone ? { phone: input.phone } : {}),
      ...(input.locale ? { locale: input.locale } : {}),
    }, { auth: false })
    storeTokens(result.tokens)
    const me = await fetchMe()
    setUser(me)
    setStatus('authenticated')
  }, [])

  const logout = useCallback(async () => {
    const refreshToken = getStoredRefreshToken()
    try {
      // Best-effort revocation; the session is cleared locally regardless.
      await apiPost('/auth/logout', { refresh_token: refreshToken ?? '' }, { auth: false })
    } catch {
      /* network failure must not trap the user in a session */
    }
    clearTokens()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const updateMe = useCallback(async (patch: UpdateMeInput): Promise<Me> => {
    const me = await apiPatch<Me>('/users/me', patch)
    setUser(me)
    return me
  }, [])

  const endSession = useCallback(async (path: '/users/me/deactivate' | '/users/me/delete-request') => {
    await apiPost(path, {})
    clearTokens()
    setUser(null)
    setStatus('anonymous')
  }, [])

  const value = useMemo<AuthContextValue>(() => ({
    status,
    user,
    isVendor: user?.is_vendor === true && user.vendor_status === 'active',
    vendorStatus: user?.vendor_status ?? null,
    permissions: user?.permissions ?? [],
    login,
    register,
    logout,
    refreshUser,
    updateMe,
    deactivate: () => endSession('/users/me/deactivate'),
    deleteAccount: () => endSession('/users/me/delete-request'),
  }), [status, user, login, register, logout, refreshUser, updateMe, endSession])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

/* ---------- Route guards ---------- */

const AUTH_COPY = {
  loading: 'Checking your session…',
} as const

/** Redirects anonymous users to sign-in, preserving the attempted location. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <LoadingBlock label={AUTH_COPY.loading} />
  if (status === 'anonymous') {
    return <Navigate to="/auth/sign-in" state={{ from: `${location.pathname}${location.search}` }} replace />
  }
  return <>{children}</>
}

/** Vendor-area guard: requires an active vendor account (T12 fills the area). */
export function RequireVendor({ children }: { children: ReactNode }) {
  const { status, isVendor } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <LoadingBlock label={AUTH_COPY.loading} />
  if (status === 'anonymous') {
    return <Navigate to="/auth/sign-in" state={{ from: `${location.pathname}${location.search}` }} replace />
  }
  if (!isVendor) {
    return <Navigate to="/vendor/onboarding" state={{ from: `${location.pathname}${location.search}` }} replace />
  }
  return <>{children}</>
}
