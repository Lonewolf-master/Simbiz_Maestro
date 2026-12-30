/** Helpers for the number-match screens (NumberMatch.tsx): DEC-0043, DEC-0057. */

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../app/api.ts'

const POLL_MS = 2000

export function errorText(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function clock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`
}

export type WatchState = 'pending' | 'finishing' | 'denied' | 'expired' | 'error'

interface WatchResult {
  status: string
  expires_in_seconds: number
}

/**
 * Checks every two seconds (and when the tab comes back into view). An
 * approved check runs `finish` once; denied, expired or replaced checks stop.
 */
export function useMatchWatch({ poll, finish, initialSeconds }: {
  poll: (signal: AbortSignal) => Promise<WatchResult>
  finish: () => Promise<void>
  initialSeconds: number
}) {
  const [state, setState] = useState<WatchState>('pending')
  const [error, setError] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds)
  const busy = useRef(false)
  const pollRef = useRef(poll)
  const finishRef = useRef(finish)
  useEffect(() => {
    pollRef.current = poll
    finishRef.current = finish
  }, [poll, finish])

  /** Runs a finishing step (the session, or "I only have this device") once. */
  const run = useCallback(async (job: () => Promise<void>) => {
    if (busy.current) return
    busy.current = true
    setState('finishing')
    try {
      await job()
    } catch (caught) {
      busy.current = false
      setError(errorText(caught))
      setState('error')
    }
  }, [])

  useEffect(() => {
    if (state !== 'pending') return
    const controller = new AbortController()
    const check = () => {
      pollRef.current(controller.signal)
        .then((result) => {
          setSecondsLeft(result.expires_in_seconds)
          if (result.status === 'approved') void run(() => finishRef.current())
          else if (result.status === 'denied') setState('denied')
          else if (result.status !== 'pending') setState('expired')
        })
        .catch((caught: unknown) => {
          // A check another screen took over is gone; brief network trouble is not.
          if (caught instanceof ApiError && (caught.status === 404 || caught.status === 410)) setState('expired')
        })
    }
    const timer = window.setInterval(check, POLL_MS)
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      controller.abort()
    }
  }, [state, run])

  return { state, error, secondsLeft, run }
}
