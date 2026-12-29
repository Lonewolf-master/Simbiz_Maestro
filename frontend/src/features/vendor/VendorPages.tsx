/**
 * Vendor area entry points (T11).
 * - `/vendor/onboarding`: public landing + application form. Submits the real
 *   POST /vendor/onboarding (creates pending vendor + draft main store).
 *   Auth required — anonymous users are sent to sign-in first.
 * - `/vendor/*` studio routes are guarded by RequireVendor and render the
 *   vendor dashboard / store / product management pages (T12+).
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../../components/Cards.tsx'
import { Icon, type IconName } from '../../components/icons.tsx'
import { useVendor } from '../../app/vendor-context.ts'
import { Button } from '../../components/Button.tsx'
import { Input } from '../../components/FormControls.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { ApiError } from '../../app/api.ts'
import { canOpenStore, useAuth } from '../../app/auth-context.ts'
import { getOnboardingStatus, submitVendorOnboarding } from '../api.ts'
import type { OnboardingStatus } from '../api.ts'

const COPY = {
  landingTitle: 'Sell on SiMBBiZ',
  landingBody:
    'List your products, get discovered by nearby shoppers and receive enquiries on WhatsApp. SiMBBiZ does not handle payments or delivery — you arrange everything directly with the buyer.',
  ctaSignIn: 'Sign in to apply',
  ctaSignUp: 'Create a vendor account',
  applyTitle: 'Vendor application',
  applySubtitle: 'Tell us about your business. Our team reviews every application before stores go live.',
  businessName: 'Business name',
  businessNamePlaceholder: "Amina's Fabrics",
  description: 'Business description',
  descriptionPlaceholder: 'What do you sell? Where are you based?',
  whatsapp: 'WhatsApp number (E.164)',
  whatsappPlaceholder: '+237 6XX XX XX XX',
  phone: 'Phone (optional)',
  email: 'Business email (optional)',
  city: 'City',
  cityPlaceholder: 'Your city',
  area: 'Area / neighbourhood (optional)',
  country: 'Country',
  countryPlaceholder: 'Two-letter code',
  terms: 'I confirm the information above is accurate and I accept the vendor terms.',
  submit: 'Submit application',
  submitting: 'Submitting…',
  successTitle: 'Application received',
  successBody: 'Your vendor application is pending review. We will notify you once it is approved.',
  statusTitle: 'Your vendor application',
  alreadyVendor: 'Your vendor account is active.',
  backHome: 'Back to home',
  genericError: 'Submission failed. Please check the form and try again.',
  studioTitle: 'Open Vendor Studio',
} as const

const PERKS: { icon: IconName; title: string; body: string }[] = [
  { icon: 'store', title: 'Your own storefront', body: 'A shareable store page with your logo, cover, products, posts and status updates.' },
  { icon: 'chat', title: 'Enquiries on WhatsApp', body: 'Buyers reach you directly. You agree price, payment and pickup yourselves.' },
  { icon: 'megaphone', title: 'Reach followers', body: 'Shoppers follow your store and see your new products, reels and statuses first.' },
]

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending review',
  active: 'Active',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

export function VendorOnboardingPage() {
  const { status, isVendor, vendorStatus, permissions, refreshUser } = useAuth()
  const vendor = useVendor()
  const [existing, setExisting] = useState<OnboardingStatus | null>(null)
  const [statusChecked, setStatusChecked] = useState(false)

  const [businessName, setBusinessName] = useState('')
  const [description, setDescription] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [city, setCity] = useState('')
  const [area, setArea] = useState('')
  const [country, setCountry] = useState('CM')
  const [terms, setTerms] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<OnboardingStatus | null>(null)

  // If the account already has a vendor row, show its status instead of the form.
  useEffect(() => {
    if (status !== 'authenticated' || isVendor || !permissions.includes('vendor.onboard')) return
    let cancelled = false
    getOnboardingStatus()
      .then((s) => { if (!cancelled) setExisting(s) })
      .catch(() => { /* 404 = no vendor yet */ })
      .finally(() => { if (!cancelled) setStatusChecked(true) })
    return () => { cancelled = true }
  }, [status, isVendor, permissions])

  const checkingStatus = status === 'authenticated' && !isVendor && permissions.includes('vendor.onboard') && !statusChecked
  if (status === 'loading' || checkingStatus) {
    return <LoadingBlock label="Loading…" />
  }

  const intro = (
    <section className="onboard__intro" aria-labelledby="onboard-title">
      <span className="eyebrow-chip"><Icon name="store" size={14} /> For businesses</span>
      <h1 id="onboard-title">{COPY.landingTitle}</h1>
      <p>{COPY.landingBody}</p>
      <ul className="onboard__perks">
        {PERKS.map((perk) => (
          <li key={perk.title}>
            <span className="onboard__perk-icon"><Icon name={perk.icon} size={18} /></span>
            <span><strong>{perk.title}</strong><small>{perk.body}</small></span>
          </li>
        ))}
      </ul>
    </section>
  )

  if (status === 'anonymous') {
    return (
      <div className="onboard">
        {intro}
        <div className="onboard__panel onboard__panel--center">
          <h2>Get started</h2>
          <p>Sign in or create an account, then tell us about your business.</p>
          <Link to="/auth/sign-up?from=/vendor/onboarding" className="btn btn--primary btn--lg btn--block">{COPY.ctaSignUp}</Link>
          <Link to="/auth/sign-in?from=/vendor/onboarding" className="btn btn--secondary btn--lg btn--block">{COPY.ctaSignIn}</Link>
        </div>
      </div>
    )
  }

  if (!canOpenStore({ status, isVendor, permissions })) {
    return (
      <div className="onboard">
        {intro}
        <div className="onboard__panel onboard__panel--center">
          <h2>Stores can’t be opened from this account</h2>
          <p>Ambassador accounts have every shopping and community feature, but they can’t open a store. Ambassador tools are coming soon.</p>
          <Link to="/" className="btn btn--secondary btn--lg btn--block">Back to Home</Link>
        </div>
      </div>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await submitVendorOnboarding({
        business_name: businessName.trim(),
        ...(description.trim() ? { business_description: description.trim() } : {}),
        contact: {
          ...(whatsapp.trim() ? { whatsapp_e164: whatsapp.trim() } : {}),
          ...(phone.trim() ? { phone: phone.trim() } : {}),
          ...(email.trim() ? { email: email.trim() } : {}),
        },
        location: {
          ...(country.trim() ? { country: country.trim() } : {}),
          ...(city.trim() ? { city: city.trim() } : {}),
          ...(area.trim() ? { area: area.trim() } : {}),
        },
        consents: { terms_accepted: true },
      })
      // The account now owns a vendor + draft store: refresh the session and
      // studio context so every screen knows who owns the store.
      void refreshUser().then(() => vendor.refresh())
      // Re-fetch status so the pending card reflects the server state.
      try {
        setDone(await getOnboardingStatus())
      } catch {
        setDone({ vendor_id: '', status: 'pending', verification_status: 'unverified', certification_status: 'none', submitted_at: new Date().toISOString() })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : COPY.genericError)
    } finally {
      setSubmitting(false)
    }
  }

  const shownStatus = done ?? existing

  return (
    <div className="onboard">
      {intro}
      {isVendor ? (
        <div className="onboard__panel onboard__panel--center">
          <Badge variant="outline">{STATUS_LABELS[vendorStatus ?? 'active'] ?? 'Active'}</Badge>
          <h2>{COPY.alreadyVendor}</h2>
          <p>Manage your stores, products, posts and statuses in the studio.</p>
          <Link to="/vendor" className="btn btn--primary btn--lg btn--block">{COPY.studioTitle}</Link>
        </div>
      ) : shownStatus ? (
        <div className="onboard__panel onboard__panel--center" role="status">
          <Badge variant={shownStatus.status === 'rejected' || shownStatus.status === 'suspended' ? 'danger' : 'outline'}>
            {STATUS_LABELS[shownStatus.status] ?? shownStatus.status}
          </Badge>
          <h2>{done ? COPY.successTitle : COPY.statusTitle}</h2>
          <p>
            {shownStatus.status === 'pending'
              ? 'Your application is awaiting review. You will get a notification as soon as a decision is made — meanwhile you can prepare your store in the studio.'
              : `Verification: ${shownStatus.verification_status} · Certification: ${shownStatus.certification_status}`}
          </p>
          {shownStatus.status === 'active' || shownStatus.status === 'pending'
            ? <Link to="/vendor" className="btn btn--primary btn--lg btn--block">{COPY.studioTitle}</Link>
            : null}
          <Link to="/" className="btn btn--secondary btn--md btn--block">{COPY.backHome}</Link>
        </div>
      ) : (
        <form className="onboard__panel" onSubmit={submit} aria-labelledby="apply-title">
          <header>
            <h2 id="apply-title">{COPY.applyTitle}</h2>
            <p>{COPY.applySubtitle}</p>
          </header>
          <Input label={COPY.businessName} required placeholder={COPY.businessNamePlaceholder} value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
          <Input label={COPY.description} optional placeholder={COPY.descriptionPlaceholder} value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="form-grid">
            <Input label={COPY.whatsapp} required type="tel" inputMode="tel" placeholder={COPY.whatsappPlaceholder} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} hint="Include the country code, starting with +." />
            <Input label={COPY.phone} type="tel" inputMode="tel" placeholder={COPY.whatsappPlaceholder} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <Input label={COPY.email} type="email" optional placeholder="you@business.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div className="form-grid form-grid--3">
            <Input label={COPY.city} required placeholder={COPY.cityPlaceholder} value={city} onChange={(e) => setCity(e.target.value)} />
            <Input label={COPY.area} placeholder="Neighbourhood" value={area} onChange={(e) => setArea(e.target.value)} />
            <Input label={COPY.country} required placeholder={COPY.countryPlaceholder} value={country} maxLength={2} onChange={(e) => setCountry(e.target.value.toUpperCase())} />
          </div>
          <label className="check-row">
            <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} required />
            <span>{COPY.terms}</span>
          </label>
          {error ? <p className="field__error" role="alert">{error}</p> : null}
          <Button type="submit" size="lg" block loading={submitting} disabled={!terms || businessName.trim() === ''}>
            {submitting ? COPY.submitting : COPY.submit}
          </Button>
        </form>
      )}
    </div>
  )
}
