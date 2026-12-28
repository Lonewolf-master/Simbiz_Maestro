/**
 * Display preferences: theme, text size and reduced motion.
 *
 * Persisted per device in localStorage (`simbiz-prefs`) and applied to
 * <html> data attributes; `index.html` applies the same keys before first
 * paint so there is no flash of the wrong theme. Account-level storage is not
 * used on purpose: appearance is a device choice.
 */

import { createContext, useContext } from 'react'

export type Theme = 'midnight' | 'light' | 'fox' | 'graphite' | 'ocean' | 'rose'
export type TextScale = 'default' | 'large' | 'larger'

export interface Preferences {
  theme: Theme
  textScale: TextScale
  reduceMotion: boolean
  autoplayVideo: boolean
}

export const THEMES: { id: Theme; label: string; description: string; swatch: [string, string, string] }[] = [
  { id: 'midnight', label: 'Midnight', description: 'Deep black with violet accents (default)', swatch: ['#07070a', '#18181f', '#7a1cff'] },
  { id: 'light', label: 'Light', description: 'Bright surfaces for daytime', swatch: ['#f6f6f8', '#ffffff', '#6b0fe8'] },
  { id: 'fox', label: 'Fox Bright', description: 'Warm cream with signal-orange accents', swatch: ['#f2f0e4', '#faf9f2', '#f24403'] },
  { id: 'graphite', label: 'Graphite', description: 'Neutral greys, no colour accent', swatch: ['#111113', '#202025', '#ededf0'] },
  { id: 'ocean', label: 'Ocean', description: 'Night blue with azure accents', swatch: ['#060b14', '#131d2e', '#2f7cff'] },
  { id: 'rose', label: 'Rose', description: 'Warm dark with rose accents', swatch: ['#0d080a', '#20151a', '#e3266f'] },
]

export const THEME_COLOR: Record<Theme, string> = {
  midnight: '#07070a',
  light: '#f6f6f8',
  fox: '#f2f0e4',
  graphite: '#111113',
  ocean: '#060b14',
  rose: '#0d080a',
}

export const STORAGE_KEY = 'simbiz-prefs'

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'midnight',
  textScale: 'default',
  reduceMotion: false,
  autoplayVideo: true,
}

function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme.id === value)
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
    }
  } catch {
    return DEFAULT_PREFERENCES
  }
}

export function applyPreferences(prefs: Preferences): void {
  const root = document.documentElement
  root.dataset.theme = prefs.theme
  root.dataset.textScale = prefs.textScale
  root.dataset.reduceMotion = String(prefs.reduceMotion)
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
