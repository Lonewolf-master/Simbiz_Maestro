/**
 * Google sign-in UI (DEC-0043): the Google-branded button, the "confirm on
 * your other device" screen shown after a first Google sign-up, and the page
 * the other device opens to pick the matching number.
 */

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../app/api.ts'
import {
  GOOGLE_SIGN_IN_AVAILABLE,
  GoogleSignInCancelled,
  completeGoogleChallenge,
  getGoogleIdToken,
  googleAuthenticate,
  googleChallengeStatus,
  type GoogleChallenge,
  type GoogleSignedIn,
} from '../../app/google.ts'
import { Button } from '../../components/Button.tsx'
import { AuthScreen } from './AuthScreen.tsx'

const POLL_MS = 2000

function errorText(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

/** Google's standard multi-colour "G". */
function GoogleMark() {
  return (
    <svg className="google-btn__mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

/** Button styled to Google's sign-in branding (light and dark variants follow the theme). */
export function GoogleButton({ label, busy = false, disabled = false, onClick }: { label: string; busy?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="google-btn" onClick={onClick} disabled={disabled || busy} aria-busy={busy || undefined}>
      {busy ? <span className="google-btn__spinner" aria-hidden="true" /> : <GoogleMark />}
      <span>{busy ? 'Waiting for Google…' : label}</span>
    </button>
  )
}

/**
 * The Google button plus its API call. Calls onSignedIn with tokens, or
 * onChallenge when a first sign-up needs the second-device check.
 */
export function GoogleAuthButton({ intent, locale = 'en', onSignedIn, onChallenge }: {
  intent: 'sign_in' | 'sign_up'
  locale?: 'en' | 'fr'
  onSignedIn: (result: GoogleSignedIn) => Promise<void> | void
  onChallenge?: (challenge: GoogleChallenge) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; notFound: boolean } | null>(null)

  if (!GOOGLE_SIGN_IN_AVAILABLE) return null

  const start = async () => {
    setError(null)
    setBusy(true)
    try {
      const idToken = await getGoogleIdToken()
      const result = await googleAuthenticate(idToken, intent, locale)
      if (result.status === 'confirmation_required') {
        onChallenge?.(result.challenge)
      } else {
        await onSignedIn(result)
      }
    } catch (caught) {
      if (!(caught instanceof GoogleSignInCancelled)) {
        setError({ message: errorText(caught), notFound: caught instanceof ApiError && caught.code === 'ACCOUNT_NOT_FOUND' })
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="google-auth">
      <GoogleButton label={intent === 'sign_up' ? 'Sign up with Google' : 'Sign in with Google'} busy={busy} onClick={() => void start()} />
      {error ? (
        <p className="field__error" role="alert">
          {error.message}{' '}
          {error.notFound ? <Link to="/auth/sign-up">Create an account</Link> : null}
        </p>
      ) : null}
    </div>
  )
}

/** Shown on the new device after a first Google sign-up. */
export function GoogleSignUpWaiting({ challenge, onSignedIn, onCancel }: {
  challenge: GoogleChallenge
  onSignedIn: (result: GoogleSignedIn) => Promise<void> | void
  onCancel: () => void
}) {
  const [state, setState] = useState<'pending' | 'finishing' | 'denied' | 'expired' | 'error'>('pending')
  const [error, setError] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(challenge.expires_in_seconds)
  const finishing = useRef(false)
  const link = `${window.location.origin}${challenge.confirm_path}`

  useEffect(() => {
    let cancelled = false
    // Loaded only on this screen, to keep it out of the main bundle.
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(link, { margin: 1, width: 192, errorCorrectionLevel: 'M' }))
      .then((url) => { if (!cancelled) setQr(url) })
      .catch(() => { /* the link text still works */ })
    return () => { cancelled = true }
  }, [link])

  useEffect(() => {
    if (state !== 'pending') return
    const controller = new AbortController()
    const finish = async (skip: boolean) => {
      if (finishing.current) return
      finishing.current = true
      setState('finishing')
      try {
        await onSignedIn(await completeGoogleChallenge(challenge, skip))
      } catch (caught) {
        finishing.current = false
        setError(errorText(caught))
        setState('error')
      }
    }
    const timer = window.setInterval(() => {
      googleChallengeStatus(challenge, controller.signal)
        .then((result) => {
          setSecondsLeft(result.expires_in_seconds)
          if (result.status === 'approved') void finish(false)
          else if (result.status === 'denied') setState('denied')
          else if (result.status === 'expired') setState('expired')
        })
        .catch(() => { /* keep polling through brief network trouble */ })
    }, POLL_MS)
    return () => {
      window.clearInterval(timer)
      controller.abort()
    }
  }, [challenge, onSignedIn, state])

  const skip = async () => {
    if (finishing.current) return
    finishing.current = true
    setState('finishing')
    try {
      await onSignedIn(await completeGoogleChallenge(challenge, true))
    } catch (caught) {
      finishing.current = false
      setError(errorText(caught))
      setState('error')
    }
  }

  if (state === 'denied' || state === 'expired' || state === 'error') {
    return (
      <AuthScreen
        title={state === 'denied' ? 'Sign-up stopped' : state === 'expired' ? 'This request expired' : 'Something went wrong'}
        subtitle={state === 'denied'
          ? 'The number picked on your other device did not match. Nothing was created.'
          : state === 'expired' ? 'Nothing was created. Start again to sign up with Google.' : (error ?? 'Please try again.')}
      >
        <Button size="lg" block onClick={onCancel}>Start again</Button>
      </AuthScreen>
    )
  }

  return (
    <AuthScreen title="Confirm on your other device" subtitle={`Signing up as ${challenge.email}. This keeps someone else from creating an account with your Google account.`}>
      <div className="google-wait">
        <p className="google-wait__label">Your number</p>
        <p className="google-wait__number" aria-live="polite">{challenge.number}</p>
        <ol className="google-wait__steps">
          <li>On a phone or computer where you use the same Google account, open the link below or scan the code.</li>
          <li>Sign in with Google there and tap <strong>{challenge.number}</strong>.</li>
        </ol>
        {qr ? <img className="google-wait__qr" src={qr} width={192} height={192} alt="QR code for the confirmation link" /> : null}
        <a className="google-wait__link" href={link} target="_blank" rel="noreferrer noopener">{link}</a>
        <p className="small muted" role="status">
          {state === 'finishing' ? 'Finishing…' : `Waiting for your other device · ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`}
        </p>
        <Button variant="secondary" size="lg" block loading={state === 'finishing'} onClick={() => void skip()}>
          I only have this device
        </Button>
        <Button variant="ghost" block disabled={state === 'finishing'} onClick={onCancel}>Cancel</Button>
      </div>
    </AuthScreen>
  )
}
