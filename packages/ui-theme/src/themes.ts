/**
 * Theme registry shared by the SiMBBiZ web app and the admin portal.
 *
 * The CSS tokens for every theme live in `../themes.css`; this file lists the
 * themes for pickers and the browser `theme-color` per theme. Keep the ids in
 * step with the `[data-theme]` blocks and with each app's early boot script.
 */

export type Theme = 'midnight' | 'light' | 'fox' | 'graphite' | 'ocean' | 'rose' | 'clarity-light' | 'clarity-dark'

export interface ThemeOption {
  id: Theme
  label: string
  description: string
  /** Background, surface and accent colours for the picker preview. */
  swatch: [string, string, string]
  /** Light themes draw charts and glass with light-mode steps. */
  tone: 'light' | 'dark'
}

export const THEMES: ThemeOption[] = [
  { id: 'midnight', label: 'Midnight', description: 'Deep black with violet accents (default)', swatch: ['#07070a', '#18181f', '#7a1cff'], tone: 'dark' },
  { id: 'light', label: 'Light', description: 'Bright surfaces for daytime', swatch: ['#f6f6f8', '#ffffff', '#6b0fe8'], tone: 'light' },
  { id: 'fox', label: 'Fox Bright', description: 'Warm cream with signal-orange accents', swatch: ['#f2f0e4', '#faf9f2', '#f24403'], tone: 'light' },
  { id: 'graphite', label: 'Graphite', description: 'Neutral greys, no colour accent', swatch: ['#111113', '#202025', '#ededf0'], tone: 'dark' },
  { id: 'ocean', label: 'Ocean', description: 'Night blue with azure accents', swatch: ['#060b14', '#131d2e', '#2f7cff'], tone: 'dark' },
  { id: 'rose', label: 'Rose', description: 'Warm dark with rose accents', swatch: ['#0d080a', '#20151a', '#e3266f'], tone: 'dark' },
  { id: 'clarity-light', label: 'Clarity Light', description: 'Clean white with blue accents, Material style', swatch: ['#ffffff', '#f0f4f9', '#0b57d0'], tone: 'light' },
  { id: 'clarity-dark', label: 'Clarity Dark', description: 'Soft charcoal with pale-blue accents, Material style', swatch: ['#131314', '#1e1f20', '#a8c7fa'], tone: 'dark' },
]

export const THEME_COLOR: Record<Theme, string> = {
  midnight: '#07070a',
  light: '#f6f6f8',
  fox: '#f2f0e4',
  graphite: '#111113',
  ocean: '#060b14',
  rose: '#0d080a',
  'clarity-light': '#ffffff',
  'clarity-dark': '#131314',
}

export function isTheme(value: unknown): value is Theme {
  return THEMES.some((theme) => theme.id === value)
}

export function themeTone(theme: Theme): 'light' | 'dark' {
  return THEMES.find((option) => option.id === theme)?.tone ?? 'dark'
}
