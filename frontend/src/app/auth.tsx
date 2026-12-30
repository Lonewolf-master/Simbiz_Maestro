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

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { apiGet, apiPatch, apiPost, clearTokens, getStoredRefreshToken, onSessionExpired, refreshSession, storeTokens } from './api.ts'
import type { TokenPair } from './api.ts'
import { isVerificationRequired, type VerificationRequired } from './email-verification.ts'
import { LoadingBlock } from '../components/Feedback.tsx'
import {
  AuthContext,
  canOpenStore,
  useAuth,
  type AuthContextValue,
  type AuthStatus,
  type Me,
  type RegisterInput,
  type UpdateMeInput,
  type UserView,
} from './auth-context.ts'

/* ---------- API view types live in auth-context.ts ---------- */

interface AuthResponse {
  user: UserView
  tokens: TokenPair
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
    const result = await apiPost<AuthResponse | VerificationRequired>('/auth/login', { identifier, password }, { auth: false })
    // Email not confirmed yet (DEC-0057): the screen shows the number.
    if (isVerificationRequired(result)) return result.verification
    storeTokens(result.tokens)
    const me = await fetchMe()
    setUser(me)
    setStatus('authenticated')
    return null
  }, [])

  const register = useCallback(async (input: RegisterInput) => {
    const result = await apiPost<AuthResponse | VerificationRequired>('/auth/register', {
      email: input.email,
      password: input.password,
      display_name: input.display_name,
      ...(input.phone ? { phone: input.phone } : {}),
      ...(input.locale ? { locale: input.locale } : {}),
    }, { auth: false })
    if (isVerificationRequired(result)) return result.verification
    storeTokens(result.tokens)
    const me = await fetchMe()
    setUser(me)
    setStatus('authenticated')
    return null
  }, [])

  const queryClient = useQueryClient()

  const logout = useCallback(async () => {
    const refreshToken = getStoredRefreshToken()
    try {
      // Best-effort revocation; the session is cleared locally regardless.
      await apiPost('/auth/logout', { refresh_token: refreshToken ?? '' }, { auth: false })
    } catch {
      /* network failure must not trap the user in a session */
    }
    clearTokens()
    queryClient.clear()
    setUser(null)
    setStatus('anonymous')
  }, [queryClient])

  const updateMe = useCallback(async (patch: UpdateMeInput): Promise<Me> => {
    const me = await apiPatch<Me>('/users/me', patch)
    setUser(me)
    return me
  }, [])

  const adoptTokens = useCallback(async (tokens: TokenPair) => {
    storeTokens(tokens)
    const me = await fetchMe()
    setUser(me)
    setStatus('authenticated')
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
    adoptTokens,
    deactivate: () => endSession('/users/me/deactivate'),
    deleteAccount: () => endSession('/users/me/delete-request'),
  }), [status, user, login, register, logout, refreshUser, updateMe, adoptTokens, endSession])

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
  const { status, isVendor, permissions } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <LoadingBlock label={AUTH_COPY.loading} />
  if (status === 'anonymous') {
    return <Navigate to="/auth/sign-in" state={{ from: `${location.pathname}${location.search}` }} replace />
  }
  if (!isVendor) {
    if (!canOpenStore({ status, isVendor, permissions })) return <Navigate to="/" replace />
    return <Navigate to="/vendor/onboarding" state={{ from: `${location.pathname}${location.search}` }} replace />
  }
  return <>{children}</>
}
