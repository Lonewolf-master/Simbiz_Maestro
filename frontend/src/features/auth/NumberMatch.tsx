/**
 * The number-match screens shared by the Google second-device check
 * (DEC-0043) and email verification (DEC-0057):
 * - NumberMatchWait: the screen that shows the number and waits;
 * - useMatchWatch (number-match.ts): polls the check and finishes once approved;
 * - NumberChoices: the three numbers on the other screen;
 * - MatchResult: a closing message with one action.
 */

import type { ReactNode } from 'react'
import { AuthScreen } from './AuthScreen.tsx'

/** The screen that shows the number and waits for the other screen. */
export function NumberMatchWait({ title, subtitle, number, steps, status, children, actions }: {
  title: string
  subtitle: string
  number: number
  steps: ReactNode[]
  /** One line under the steps: what we are waiting for, and the time left. */
  status: ReactNode
  /** Extra content between the steps and the status (QR code, link, notes). */
  children?: ReactNode
  actions: ReactNode
}) {
  return (
    <AuthScreen title={title} subtitle={subtitle}>
      <div className="google-wait">
        <p className="google-wait__label">Your number</p>
        <p className="google-wait__number" aria-live="polite">{number}</p>
        <ol className="google-wait__steps">
          {steps.map((step, index) => <li key={index}>{step}</li>)}
        </ol>
        {children}
        <p className="small muted" role="status">{status}</p>
        {actions}
      </div>
    </AuthScreen>
  )
}

/** The other screen: pick the number shown where the person is signing up. One try. */
export function NumberChoices({ title, subtitle, choices, busy, error, onPick, note = 'You get one try. A wrong number stops this check.' }: {
  title: string
  subtitle: string
  choices: number[]
  busy: boolean
  error: string | null
  onPick: (value: number) => void
  note?: string
}) {
  return (
    <AuthScreen title={title} subtitle={subtitle}>
      <div className="google-choices" role="group" aria-label="Numbers">
        {choices.map((value) => (
          <button key={value} type="button" className="google-choices__option" disabled={busy} onClick={() => onPick(value)}>
            {value}
          </button>
        ))}
      </div>
      {error ? <p className="field__error" role="alert">{error}</p> : null}
      <p className="small muted center">{note}</p>
    </AuthScreen>
  )
}

export function MatchResult({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <AuthScreen title={title} subtitle={subtitle}>{children}</AuthScreen>
}
