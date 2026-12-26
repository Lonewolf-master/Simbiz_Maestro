/**
 * Remembers a Studio list layout (grid or table) per screen on this device.
 * Stored in localStorage under `simbiz-view:<screen>`; unreadable storage
 * (private mode, blocked) falls back to the default without failing.
 */

import { useCallback, useState } from 'react'

export type ListView = 'grid' | 'table'

const PREFIX = 'simbiz-view:'

function readView(screen: string, fallback: ListView): ListView {
  try {
    const stored = window.localStorage.getItem(PREFIX + screen)
    return stored === 'grid' || stored === 'table' ? stored : fallback
  } catch {
    return fallback
  }
}

export function useViewPreference(screen: string, fallback: ListView = 'table'): [ListView, (view: ListView) => void] {
  const [view, setView] = useState<ListView>(() => readView(screen, fallback))
  const choose = useCallback((next: ListView) => {
    setView(next)
    try {
      window.localStorage.setItem(PREFIX + screen, next)
    } catch {
      // Not persisted; the choice still applies for this visit.
    }
  }, [screen])
  return [view, choose]
}
