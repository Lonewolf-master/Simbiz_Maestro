/**
 * Profile & settings (`/account`, `?section=`), organised like a messaging
 * app's settings: a profile header (photo, name, counts) and a list of
 * sections. Phones show the list, then one section at a time; tablets and
 * desktops show the list and the open section side by side.
 *
 * Social model (DEC-0029): people follow and like *stores* and their
 * products/posts — never other people — so a shopper's profile shows what
 * they follow and save, and vendors see their stores' followers in Studio.
 *
 * Sections: Edit profile · Privacy · Security (password, devices) ·
 * Notifications · Appearance (themes) · Accessibility · Following ·
 * Help · Account (sign out, deactivate, delete).
 */

import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '../../components/Button.tsx'
import { Input, Select } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { Icon, type IconName } from '../../components/icons.tsx'
import { Avatar, EmptyBlock } from '../../components/ui.tsx'
import { compactNumber, timeAgo } from '../../components/format.ts'
import { useToast } from '../../components/toast-context.ts'
import { ApiError, getStoredRefreshToken } from '../../app/api.ts'
import { useAuth, useCanOpenStore } from '../../app/auth-context.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { qk, queryClient } from '../../app/query.ts'
import { THEMES, usePreferences, type TextScale } from '../../app/theme.ts'
import { useInfiniteFeed } from '../../app/use-infinite-feed.ts'
import { InfiniteSentinel } from '../../app/infinite.tsx'
import { apiGet, apiPut } from '../../app/api.ts'
import {
  changePassword,
  listMyFollowing,
  listSaved,
  listSessions,
  revokeOtherSessions,
  revokeSession,
  setAvatar,
  uploadMediaFile,
} from '../api.ts'
import type { FollowedStore } from '../types.ts'

type Section = 'profile' | 'privacy' | 'security' | 'notifications' | 'appearance' | 'accessibility' | 'following' | 'help' | 'account'

const SECTIONS: { id: Section; label: string; hint: string; icon: IconName }[] = [
  { id: 'profile', label: 'Edit profile', hint: 'Name, photo, language', icon: 'user' },
  { id: 'privacy', label: 'Privacy', hint: 'Public profile visibility', icon: 'lock' },
  { id: 'security', label: 'Security', hint: 'Password and signed-in devices', icon: 'shield' },
  { id: 'notifications', label: 'Notifications', hint: 'What we tell you about', icon: 'bell' },
  { id: 'appearance', label: 'Appearance', hint: 'Themes', icon: 'palette' },
  { id: 'accessibility', label: 'Accessibility', hint: 'Text size, motion, video', icon: 'accessibility' },
  { id: 'following', label: 'Following', hint: 'Stores you follow', icon: 'store-front' },
  { id: 'help', label: 'Help & about', hint: 'How SiMBBiZ works', icon: 'info' },
  { id: 'account', label: 'Account', hint: 'Sign out, deactivate, delete', icon: 'settings' },
]

const NOTIFICATION_TYPES: { types: string[]; label: string; hint: string }[] = [
  { types: ['store.new_product'], label: 'New products', hint: 'When a store you follow publishes a product' },
  { types: ['store.new_post'], label: 'Store posts', hint: 'When a store you follow shares a post' },
  { types: ['product.liked', 'post.liked'], label: 'Likes', hint: 'When shoppers like your store’s products or posts' },
  { types: ['product.comment_created', 'post_comment'], label: 'Comments', hint: 'Comments on your store’s products and posts' },
  { types: ['product.review_created', 'store.review_created'], label: 'Reviews', hint: 'New reviews of your store and products' },
  { types: ['store.followed'], label: 'New followers', hint: 'When someone follows your store' },
  { types: ['vendor.approved', 'vendor.application_received', 'store.live'], label: 'Store status', hint: 'Application, approval and go-live updates' },
]

interface NotificationPreferences {
  in_app?: boolean
  disabled_types?: string[]
}

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={`toggle-row${disabled ? ' toggle-row--disabled' : ''}`}>
      <span className="toggle-row__text">
        <strong>{label}</strong>
        {hint ? <small>{hint}</small> : null}
      </span>
      <input type="checkbox" role="switch" className="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
    </label>
  )
}

function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section className="settings-panel" aria-labelledby="settings-panel-title">
      <header className="settings-panel__head">
        <h2 id="settings-panel-title">{title}</h2>
        {description ? <p>{description}</p> : null}
      </header>
      {children}
    </section>
  )
}

function ProfileHeader() {
  const { user, refreshUser } = useAuth()
  const vendor = useVendor()
  const { toast } = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const following = useQuery({ queryKey: [...qk.following, 'count'], queryFn: () => listMyFollowing(1, 1) })
  const saved = useQuery({ queryKey: [...qk.saved, 'count'], queryFn: () => listSaved(1, 1) })

  if (user === null) return null

  const pick = async (file: File | undefined) => {
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      toast('Use a JPG, PNG or WebP photo up to 10 MB.', 'error')
      return
    }
    setBusy(true)
    setPreview(URL.createObjectURL(file))
    try {
      const media = await uploadMediaFile(file, '', 'image')
      await setAvatar(media.id)
      await refreshUser()
      setPending(media.status !== 'approved')
      toast(media.status === 'approved' ? 'Profile photo updated.' : 'Photo uploaded — it will show to others once approved.', 'success')
    } catch (err) {
      setPreview(null)
      toast(err instanceof ApiError ? err.message : 'Could not update your photo.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const removePhoto = async () => {
    setBusy(true)
    try {
      await setAvatar(null)
      await refreshUser()
      setPreview(null)
      setPending(false)
    } catch {
      toast('Could not remove your photo.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const photo = preview ?? user.avatar_url ?? null
  return (
    <header className="profile-head">
      <div className="profile-head__photo">
        <button type="button" className="profile-photo" onClick={() => input.current?.click()} disabled={busy} aria-label="Change profile photo">
          <Avatar name={user.display_name} src={photo} size={104} />
          <span className="profile-photo__badge">{busy ? <span className="spinner spinner--sm" /> : <Icon name="camera" size={16} />}</span>
        </button>
        <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = '' }} />
        {photo ? <button type="button" className="text-btn text-sm" onClick={() => void removePhoto()} disabled={busy}>Remove photo</button> : null}
        {pending ? <small className="profile-head__pending"><Icon name="clock" size={12} /> Awaiting review</small> : null}
      </div>
      <div className="profile-head__info">
        <h1>{user.display_name}</h1>
        <p className="text-muted">{user.email ?? user.phone ?? ''}</p>
        <p className="text-faint text-sm">Member since {new Date(user.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
        <dl className="profile-stats">
          <Link to="/account?section=following">
            <dt>Following</dt>
            <dd className="nums">{compactNumber(following.data?.pagination.total ?? 0)}</dd>
          </Link>
          <Link to="/saved">
            <dt>Saved</dt>
            <dd className="nums">{compactNumber(saved.data?.pagination.total ?? 0)}</dd>
          </Link>
          {vendor.isVendor ? (
            <Link to="/vendor/stores">
              <dt>{vendor.stores.length === 1 ? 'Store' : 'Stores'}</dt>
              <dd className="nums">{vendor.stores.length}</dd>
            </Link>
          ) : null}
        </dl>
      </div>
    </header>
  )
}

function ProfileSection() {
  const { user, updateMe } = useAuth()
  const { toast } = useToast()
  const [displayName, setDisplayName] = useState(user?.display_name ?? '')
  const [locale, setLocale] = useState<'en' | 'fr'>(user?.locale === 'fr' ? 'fr' : 'en')
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      await updateMe({ display_name: displayName.trim(), locale })
      toast('Profile updated.', 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save your profile.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Panel title="Edit profile" description="Tap your photo above to change it.">
      <form className="settings-form" onSubmit={submit}>
        <Input label="Display name" required maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
        <Input label="Email" value={user?.email ?? ''} disabled hint="Contact support to change your sign-in email." />
        <Select label="Language" value={locale} onChange={(event) => setLocale(event.target.value === 'fr' ? 'fr' : 'en')}>
          <option value="en">English</option>
          <option value="fr">Français</option>
        </Select>
        <div><Button type="submit" loading={saving} disabled={displayName.trim() === ''}>Save changes</Button></div>
      </form>
    </Panel>
  )
}

function PrivacySection() {
  const { user, updateMe } = useAuth()
  const { toast } = useToast()
  const publicProfile = user?.privacy?.public_profile !== false
  const save = async (value: boolean) => {
    try {
      await updateMe({ privacy: { ...(user?.privacy ?? {}), public_profile: value } })
      toast(value ? 'Your profile is public.' : 'Your profile is hidden.', 'success')
    } catch {
      toast('Could not update privacy.', 'error')
    }
  }
  return (
    <Panel title="Privacy" description="SiMBBiZ never shows your email or phone to stores or other shoppers.">
      <div className="settings-group">
        <Toggle checked={publicProfile} onChange={(value) => void save(value)} label="Public profile" hint="When off, your name is hidden on reviews and comments pages that link to your profile." />
      </div>
      <p className="form-note"><Icon name="info" size={14} /> Recently viewed products are stored only on this device.</p>
    </Panel>
  )
}

function SecuritySection() {
  const { adoptTokens } = useAuth()
  const { toast } = useToast()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const sessions = useQuery({ queryKey: qk.sessions, queryFn: () => listSessions(getStoredRefreshToken()) })

  const password = useMutation({
    mutationFn: () => changePassword(current, next),
    onSuccess: async ({ tokens }) => {
      await adoptTokens(tokens)
      setCurrent(''); setNext(''); setConfirm('')
      void queryClient.invalidateQueries({ queryKey: qk.sessions })
      toast('Password changed. Other devices were signed out.', 'success')
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : 'Could not change your password.'),
  })
  const others = useMutation({
    mutationFn: () => revokeOtherSessions(getStoredRefreshToken() ?? ''),
    onSuccess: ({ revoked }) => { void queryClient.invalidateQueries({ queryKey: qk.sessions }); toast(`Signed out ${revoked} other ${revoked === 1 ? 'device' : 'devices'}.`, 'success') },
    onError: () => toast('Could not sign out other devices.', 'error'),
  })
  const single = useMutation({
    mutationFn: revokeSession,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: qk.sessions }),
    onError: () => toast('Could not sign out that device.', 'error'),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (next.length < 8) { setError('Use at least 8 characters.'); return }
    if (next !== confirm) { setError('The new passwords do not match.'); return }
    password.mutate()
  }

  const deviceName = (agent: string | null) => {
    if (!agent) return 'Unknown device'
    const browser = /Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : 'Browser'
    const os = /Android/.test(agent) ? 'Android' : /iPhone|iPad/.test(agent) ? 'iOS' : /Windows/.test(agent) ? 'Windows' : /Mac OS/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : ''
    return os ? `${browser} on ${os}` : browser
  }

  const items = sessions.data?.items ?? []
  return (
    <Panel title="Security" description="Keep your account safe.">
      <form className="settings-form" onSubmit={submit}>
        <h3 className="settings-sub">Change password</h3>
        <Input label="Current password" type="password" autoComplete="current-password" required value={current} onChange={(event) => setCurrent(event.target.value)} />
        <Input label="New password" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(event) => setNext(event.target.value)} hint="At least 8 characters. Changing it signs out your other devices." />
        <Input label="Confirm new password" type="password" autoComplete="new-password" required value={confirm} onChange={(event) => setConfirm(event.target.value)} />
        {error ? <p className="form-note form-note--error" role="alert">{error}</p> : null}
        <div><Button type="submit" loading={password.isPending} disabled={!current || !next || !confirm}>Update password</Button></div>
      </form>

      <div className="settings-block">
        <div className="settings-block__head">
          <h3 className="settings-sub">Signed-in devices</h3>
          {items.filter((item) => !item.current).length > 0 ? (
            <button type="button" className="btn btn--secondary btn--sm" disabled={others.isPending} onClick={() => others.mutate()}>Sign out others</button>
          ) : null}
        </div>
        {sessions.isPending ? (
          <p className="text-muted text-sm">Loading devices…</p>
        ) : (
          <ul className="device-list">
            {items.map((session) => (
              <li key={session.id} className="device">
                <span className="device__icon"><Icon name={/Android|iPhone|iPad|Mobile/.test(session.user_agent ?? '') ? 'smartphone' : 'monitor'} size={18} /></span>
                <span className="device__main">
                  <strong>{deviceName(session.user_agent)}{session.current ? <span className="chip chip--published">This device</span> : null}</strong>
                  <small>Signed in {timeAgo(session.created_at)}</small>
                </span>
                {!session.current ? (
                  <button type="button" className="btn btn--ghost btn--sm" disabled={single.isPending} onClick={() => single.mutate(session.id)}>Sign out</button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  )
}

function NotificationsSection() {
  const { toast } = useToast()
  const prefs = useQuery({
    queryKey: [...qk.notifications, 'preferences'],
    queryFn: () => apiGet<{ preferences: NotificationPreferences }>('/users/me/notification-preferences'),
  })
  const save = useMutation({
    mutationFn: (next: NotificationPreferences) => apiPut<{ preferences: NotificationPreferences }>('/users/me/notification-preferences', { preferences: next }),
    onSuccess: (data) => queryClient.setQueryData([...qk.notifications, 'preferences'], data),
    onError: () => toast('Could not save notification settings.', 'error'),
  })
  const current = prefs.data?.preferences ?? {}
  const inApp = current.in_app !== false
  const disabled = new Set(current.disabled_types ?? [])

  const setGroup = (types: string[], on: boolean) => {
    const next = new Set(disabled)
    for (const type of types) {
      if (on) next.delete(type)
      else next.add(type)
    }
    save.mutate({ ...current, disabled_types: [...next] })
  }

  return (
    <Panel title="Notifications" description="Choose what appears on your Notifications page.">
      {prefs.isPending ? <p className="text-muted text-sm">Loading…</p> : (
        <div className="settings-group">
          <Toggle checked={inApp} onChange={(value) => save.mutate({ ...current, in_app: value })} label="All notifications" hint="Turn off to pause every in-app notification." />
          {NOTIFICATION_TYPES.map((group) => (
            <Toggle
              key={group.label}
              checked={inApp && group.types.every((type) => !disabled.has(type))}
              disabled={!inApp}
              onChange={(value) => setGroup(group.types, value)}
              label={group.label}
              hint={group.hint}
            />
          ))}
        </div>
      )}
    </Panel>
  )
}

function AppearanceSection() {
  const { prefs, update } = usePreferences()
  return (
    <Panel title="Appearance" description="Applies to this device, including Vendor Studio.">
      <div className="theme-grid" role="radiogroup" aria-label="Theme">
        {THEMES.map((theme) => (
          <button
            key={theme.id}
            type="button"
            role="radio"
            aria-checked={prefs.theme === theme.id}
            className={`theme-card${prefs.theme === theme.id ? ' active' : ''}`}
            onClick={() => update({ theme: theme.id })}
          >
            <span className="theme-card__preview" style={{ background: theme.swatch[0] }} aria-hidden="true">
              <span style={{ background: theme.swatch[1] }} />
              <span style={{ background: theme.swatch[1] }} />
              <i style={{ background: theme.swatch[2] }} />
            </span>
            <span className="theme-card__text">
              <strong>{theme.label}</strong>
              <small>{theme.description}</small>
            </span>
            {prefs.theme === theme.id ? <Icon name="check-circle" size={18} /> : null}
          </button>
        ))}
      </div>
    </Panel>
  )
}

function AccessibilitySection() {
  const { prefs, update } = usePreferences()
  const scales: { id: TextScale; label: string }[] = [
    { id: 'default', label: 'Default' },
    { id: 'large', label: 'Large' },
    { id: 'larger', label: 'Larger' },
  ]
  return (
    <Panel title="Accessibility" description="SiMBBiZ follows WCAG 2.2 AA contrast and supports keyboard and screen-reader use.">
      <div className="settings-block">
        <h3 className="settings-sub">Text size</h3>
        <div className="segmented" role="radiogroup" aria-label="Text size">
          {scales.map((scale) => (
            <button key={scale.id} type="button" role="radio" aria-checked={prefs.textScale === scale.id} aria-selected={prefs.textScale === scale.id} onClick={() => update({ textScale: scale.id })}>
              {scale.label}
            </button>
          ))}
        </div>
        <p className="text-preview">The quick brown fox jumps over the lazy dog.</p>
      </div>
      <div className="settings-group">
        <Toggle checked={prefs.reduceMotion} onChange={(value) => update({ reduceMotion: value })} label="Reduce motion" hint="Minimises animations and smooth scrolling." />
        <Toggle checked={prefs.autoplayVideo} onChange={(value) => update({ autoplayVideo: value })} label="Autoplay videos" hint="Reels and statuses start playing automatically (muted)." />
      </div>
    </Panel>
  )
}

function FollowingSection() {
  const feed = useInfiniteFeed<FollowedStore>({
    queryKey: [...qk.following, 'list'],
    fetchPage: (page) => listMyFollowing(page, 20),
  })
  return (
    <Panel title="Following" description="You follow stores, not people. Their new products and posts appear in Updates.">
      {feed.isPending ? <p className="text-muted text-sm">Loading…</p> : feed.items.length === 0 ? (
        <EmptyBlock icon="store" title="Not following any store yet" action={<Link to="/explore?tab=stores" className="btn btn--secondary btn--sm">Discover stores</Link>} />
      ) : (
        <ul className="settings-list">
          {feed.items.map((store) => (
            <li key={store.store_id}>
              <Link to={`/store/${store.slug}`} className="settings-row">
                <Avatar name={store.name} src={store.logo_url} size={40} />
                <span className="settings-row__text"><strong>{store.name}</strong><small>Following since {new Date(store.followed_at).toLocaleDateString()}</small></span>
                <Icon name="chevron-right" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      <InfiniteSentinel hasNextPage={feed.hasNextPage} isFetchingNextPage={feed.isFetchingNextPage} fetchNextPage={feed.fetchNextPage} />
    </Panel>
  )
}

function HelpSection() {
  return (
    <Panel title="Help & about" description="SiMBBiZ connects shoppers with local stores.">
      <ul className="help-list">
        <li><Icon name="store-front" size={18} /><div><strong>Buying</strong><p>SiMBBiZ is a discovery marketplace. Contact stores directly (WhatsApp, phone, email) to buy — SiMBBiZ does not take payments, run checkout or deliver.</p></div></li>
        <li><Icon name="megaphone" size={18} /><div><strong>Posts & status</strong><p>Only stores publish. Follow a store to see its products, posts and 24-hour statuses in Updates.</p></div></li>
        <li><Icon name="flag" size={18} /><div><strong>Reporting</strong><p>Use “Report” on any product, review or comment that breaks the rules. Our team reviews every report.</p></div></li>
        <li><Icon name="shield" size={18} /><div><strong>Your data</strong><p>We never sell your data or share your contact details with stores. You can delete your account at any time.</p></div></li>
      </ul>
      <p className="text-faint text-xs">SiMBBiZ web app · v{import.meta.env.VITE_APP_VERSION ?? '1.0'}</p>
    </Panel>
  )
}

function AccountSection() {
  const { logout, deactivate, deleteAccount } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const [confirm, setConfirm] = useState<'deactivate' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      if (confirm === 'deactivate') await deactivate()
      else await deleteAccount()
      navigate('/', { replace: true })
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Something went wrong.', 'error')
    } finally {
      setBusy(false)
      setConfirm(null)
    }
  }

  return (
    <Panel title="Account">
      <div className="settings-group">
        <button type="button" className="settings-row" onClick={() => void logout().then(() => navigate('/', { replace: true }))}>
          <span className="settings-row__icon"><Icon name="logout" size={18} /></span>
          <span className="settings-row__text"><strong>Sign out</strong><small>Sign out of this device</small></span>
        </button>
      </div>
      <div className="settings-danger">
        <h3 className="settings-sub">Danger zone</h3>
        <button type="button" className="btn btn--secondary btn--md" onClick={() => setConfirm('deactivate')}>Deactivate account</button>
        <button type="button" className="btn btn--danger btn--md" onClick={() => setConfirm('delete')}>Delete account</button>
      </div>
      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm === 'delete' ? 'Delete your account?' : 'Deactivate your account?'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)} disabled={busy}>Cancel</Button>
            <Button variant="danger" onClick={() => void run()} loading={busy}>{confirm === 'delete' ? 'Delete my account' : 'Deactivate'}</Button>
          </>
        }
      >
        <p className="text-muted">
          {confirm === 'delete'
            ? 'This requests permanent deletion. Your personal data will be anonymised and removed per the retention policy. This cannot be undone.'
            : 'Your account will be deactivated and you will be signed out on all devices. Contact support to reactivate it later.'}
        </p>
      </Modal>
    </Panel>
  )
}

const PANELS: Record<Section, () => ReactNode> = {
  profile: () => <ProfileSection />,
  privacy: () => <PrivacySection />,
  security: () => <SecuritySection />,
  notifications: () => <NotificationsSection />,
  appearance: () => <AppearanceSection />,
  accessibility: () => <AccessibilitySection />,
  following: () => <FollowingSection />,
  help: () => <HelpSection />,
  account: () => <AccountSection />,
}

export function AccountPage() {
  const vendor = useVendor()
  const canOpen = useCanOpenStore()
  const [params, setParams] = useSearchParams()
  const requested = params.get('section') as Section | null
  const section: Section | null = requested !== null && requested in PANELS ? requested : null

  const open = (id: Section | null) => {
    const next = new URLSearchParams(params)
    if (id === null) next.delete('section')
    else next.set('section', id)
    setParams(next)
  }

  return (
    <div className={`settings${section !== null ? ' settings--open' : ''}`}>
      <div className="settings__list">
        <ProfileHeader />

        {vendor.isVendor ? (
          <Link to="/vendor" className="settings-callout">
            <span className="settings-row__icon"><Icon name="bar-chart" size={18} /></span>
            <span className="settings-row__text"><strong>Vendor Studio</strong><small>Manage {vendor.activeStore?.name ?? 'your store'}, products and posts</small></span>
            <Icon name="chevron-right" size={18} />
          </Link>
        ) : canOpen ? (
          <Link to="/vendor/onboarding" className="settings-callout">
            <span className="settings-row__icon"><Icon name="store-front" size={18} /></span>
            <span className="settings-row__text"><strong>Open a store</strong><small>Sell to local shoppers — free to start</small></span>
            <Icon name="chevron-right" size={18} />
          </Link>
        ) : null}

        <nav aria-label="Settings" className="settings-nav">
          {SECTIONS.map((item) => (
            <button key={item.id} type="button" className={`settings-row${section === item.id ? ' active' : ''}`} onClick={() => open(item.id)} aria-current={section === item.id ? 'page' : undefined}>
              <span className="settings-row__icon"><Icon name={item.icon} size={18} /></span>
              <span className="settings-row__text"><strong>{item.label}</strong><small>{item.hint}</small></span>
              <Icon name="chevron-right" size={18} />
            </button>
          ))}
        </nav>
      </div>

      <div className="settings__detail">
        {section !== null ? (
          <>
            <button type="button" className="settings__back" onClick={() => open(null)}><Icon name="arrow-left" size={18} /> Settings</button>
            {PANELS[section]()}
          </>
        ) : (
          <div className="settings__placeholder">
            <Icon name="settings" size={28} />
            <p>Choose a setting to view or change it.</p>
          </div>
        )}
      </div>
    </div>
  )
}
