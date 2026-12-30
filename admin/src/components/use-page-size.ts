import { useSyncExternalStore } from 'react'

/**
 * Rows per page for every portal list (DEC-0055): short pages by default, so
 * nobody scrolls far; the choice is remembered on this device.
 */
export const PAGE_SIZES = [10, 25, 50] as const
export const DEFAULT_PAGE_SIZE = 10
const KEY = 'simbiz-admin-page-size'
const listeners = new Set<() => void>()

function read(): number {
  try {
    const stored = Number(localStorage.getItem(KEY))
    return (PAGE_SIZES as readonly number[]).includes(stored) ? stored : DEFAULT_PAGE_SIZE
  } catch {
    return DEFAULT_PAGE_SIZE
  }
}

function write(size: number) {
  try {
    localStorage.setItem(KEY, String(size))
  } catch {
    /* private mode: keep it for this page only */
  }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function usePageSize(): [number, (size: number) => void] {
  const size = useSyncExternalStore(subscribe, read, () => DEFAULT_PAGE_SIZE)
  return [size, write]
}
