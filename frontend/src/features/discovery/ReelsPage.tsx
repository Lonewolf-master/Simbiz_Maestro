/**
 * Reels (`/reels`) — full-screen vertical feed of store photos and videos
 * (posts placed in `reels`). Swipe / scroll / arrow keys move between reels;
 * the visible reel autoplays muted (respecting the viewer's autoplay and
 * reduced-motion preferences) and the others pause. No counter or progress
 * strip — the feed simply continues, loading further pages as you go.
 *
 * Phones: edge-to-edge. Tablet/desktop: a centred 9:16 stage with previous /
 * next controls beside it.
 *
 * A post with several photos or videos is a horizontal carousel inside its
 * reel: swipe sideways (or use the side arrows, or ← and →), with dots and an
 * "n / total" counter. Up and down still move between reels.
 *
 * Media loads lazily: see REEL_WINDOW below.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../../components/icons.tsx'
import { Avatar, EmptyBlock } from '../../components/ui.tsx'
import { compactNumber } from '../../components/format.ts'
import { useToast } from '../../components/toast-context.ts'
import { qk } from '../../app/query.ts'
import { useIsOwnStore } from '../../app/ownership.ts'
import { usePreferences } from '../../app/theme.ts'
import { useInfiniteFeed } from '../../app/use-infinite-feed.ts'
import { listReels } from '../api.ts'
import type { Post } from '../types.ts'
import { useEngagementState, useEngagementToggle } from '../social/engagement.ts'
import { PostCommentsSheet } from '../social/PostCard.tsx'
import { sharePost, useRequireAuth } from '../social/post-actions.ts'

type Engagement = ReturnType<typeof useEngagementState>
type ReelMediaItem = Post['media'][number]

/**
 * Lazy loading (performance): only the reel in view and its neighbours above
 * and below mount their media, and inside a reel only the item shown and the
 * items either side of it. Everything else renders an empty frame and makes
 * no request; the page fetches six reels at a time and the next page only
 * when the viewer is two reels from the end.
 */
const REEL_WINDOW = 1
const SLIDE_WINDOW = 1
const PAGE_SIZE = 6

/** One photo or video of a reel. Plays only while it is the item in view. */
function ReelMedia({
  item,
  load,
  playing,
  autoplay,
  muted,
  alt,
}: {
  item: ReelMediaItem
  load: boolean
  playing: boolean
  autoplay: boolean
  muted: boolean
  alt: string
}) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (video === null) return
    if (playing && autoplay) {
      video.currentTime = 0
      void video.play().then(() => setPaused(false)).catch(() => setPaused(true))
    } else {
      video.pause()
    }
  }, [playing, autoplay, load])

  const togglePlay = () => {
    const video = videoRef.current
    if (video === null) return
    if (video.paused) { void video.play(); setPaused(false) } else { video.pause(); setPaused(true) }
  }

  if (!load) return <div className="reel__media reel__media--pending" aria-hidden="true" />
  if (item.kind === 'video') {
    return (
      <>
        <video
          ref={videoRef}
          className="reel__media"
          src={item.secure_url}
          muted={muted}
          loop
          playsInline
          preload={playing ? 'auto' : 'metadata'}
          onClick={togglePlay}
        />
        {playing && paused ? (
          <button type="button" className="reel__paused" onClick={togglePlay} aria-label="Play">
            <Icon name="play" size={34} />
          </button>
        ) : null}
      </>
    )
  }
  return <img className="reel__media" src={item.secure_url} alt={alt} decoding="async" draggable={false} />
}

function ReelSlide({
  reel,
  active,
  near,
  muted,
  onToggleMute,
  state,
  autoplay,
  reduceMotion,
}: {
  reel: Post
  active: boolean
  /** Within REEL_WINDOW of the reel in view: its media may load. */
  near: boolean
  muted: boolean
  onToggleMute: () => void
  state: Engagement
  autoplay: boolean
  reduceMotion: boolean
}) {
  const { toast } = useToast()
  const requireAuth = useRequireAuth()
  const toggle = useEngagementToggle()
  const trackRef = useRef<HTMLDivElement>(null)
  const frame = useRef(0)
  const [slide, setSlide] = useState(0)
  const [likeDelta, setLikeDelta] = useState(0)
  const [commentDelta, setCommentDelta] = useState(0)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const items = reel.media.filter((item) => item.kind === 'video' || item.kind === 'image')
  const count = items.length
  const current = items[Math.min(slide, count - 1)]
  const liked = state.likedPost(reel.id)
  const saved = state.savedPost(reel.id)
  const following = state.following(reel.store.id)
  const isOwner = useIsOwnStore({ id: reel.store.id })

  // The item in view follows the horizontal scroll position (swipe, trackpad,
  // arrows or keys), read once per animation frame.
  const onTrackScroll = () => {
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const track = trackRef.current
      if (track === null || track.clientWidth === 0) return
      setSlide(Math.min(count - 1, Math.max(0, Math.round(track.scrollLeft / track.clientWidth))))
    })
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  const goTo = useCallback((index: number) => {
    const track = trackRef.current
    if (track === null) return
    const target = Math.min(count - 1, Math.max(0, index))
    track.scrollTo({ left: target * track.clientWidth, behavior: reduceMotion ? 'auto' : 'smooth' })
  }, [count, reduceMotion])

  // ← and → move between this reel's photos and videos while it is in view.
  useEffect(() => {
    if (!active || count < 2) return
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'ArrowRight') { event.preventDefault(); goTo(slide + 1) }
      if (event.key === 'ArrowLeft') { event.preventDefault(); goTo(slide - 1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, count, slide, goTo])

  const onLike = () => {
    if (!requireAuth()) return
    const next = !liked
    setLikeDelta((value) => value + (next ? 1 : -1))
    toggle.mutate({ kind: 'like-post', id: reel.id, on: next }, {
      onError: () => { setLikeDelta((value) => value + (next ? -1 : 1)); toast('Could not update your like.', 'error') },
    })
  }

  const onSave = () => {
    if (!requireAuth()) return
    toggle.mutate({ kind: 'save-post', id: reel.id, on: !saved }, {
      onSuccess: () => toast(saved ? 'Removed from saved.' : 'Saved to your list.', 'success'),
      onError: () => toast('Could not update saved items.', 'error'),
    })
  }

  const onFollow = () => {
    if (!requireAuth()) return
    toggle.mutate({ kind: 'follow-store', id: reel.store.id, on: !following }, {
      onError: () => toast('Could not update follow.', 'error'),
    })
  }

  const caption = reel.body.trim()
  const storeHref = reel.store.slug ? `/store/${reel.store.slug}` : null

  return (
    <section className="reel" aria-label={`Reel from ${reel.store.name ?? 'a store'}`} data-reel-id={reel.id}>
      <div className="reel__stage">
        {count === 0 ? (
          <div className="reel__media reel__media--empty" />
        ) : (
          <div
            ref={trackRef}
            className="reel__track"
            onScroll={count > 1 ? onTrackScroll : undefined}
            role="group"
            aria-roledescription="carousel"
            aria-label={count > 1 ? `${count} photos and videos — swipe or use the arrow keys` : 'Reel media'}
          >
            {items.map((item, index) => (
              <div
                key={item.id}
                className="reel__slide"
                role="group"
                aria-roledescription="slide"
                aria-label={`${index + 1} of ${count}`}
                aria-hidden={index !== slide}
              >
                <ReelMedia
                  item={item}
                  load={near && Math.abs(index - slide) <= SLIDE_WINDOW}
                  playing={active && index === slide}
                  autoplay={autoplay}
                  muted={muted}
                  alt={caption.slice(0, 120)}
                />
              </div>
            ))}
          </div>
        )}
        <div className="reel__shade" aria-hidden="true" />

        {count > 1 ? (
          <>
            <div className="reel__dots" aria-hidden="true">
              {items.map((item, index) => <span key={item.id} className={index === slide ? 'active' : ''} />)}
            </div>
            <span className="reel__count nums" aria-live="polite">{slide + 1} / {count}</span>
            <button type="button" className="reel__step reel__step--prev" onClick={() => goTo(slide - 1)} disabled={slide === 0} aria-label="Previous photo or video">
              <Icon name="chevron-left" size={20} />
            </button>
            <button type="button" className="reel__step reel__step--next" onClick={() => goTo(slide + 1)} disabled={slide >= count - 1} aria-label="Next photo or video">
              <Icon name="chevron-right" size={20} />
            </button>
          </>
        ) : null}

        <div className="reel__info">
          <div className="reel__store">
            {storeHref ? (
              <Link to={storeHref} className="reel__store-link">
                <Avatar name={reel.store.name} src={reel.store.logo_url} size={36} />
                <strong>{reel.store.name}</strong>
              </Link>
            ) : (
              <span className="reel__store-link"><Avatar name={reel.store.name} size={36} /><strong>{reel.store.name}</strong></span>
            )}
            {isOwner ? null : (
              <button type="button" className="reel__follow" aria-pressed={following} onClick={onFollow}>
                {following ? 'Following' : 'Follow'}
              </button>
            )}
          </div>
          {caption !== '' ? (
            <p className={`reel__caption${expanded ? ' expanded' : ''}`} onClick={() => setExpanded((value) => !value)}>
              {caption}
            </p>
          ) : null}
          {storeHref ? (
            <Link to={storeHref} className="reel__cta">
              <Icon name="store-front" size={16} /> Visit store
            </Link>
          ) : null}
        </div>

        <div className="reel__rail">
          <button type="button" className="reel__action" aria-pressed={liked} onClick={onLike}>
            <span><Icon name="heart" size={26} /></span>
            <small className="nums">{compactNumber(Math.max(0, reel.engagement.like_count + likeDelta))}</small>
            <span className="sr-only">likes</span>
          </button>
          <button type="button" className="reel__action" onClick={() => setCommentsOpen(true)}>
            <span><Icon name="chat" size={26} /></span>
            <small className="nums">{compactNumber(reel.engagement.comment_count + commentDelta)}</small>
            <span className="sr-only">comments</span>
          </button>
          <button type="button" className="reel__action" aria-pressed={saved} onClick={onSave} aria-label={saved ? 'Remove from saved' : 'Save'}>
            <span><Icon name="bookmark" size={26} /></span>
            <small>{saved ? 'Saved' : 'Save'}</small>
          </button>
          <button type="button" className="reel__action" onClick={() => void sharePost(reel, toast)} aria-label="Share">
            <span><Icon name="share" size={26} /></span>
            <small>Share</small>
          </button>
          {current?.kind === 'video' ? (
            <button type="button" className="reel__action" onClick={onToggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>
              <span><Icon name={muted ? 'volume-x' : 'volume'} size={24} /></span>
            </button>
          ) : null}
        </div>
      </div>

      <PostCommentsSheet postId={reel.id} open={commentsOpen} onClose={() => setCommentsOpen(false)} onCountChange={(delta) => setCommentDelta((value) => value + delta)} />
    </section>
  )
}

export function ReelsPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const startId = params.get('start')
  const { prefs } = usePreferences()
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [activeId, setActiveId] = useState<string | null>(startId)
  const [muted, setMuted] = useState(true)
  const startedRef = useRef(false)

  const reels = useInfiniteFeed<Post>({
    queryKey: [...qk.reels, 'viewer'],
    fetchPage: (page) => listReels(page, PAGE_SIZE),
  })
  const items = reels.items
  const state = useEngagementState({
    posts: items.map((reel) => reel.id),
    stores: [...new Set(items.map((reel) => reel.store.id))],
  })

  // Track the reel in view.
  useEffect(() => {
    const root = scrollerRef.current
    if (root === null || items.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActiveId((entry.target as HTMLElement).dataset.reelId ?? null)
        }
      },
      { root, threshold: 0.6 },
    )
    root.querySelectorAll('[data-reel-id]').forEach((node) => observer.observe(node))
    return () => observer.disconnect()
  }, [items.length])

  // Jump to `?start=` once, then default to the first reel.
  useEffect(() => {
    if (startedRef.current || items.length === 0) return
    startedRef.current = true
    if (startId !== null) {
      const node = scrollerRef.current?.querySelector(`[data-reel-id="${CSS.escape(startId)}"]`)
      if (node) { node.scrollIntoView({ block: 'start' }); return }
    }
    setActiveId(items[0].id)
  }, [items, startId])

  // Prefetch the next page when the viewer is two reels from the end.
  const activeIndex = items.findIndex((reel) => reel.id === activeId)
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = reels
  useEffect(() => {
    if (activeIndex >= items.length - 2 && hasNextPage && !isFetchingNextPage) void fetchNextPage()
  }, [activeIndex, items.length, hasNextPage, isFetchingNextPage, fetchNextPage])

  const step = useCallback((direction: 1 | -1) => {
    const root = scrollerRef.current
    if (root === null) return
    root.scrollBy({ top: direction * root.clientHeight, behavior: prefs.reduceMotion ? 'auto' : 'smooth' })
  }, [prefs.reduceMotion])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
      if (event.key === 'ArrowDown' || event.key === 'j') { event.preventDefault(); step(1) }
      if (event.key === 'ArrowUp' || event.key === 'k') { event.preventDefault(); step(-1) }
      if (event.key === 'm') setMuted((value) => !value)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])

  const close = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  return (
    <div className="reels">
      <header className="reels__top">
        <button type="button" className="reels__icon" onClick={close} aria-label="Close reels">
          <Icon name="arrow-left" size={22} />
        </button>
        <h1 className="reels__title">Reels</h1>
        <Link to="/explore" className="reels__icon" aria-label="Search">
          <Icon name="search" size={20} />
        </Link>
      </header>

      {reels.isPending ? (
        <div className="reels__scroller"><div className="reel"><div className="reel__stage shimmer" /></div></div>
      ) : items.length === 0 ? (
        <div className="reels__empty">
          <EmptyBlock icon="video" title="No reels yet" body="When stores share photos and videos to Reels, they appear here." action={<Link to="/explore" className="btn btn--secondary btn--md">Explore products</Link>} />
        </div>
      ) : (
        <div ref={scrollerRef} className="reels__scroller" tabIndex={0} aria-label="Reels feed — use arrow keys to move">
          {items.map((reel, index) => (
            <ReelSlide
              key={reel.id}
              reel={reel}
              active={reel.id === activeId}
              near={Math.abs(index - Math.max(activeIndex, 0)) <= REEL_WINDOW}
              muted={muted}
              onToggleMute={() => setMuted((value) => !value)}
              state={state}
              autoplay={prefs.autoplayVideo}
              reduceMotion={prefs.reduceMotion}
            />
          ))}
          {!reels.hasNextPage ? (
            <div className="reel reel--end">
              <div className="reel__stage reel__stage--end">
                <Icon name="check-circle" size={32} />
                <h2>You’re all caught up</h2>
                <p>Follow more stores to see more reels.</p>
                <Link to="/explore?tab=stores" className="btn btn--secondary btn--md">Discover stores</Link>
              </div>
            </div>
          ) : null}
        </div>
      )}

      <div className="reels__nav" aria-hidden={items.length === 0}>
        <button type="button" className="reels__icon" onClick={() => step(-1)} aria-label="Previous reel"><Icon name="chevron-up" size={22} /></button>
        <button type="button" className="reels__icon" onClick={() => step(1)} aria-label="Next reel"><Icon name="chevron-down" size={22} /></button>
      </div>
    </div>
  )
}
