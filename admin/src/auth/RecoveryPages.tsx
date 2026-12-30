import { useEffect, useId, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, errorMessage } from '../lib/api.ts'
import { activateAccount, recoveryOptions, requestResetCode, resetPassword, verifyResetCode, watchWhatsAppRequest, type RecoveryOptions } from '../lib/endpoints.ts'
import { Icon } from '@simbiz/ui-theme/icons-outlined'
import { WhatsAppLogo } from '@simbiz/ui-theme/brand-icons'
import { DEFAULT_PHONE_COUNTRY, formatInternational, isPhoneComplete, phoneLengthMessage, toInternational } from '@simbiz/ui-theme/phone'
import { Button, Note, PhoneField, TextField, type PhoneValue } from '../components/ui.tsx'
import { AuthLayout, CodeInput } from './AuthLayout.tsx'
import { PASSWORD_HINT, passwordProblem } from './password.ts'

const CODE_DIGITS = 8

type ForgotStep = 'method' | 'email' | 'phone' | 'confirm' | 'whatsapp-send' | 'code' | 'password'
type Channel = 'email' | 'sms' | 'whatsapp'

const CHANNEL_COPY = {
  sms: {
    numberTitle: 'Your phone number',
    numberLabel: 'Phone number',
    confirmTitle: 'Is this your phone number?',
    confirmBadge: 'Text message',
    confirmSend: `We’ll text an ${CODE_DIGITS}-digit code to this number.`,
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

interface WhatsAppRequest {
  id: string
  token: string
  url: string
  businessNumber: string
  expiresAt: number
}

const WATCH_EVERY_MS = 3000

/**
 * Forgot password (DEC-0051, DEC-0057): choose email, text message or
 * WhatsApp → the email address, or the number (confirmed on a slide-in
 * screen) → (DEC-0052, reply mode) for WhatsApp the person first sends us a
 * ready-made message, because WhatsApp lets us write only after they do →
 * code → new password.
 */
export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const codeId = useId()
  const [options, setOptions] = useState<RecoveryOptions | null>(null)
  const [step, setStep] = useState<ForgotStep>('method')
  const [channel, setChannel] = useState<Channel>('email')
  const [emailAddress, setEmailAddress] = useState('')
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [entry, setEntry] = useState<PhoneValue>({ country: DEFAULT_PHONE_COUNTRY, number: '' })
  /** The number as the API takes it (+237671234567) and as we show it back (+237 6 71 23 45 67). */
  const phone = toInternational(entry.country, entry.number)
  const phoneShown = formatInternational(entry.country, entry.number)
  const identifier = channel === 'email' ? emailAddress.trim() : phone
  const destination = channel === 'email' ? emailAddress.trim() : phoneShown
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
    recoveryOptions().then(setOptions).catch(() => setOptions({ channels: { email: false, sms: false, whatsapp: false }, code_length: CODE_DIGITS }))
  }, [])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  // While we wait for the WhatsApp message, check every few seconds and as
  // soon as the person comes back to this tab.
  useEffect(() => {
    if (step !== 'whatsapp-send' || waRequest === null || waExpired) return
    let stopped = false
    const check = async () => {
      if (Date.now() > waRequest.expiresAt) {
        setWaExpired(true)
        return
      }
      try {
        const result = await watchWhatsAppRequest(waRequest.id, waRequest.token)
        if (stopped) return
        if (result.status === 'answered') {
          setMessage(result.message)
          setCooldown(60)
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
      const result = await requestResetCode(identifier, channel)
      if (result.delivery === 'reply' && result.request_id && result.request_token && result.whatsapp_url) {
        setWaRequest({
          id: result.request_id,
          token: result.request_token,
          url: result.whatsapp_url,
          businessNumber: result.business_number ?? '',
          expiresAt: Date.now() + result.expires_in_seconds * 1000,
        })
        setWaExpired(false)
        go('whatsapp-send')
        return
      }
      setMessage(result.message)
      setCooldown(60)
      if (step !== 'code') go('code')
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const submitCode = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const result = await verifyResetCode(identifier, code)
      setToken(result.reset_token)
      setCode('')
      go('password')
    } catch (caught) {
      setCode('')
      setError(errorMessage(caught))
    } finally {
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
      await resetPassword(token, password)
      navigate('/sign-in', { replace: true, state: { notice: 'Password changed. Sign in with your new password.' } })
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const submitEmail = (event: FormEvent) => {
    event.preventDefault()
    void sendCode()
  }

  const footer = <Link to="/sign-in">Back to sign in</Link>
  const slide = `recovery-step recovery-step--${direction}`
  const errorNote = error && <Note tone="danger">{error}</Note>

  if (step === 'password') {
    return (
      <AuthLayout title="Choose a new password" subtitle={PASSWORD_HINT} footer={footer}>
        <form key={step} className={`stack ${slide}`} onSubmit={submitPassword}>
          <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required autoFocus />
          <TextField label="Repeat the new password" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
          {errorNote}
          <Button type="submit" variant="primary" busy={busy}>Change password</Button>
          <p className="muted small">Changing the password signs you out everywhere.</p>
        </form>
      </AuthLayout>
    )
  }

  if (step === 'code') {
    return (
      <AuthLayout title="Enter the code" subtitle={message ?? (channel === 'email' ? 'Check your inbox for the code.' : CHANNEL_COPY[channel].codeHint)} footer={footer}>
        <form key={step} className={`stack ${slide}`} onSubmit={submitCode}>
          <p className="recovery-sent"><ChannelMark channel={channel} /> Code requested for <strong>{destination}</strong></p>
          <CodeInput id={codeId} digits={CODE_DIGITS} value={code} onChange={setCode} label={`${CODE_DIGITS}-digit code`} autoFocus />
          <p className="muted small">The code expires in 10 minutes. After 5 wrong tries you need a new one.</p>
          {errorNote}
          <Button type="submit" variant="primary" busy={busy} disabled={code.length !== CODE_DIGITS}>Continue</Button>
          <Button variant="ghost" disabled={cooldown > 0 || busy} onClick={() => void sendCode()}>
            {cooldown > 0 ? `Get a new code in ${cooldown}s` : 'Get a new code'}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => { setCode(''); go(channel === 'email' ? 'email' : 'phone', 'back') }}>
            {channel === 'email' ? 'Use a different email' : 'Use a different number'}
          </Button>
        </form>
      </AuthLayout>
    )
  }

  if (step === 'whatsapp-send' && waRequest !== null) {
    return (
      <AuthLayout title="Message us on WhatsApp" subtitle="WhatsApp lets us write to you only after you write to us. Send the ready-made message and we’ll reply with your code." footer={footer}>
        <div key={step} className={`stack ${slide}`}>
          <ol className="recovery-steps">
            <li>Tap <strong>Open WhatsApp</strong>.</li>
            <li>Send the message as it is, from <strong>{phoneShown}</strong>.</li>
            <li>Come back here. This page moves on by itself.</li>
          </ol>
          {waExpired ? (
            <>
              <Note tone="warning">This request has expired. Start again to get a new one.</Note>
              <Button variant="primary" busy={busy} onClick={() => void sendCode()}>Start again</Button>
            </>
          ) : (
            <>
              <a className="btn btn--primary btn--md recovery-wa-btn" href={waRequest.url} target="_blank" rel="noopener noreferrer">
                <WhatsAppLogo size={18} tone="current" /> Open WhatsApp
              </a>
              <p className="recovery-waiting" role="status" aria-live="polite">
                <span className="recovery-waiting__dot" aria-hidden="true" /> Waiting for your message…
              </p>
              {waRequest.businessNumber && <p className="muted small" style={{ textAlign: 'center' }}>SiMBBiZ on WhatsApp: <strong className="recovery-tabular">{waRequest.businessNumber}</strong></p>}
            </>
          )}
          {errorNote}
          <Button variant="ghost" disabled={busy} onClick={() => { setEntry((current) => ({ ...current, number: '' })); setWaRequest(null); go('phone', 'back') }}>Use a different number</Button>
        </div>
      </AuthLayout>
    )
  }

  if (step === 'confirm' && channel !== 'email') {
    const copy = CHANNEL_COPY[channel]
    return (
      <AuthLayout
        title={copy.confirmTitle}
        subtitle={channel === 'whatsapp' && byReply
          ? `Next, you’ll send SiMBBiZ a short WhatsApp message from this number, and we’ll reply with an ${CODE_DIGITS}-digit code.`
          : copy.confirmSend}
        footer={footer}
      >
        <div key={step} className={`stack ${slide}`}>
          <div className="recovery-number">
            <span className={`recovery-number__logo recovery-number__logo--${channel}`}><ChannelMark channel={channel} size={28} /></span>
            <span className="recovery-number__text">
              <span className="recovery-number__label">{copy.confirmBadge}</span>
              <strong className="recovery-number__value">{phoneShown}</strong>
            </span>
          </div>
          <p className="muted small">It must be the number saved on your SiMBBiZ account. For your privacy we never say whether an account uses it.</p>
          {errorNote}
          <Button variant="primary" busy={busy} onClick={() => void sendCode()} autoFocus>{channel === 'whatsapp' && byReply ? 'Yes, continue' : 'Yes, send the code'}</Button>
          <Button variant="secondary" disabled={busy} onClick={() => { setEntry((current) => ({ ...current, number: '' })); go('phone', 'back') }}>Use a different number</Button>
        </div>
      </AuthLayout>
    )
  }

  if (step === 'phone' && channel !== 'email') {
    const copy = CHANNEL_COPY[channel]
    return (
      <AuthLayout title={copy.numberTitle} subtitle="Pick your country code, then type the number on your SiMBBiZ account." footer={footer}>
        <form key={step} className={`stack ${slide}`} onSubmit={submitPhone} noValidate>
          <PhoneField
            label={copy.numberLabel}
            value={entry}
            onChange={(next) => { setEntry(next); setError(null) }}
            required
            autoFocus
          />
          {errorNote}
          <Button type="submit" variant="primary" disabled={entry.number.trim() === ''}>Continue</Button>
          <Button variant="ghost" onClick={() => go('method', 'back')}>Choose another way</Button>
        </form>
      </AuthLayout>
    )
  }

  if (step === 'email') {
    return (
      <AuthLayout title="Your email address" subtitle={`Type the email on your SiMBBiZ account. We’ll send an ${CODE_DIGITS}-digit code there.`} footer={footer}>
        <form key={step} className={`stack ${slide}`} onSubmit={submitEmail}>
          <TextField label="Email" type="email" autoComplete="username" value={emailAddress} onChange={(event) => { setEmailAddress(event.target.value); setError(null) }} required autoFocus />
          <p className="muted small">For your privacy we never say whether an account uses this address.</p>
          {errorNote}
          <Button type="submit" variant="primary" busy={busy} disabled={emailAddress.trim() === ''}>Send the code</Button>
          <Button variant="ghost" onClick={() => go('method', 'back')}>Choose another way</Button>
        </form>
      </AuthLayout>
    )
  }

  const methods: Array<{ id: Channel; title: string; desc: string }> = [
    { id: 'email', title: 'Email', desc: 'Get the code in your inbox' },
    { id: 'sms', title: 'Text message', desc: 'Get the code by SMS' },
    { id: 'whatsapp', title: 'WhatsApp', desc: 'Get the code as a WhatsApp message' },
  ]
  return (
    <AuthLayout title="Reset your password" subtitle={`How would you like to get your ${CODE_DIGITS}-digit reset code?`} footer={footer}>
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
    </AuthLayout>
  )
}

/** First sign-in for an account the Super Admin created: code from the email + own password. */
export function ActivatePage() {
  const navigate = useNavigate()
  const codeId = useId()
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
      const result = await activateAccount(email.trim(), code, password)
      navigate('/sign-in', { replace: true, state: { notice: `${result.message} You will then set up your authenticator app.` } })
    } catch (caught) {
      setCode('')
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title="Activate your account"
      subtitle="Enter the 8-digit code from your activation email and choose your own password. The code is valid for 24 hours."
      footer={<Link to="/sign-in">Back to sign in</Link>}
    >
      <form className="stack" onSubmit={submit}>
        <TextField label="Email" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus />
        <CodeInput id={codeId} digits={CODE_DIGITS} value={code} onChange={setCode} label="Activation code" />
        <TextField label="New password" type="password" autoComplete="new-password" hint={PASSWORD_HINT} value={password} onChange={(event) => setPassword(event.target.value)} required />
        <TextField label="Repeat the new password" type="password" autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} required />
        {error && <Note tone="danger">{error}</Note>}
        <Button type="submit" variant="primary" busy={busy} disabled={email.trim() === '' || code.length !== CODE_DIGITS}>Activate account</Button>
        <p className="muted small">Code expired? Ask the Super Admin to send a new one.</p>
      </form>
    </AuthLayout>
  )
}
