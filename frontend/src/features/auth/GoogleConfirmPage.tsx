/** The page a second device opens to confirm a first Google sign-up (DEC-0043). */

import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  GOOGLE_SIGN_IN_AVAILABLE,
  GoogleSignInCancelled,
  confirmGoogleChallenge,
  getGoogleIdToken,
  googleChallengeChoices,
} from '../../app/google.ts'
import { AuthScreen } from './AuthScreen.tsx'
import { GoogleButton } from './GoogleAuth.tsx'
import { MatchResult, NumberChoices } from './NumberMatch.tsx'
import { errorText } from './number-match.ts'
import { useGoogleSignInReady } from './useGoogleSignInReady.ts'

/** The page the other device opens: Google sign-in, then pick the number. */
export function GoogleConfirmPage() {
  const [params] = useSearchParams()
  const id = params.get('c') ?? ''
  const [idToken, setIdToken] = useState<string | null>(null)
  const [choices, setChoices] = useState<number[] | null>(null)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ status: 'approved' | 'denied'; message: string } | null>(null)
  const authPreparation = useGoogleSignInReady()

  const start = async () => {
    setBusy(true)
    setError(null)
    try {
      const token = await getGoogleIdToken()
      const answer = await googleChallengeChoices(id, token)
      setIdToken(token)
      setChoices(answer.choices)
      setEmail(answer.email)
    } catch (caught) {
      if (!(caught instanceof GoogleSignInCancelled)) setError(errorText(caught))
    } finally {
      setBusy(false)
    }
  }

  const pick = async (number: number) => {
    if (idToken === null) return
    setBusy(true)
    setError(null)
    try {
      setResult(await confirmGoogleChallenge(id, idToken, number))
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setBusy(false)
    }
  }

  if (!GOOGLE_SIGN_IN_AVAILABLE || id === '') {
    return (
      <AuthScreen title="Nothing to confirm" subtitle="This link is incomplete or Google sign-in is not available here.">
        <Link to="/" className="btn btn--primary btn--lg btn--block">Go to SiMBBiZ</Link>
      </AuthScreen>
    )
  }

  if (result !== null) {
    return (
      <MatchResult title={result.status === 'approved' ? 'Confirmed' : 'Sign-up stopped'} subtitle={result.message}>
        <Link to="/" className="btn btn--secondary btn--lg btn--block">Go to SiMBBiZ</Link>
      </MatchResult>
    )
  }

  if (choices !== null) {
    return (
      <NumberChoices
        title="Which number do you see?"
        subtitle={`Someone is signing up to SiMBBiZ as ${email}. Pick the number shown on that device. If it isn’t you, close this page.`}
        choices={choices}
        busy={busy}
        error={error}
        onPick={(value) => void pick(value)}
        note="You get one try. A wrong number stops the sign-up."
      />
    )
  }

  return (
    <AuthScreen title="Confirm a new sign-up" subtitle="Sign in with the same Google account you used on your other device. You will then pick the number it shows.">
      <div className="google-auth">
        <GoogleButton label="Continue with Google" busy={busy} disabled={!authPreparation.ready} onClick={() => void start()} />
        {authPreparation.error ? <p className="field__error" role="alert">{authPreparation.error}</p> : null}
        {error ? <p className="field__error" role="alert">{error}</p> : null}
      </div>
    </AuthScreen>
  )
}
