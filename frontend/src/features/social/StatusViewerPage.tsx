/**
 * Status viewer (`/status/:storeId`) — a store's statuses from the last
 * 24 hours, oldest first, WhatsApp-style:
 *
 * - progress segments, auto-advance (5 s for text/photos, the clip length
 *   for videos), tap left / right to go back / forward, press and hold or
 *   Space to pause, Esc to close;
 * - each status is marked as viewed (signed-in shoppers only);
 * - opened from the Updates rail (`?from=following`) it continues to the
 *   next followed store, otherwise it closes at the end;
 * - store owners see view counts and can delete a status.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Icon } from '../../components/icons.tsx'
import { Avatar } from '../../components/ui.tsx'
import { compactNumber, timeAgo } from '../../components/format.ts'
import { useToast } from '../../components/toast-context.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { qk, queryClient } from '../../app/query.ts'
import { usePreferences } from '../../app/theme.ts'
import { deleteVendorPost, listFollowingStatuses, listStoreStatuses, listVendorPosts, markStatusViewed } from '../api.ts'
import type { Post } from '../types.ts'

const IMAGE_MS = 5000

export function StatusViewerPage() {
  const { storeId = '' } = useParams()
  // Keyed by store so all viewer state resets when moving to the next store.
  return <StatusViewer key={storeId} storeId={storeId} />
}

function StatusViewer({ storeId }: { storeId: string }) {
  const [params] = useSearchParams()
  const fromFollowing = params.get('from') === 'following'
  const navigate = useNavigate()
  const { toast } = useToast()
  const { status: authStatus } = useAuth()
  const vendor = useVendor()
  const { prefs } = usePreferences()
  const isOwner = vendor.stores.some((store) => store.id === storeId)

  const statuses = useQuery({ queryKey: qk.storeStatuses(storeId), queryFn: () => listStoreStatuses(storeId), enabled: storeId !== '' })
  const following = useQuery({ queryKey: qk.followingStatuses, queryFn: listFollowingStatuses, enabled: fromFollowing && authStatus === 'authenticated' })
  const views = useQuery({
    queryKey: [...qk.vendorPosts(storeId, 'status'), 'active'],
    queryFn: () => listVendorPosts(storeId, 1, 50, { placement: 'status', active: true }),
    enabled: isOwner,
  })
  const viewCount = useMemo(() => new Map((views.data?.items ?? []).map((post) => [post.id, post.view_count ?? 0])), [views.data])

  const items: Post[] = useMemo(() => statuses.data?.items ?? [], [statuses.data])
  // null until the viewer navigates; starts at the first unseen status.
  const [chosen, setChosen] = useState<number | null>(null)
  const startIndex = useMemo(() => Math.max(0, items.findIndex((item) => item.seen === false)), [items])
  const index = chosen ?? startIndex
  const [paused, setPaused] = useState(false)
  const [muted, setMuted] = useState(true)
  const [progress, setProgress] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const holdTimer = useRef<number | null>(null)
  const current = items[Math.min(index, Math.max(0, items.length - 1))] as Post | undefined
  const media = current?.media.find((item) => item.kind === 'image' || item.kind === 'video')

  const nextStoreId = useMemo(() => {
    if (!fromFollowing) return null
    const groups = following.data?.groups ?? []
    const position = groups.findIndex((group) => group.store.id === storeId)
    return position >= 0 ? groups[position + 1]?.store.id ?? null : null
  }, [following.data, fromFollowing, storeId])

  const close = useCallback(() => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/updates')
  }, [navigate])

  const goNext = useCallback(() => {
    setProgress(0)
    if (index < items.length - 1) { setChosen(index + 1); return }
    if (nextStoreId) navigate(`/status/${nextStoreId}?from=following`, { replace: true })
    else close()
  }, [index, items.length, nextStoreId, navigate, close])

  const goPrev = useCallback(() => {
    setProgress(0)
    setChosen(Math.max(0, index - 1))
  }, [index])

  // Mark as viewed.
  useEffect(() => {
    if (current === undefined || authStatus !== 'authenticated' || isOwner || current.seen === true) return
    markStatusViewed(current.id)
      .then(() => void queryClient.invalidateQueries({ queryKey: qk.followingStatuses }))
      .catch(() => undefined)
  }, [current, authStatus, isOwner])

  // Timer for text/photo statuses.
  useEffect(() => {
    if (current === undefined || media?.kind === 'video' || paused) return
    const started = performance.now() - progress * IMAGE_MS
    let frame = 0
    const tick = (now: number) => {
      const value = Math.min(1, (now - started) / IMAGE_MS)
      setProgress(value)
      if (value >= 1) goNext()
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
    // progress intentionally excluded: it is the timer's own output.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, media?.kind, paused, goNext])

  // Video playback follows pause state.
  useEffect(() => {
    const video = videoRef.current
    if (video === null) return
    if (paused) video.pause()
    else void video.play().catch(() => setPaused(true))
  }, [paused, current])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
      else if (event.key === 'ArrowRight') goNext()
      else if (event.key === 'ArrowLeft') goPrev()
      else if (event.key === ' ') { event.preventDefault(); setPaused((value) => !value) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close, goNext, goPrev])

  const onPointerDown = () => {
    holdTimer.current = window.setTimeout(() => setPaused(true), 220)
  }
  const onPointerUp = (side: 'left' | 'right') => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    holdTimer.current = null
    if (paused) { setPaused(false); return }
    if (side === 'left') goPrev()
    else goNext()
  }

  const remove = async () => {
    if (current === undefined || !window.confirm('Delete this status? It will disappear for everyone.')) return
    try {
      await deleteVendorPost(storeId, current.id)
      toast('Status deleted.', 'success')
      await queryClient.invalidateQueries({ queryKey: qk.storeStatuses(storeId) })
      void queryClient.invalidateQueries({ queryKey: qk.followingStatuses })
      if (items.length <= 1) close()
      else setChosen(Math.max(0, Math.min(index, items.length - 2)))
    } catch {
      toast('Could not delete this status.', 'error')
    }
  }

  if (statuses.isPending) {
    return <div className="status-viewer"><div className="status-viewer__stage shimmer" /></div>
  }

  if (current === undefined) {
    return (
      <div className="status-viewer">
        <div className="status-viewer__stage status-viewer__stage--empty">
          <Icon name="circle-dashed" size={36} />
          <h1>No active status</h1>
          <p>Statuses disappear 24 hours after they are shared.</p>
          {isOwner ? <Link to="/create/status" className="btn btn--primary btn--md">Post a status</Link> : null}
          <button type="button" className="btn btn--secondary btn--md" onClick={close}>Close</button>
        </div>
      </div>
    )
  }

  const store = current.store
  const caption = current.body.trim()

  return (
    <div className="status-viewer" role="dialog" aria-modal="true" aria-label={`${store.name ?? 'Store'} status`}>
      <div className={`status-viewer__stage${media ? '' : ` status-bg--${current.background ?? 'violet'}`}`}>
        {media?.kind === 'video' ? (
          <video
            key={current.id}
            ref={videoRef}
            className="status-viewer__media"
            src={media.secure_url}
            muted={muted}
            playsInline
            autoPlay={!paused && prefs.autoplayVideo}
            onTimeUpdate={(event) => {
              const video = event.currentTarget
              if (video.duration > 0) setProgress(video.currentTime / video.duration)
            }}
            onEnded={goNext}
          />
        ) : media ? (
          <img key={current.id} className="status-viewer__media" src={media.secure_url} alt={caption.slice(0, 140)} />
        ) : (
          <p className="status-viewer__text">{caption}</p>
        )}

        <div className="status-viewer__chrome">
          <div className="status-progress" aria-hidden="true">
            {items.map((item, position) => (
              <span key={item.id}>
                <span style={{ transform: `scaleX(${position < index ? 1 : position === index ? progress : 0})` }} />
              </span>
            ))}
          </div>
          <div className="status-viewer__head">
            <Link to={store.slug ? `/store/${store.slug}` : '#'} className="status-viewer__store">
              <Avatar name={store.name} src={store.logo_url} size={36} />
              <span>
                <strong>{store.name}</strong>
                <small>{timeAgo(current.created_at)}</small>
              </span>
            </Link>
            <div className="status-viewer__tools">
              <button type="button" onClick={() => setPaused((value) => !value)} aria-label={paused ? 'Resume' : 'Pause'}>
                <Icon name={paused ? 'play' : 'pause'} size={20} />
              </button>
              {media?.kind === 'video' ? (
                <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? 'Unmute' : 'Mute'}>
                  <Icon name={muted ? 'volume-x' : 'volume'} size={20} />
                </button>
              ) : null}
              <button type="button" onClick={close} aria-label="Close"><Icon name="x" size={22} /></button>
            </div>
          </div>
        </div>

        <button type="button" className="status-viewer__zone status-viewer__zone--left" aria-label="Previous status" onPointerDown={onPointerDown} onPointerUp={() => onPointerUp('left')} onPointerLeave={() => { if (holdTimer.current !== null) window.clearTimeout(holdTimer.current) }} />
        <button type="button" className="status-viewer__zone status-viewer__zone--right" aria-label="Next status" onPointerDown={onPointerDown} onPointerUp={() => onPointerUp('right')} onPointerLeave={() => { if (holdTimer.current !== null) window.clearTimeout(holdTimer.current) }} />

        <div className="status-viewer__foot">
          {media && caption !== '' ? <p className="status-viewer__caption">{caption}</p> : null}
          {isOwner ? (
            <div className="status-viewer__owner">
              <span><Icon name="eye" size={16} /> {compactNumber(viewCount.get(current.id) ?? 0)} views</span>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => void remove()}><Icon name="trash" size={14} /> Delete</button>
            </div>
          ) : store.slug ? (
            <Link to={`/store/${store.slug}`} className="btn btn--secondary btn--sm status-viewer__visit">
              <Icon name="store-front" size={15} /> Visit store
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  )
}
