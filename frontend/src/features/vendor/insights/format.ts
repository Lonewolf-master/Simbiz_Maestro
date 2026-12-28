/** Number and date formatting for Studio insights. */

const numberFormat = new Intl.NumberFormat('en')

export function formatValue(value: number): string {
  if (Math.abs(value) < 10_000) return numberFormat.format(value)
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value)
}

export function formatPercent(value: number, digits = 0): string {
  return `${(value * 100).toFixed(digits)}%`
}

/** "Dec 4" for a UTC day key (YYYY-MM-DD). */
export function formatDay(day: string, withWeekday = false): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    ...(withWeekday ? { weekday: 'short' } : {}),
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

