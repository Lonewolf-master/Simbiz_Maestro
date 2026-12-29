/**
 * Full-screen composers (no drop-in sheet):
 *
 * - `/create/post`   — "Share a photo or video": media + caption, and the
 *   vendor chooses where it shows (Community feed, Reels, Status — D4).
 * - `/create/status` — "Post a status": text on a colour background, or a
 *   photo/video with a caption. Visible for 24 hours.
 *
 * Only vendors publish, always as one of their stores (D1). Shoppers who
 * land here are invited to open a store instead.
 */

import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { Avatar } from '../../components/ui.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { useCanOpenStore } from '../../app/auth-context.ts'
import { qk, queryClient } from '../../app/query.ts'
import { createVendorPost } from '../api.ts'
import { STATUS_BACKGROUNDS, type PostPlacement, type StatusBackground } from '../types.ts'
import { IMAGE_TYPES, VIDEO_TYPES, useMediaUploads } from './use-media-uploads.ts'
import { DropZone, UploadTile } from './MediaPickers.tsx'

const CAPTION_MAX = 2000
const STATUS_TEXT_MAX = 700

function invalidateFeeds(storeId: string) {
  for (const key of [qk.vendorPosts(storeId).slice(0, 3), qk.communityPosts, qk.reels, qk.followingPosts, qk.followingStatuses, qk.storeStatuses(storeId)]) {
    void queryClient.invalidateQueries({ queryKey: key })
  }
}

function ComposerFrame({
  title,
  onClose,
  action,
  children,
  tone = 'default',
}: {
  title: string
  onClose: () => void
  action?: ReactNode
  children: ReactNode
  tone?: 'default' | 'dark'
}) {
  return (
    <div className={`composer composer--${tone}`}>
      <header className="composer__top">
        <button type="button" className="top-icon" onClick={onClose} aria-label="Close"><Icon name="x" size={22} /></button>
        <h1>{title}</h1>
        <div className="composer__action">{action}</div>
      </header>
      {children}
    </div>
  )
}

function StoreGate({ title }: { title: string }) {
  const navigate = useNavigate()
  const vendor = useVendor()
  const canOpen = useCanOpenStore()
  return (
    <ComposerFrame title={title} onClose={() => navigate(-1)}>
      <div className="composer__gate">
        <span className="empty__icon"><Icon name="store-front" size={26} /></span>
        <h2>{vendor.status === 'loading' ? 'Loading your store…' : 'Publishing is for stores'}</h2>
        {vendor.status !== 'loading' ? (
          <>
            <p>SiMBBiZ is a marketplace: products, posts and statuses are published by stores so shoppers always know who they are buying from.</p>
            {canOpen
              ? <Link to="/vendor/onboarding" className="btn btn--primary btn--md">Open your store</Link>
              : <p className="muted">Ambassador accounts can’t open a store.</p>}
          </>
        ) : null}
      </div>
    </ComposerFrame>
  )
}

function StorePicker() {
  const vendor = useVendor()
  const store = vendor.activeStore
  if (store === null) return null
  return (
    <div className="publish-as">
      <Avatar name={store.name} src={store.logo_url} size={36} />
      <div className="publish-as__text">
        <small>Publishing as</small>
        {vendor.stores.length > 1 ? (
          <select className="publish-as__select" value={store.id} onChange={(event) => vendor.setActiveStoreId(event.target.value)} aria-label="Store">
            {vendor.stores.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        ) : (
          <strong>{store.name}</strong>
        )}
      </div>
    </div>
  )
}

const PLACEMENT_COPY: Record<PostPlacement, { title: string; body: string; icon: 'megaphone' | 'play' | 'circle-dashed' }> = {
  community: { title: 'Community feed', body: 'Shown in Updates to followers and everyone browsing posts.', icon: 'megaphone' },
  reels: { title: 'Reels', body: 'Full-screen, swipeable. Needs a photo or video.', icon: 'play' },
  status: { title: 'Status', body: 'Appears in your status ring for 24 hours.', icon: 'circle-dashed' },
}

export function PostComposerPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const vendor = useVendor()
  const store = vendor.activeStore
  const uploads = useMediaUploads(store?.id ?? null)
  const [caption, setCaption] = useState('')
  const [placements, setPlacements] = useState<PostPlacement[]>(['community'])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (store === null) return <StoreGate title="New post" />

  const hasVideo = uploads.items.some((item) => item.kind === 'video' && item.state === 'approved')
  const wantsReels = placements.includes('reels')
  const problems: string[] = []
  if (caption.trim() === '' && uploads.approvedIds.length === 0) problems.push('Write a caption or add a photo or video.')
  if (wantsReels && !uploads.hasVisual) problems.push('Reels need at least one photo or video that is ready.')
  if (placements.length === 0) problems.push('Choose at least one place to show this post.')
  if (uploads.uploading) problems.push('Wait for uploads to finish.')
  const canPublish = problems.length === 0 && !busy

  const togglePlacement = (value: PostPlacement) =>
    setPlacements((list) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]))

  const submit = async (event?: FormEvent) => {
    event?.preventDefault()
    if (!canPublish) { setError(problems[0] ?? null); return }
    setBusy(true)
    setError(null)
    try {
      const { post } = await createVendorPost(store.id, {
        body: caption.trim(),
        media_ids: uploads.approvedIds,
        placements,
      })
      invalidateFeeds(store.id)
      toast('Post published.', 'success')
      navigate(placements.length === 1 && placements[0] === 'reels' ? `/reels?start=${post.id}` : '/vendor/posts')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not publish your post.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ComposerFrame
      title="New post"
      onClose={() => navigate(-1)}
      action={<button type="button" className="btn btn--primary btn--sm" disabled={!canPublish} onClick={() => void submit()}>{busy ? 'Publishing…' : 'Publish'}</button>}
    >
      <form className="composer__grid" onSubmit={submit}>
        <section className="composer__media" aria-label="Photos and videos">
          {uploads.items.length === 0 ? (
            <DropZone onFiles={uploads.add} accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(',')} />
          ) : (
            <div className="upload-grid">
              {uploads.items.map((item) => (
                <UploadTile key={item.key} item={item} onRemove={() => uploads.remove(item.key)} onRetry={() => uploads.retry(item.key)} />
              ))}
              {uploads.items.length < 10 ? <DropZone compact onFiles={uploads.add} accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(',')} /> : null}
            </div>
          )}
          {uploads.rejection ? <p className="form-note form-note--error" role="alert">{uploads.rejection}</p> : null}
          {uploads.pending.length > 0 ? (
            <p className="form-note" role="status">
              <Icon name="clock" size={14} /> {uploads.pending.length === 1 ? 'One file is' : `${uploads.pending.length} files are`} awaiting moderation and can’t be attached yet. You can publish the rest now, or try again once approved.
            </p>
          ) : null}
        </section>

        <section className="composer__details">
          <StorePicker />

          <label className="field">
            <span className="field__label">Caption</span>
            <textarea
              className="field__control composer__caption"
              value={caption}
              maxLength={CAPTION_MAX}
              rows={6}
              onChange={(event) => setCaption(event.target.value)}
              placeholder="What’s new at your store? New arrivals, offers, opening hours…"
            />
            <span className="field__hint composer__count">{caption.length}/{CAPTION_MAX}</span>
          </label>

          <fieldset className="placement-picker">
            <legend className="field__label">Show this post in</legend>
            {(Object.keys(PLACEMENT_COPY) as PostPlacement[]).map((value) => {
              const copy = PLACEMENT_COPY[value]
              const checked = placements.includes(value)
              return (
                <label key={value} className={`placement-option${checked ? ' checked' : ''}`}>
                  <input type="checkbox" checked={checked} onChange={() => togglePlacement(value)} />
                  <span className="placement-option__icon"><Icon name={copy.icon} size={18} /></span>
                  <span className="placement-option__text">
                    <strong>{copy.title}</strong>
                    <small>{copy.body}</small>
                  </span>
                  <span className="placement-option__check" aria-hidden="true"><Icon name="check" size={14} /></span>
                </label>
              )
            })}
            {hasVideo && !wantsReels ? (
              <p className="form-note"><Icon name="info" size={14} /> Videos do great in Reels — consider adding it there too.</p>
            ) : null}
          </fieldset>

          {error ? <p className="form-note form-note--error" role="alert">{error}</p> : null}

          <button type="submit" className="btn btn--primary btn--lg btn--block composer__submit" disabled={!canPublish}>
            {busy ? 'Publishing…' : 'Publish post'}
          </button>
        </section>
      </form>
    </ComposerFrame>
  )
}

export function StatusComposerPage() {
  const navigate = useNavigate()
  const { toast } = useToast()
  const vendor = useVendor()
  const store = vendor.activeStore
  const uploads = useMediaUploads(store?.id ?? null, { max: 1 })
  const [mode, setMode] = useState<'text' | 'media'>('text')
  const [text, setText] = useState('')
  const [background, setBackground] = useState<StatusBackground>('violet')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  if (store === null) return <StoreGate title="New status" />

  const item = uploads.items[0]
  const canPublish = !busy && !uploads.uploading && (mode === 'text' ? text.trim() !== '' : uploads.approvedIds.length > 0)

  const cycleBackground = () => {
    const index = STATUS_BACKGROUNDS.indexOf(background)
    setBackground(STATUS_BACKGROUNDS[(index + 1) % STATUS_BACKGROUNDS.length])
  }

  const pickMedia = () => fileInput.current?.click()

  const submit = async () => {
    if (!canPublish) return
    setBusy(true)
    setError(null)
    try {
      await createVendorPost(store.id, mode === 'text'
        ? { body: text.trim(), placements: ['status'], background }
        : { body: text.trim(), placements: ['status'], media_ids: uploads.approvedIds })
      invalidateFeeds(store.id)
      toast('Status shared for 24 hours.', 'success')
      navigate(`/status/${store.id}`, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not share your status.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ComposerFrame
      tone="dark"
      title="New status"
      onClose={() => navigate(-1)}
      action={<button type="button" className="btn btn--primary btn--sm" disabled={!canPublish} onClick={() => void submit()}>{busy ? 'Sharing…' : 'Share'}</button>}
    >
      <input
        ref={fileInput}
        type="file"
        hidden
        accept={[...IMAGE_TYPES, ...VIDEO_TYPES].join(',')}
        onChange={(event) => {
          if (event.target.files && event.target.files.length > 0) {
            uploads.reset()
            uploads.add(event.target.files)
            setMode('media')
          }
          event.target.value = ''
        }}
      />
      <div className="status-compose">
        <div className={`status-canvas${mode === 'text' ? ` status-bg--${background}` : ''}`}>
          {mode === 'text' ? (
            <textarea
              className="status-canvas__text"
              value={text}
              maxLength={STATUS_TEXT_MAX}
              onChange={(event) => setText(event.target.value)}
              placeholder="Type a status"
              aria-label="Status text"
              autoFocus
            />
          ) : item ? (
            <>
              {item.kind === 'video' ? <video src={item.preview} className="status-canvas__media" autoPlay muted loop playsInline /> : <img src={item.preview} alt="" className="status-canvas__media" />}
              <div className={`status-canvas__badge status-canvas__badge--${item.state}`} role="status">
                {item.state === 'uploading' ? (item.progress !== undefined && item.progress > 0 && item.progress < 1 ? `Uploading ${Math.round(item.progress * 100)}%` : 'Uploading…') : item.state === 'approved' ? 'Ready to share' : item.state === 'pending' ? 'Awaiting moderation — can’t be shared yet' : item.error ?? 'Upload failed'}
              </div>
            </>
          ) : (
            <button type="button" className="status-canvas__pick" onClick={pickMedia}>
              <Icon name="image" size={36} />
              <span>Choose a photo or video</span>
            </button>
          )}
        </div>

        {mode === 'media' ? (
          <input
            className="status-compose__caption"
            value={text}
            maxLength={STATUS_TEXT_MAX}
            onChange={(event) => setText(event.target.value)}
            placeholder="Add a caption…"
            aria-label="Caption"
          />
        ) : null}

        {error ? <p className="form-note form-note--error" role="alert">{error}</p> : null}

        <div className="status-compose__tools" role="toolbar" aria-label="Status tools">
          <button type="button" className={`status-tool${mode === 'text' ? ' active' : ''}`} onClick={() => setMode('text')} aria-pressed={mode === 'text'}>
            <Icon name="type" size={20} /><span>Text</span>
          </button>
          {mode === 'text' ? (
            <button type="button" className="status-tool" onClick={cycleBackground} aria-label={`Background: ${background}. Change background`}>
              <span className={`status-swatch status-bg--${background}`} /><span>Colour</span>
            </button>
          ) : null}
          <button type="button" className={`status-tool${mode === 'media' ? ' active' : ''}`} onClick={pickMedia} aria-pressed={mode === 'media'}>
            <Icon name="image" size={20} /><span>Photo / video</span>
          </button>
        </div>

        <div className="status-compose__footer">
          <StorePicker />
          <span className="text-faint text-xs"><Icon name="clock" size={12} /> Visible to everyone for 24 hours</span>
        </div>
      </div>
    </ComposerFrame>
  )
}
