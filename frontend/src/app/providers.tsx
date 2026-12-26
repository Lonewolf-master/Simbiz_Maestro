/**
 * App-wide providers that are not auth: display preferences and the
 * TanStack Query client (server-state cache shared by every screen).
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './query.ts'
import {
  applyPreferences,
  PreferencesContext,
  readPreferences,
  STORAGE_KEY,
  type Preferences,
} from './theme.ts'

export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Preferences>(readPreferences)

  useEffect(() => {
    applyPreferences(prefs)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      /* storage may be unavailable (private mode) — preferences stay in memory */
    }
  }, [prefs])

  const update = useCallback((patch: Partial<Preferences>) => setPrefs((current) => ({ ...current, ...patch })), [])
  const value = useMemo(() => ({ prefs, update }), [prefs, update])
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function QueryProvider({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}
