const number = new Intl.NumberFormat('en')
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })
const dateTime = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
const dateOnly = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' })
const bucketDay = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const bucketMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' })
const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

export const formatNumber = (value: number) => number.format(value)
export const formatCompact = (value: number) => (Math.abs(value) < 10_000 ? number.format(value) : compact.format(value))

export function formatDateTime(value: string | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateTime.format(date)
}

export function formatDate(value: string | null | undefined): string {
  if (value === null || value === undefined) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '—' : dateOnly.format(date)
}

export function formatRelative(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'never'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  const seconds = Math.round((date.getTime() - Date.now()) / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return relative.format(seconds, 'second')
  if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute')
  if (abs < 86_400) return relative.format(Math.round(seconds / 3600), 'hour')
  if (abs < 30 * 86_400) return relative.format(Math.round(seconds / 86_400), 'day')
  return dateOnly.format(date)
}

/** Bucket label for a UTC bucket start (YYYY-MM-DD). */
export function formatBucket(bucket: string, granularity: 'day' | 'week' | 'month'): string {
  const date = new Date(`${bucket}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return bucket
  if (granularity === 'month') return bucketMonth.format(date)
  if (granularity === 'week') return `Week of ${bucketDay.format(date)}`
  return bucketDay.format(date)
}

export function formatAxisBucket(bucket: string, granularity: 'day' | 'week' | 'month'): string {
  const date = new Date(`${bucket}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return bucket
  return granularity === 'month' ? bucketMonth.format(date) : bucketDay.format(date)
}

/** Percentage change, or null when there is no base to compare with. */
export function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / previous) * 100
}

/** Short, readable label for a user agent string. */
export function describeAgent(agent: string | null | undefined): string {
  if (agent === null || agent === undefined || agent === '') return 'Unknown device'
  const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : /node|curl|undici/i.test(agent) ? 'Script' : 'Browser'
  const os = /Windows/.test(agent) ? 'Windows' : /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Mac OS X/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : ''
  return os === '' ? browser : `${browser} on ${os}`
}

/** snake_case or dotted keys as a readable label. */
export function humanize(value: string): string {
  const text = value.replace(/[._]/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
