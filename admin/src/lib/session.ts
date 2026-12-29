import { createContext, useContext } from 'react'
import type { SessionEndReason, SessionGrant, StaffUser } from './api.ts'

export type SessionState =
  | { status: 'loading' }
  | { status: 'signed_out'; reason: SessionEndReason | null }
  | { status: 'signed_in'; user: StaffUser; sessionExpiresAt: string; idleTimeoutSeconds: number }

export interface SessionContextValue {
  state: SessionState
  /** Called by the sign-in flow once the authenticator step succeeds. */
  completeSignIn: (grant: SessionGrant) => void
  signOut: (reason?: SessionEndReason) => Promise<void>
  /** Reloads the signed-in user's profile (after an MFA or role change). */
  reloadUser: () => Promise<void>
  /** Seconds left before the idle sign-out, when the warning is showing. */
  idleWarning: number | null
  stayActive: () => void
}

export const SessionContext = createContext<SessionContextValue | null>(null)

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (context === null) throw new Error('useSession must be used inside <SessionProvider>.')
  return context
}

/** The signed-in staff member; only for use inside the signed-in shell. */
export function useStaff(): StaffUser {
  const { state } = useSession()
  if (state.status !== 'signed_in') throw new Error('useStaff needs a signed-in session.')
  return state.user
}

export function useCan(): (permission: string) => boolean {
  const { state } = useSession()
  const permissions = state.status === 'signed_in' ? state.user.permissions : []
  return (permission: string) => permissions.includes(permission)
}

export const PERMISSIONS = {
  analytics: 'admin.analytics_view',
  usersView: 'users.view',
  usersManage: 'users.manage',
  security: 'security.monitor',
  audit: 'audit.view',
  moderation: 'moderation.review',
  stores: 'admin.stores_manage',
  media: 'media.moderate',
  catalogue: 'admin.catalogue_manage',
  config: 'config.manage',
  staff: 'staff.manage',
} as const
