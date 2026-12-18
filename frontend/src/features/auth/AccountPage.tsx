/**
 * Account page (T11): profile view/edit (display name, locale, public-profile
 * privacy toggle) plus deactivate / delete-request flows with confirmation
 * modals. All actions call the real identity endpoints.
 */

import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Avatar, Badge } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { SectionHeader } from '../../components/Navigation.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth.tsx'

const COPY = {
  title: 'Account',
  profileSection: 'Profile',
  displayNameLabel: 'Display name',
  localeLabel: 'Language',
  localeEn: 'English',
  localeFr: 'Français',
  privacySection: 'Privacy',
  publicProfileLabel: 'Public profile',
  publicProfileHint: 'When off, your public profile page is hidden from other users.',
  save: 'Save changes',
  saving: 'Saving…',
  saved: 'Profile updated.',
  emailLabel: 'Email',
  phoneLabel: 'Phone',
  memberSince: 'Member since',
  vendorBadge: 'Vendor',
  vendorPending: 'Vendor application pending',
  dangerSection: 'Danger zone',
  deactivate: 'Deactivate account',
  deactivateTitle: 'Deactivate your account?',
  deactivateBody:
    'Your account will be deactivated and you will be signed out on all devices. You can contact support to reactivate it later.',
  deactivateConfirm: 'Deactivate',
  deleteTitle: 'Delete your account?',
  deleteBody:
    'This requests permanent deletion of your account. Your personal data will be anonymized and removed per the retention policy. This cannot be undone.',
  deleteConfirm: 'Delete my account',
  cancel: 'Cancel',
  working: 'Working…',
  genericError: 'Something went wrong. Please try again.',
  signInPrompt: 'Sign in to manage your account.',
  signInCta: 'Sign in',
} as const

function ConfirmAction({
  triggerLabel,
  triggerVariant = 'ghost',
  title,
  body,
  confirmLabel,
  danger = false,
  onConfirm,
}: {
  triggerLabel: string
  triggerVariant?: 'ghost' | 'danger'
  title: string
  body: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => Promise<void>
}) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const { toast } = useToast()

  const confirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
      setOpen(false)
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.genericError, 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button variant={triggerVariant} onClick={() => setOpen(true)}>
        {triggerLabel}
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>
              {COPY.cancel}
            </Button>
            <Button variant={danger ? 'danger' : 'primary'} onClick={confirm} loading={busy}>
              {busy ? COPY.working : confirmLabel}
            </Button>
          </>
        }
      >
        <p className="muted" style={{ lineHeight: 1.6 }}>{body}</p>
      </Modal>
    </>
  )
}

export function AccountPage() {
  const { status, user, isVendor, vendorStatus, logout, updateMe, deactivate, deleteAccount } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [displayName, setDisplayName] = useState(user?.display_name ?? '')
  const [locale, setLocale] = useState<'en' | 'fr'>((user?.locale === 'fr' ? 'fr' : 'en'))
  const [publicProfile, setPublicProfile] = useState(user?.privacy?.public_profile !== false)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  // Re-sync local form state if the user object changes (e.g. after refresh).
  const [syncedFor, setSyncedFor] = useState(user?.id)
  if (user && syncedFor !== user.id) {
    setSyncedFor(user.id)
    setDisplayName(user.display_name)
    setLocale(user.locale === 'fr' ? 'fr' : 'en')
    setPublicProfile(user.privacy?.public_profile !== false)
    setDirty(false)
  }

  if (status === 'anonymous') {
    return (
      <div className="page">
        <div className="card">
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <h1>{COPY.title}</h1>
            <p className="muted">{COPY.signInPrompt}</p>
            <Link to="/auth/sign-in" className="btn btn--primary btn--lg">{COPY.signInCta}</Link>
          </div>
        </div>
      </div>
    )
  }

  if (!user) return null

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      await updateMe({
        display_name: displayName.trim(),
        locale,
        privacy: { ...(user.privacy ?? {}), public_profile: publicProfile },
      })
      setDirty(false)
      toast(COPY.saved, 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.genericError, 'error')
    } finally {
      setSaving(false)
    }
  }

  const memberSince = user.created_at ? new Date(user.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '—'

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header className="row" style={{ gap: '1rem' }}>
        <Avatar name={user.display_name} size={56} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1 style={{ fontSize: 'var(--text-2xl)' }}>{COPY.title}</h1>
          <p className="muted small">
            {user.email ?? user.phone} · {COPY.memberSince} {memberSince}
          </p>
        </div>
        {isVendor ? <Badge variant="primary">{COPY.vendorBadge}</Badge> : vendorStatus === 'pending' ? <Badge variant="accent">{COPY.vendorPending}</Badge> : null}
      </header>

      <form onSubmit={submit} className="stack" style={{ gap: '1.5rem' }}>
        <section aria-label={COPY.profileSection}>
          <SectionHeader title={COPY.profileSection} />
          <div className="card">
            <div className="card__body stack" style={{ gap: '1rem' }}>
              <Input
                label={COPY.displayNameLabel}
                autoComplete="name"
                required
                value={displayName}
                onChange={(e) => { setDisplayName(e.target.value); setDirty(true) }}
              />
              <div className="row row--wrap" style={{ gap: '1rem' }}>
                <div style={{ flex: '1 1 12rem' }}>
                  <Select
                    label={COPY.localeLabel}
                    value={locale}
                    onChange={(e) => { setLocale(e.target.value === 'fr' ? 'fr' : 'en'); setDirty(true) }}
                  >
                    <option value="en">{COPY.localeEn}</option>
                    <option value="fr">{COPY.localeFr}</option>
                  </Select>
                </div>
                <div style={{ flex: '1 1 12rem' }}>
                  <span className="field__label">{COPY.emailLabel}</span>
                  <p className="muted" style={{ padding: '0.5rem 0' }}>{user.email ?? '—'}</p>
                </div>
                <div style={{ flex: '1 1 12rem' }}>
                  <span className="field__label">{COPY.phoneLabel}</span>
                  <p className="muted" style={{ padding: '0.5rem 0' }}>{user.phone ?? '—'}</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section aria-label={COPY.privacySection}>
          <SectionHeader title={COPY.privacySection} />
          <div className="card">
            <div className="card__body row row--between" style={{ gap: '1rem' }}>
              <div>
                <strong>{COPY.publicProfileLabel}</strong>
                <p className="card__subtitle" style={{ marginTop: '0.25rem', maxWidth: '30rem' }}>{COPY.publicProfileHint}</p>
              </div>
              <input
                type="checkbox"
                checked={publicProfile}
                onChange={(e) => { setPublicProfile(e.target.checked); setDirty(true) }}
                aria-label={COPY.publicProfileLabel}
                style={{ width: '1.25rem', height: '1.25rem', accentColor: 'var(--color-primary)' }}
              />
            </div>
          </div>
        </section>

        <div className="row" style={{ gap: '0.75rem' }}>
          <Button type="submit" loading={saving} disabled={!dirty && !saving}>
            {saving ? COPY.saving : COPY.save}
          </Button>
          <Button variant="secondary" onClick={() => logout().then(() => navigate('/', { replace: true }))}>
            Sign out
          </Button>
        </div>
      </form>

      <section aria-label={COPY.dangerSection}>
        <SectionHeader title={COPY.dangerSection} />
        <div className="card">
          <div className="card__body row row--wrap" style={{ gap: '0.75rem' }}>
            <ConfirmAction
              triggerLabel={COPY.deactivate}
              title={COPY.deactivateTitle}
              body={COPY.deactivateBody}
              confirmLabel={COPY.deactivateConfirm}
              onConfirm={deactivate}
            />
            <ConfirmAction
              triggerLabel="Delete account"
              triggerVariant="danger"
              title={COPY.deleteTitle}
              body={COPY.deleteBody}
              confirmLabel={COPY.deleteConfirm}
              danger
              onConfirm={deleteAccount}
            />
          </div>
        </div>
      </section>
    </div>
  )
}
