/**
 * Google sign-in UI (DEC-0043): the Google-branded button, the "confirm on
 * your other device" screen shown after a first Google sign-up, and the page
 * the other device opens to pick the matching number.
 */

import { useCallback, useEffect, useState } from 'react'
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
import { MatchResult, NumberMatchWait } from './NumberMatch.tsx'
import { clock, errorText, useMatchWatch } from './number-match.ts'
import { useGoogleSignInReady } from './useGoogleSignInReady.ts'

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
  const authPreparation = useGoogleSignInReady()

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
      <GoogleButton label={intent === 'sign_up' ? 'Sign up with Google' : 'Sign in with Google'} busy={busy} disabled={!authPreparation.ready} onClick={() => void start()} />
      {authPreparation.error ? <p className="field__error" role="alert">{authPreparation.error}</p> : null}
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
  const [qr, setQr] = useState<string | null>(null)
  const link = `${window.location.origin}${challenge.confirm_path}`
  const poll = useCallback((signal: AbortSignal) => googleChallengeStatus(challenge, signal), [challenge])
  const finish = useCallback(async () => { await onSignedIn(await completeGoogleChallenge(challenge, false)) }, [challenge, onSignedIn])
  const watch = useMatchWatch({ poll, finish, initialSeconds: challenge.expires_in_seconds })

  useEffect(() => {
    let cancelled = false
    // Loaded only on this screen, to keep it out of the main bundle.
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(link, { margin: 1, width: 192, errorCorrectionLevel: 'M' }))
      .then((url) => { if (!cancelled) setQr(url) })
      .catch(() => { /* the link text still works */ })
    return () => { cancelled = true }
  }, [link])

  if (watch.state === 'denied' || watch.state === 'expired' || watch.state === 'error') {
    return (
      <MatchResult
        title={watch.state === 'denied' ? 'Sign-up stopped' : watch.state === 'expired' ? 'This request expired' : 'Something went wrong'}
        subtitle={watch.state === 'denied'
          ? 'The number picked on your other device did not match. Nothing was created.'
          : watch.state === 'expired' ? 'Nothing was created. Start again to sign up with Google.' : (watch.error ?? 'Please try again.')}
      >
        <Button size="lg" block onClick={onCancel}>Start again</Button>
      </MatchResult>
    )
  }

  const finishing = watch.state === 'finishing'
  return (
    <NumberMatchWait
      title="Confirm on your other device"
      subtitle={`Signing up as ${challenge.email}. This keeps someone else from creating an account with your Google account.`}
      number={challenge.number}
      steps={[
        'On a phone or computer where you use the same Google account, open the link below or scan the code.',
        <>Sign in with Google there and tap <strong>{challenge.number}</strong>.</>,
      ]}
      status={finishing ? 'Finishing…' : `Waiting for your other device · ${clock(watch.secondsLeft)}`}
      actions={(
        <>
          <Button variant="secondary" size="lg" block loading={finishing} onClick={() => void watch.run(async () => { await onSignedIn(await completeGoogleChallenge(challenge, true)) })}>
            I only have this device
          </Button>
          <Button variant="ghost" block disabled={finishing} onClick={onCancel}>Cancel</Button>
        </>
      )}
    >
      {qr ? <img className="google-wait__qr" src={qr} width={192} height={192} alt="QR code for the confirmation link" /> : null}
      <a className="google-wait__link" href={link} target="_blank" rel="noreferrer noopener">{link}</a>
    </NumberMatchWait>
  )
}
