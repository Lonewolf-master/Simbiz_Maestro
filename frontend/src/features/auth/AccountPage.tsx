/**
 * Account page (T11): profile view/edit (display name, locale, public-profile
 * privacy toggle) plus deactivate / delete-request flows with confirmation
 * modals. All actions call the real identity endpoints.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { listMyFollowing, listSaved, listVendorStores } from '../api.ts'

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
  const [stats, setStats] = useState<{ following: number | null; saved: number | null; stores: number | null }>({
    following: null, saved: null, stores: null,
  })

  useEffect(() => {
    let cancelled = false
    listMyFollowing(1, 1)
      .then((data) => { if (!cancelled) setStats((s) => ({ ...s, following: data.pagination.total })) })
      .catch(() => undefined)
    listSaved(1, 1)
      .then((data) => { if (!cancelled) setStats((s) => ({ ...s, saved: data.pagination.total })) })
      .catch(() => undefined)
    if (isVendor) {
      listVendorStores()
        .then((data) => { if (!cancelled) setStats((s) => ({ ...s, stores: data.items.length })) })
        .catch(() => undefined)
    }
    return () => { cancelled = true }
  }, [isVendor])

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
      <div className="page--bare">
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

  return (
    <div className="profile-page">
      {/* Profile cover — mockup style */}
      <div className="profile-cover">
        <div className="cover-glow" />
        <button
          type="button"
          className="settings-button"
          aria-label="Settings"
          onClick={() => document.getElementById('profile-settings')?.scrollIntoView({ behavior: 'smooth' })}
        >
          <Icon name="settings" size={20} />
        </button>
        <div className="profile-identity">
          <span style={{ position: 'relative' }}>
            <span className="large-avatar">
              {user.display_name.slice(0, 2).toUpperCase()}
              <span className="verified-stamp"><Icon name="check" size={10} /></span>
            </span>
          </span>
          <div>
            <span className="member-label">MAESTRO MEMBER</span>
            <h1>{user.display_name}</h1>
            <p>{user.email ?? user.phone}</p>
          </div>
        </div>
        <p className="profile-bio">
          {isVendor ? COPY.vendorBadge : vendorStatus === 'pending' ? COPY.vendorPending : 'Finding the good stuff, one local store at a time.'}
        </p>
        <div className="profile-stats">
          <div><strong>{stats.following ?? '—'}</strong><span>Following</span></div>
          <i />
          <div><strong>{stats.saved ?? '—'}</strong><span>Saved finds</span></div>
          <i />
          <div><strong>{stats.stores ?? '—'}</strong><span>{isVendor ? 'Stores' : 'Collections'}</span></div>
        </div>
      </div>

      {/* Quick menu */}
      <section className="profile-menu-section" style={{ marginTop: 16 }}>
        <div className="section-heading">
          <h2 style={{ fontSize: 15 }}>Your space</h2>
          <span>PERSONAL</span>
        </div>
        <nav className="profile-menu" aria-label="Account shortcuts">
          <Link to="/saved" className="profile-menu__link">
            <span className="menu-icon"><Icon name="bookmark" size={17} /></span>
            <span><strong>Saved finds</strong><small>{stats.saved !== null ? `${stats.saved} items tucked away` : 'Products you bookmarked'}</small></span>
            <Icon name="chevron-right" size={16} />
          </Link>
          {isVendor ? (
            <Link to="/vendor" className="profile-menu__link">
              <span className="menu-icon"><Icon name="store" size={17} /></span>
              <span><strong>My store</strong><small>Manage your vendor space</small></span>
              <Icon name="chevron-right" size={16} />
            </Link>
          ) : (
            <Link to="/vendor/onboarding" className="profile-menu__link">
              <span className="menu-icon"><Icon name="store" size={17} /></span>
              <span><strong>My store</strong><small>Set up your vendor space</small></span>
              <Icon name="chevron-right" size={16} />
            </Link>
          )}
          <Link to="/updates" className="profile-menu__link">
            <span className="menu-icon"><Icon name="bell" size={17} /></span>
            <span><strong>Updates & notifications</strong><small>Comments, follows and replies</small></span>
            <Icon name="chevron-right" size={16} />
          </Link>
          <button
            type="button"
            className="profile-menu__link"
            style={{ width: '100%', textAlign: 'left' }}
            onClick={() => toast('Support is coming soon — reach us via any store’s WhatsApp.', 'info')}
          >
            <span className="menu-icon"><Icon name="help" size={17} /></span>
            <span><strong>Help & support</strong><small>We’re here to help</small></span>
            <Icon name="chevron-right" size={16} />
          </button>
        </nav>
      </section>

      {/* Vendor promo */}
      <button
        type="button"
        className="profile-promo"
        onClick={() => navigate(isVendor ? '/vendor' : '/vendor/onboarding')}
      >
        <Icon name="sparkles" size={18} />
        <span>
          <strong>Make your business move.</strong>
          <small>Explore tools for local vendors.</small>
        </span>
        <Icon name="arrow-right" size={17} />
      </button>

      {/* Profile form */}
      <form id="profile-settings" onSubmit={submit} className="stack" style={{ gap: '1.25rem', marginTop: 18 }}>
        <section aria-label={COPY.profileSection}>
          <div className="section-heading" style={{ marginBottom: 10 }}>
            <h2 style={{ fontSize: 15 }}>{COPY.profileSection}</h2>
            <span>PROFILE</span>
          </div>
          <div className="profile-menu" style={{ padding: '4px 13px' }}>
            <div style={{ padding: '10px 0' }}>
              <Input
                label={COPY.displayNameLabel}
                autoComplete="name"
                required
                value={displayName}
                onChange={(e) => { setDisplayName(e.target.value); setDirty(true) }}
              />
            </div>
            <div className="row row--wrap" style={{ gap: '1rem', paddingBottom: '10px' }}>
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
        </section>

        <section aria-label={COPY.privacySection}>
          <div className="section-heading" style={{ marginBottom: 10 }}>
            <h2 style={{ fontSize: 15 }}>{COPY.privacySection}</h2>
            <span>PRIVACY</span>
          </div>
          <div className="profile-menu">
            <div className="row row--between" style={{ padding: '12px 13px', gap: '1rem' }}>
              <div>
                <strong style={{ fontSize: 12 }}>{COPY.publicProfileLabel}</strong>
                <p className="card__subtitle" style={{ marginTop: '0.25rem', maxWidth: '30rem', fontSize: 10 }}>{COPY.publicProfileHint}</p>
              </div>
              <input
                type="checkbox"
                checked={publicProfile}
                onChange={(e) => { setPublicProfile(e.target.checked); setDirty(true) }}
                aria-label={COPY.publicProfileLabel}
                style={{ width: '1.25rem', height: '1.25rem', accentColor: '#7900ff' }}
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

      <section aria-label={COPY.dangerSection} style={{ marginTop: 18 }}>
        <div className="section-heading" style={{ marginBottom: 10 }}>
          <h2 style={{ fontSize: 15 }}>{COPY.dangerSection}</h2>
          <span>DANGER</span>
        </div>
        <div className="profile-menu">
          <div className="row row--wrap" style={{ padding: '12px 13px', gap: '0.75rem' }}>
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

      <p className="app-version">SIMBIZ MAESTRO · WEB</p>
    </div>
  )
}
