/**
 * Validated categorical palette (dataviz reference instance): light steps on
 * light themes, dark steps on dark themes. Checked with the dataviz validator
 * against every theme surface; light slots 2–5 sit below 3:1, so charts using
 * them always carry a legend, tooltip and table view.
 */

import { themeTone } from '@simbiz/ui-theme/themes'
import { usePreferences } from '../lib/prefs.ts'

const PALETTE = {
  light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'],
  dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'],
} as const

/** Status colours (fixed); always shown with a label. */
export const STATUS_COLORS = { good: '#0aac23', warning: '#fbb315', serious: '#f18a59', critical: '#dc3c3d' } as const

export function useSeriesColors(): readonly string[] {
  const { prefs } = usePreferences()
  return PALETTE[themeTone(prefs.theme)]
}
