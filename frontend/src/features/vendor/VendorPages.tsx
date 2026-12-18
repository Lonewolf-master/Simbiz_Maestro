/**
 * Vendor area entry points (T11).
 * - `/vendor/onboarding`: public landing + application form. Submits the real
 *   POST /vendor/onboarding (creates pending vendor + draft main store).
 *   Auth required — anonymous users are sent to sign-in first.
 * - `/vendor/*` studio routes are guarded by RequireVendor and render a
 *   placeholder until T12 builds the vendor dashboard.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Card, Badge } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Input } from '../../components/FormControls.tsx'
import { ComingSoonState, LoadingBlock } from '../../components/Feedback.tsx'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth.tsx'
import { getOnboardingStatus, submitVendorOnboarding } from '../api.ts'
import type { OnboardingStatus } from '../api.ts'

const COPY = {
  landingTitle: 'Sell on Simbiz',
  landingBody:
    'List your products, get discovered by shoppers across Cameroon, and receive customer enquiries on WhatsApp. Simbiz does not handle payments or delivery — you arrange everything directly with the buyer.',
  ctaSignIn: 'Sign in to apply',
  ctaSignUp: 'Create a vendor account',
  applyTitle: 'Vendor application',
  applySubtitle: 'Tell us about your business. Our team reviews every application before stores go live.',
  businessName: 'Business name',
  businessNamePlaceholder: "Amina's Fabrics",
  description: 'Business description',
  descriptionPlaceholder: 'What do you sell? Where are you based?',
  whatsapp: 'WhatsApp number (E.164)',
  whatsappPlaceholder: '+237600000000',
  phone: 'Phone (optional)',
  email: 'Business email (optional)',
  city: 'City',
  cityPlaceholder: 'Douala',
  area: 'Area / neighbourhood (optional)',
  country: 'Country',
  countryPlaceholder: 'Cameroon (CM)',
  terms: 'I confirm the information above is accurate and I accept the vendor terms.',
  submit: 'Submit application',
  submitting: 'Submitting…',
  successTitle: 'Application received',
  successBody: 'Your vendor application is pending review. We will notify you once it is approved.',
  statusTitle: 'Your vendor application',
  alreadyVendor: 'Your vendor account is active.',
  backHome: 'Back to home',
  genericError: 'Submission failed. Please check the form and try again.',
  studioTitle: 'Vendor studio',
  studioBody:
    'Store management, product listings, and analytics arrive with the vendor milestone (T12). This area is reserved so vendor URLs stay stable.',
} as const

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending review',
  active: 'Active',
  rejected: 'Rejected',
  suspended: 'Suspended',
}

export function VendorOnboardingPage() {
  const { status, isVendor, vendorStatus } = useAuth()
  const [existing, setExisting] = useState<OnboardingStatus | null>(null)
  const [loadingStatus, setLoadingStatus] = useState(false)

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
    if (status !== 'authenticated' || isVendor) return
    let cancelled = false
    setLoadingStatus(true)
    getOnboardingStatus()
      .then((s) => { if (!cancelled) setExisting(s) })
      .catch(() => { /* 404 = no vendor yet */ })
      .finally(() => { if (!cancelled) setLoadingStatus(false) })
    return () => { cancelled = true }
  }, [status, isVendor])

  if (status === 'loading' || loadingStatus) {
    return <div className="page"><LoadingBlock label="Loading…" /></div>
  }

  if (status === 'anonymous') {
    return (
      <div className="page" style={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}>
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center', maxWidth: '26rem' }}>
            <h1>{COPY.landingTitle}</h1>
            <p className="muted" style={{ lineHeight: 1.6 }}>{COPY.landingBody}</p>
            <div className="row" style={{ gap: '0.75rem' }}>
              <Link to="/auth/sign-in" className="btn btn--primary btn--lg">{COPY.ctaSignIn}</Link>
              <Link to="/auth/sign-up" className="btn btn--secondary btn--lg">{COPY.ctaSignUp}</Link>
            </div>
          </div>
        </Card>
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
    <div className="page" style={{ maxWidth: '42rem' }}>
      {isVendor ? (
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <Badge variant="primary">{STATUS_LABELS[vendorStatus ?? 'active'] ?? 'Active'}</Badge>
            <h1>{COPY.alreadyVendor}</h1>
            <p className="muted">{COPY.landingBody}</p>
            <Link to="/vendor" className="btn btn--primary btn--lg">{COPY.studioTitle}</Link>
          </div>
        </Card>
      ) : shownStatus ? (
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <Badge variant={shownStatus.status === 'active' ? 'primary' : 'accent'}>
              {STATUS_LABELS[shownStatus.status] ?? shownStatus.status}
            </Badge>
            <h1>{COPY.statusTitle}</h1>
            <p className="muted" style={{ lineHeight: 1.6 }}>
              {shownStatus.status === 'pending'
                ? 'Your application was submitted and is awaiting review. We will notify you once a decision is made.'
                : `Verification: ${shownStatus.verification_status} · Certification: ${shownStatus.certification_status}`}
            </p>
            <Link to="/" className="btn btn--secondary btn--md">{COPY.backHome}</Link>
          </div>
        </Card>
      ) : (
        <div className="stack" style={{ gap: '1.5rem' }}>
          <header>
            <h1>{COPY.applyTitle}</h1>
            <p className="muted" style={{ marginTop: '0.25rem' }}>{COPY.applySubtitle}</p>
          </header>
          <Card>
            <form className="card__body stack" style={{ gap: '1rem' }} onSubmit={submit}>
              <Input label={COPY.businessName} required placeholder={COPY.businessNamePlaceholder} value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
              <Input label={COPY.description} optional placeholder={COPY.descriptionPlaceholder} value={description} onChange={(e) => setDescription(e.target.value)} />
              <div className="row row--wrap" style={{ gap: '1rem' }}>
                <div style={{ flex: '1 1 14rem' }}>
                  <Input label={COPY.whatsapp} required placeholder={COPY.whatsappPlaceholder} value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
                </div>
                <div style={{ flex: '1 1 14rem' }}>
                  <Input label={COPY.phone} optional placeholder="+237 6XX XX XX XX" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
              </div>
              <Input label={COPY.email} type="email" optional placeholder="you@business.cm" value={email} onChange={(e) => setEmail(e.target.value)} />
              <div className="row row--wrap" style={{ gap: '1rem' }}>
                <div style={{ flex: '1 1 10rem' }}>
                  <Input label={COPY.city} required placeholder={COPY.cityPlaceholder} value={city} onChange={(e) => setCity(e.target.value)} />
                </div>
                <div style={{ flex: '1 1 10rem' }}>
                  <Input label={COPY.area} optional placeholder="Akwa, Bonanjo…" value={area} onChange={(e) => setArea(e.target.value)} />
                </div>
                <div style={{ flex: '1 1 8rem' }}>
                  <Input label={COPY.country} required placeholder={COPY.countryPlaceholder} value={country} onChange={(e) => setCountry(e.target.value)} />
                </div>
              </div>
              <label className="row small" style={{ gap: '0.5rem', cursor: 'pointer', alignItems: 'flex-start' }}>
                <input
                  type="checkbox"
                  checked={terms}
                  onChange={(e) => setTerms(e.target.checked)}
                  required
                  style={{ marginTop: '0.2rem', width: '1.1rem', height: '1.1rem', accentColor: 'var(--color-primary)' }}
                />
                <span>{COPY.terms}</span>
              </label>
              {error ? <p className="field__error" role="alert">{error}</p> : null}
              <Button type="submit" size="lg" loading={submitting} disabled={!terms || businessName.trim() === ''}>
                {submitting ? COPY.submitting : COPY.submit}
              </Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  )
}

/** Guarded vendor studio — placeholder until T12. */
export function VendorStudioPage() {
  return (
    <div className="page">
      <ComingSoonState icon="store" title={COPY.studioTitle} description={COPY.studioBody} />
    </div>
  )
}
