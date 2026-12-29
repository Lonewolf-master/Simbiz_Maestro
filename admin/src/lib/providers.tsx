import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  endSession,
  logout,
  onSessionEnded,
  onSessionRefreshed,
  refreshSession,
  setAccessToken,
  type SessionEndReason,
  type SessionGrant,
} from './api.ts'
import { fetchMe } from './endpoints.ts'
import { applyPreferences, DEVICE_DARK_QUERY, PreferencesContext, readPreferences, savePreferences, type Preferences } from './prefs.ts'
import { SessionContext, type SessionState } from './session.ts'

/* ---------- Preferences ---------- */

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(readPreferences)

  useEffect(() => {
    applyPreferences(prefs)
    savePreferences(prefs)
  }, [prefs])

  // "Match device": switch mode when the device switches between light and dark.
  useEffect(() => {
    if (!prefs.followDevice) return
    const query = window.matchMedia(DEVICE_DARK_QUERY)
    const onChange = () => applyPreferences(prefs)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [prefs])

  // Another tab changed the appearance: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === 'simbiz-admin-prefs') setPrefs(readPreferences())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const update = useCallback((patch: Partial<Preferences>) => setPrefs((current) => ({ ...current, ...patch })), [])
  const value = useMemo(() => ({ prefs, update }), [prefs, update])
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

/* ---------- Session ---------- */

const CHANNEL = 'simbiz-admin-session'
/** Activity refreshes the server session at most this often (server idle limit is longer). */
const TOUCH_INTERVAL_MS = 5 * 60_000
const WARNING_SECONDS = 60

type ChannelMessage = { type: 'signed_out' } | { type: 'signed_in' } | { type: 'activity'; at: number }

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' })
  const [idleWarning, setIdleWarning] = useState<number | null>(null)
  // Set when a session starts (sign-in or restore), never during render.
  const lastActivity = useRef(0)
  const lastTouch = useRef(0)
  const channel = useRef<BroadcastChannel | null>(null)
  const signedIn = state.status === 'signed_in'
  const idleSeconds = state.status === 'signed_in' ? state.idleTimeoutSeconds : 1800
  const expiresAt = state.status === 'signed_in' ? state.sessionExpiresAt : null

  const applyGrant = useCallback((grant: SessionGrant) => {
    setAccessToken(grant.access_token)
    const now = Date.now()
    lastTouch.current = now
    // A restored or refreshed session counts as activity.
    lastActivity.current = Math.max(lastActivity.current, now - 1000)
    setState({
      status: 'signed_in',
      user: grant.user,
      sessionExpiresAt: grant.session_expires_at,
      idleTimeoutSeconds: grant.idle_timeout_seconds,
    })
  }, [])

  // Restore the session from the refresh cookie on load.
  useEffect(() => {
    let active = true
    onSessionRefreshed((grant) => {
      if (active) applyGrant(grant)
    })
    void refreshSession().then((grant) => {
      if (!active) return
      if (grant === null) setState({ status: 'signed_out', reason: null })
    })
    const unsubscribe = onSessionEnded((reason) => {
      if (!active) return
      setIdleWarning(null)
      setState({ status: 'signed_out', reason })
    })
    return () => {
      active = false
      onSessionRefreshed(null)
      unsubscribe()
    }
  }, [applyGrant])

  // Tabs share sign-out, sign-in and activity.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const bc = new BroadcastChannel(CHANNEL)
    channel.current = bc
    bc.onmessage = (event: MessageEvent<ChannelMessage>) => {
      const message = event.data
      if (message.type === 'signed_out') endSession('signed_out')
      else if (message.type === 'signed_in') void refreshSession()
      else if (message.type === 'activity') lastActivity.current = Math.max(lastActivity.current, message.at)
    }
    return () => {
      bc.close()
      channel.current = null
    }
  }, [])

  const signOut = useCallback(async (reason: SessionEndReason = 'signed_out') => {
    await logout().catch(() => undefined)
    channel.current?.postMessage({ type: 'signed_out' } satisfies ChannelMessage)
    endSession(reason)
  }, [])

  const completeSignIn = useCallback((grant: SessionGrant) => {
    applyGrant(grant)
    lastActivity.current = Date.now()
    channel.current?.postMessage({ type: 'signed_in' } satisfies ChannelMessage)
  }, [applyGrant])

  const reloadUser = useCallback(async () => {
    const user = await fetchMe()
    setState((current) => (current.status === 'signed_in' ? { ...current, user } : current))
  }, [])

  const stayActive = useCallback(() => {
    lastActivity.current = Date.now()
    setIdleWarning(null)
    lastTouch.current = Date.now()
    void refreshSession()
  }, [])

  // Activity tracking: user input keeps the session; nothing else does.
  useEffect(() => {
    if (!signedIn) return
    let lastBroadcast = 0
    const onActivity = () => {
      const now = Date.now()
      lastActivity.current = now
      if (now - lastBroadcast > 30_000) {
        lastBroadcast = now
        channel.current?.postMessage({ type: 'activity', at: now } satisfies ChannelMessage)
      }
      // Keep the server's idle clock in step while someone is reading.
      if (now - lastTouch.current > TOUCH_INTERVAL_MS) {
        lastTouch.current = now
        void refreshSession()
      }
    }
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
    for (const name of events) window.addEventListener(name, onActivity, { passive: true, capture: true })
    return () => {
      for (const name of events) window.removeEventListener(name, onActivity, { capture: true })
    }
  }, [signedIn])

  // Idle and absolute expiry checks.
  useEffect(() => {
    if (!signedIn) return
    const timer = window.setInterval(() => {
      const idleFor = (Date.now() - lastActivity.current) / 1000
      const left = Math.ceil(idleSeconds - idleFor)
      if (left <= 0) {
        void signOut('idle')
        return
      }
      setIdleWarning(left <= WARNING_SECONDS ? left : null)
      if (expiresAt !== null && Date.parse(expiresAt) <= Date.now()) endSession('expired')
    }, 1000)
    return () => window.clearInterval(timer)
  }, [signedIn, idleSeconds, expiresAt, signOut])

  const value = useMemo(
    () => ({ state, completeSignIn, signOut, reloadUser, idleWarning, stayActive }),
    [state, completeSignIn, signOut, reloadUser, idleWarning, stayActive],
  )
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
