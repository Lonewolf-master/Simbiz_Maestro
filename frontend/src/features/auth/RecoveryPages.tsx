/**
 * Password reset and account activation with 8-digit codes (DEC-0041,
 * DEC-0042, DEC-0051, DEC-0057). Forgot password: choose email, text message
 * or WhatsApp → the address, or the number (confirmed) → code → a
 * short-lived reset token → new password. Activation: accounts the Super Admin created
 * (ambassadors) enter the emailed code and choose their own password.
 * Responses never say whether an account exists.
 */

import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { FormField, Input, PhoneInput, type PhoneValue } from '../../components/FormControls.tsx'
import { Icon } from '../../components/icons.tsx'
import { WhatsAppLogo } from '@simbiz/ui-theme/brand-icons'
import { DEFAULT_PHONE_COUNTRY, formatInternational, isPhoneComplete, phoneLengthMessage, toInternational } from '@simbiz/ui-theme/phone'
import { ApiError, apiGet, apiPost } from '../../app/api.ts'
import { AuthScreen, PasswordInput } from './AuthScreen.tsx'

const CODE_DIGITS = 8
const RESEND_SECONDS = 60
const PASSWORD_HINT = 'At least 10 characters, including a letter and a number.'

interface RecoveryOptions {
  channels: { email: boolean; sms: boolean; whatsapp: boolean }
  /** 'reply': the person messages the business number first, then gets the code (DEC-0052). */
  whatsapp_delivery?: 'reply' | 'template' | null
  code_length: number
}

/** Forgot-password answer: a code was sent, or (WhatsApp by reply) a message to send us first. */
interface ResetCodeAnswer {
  status: 'ok' | 'awaiting_message'
  message: string
  delivery?: 'reply'
  request_id?: string
  request_token?: string
  business_number?: string
  whatsapp_url?: string
  expires_in_seconds?: number
}

interface WhatsAppRequest {
  id: string
  token: string
  url: string
  businessNumber: string
  expiresAt: number
}

const WATCH_EVERY_MS = 3000

function errorText(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Please try again.'
}

function passwordProblem(password: string, confirm: string): string | null {
  if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must be at least 10 characters with a letter and a number.'
  }
  if (password !== confirm) return 'Passwords do not match.'
  return null
}

function CodeField({ label, value, onChange, autoFocus = false }: { label: string; value: string; onChange: (value: string) => void; autoFocus?: boolean }) {
  const id = useId()
  return (
    <FormField label={label} htmlFor={id}>
      <input
        id={id}
        className="field__control field__control--code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern={`[0-9]{${CODE_DIGITS}}`}
        maxLength={CODE_DIGITS}
        placeholder={'•'.repeat(CODE_DIGITS)}
        value={value}
        // People paste codes with spaces or dashes; keep digits only.
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, CODE_DIGITS))}
        autoFocus={autoFocus}
        required
      />
    </FormField>
  )
}

/* ---------- Forgot password ---------- */

type ForgotStep = 'method' | 'email' | 'phone' | 'confirm' | 'whatsapp-send' | 'code' | 'password'
type Channel = 'email' | 'sms' | 'whatsapp'

const CHANNEL_COPY = {
  sms: {
    numberTitle: 'Your phone number',
    numberLabel: 'Phone number',
    confirmTitle: 'Is this your phone number?',
    confirmBadge: 'Text message',
    confirmSend: 'We’ll text an 8-digit code to this number.',
    codeHint: 'Check your text messages for the code.',
  },
  whatsapp: {
    numberTitle: 'Your WhatsApp number',
    numberLabel: 'WhatsApp number',
    confirmTitle: 'Is this your WhatsApp number?',
    confirmBadge: 'WhatsApp',
    confirmSend: `We’ll send an ${CODE_DIGITS}-digit code to this number on WhatsApp.`,
    codeHint: 'Check WhatsApp for the code.',
  },
} as const

function ChannelMark({ channel, size = 18 }: { channel: Channel; size?: number }) {
  if (channel === 'whatsapp') return <WhatsAppLogo size={size} />
  return <Icon name={channel === 'sms' ? 'message' : 'mail'} size={size} />
}

/**
 * Forgot password (DEC-0051, DEC-0057): choose email, text message or
 * WhatsApp. Email asks for the address; text message and WhatsApp ask for the
 * number, then a slide-in screen asks the person to confirm it (or enter
 * another). (DEC-0052, reply mode) WhatsApp first asks the person to send us a
 * ready-made message, because WhatsApp lets us write only after they do. Then
 * the code, then the new password.
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [options, setOptions] = useState<RecoveryOptions | null>(null)
  const [step, setStep] = useState<ForgotStep>('method')
  const [channel, setChannel] = useState<Channel>('email')
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [emailAddress, setEmailAddress] = useState('')
  const [entry, setEntry] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, number: '' })
  /** The number as the API takes it (+237671234567) and as we show it back (+237 6 71 23 45 67). */
  const phone = toInternational(entry.country, entry.number)
  const phoneShown = formatInternational(entry.country, entry.number)
  const identifier = channel === 'email' ? emailAddress.trim() : phone
  const [code, setCode] = useState('')
  const [token, setToken] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [waRequest, setWaRequest] = useState<WhatsAppRequest | null>(null)
  const [waExpired, setWaExpired] = useState(false)

  useEffect(() => {
    apiGet<RecoveryOptions>('/auth/recovery-options', { auth: false })
      .then(setOptions)
      .catch(() => setOptions({ channels: { email: false, sms: false, whatsapp: false }, code_length: CODE_DIGITS }))
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  // While we wait for the person's WhatsApp message, check every few seconds
  // and as soon as they come back to this tab.
  useEffect(() => {
    if (step !== 'whatsapp-send' || waRequest === null || waExpired) return
    let stopped = false
    const check = async () => {
      if (Date.now() > waRequest.expiresAt) {
        setWaExpired(true)
        return
      }
      try {
        const result = await apiGet<{ status: string; message: string }>(`/auth/whatsapp-requests/${encodeURIComponent(waRequest.id)}`, {
          auth: false,
          headers: { 'x-request-token': waRequest.token },
        })
        if (stopped) return
        if (result.status === 'answered') {
          setMessage(result.message)
          setCooldown(RESEND_SECONDS)
          setDirection('forward')
          setError(null)
          setStep('code')
        } else if (result.status !== 'waiting') {
          setWaExpired(true)
        }
      } catch (caught) {
        if (!stopped && caught instanceof ApiError && caught.status === 404) setWaExpired(true)
      }
    }
    const timer = window.setInterval(() => void check(), WATCH_EVERY_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void check()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [step, waRequest, waExpired])

  const go = (next: ForgotStep, way: 'forward' | 'back' = 'forward') => {
    setDirection(way)
    setError(null)
    setStep(next)
  }

  const ready = (which: Channel) => options?.channels[which] === true
  const byReply = options?.whatsapp_delivery === 'reply'

  const choose = (which: Channel) => {
    setChannel(which)
    go(which === 'email' ? 'email' : 'phone')
  }

  const submitPhone = (event: FormEvent) => {
    event.preventDefault()
    if (!isPhoneComplete(entry.country, entry.number)) {
      setError(phoneLengthMessage(entry.country))
      return
    }
    go('confirm')
  }

  const sendCode = async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await apiPost<ResetCodeAnswer>('/auth/forgot-password', { identifier, channel }, { auth: false })
      if (result.delivery === 'reply' && result.request_id && result.request_token && result.whatsapp_url) {
        setWaRequest({
          id: result.request_id,
          token: result.request_token,
          url: result.whatsapp_url,
          businessNumber: result.business_number ?? '',
          expiresAt: Date.now() + (result.expires_in_seconds ?? 900) * 1000,
        })
        setWaExpired(false)
        go('whatsapp-send')
        return
      }
      setMessage(result.message)
      setCooldown(RESEND_SECONDS)
      if (step !== 'code') go('code')
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setBusy(false)
    }
  }

  const submitEmail = (event: FormEvent) => {
    event.preventDefault()
    void sendCode()
  }

  const submitCode = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await apiPost<{ reset_token: string }>('/auth/reset-password/verify', { identifier, code }, { auth: false })
      setToken(result.reset_token)
      go('password')
    } catch (caught) {
      setError(errorText(caught))
    } finally {
      setCode('')
      setBusy(false)
    }
  }

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault()
    const problem = passwordProblem(password, confirm)
    if (problem !== null || token === null) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await apiPost('/auth/reset-password', { token, password }, { auth: false })
      navigate('/auth/sign-in', { replace: true, state: { notice: 'Password changed. Sign in with your new password.' } })
    } catch (caught) {
      setError(errorText(caught))
      setBusy(false)
    }
  }

  const back = (
    <p className="small muted center">
      <Link to="/auth/sign-in">Back to sign in</Link>
    </p>
  )
  const errorLine = error ? <p className="field__error" role="alert">{error}</p> : null
  const slide = `recovery-step recovery-step--${direction}`
  const destination = channel === 'email' ? emailAddress.trim() : phoneShown

  if (step === 'password') {
    return (
      <AuthScreen title="Choose a new password" subtitle="Changing your password signs you out on every device.">
        <form key={step} className={`stack ${slide}`} style={{ gap: '1rem' }} onSubmit={submitPassword}>
          <PasswordInput label="New password" autoComplete="new-password" required minLength={10} hint={PASSWORD_HINT} value={password} onChange={(event) => setPassword(event.target.value)} autoFocus />
          <PasswordInput label="Confirm password" autoComplete="new-password" required minLength={10} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          {errorLine}
          <Button type="submit" size="lg" block loading={busy}>Update password</Button>
        </form>
        {back}
      </AuthScreen>
    )
  }

  if (step === 'code') {
    return (
      <AuthScreen title="Enter the code" subtitle={message ?? (channel === 'email' ? 'Check your inbox for the code.' : CHANNEL_COPY[channel].codeHint)}>
        <form key={step} className={`stack ${slide}`} style={{ gap: '1rem' }} onSubmit={submitCode}>
          <p className="recovery-sent"><ChannelMark channel={channel} /> Code requested for <strong>{destination}</strong></p>
          <CodeField label={`${CODE_DIGITS}-digit code`} value={code} onChange={setCode} autoFocus />
          <p className="small muted">The code expires in 10 minutes. After 5 wrong tries you need a new one.</p>
          {errorLine}
          <Button type="submit" size="lg" block loading={busy} disabled={code.length !== CODE_DIGITS}>Continue</Button>
          <Button variant="ghost" block disabled={cooldown > 0 || busy} onClick={() => void sendCode()}>
            {cooldown > 0 ? `Get a new code in ${cooldown}s` : 'Get a new code'}
          </Button>
          <Button variant="ghost" block disabled={busy} onClick={() => { setCode(''); go(channel === 'email' ? 'email' : 'phone', 'back') }}>
            {channel === 'email' ? 'Use a different email' : 'Use a different number'}
          </Button>
        </form>
        {back}
      </AuthScreen>
    )
  }

  if (step === 'whatsapp-send' && waRequest !== null) {
    return (
      <AuthScreen title="Message us on WhatsApp" subtitle="WhatsApp lets us write to you only after you write to us. Send the ready-made message and we’ll reply with your code.">
        <div key={step} className={`stack ${slide}`} style={{ gap: '1rem' }}>
          <ol className="recovery-steps">
            <li>Tap <strong>Open WhatsApp</strong>.</li>
            <li>Send the message as it is, from <strong>{phoneShown}</strong>.</li>
            <li>Come back here. This page moves on by itself.</li>
          </ol>
          {waExpired ? (
            <>
              <p className="field__error" role="alert">This request has expired. Start again to get a new one.</p>
              <Button size="lg" block loading={busy} onClick={() => void sendCode()}>Start again</Button>
            </>
          ) : (
            <>
              <a className="btn btn--primary btn--lg btn--block recovery-wa-btn" href={waRequest.url} target="_blank" rel="noopener noreferrer">
                <WhatsAppLogo size={20} tone="current" /> Open WhatsApp
              </a>
              <p className="recovery-waiting" role="status" aria-live="polite">
                <span className="recovery-waiting__dot" aria-hidden="true" /> Waiting for your message…
              </p>
              {waRequest.businessNumber ? <p className="small muted center">SiMBBiZ on WhatsApp: <strong className="recovery-tabular">{waRequest.businessNumber}</strong></p> : null}
            </>
          )}
          {errorLine}
          <Button variant="ghost" block disabled={busy} onClick={() => { setEntry((current) => ({ ...current, number: '' })); setWaRequest(null); go('phone', 'back') }}>Use a different number</Button>
        </div>
        {back}
      </AuthScreen>
    )
  }

  if (step === 'confirm' && channel !== 'email') {
    const copy = CHANNEL_COPY[channel]
    return (
      <AuthScreen
        title={copy.confirmTitle}
        subtitle={channel === 'whatsapp' && byReply
          ? `Next, you’ll send SiMBBiZ a short WhatsApp message from this number, and we’ll reply with an ${CODE_DIGITS}-digit code.`
          : copy.confirmSend}
      >
        <div key={step} className={`stack ${slide}`} style={{ gap: '1rem' }}>
          <div className="recovery-number">
            <span className={`recovery-number__logo recovery-number__logo--${channel}`}><ChannelMark channel={channel} size={28} /></span>
            <span className="recovery-number__text">
              <span className="recovery-number__label">{copy.confirmBadge}</span>
              <strong className="recovery-number__value">{phoneShown}</strong>
            </span>
          </div>
          <p className="small muted">It must be the number saved on your SiMBBiZ account. For your privacy we never say whether an account uses it.</p>
          {errorLine}
          <Button size="lg" block loading={busy} onClick={() => void sendCode()} autoFocus>{channel === 'whatsapp' && byReply ? 'Yes, continue' : 'Yes, send the code'}</Button>
          <Button variant="secondary" size="lg" block disabled={busy} onClick={() => { setEntry((current) => ({ ...current, number: '' })); go('phone', 'back') }}>Use a different number</Button>
        </div>
        {back}
      </AuthScreen>
    )
  }

  if (step === 'phone' && channel !== 'email') {
    const copy = CHANNEL_COPY[channel]
    return (
      <AuthScreen title={copy.numberTitle} subtitle="Pick your country code, then type the number on your SiMBBiZ account.">
        <form key={step} className={`stack ${slide}`} style={{ gap: '1rem' }} onSubmit={submitPhone} noValidate>
          <PhoneInput
            label={copy.numberLabel}
            required
            value={entry}
            onChange={(next) => { setEntry(next); setError(null) }}
            autoFocus
          />
          {errorLine}
          <Button type="submit" size="lg" block disabled={entry.number.trim() === ''}>Continue</Button>
          <Button variant="ghost" block onClick={() => go('method', 'back')}>Choose another way</Button>
        </form>
        {back}
      </AuthScreen>
    )
  }

  if (step === 'email') {
    return (
      <AuthScreen title="Your email address" subtitle={`Type the email on your SiMBBiZ account. We’ll send an ${CODE_DIGITS}-digit code there.`}>
        <form key={step} className={`stack ${slide}`} style={{ gap: '1rem' }} onSubmit={submitEmail}>
          <Input label="Email" type="email" autoComplete="username" required value={emailAddress} onChange={(event) => { setEmailAddress(event.target.value); setError(null) }} autoFocus />
          <p className="small muted">For your privacy we never say whether an account uses this address.</p>
          {errorLine}
          <Button type="submit" size="lg" block loading={busy} disabled={emailAddress.trim() === ''}>Send the code</Button>
          <Button variant="ghost" block onClick={() => go('method', 'back')}>Choose another way</Button>
        </form>
        {back}
      </AuthScreen>
    )
  }

  const methods: Array<{ id: Channel; title: string; desc: string }> = [
    { id: 'email', title: 'Email', desc: 'Get the code in your inbox' },
    { id: 'sms', title: 'Text message', desc: 'Get the code by SMS' },
    { id: 'whatsapp', title: 'WhatsApp', desc: 'Get the code as a WhatsApp message' },
  ]
  return (
    <AuthScreen title="Reset your password" subtitle={`How would you like to get your ${CODE_DIGITS}-digit reset code?`}>
      <div key={step} className={`recovery-methods ${slide}`} role="group" aria-label="Send the code by">
        {methods.map((method) => {
          const off = options !== null && !ready(method.id)
          return (
            <button key={method.id} type="button" className="recovery-method" onClick={() => choose(method.id)} disabled={off} aria-busy={options === null || undefined}>
              <span className={`recovery-method__icon recovery-method__icon--${method.id}`}><ChannelMark channel={method.id} size={method.id === 'whatsapp' ? 26 : 24} /></span>
              <span className="recovery-method__text">
                <span className="recovery-method__title">{method.title}</span>
                <span className="recovery-method__desc">{off ? 'Not available right now' : method.desc}</span>
              </span>
              <Icon name="chevron-right" size={20} className="recovery-method__chevron" />
            </button>
          )
        })}
      </div>
      {back}
    </AuthScreen>
  )
}

/* ---------- Activate an account ---------- */

export function ActivateAccountPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const problem = passwordProblem(password, confirm)
    if (problem !== null) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const result = await apiPost<{ message: string }>('/auth/activate', { email: email.trim(), code, password }, { auth: false })
      navigate('/auth/sign-in', { replace: true, state: { notice: result.message } })
    } catch (caught) {
      setCode('')
      setError(errorText(caught))
      setBusy(false)
    }
  }

  return (
    <AuthScreen title="Activate your account" subtitle="Enter the 8-digit code from your activation email and choose your own password. The code works for 24 hours.">
      <form className="stack" style={{ gap: '1rem' }} onSubmit={submit}>
        <Input label="Email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} autoFocus />
        <CodeField label="Activation code" value={code} onChange={setCode} />
        <PasswordInput label="New password" autoComplete="new-password" required minLength={10} hint={PASSWORD_HINT} value={password} onChange={(event) => setPassword(event.target.value)} />
        <PasswordInput label="Confirm password" autoComplete="new-password" required minLength={10} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        {error ? <p className="field__error" role="alert">{error}</p> : null}
        <Button type="submit" size="lg" block loading={busy} disabled={email.trim() === '' || code.length !== CODE_DIGITS}>Activate account</Button>
        <p className="small muted">Code expired? Ask the SiMBBiZ team member who created your account to send a new one.</p>
      </form>
      <p className="small muted center">
        <Link to="/auth/sign-in">Back to sign in</Link>
      </p>
    </AuthScreen>
  )
}
