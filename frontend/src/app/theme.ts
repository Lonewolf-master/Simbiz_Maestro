/**
 * Display preferences: theme, text size, reduced motion and the desktop sidebar state.
 *
 * Persisted per device in localStorage (`simbiz-prefs`) and applied to
 * <html> data attributes; `index.html` applies the same keys before first
 * paint so there is no flash of the wrong theme. Account-level storage is not
 * used on purpose: appearance is a device choice.
 */

import { createContext, useContext } from 'react'

import { isTheme, THEME_COLOR, themeTone, type Theme } from '@simbiz/ui-theme/themes'

export { THEMES, THEME_COLOR, type Theme } from '@simbiz/ui-theme/themes'
export type TextScale = 'default' | 'large' | 'larger'

export interface Preferences {
  theme: Theme
  textScale: TextScale
  reduceMotion: boolean
  autoplayVideo: boolean
  /** Desktop only: the sidebar is collapsed to the icon rail. */
  sidebarCollapsed: boolean
}

export const STORAGE_KEY = 'simbiz-prefs'

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'midnight',
  textScale: 'default',
  reduceMotion: false,
  autoplayVideo: true,
  sidebarCollapsed: false,
}

export function readPreferences(): Preferences {
  if (typeof window === 'undefined') return DEFAULT_PREFERENCES
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === null) {
      // Migrate the legacy light/dark key.
      const legacy = window.localStorage.getItem('lgp-theme')
      return { ...DEFAULT_PREFERENCES, theme: legacy === 'light' ? 'light' : 'midnight' }
    }
    const parsed = JSON.parse(raw) as Partial<Preferences>
    return {
      theme: isTheme(parsed.theme) ? parsed.theme : DEFAULT_PREFERENCES.theme,
      textScale: parsed.textScale === 'large' || parsed.textScale === 'larger' ? parsed.textScale : 'default',
      reduceMotion: parsed.reduceMotion === true,
      autoplayVideo: parsed.autoplayVideo !== false,
      sidebarCollapsed: parsed.sidebarCollapsed === true,
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

export function applyPreferences(prefs: Preferences): void {
  const root = document.documentElement
  root.dataset.theme = prefs.theme
  root.dataset.tone = themeTone(prefs.theme)
  root.dataset.textScale = prefs.textScale
  root.dataset.reduceMotion = String(prefs.reduceMotion)
  root.dataset.sidebar = prefs.sidebarCollapsed ? 'collapsed' : 'expanded'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[prefs.theme])
}

export interface PreferencesContextValue {
  prefs: Preferences
  update: (patch: Partial<Preferences>) => void
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(null)

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext)
  if (!ctx) throw new Error('usePreferences must be used within <PreferencesProvider>')
  return ctx
}
