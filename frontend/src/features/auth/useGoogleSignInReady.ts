import { useEffect, useState } from 'react'
import { GOOGLE_SIGN_IN_AVAILABLE, prepareGoogleSignIn } from '../../app/google.ts'
import { errorText } from './number-match.ts'

export function useGoogleSignInReady() {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!GOOGLE_SIGN_IN_AVAILABLE) return
    let active = true
    void prepareGoogleSignIn()
      .then(() => { if (active) setReady(true) })
      .catch((caught: unknown) => { if (active) setError(errorText(caught)) })
    return () => { active = false }
  }, [])

  return { ready, error }
}
