/**
 * Email verification for email-and-password accounts (DEC-0057), built on
 * the same number-match screens as the Google second-device check:
 * - EmailVerifyWaiting: after sign-up (or sign-in before confirming), shows
 *   the number and continues to SiMBBiZ by itself once the right number is
 *   picked from the email link;
 * - VerifyEmailPage: the page the email link opens (/auth/verify-email).
 */

import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { TokenPair } from '../../app/api.ts'
import {
  completeVerification,
  confirmVerification,
  resendVerification,
  verificationChoices,
  verificationStatus,
  type EmailVerification,
} from '../../app/email-verification.ts'
import { Button } from '../../components/Button.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { AuthScreen } from './AuthScreen.tsx'
import { MatchResult, NumberChoices, NumberMatchWait } from './NumberMatch.tsx'
import { clock, errorText, useMatchWatch } from './number-match.ts'

/** Shown where the account was created; signs in by itself once confirmed. */
export function EmailVerifyWaiting({ verification, onSignedIn, onCancel }: {
  verification: EmailVerification
  onSignedIn: (tokens: TokenPair) => Promise<void> | void
  onCancel: () => void
}) {
  const poll = useCallback((signal: AbortSignal) => verificationStatus(verification, signal), [verification])
  const finish = useCallback(async () => { await onSignedIn((await completeVerification(verification)).tokens) }, [verification, onSignedIn])
  const watch = useMatchWatch({ poll, finish, initialSeconds: verification.expires_in_seconds })
  const [cooldown, setCooldown] = useState(verification.email_sent ? verification.resend_in_seconds : 0)
  const [sent, setSent] = useState(verification.email_sent)
  const [notice, setNotice] = useState<string | null>(null)
  const [resendError, setResendError] = useState<string | null>(null)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const resend = async () => {
    setResending(true)
    setResendError(null)
    try {
      const result = await resendVerification(verification)
      setSent(true)
      setCooldown(result.resend_in_seconds)
      setNotice('A new link is on its way. The earlier link no longer works.')
    } catch (caught) {
      setResendError(errorText(caught))
    } finally {
      setResending(false)
    }
  }

  if (watch.state === 'denied' || watch.state === 'expired' || watch.state === 'error') {
    return (
      <MatchResult
        title={watch.state === 'denied' ? 'Confirmation stopped' : watch.state === 'expired' ? 'This link expired' : 'Something went wrong'}
        subtitle={watch.state === 'denied'
          ? 'The number picked from the email did not match. Sign in again to get a new link.'
          : watch.state === 'expired' ? 'Sign in again and we’ll send you a new link.' : (watch.error ?? 'Please try again.')}
      >
        <Button size="lg" block onClick={onCancel}>Back to sign in</Button>
      </MatchResult>
    )
  }

  const finishing = watch.state === 'finishing'
  return (
    <NumberMatchWait
      title="Confirm your email"
      subtitle={sent
        ? `We sent a link to ${verification.email}. Keep this screen open: it continues to SiMBBiZ by itself.`
        : `We couldn’t send the link to ${verification.email} just now. Send it again below.`}
      number={verification.number}
      steps={[
        <>Open the email from SiMBBiZ and tap <strong>Confirm my email</strong>.</>,
        <>On the page that opens, tap <strong>{verification.number}</strong>.</>,
        'Come back here. You’re signed in automatically.',
      ]}
      status={finishing ? 'Signing you in…' : `Waiting for your confirmation · ${clock(watch.secondsLeft)}`}
      actions={(
        <>
          {notice ? <p className="auth-notice" role="status">{notice}</p> : null}
          {resendError ? <p className="field__error" role="alert">{resendError}</p> : null}
          <Button variant="secondary" size="lg" block loading={resending} disabled={finishing || cooldown > 0} onClick={() => void resend()}>
            {cooldown > 0 ? `Send the link again in ${cooldown}s` : 'Send the link again'}
          </Button>
          <Button variant="ghost" block disabled={finishing} onClick={onCancel}>Cancel</Button>
        </>
      )}
    >
      <p className="small muted center">No email? Check your spam or promotions folder.</p>
    </NumberMatchWait>
  )
}

/** The page the email link opens: pick the number shown where the account was created. */
export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const id = params.get('c') ?? ''
  const token = params.get('t') ?? ''
  const [choices, setChoices] = useState<{ choices: number[]; email: string } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ status: 'approved' | 'denied'; message: string } | null>(null)

  useEffect(() => {
    if (id === '' || token === '') return
    let cancelled = false
    verificationChoices(id, token)
      .then((answer) => { if (!cancelled) setChoices(answer) })
      .catch((caught: unknown) => { if (!cancelled) setLoadError(errorText(caught)) })
    return () => { cancelled = true }
  }, [id, token])

  const pick = async (number: number) => {
    setBusy(true)
    setError(null)
    try {
      setResult(await confirmVerification(id, token, number))
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setBusy(false)
    }
  }

  if (id === '' || token === '' || loadError !== null) {
    return (
      <MatchResult title="This link can’t be used" subtitle={loadError ?? 'The link is incomplete. Open it again from the email.'}>
        <Link to="/auth/sign-in" className="btn btn--primary btn--lg btn--block">Sign in to get a new link</Link>
      </MatchResult>
    )
  }

  if (result !== null) {
    return (
      <MatchResult title={result.status === 'approved' ? 'Email confirmed' : 'Confirmation stopped'} subtitle={result.message}>
        {/* A full load, so a session the sign-up screen just saved in this browser is picked up. */}
        <a href="/" className={`btn ${result.status === 'approved' ? 'btn--primary' : 'btn--secondary'} btn--lg btn--block`}>Go to SiMBBiZ</a>
      </MatchResult>
    )
  }

  if (choices === null) {
    return (
      <AuthScreen title="Confirm your email" subtitle="Getting your numbers…">
        <LoadingBlock />
      </AuthScreen>
    )
  }

  return (
    <NumberChoices
      title="Which number do you see?"
      subtitle={`You’re confirming ${choices.email} for SiMBBiZ. Pick the number shown on the screen where you signed up. If it wasn’t you, close this page.`}
      choices={choices.choices}
      busy={busy}
      error={error}
      onPick={(value) => void pick(value)}
      note="You get one try. A wrong number stops this confirmation."
    />
  )
}
