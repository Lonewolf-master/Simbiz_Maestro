/**
 * Display preferences for the admin portal: theme, text size, reduced motion
 * and the collapsed sidebar. Stored per device (`simbiz-admin-prefs`), apart
 * from the web app's own preferences; index.html applies them before first
 * paint. The themes themselves come from @simbiz/ui-theme, shared with the
 * web app.
 */

import { createContext, useContext } from 'react'
import { isTheme, THEME_COLOR, themeTone, type Theme } from '@simbiz/ui-theme/themes'

export type TextScale = 'default' | 'large' | 'larger'

export interface Preferences {
  theme: Theme
  /** Follow the device: the bright mode by day settings, the dark mode at night settings (DEC-0049). */
  followDevice: boolean
  textScale: TextScale
  reduceMotion: boolean
  sidebarCollapsed: boolean
}

const STORAGE_KEY = 'simbiz-admin-prefs'

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'midnight',
  followDevice: false,
  textScale: 'default',
  reduceMotion: false,
  sidebarCollapsed: false,
}

export function readPreferences(): Preferences {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Preferences> | null
    return {
      theme: isTheme(parsed?.theme) ? parsed.theme : DEFAULT_PREFERENCES.theme,
      followDevice: parsed?.followDevice === true,
      textScale: parsed?.textScale === 'large' || parsed?.textScale === 'larger' ? parsed.textScale : 'default',
      reduceMotion: parsed?.reduceMotion === true,
      sidebarCollapsed: parsed?.sidebarCollapsed === true,
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

export function savePreferences(prefs: Preferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
  } catch {
    // Private mode or full storage: the choice still applies to this visit.
  }
}

/** The bright and dark modes: Material colours, as in Google's own apps. */
export const BRIGHT_MODE: Theme = 'clarity-light'
export const DARK_MODE: Theme = 'clarity-dark'
export const DEVICE_DARK_QUERY = '(prefers-color-scheme: dark)'

/** The theme on screen: the saved one, or the mode that matches the device. */
export function effectiveTheme(prefs: Preferences): Theme {
  if (!prefs.followDevice) return prefs.theme
  return window.matchMedia(DEVICE_DARK_QUERY).matches ? DARK_MODE : BRIGHT_MODE
}

export function applyPreferences(prefs: Preferences): void {
  const root = document.documentElement
  const theme = effectiveTheme(prefs)
  root.dataset.theme = theme
  root.dataset.tone = themeTone(theme)
  root.dataset.textScale = prefs.textScale
  root.dataset.reduceMotion = String(prefs.reduceMotion)
  root.dataset.sidebar = prefs.sidebarCollapsed ? 'collapsed' : 'expanded'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

export interface PreferencesContextValue {
  prefs: Preferences
  update: (patch: Partial<Preferences>) => void
}

export const PreferencesContext = createContext<PreferencesContextValue | null>(null)

export function usePreferences(): PreferencesContextValue {
  const context = useContext(PreferencesContext)
  if (context === null) throw new Error('usePreferences must be used inside <PreferencesProvider>.')
  return context
}
