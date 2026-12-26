/**
 * Local upload queue for composers (posts, statuses, product photos).
 *
 * Each picked file gets an instant object-URL preview, then goes through the
 * signed upload flow (`uploadMediaFile`). Uploads land as `approved` or
 * `pending` (moderation; MEDIA_AUTO_APPROVE in development). Only approved
 * assets can be attached to published content — the queue exposes both so
 * screens can explain what is still waiting.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { uploadMediaFile } from '../api.ts'
import type { MediaAsset } from '../types.ts'

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const MAX_IMAGE_BYTES = 10 * 1024 * 1024
const MAX_VIDEO_BYTES = 100 * 1024 * 1024
/**
 * Longest video for posts and statuses (DEC-0037). The API enforces it on the
 * length Cloudinary measures; this copy only lets the composer say so before
 * a long file is uploaded. Half a second of tolerance, as on the server.
 */
export const MAX_VIDEO_SECONDS = 30
const VIDEO_TOLERANCE_SECONDS = 0.5

/** m:ss, e.g. 0:45. */
function clock(seconds: number): string {
  const whole = Math.round(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/**
 * Reads a video's length from its metadata. Resolves null when the browser
 * cannot tell (some WebM recordings report Infinity) or takes too long; the
 * server check still applies then.
 */
function readVideoDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    let settled = false
    const finish = (value: number | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      URL.revokeObjectURL(url)
      resolve(value)
    }
    const timer = window.setTimeout(() => finish(null), 8000)
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => finish(Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null)
    video.onerror = () => finish(null)
    video.src = url
  })
}

export type UploadState = 'uploading' | 'approved' | 'pending' | 'failed'

export interface UploadItem {
  key: string
  file: File
  preview: string
  kind: 'image' | 'video'
  state: UploadState
  /** 0–1 while the file is being sent to the provider. */
  progress?: number
  media?: MediaAsset
  error?: string
}

function kindOf(file: File): 'image' | 'video' | null {
  if (IMAGE_TYPES.includes(file.type)) return 'image'
  if (VIDEO_TYPES.includes(file.type)) return 'video'
  return null
}

export function useMediaUploads(storeId: string | null, options: { max?: number; allowVideo?: boolean } = {}) {
  const max = options.max ?? 10
  const allowVideo = options.allowVideo ?? true
  const [items, setItems] = useState<UploadItem[]>([])
  // Latest list for add(): uploads must start outside the state updater,
  // because React may run an updater twice (StrictMode does in development),
  // which uploaded every file twice.
  const itemsRef = useRef<UploadItem[]>(items)
  useEffect(() => {
    itemsRef.current = items
  }, [items])
  const [rejection, setRejection] = useState<string | null>(null)
  const previews = useRef(new Set<string>())

  useEffect(() => {
    const urls = previews.current
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url))
      urls.clear()
    }
  }, [])

  const patch = (key: string, next: Partial<UploadItem>) =>
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...next } : item)))

  const upload = useCallback(async (item: UploadItem) => {
    if (storeId === null) return
    patch(item.key, { state: 'uploading', error: undefined, progress: 0 })
    try {
      let durationSec: number | null = null
      if (item.kind === 'video') {
        durationSec = await readVideoDuration(item.file)
        if (durationSec !== null && durationSec > MAX_VIDEO_SECONDS + VIDEO_TOLERANCE_SECONDS) {
          const message = `Videos can be at most ${MAX_VIDEO_SECONDS} seconds long. This one is ${clock(durationSec)}. Trim it and try again.`
          setRejection(message)
          patch(item.key, { state: 'failed', progress: undefined, error: message })
          return
        }
      }
      const media = await uploadMediaFile(item.file, storeId, item.kind, {
        durationSec,
        onProgress: (fraction) => patch(item.key, { progress: fraction }),
      })
      patch(item.key, { media, state: media.status === 'approved' ? 'approved' : media.status === 'pending' ? 'pending' : 'failed', error: media.status === 'rejected' ? 'This file was rejected.' : undefined })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upload failed.'
      setRejection(message)
      patch(item.key, { state: 'failed', progress: undefined, error: message })
    }
  }, [storeId])

  const add = useCallback((files: FileList | File[]) => {
    setRejection(null)
    const accepted: UploadItem[] = []
    for (const file of Array.from(files)) {
      const kind = kindOf(file)
      if (kind === null || (kind === 'video' && !allowVideo)) {
        setRejection(allowVideo ? 'Use JPG, PNG or WebP photos, or MP4/WebM videos.' : 'Use JPG, PNG or WebP photos.')
        continue
      }
      if (file.size > (kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES)) {
        setRejection(kind === 'video' ? 'Videos must be 100 MB or smaller.' : 'Photos must be 10 MB or smaller.')
        continue
      }
      const preview = URL.createObjectURL(file)
      previews.current.add(preview)
      accepted.push({ key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, preview, kind, state: 'uploading' })
    }
    const room = Math.max(0, max - itemsRef.current.length)
    if (accepted.length > room) setRejection(`You can attach up to ${max} files.`)
    const next = accepted.slice(0, room)
    accepted.slice(room).forEach((item) => {
      URL.revokeObjectURL(item.preview)
      previews.current.delete(item.preview)
    })
    if (next.length === 0) return
    itemsRef.current = [...itemsRef.current, ...next]
    setItems((list) => [...list, ...next])
    next.forEach((item) => void upload(item))
  }, [allowVideo, max, upload])

  const remove = useCallback((key: string) => {
    itemsRef.current = itemsRef.current.filter((item) => item.key !== key)
    setItems((list) => {
      const target = list.find((item) => item.key === key)
      if (target) {
        URL.revokeObjectURL(target.preview)
        previews.current.delete(target.preview)
      }
      return list.filter((item) => item.key !== key)
    })
  }, [])

  const retry = useCallback((key: string) => {
    const target = items.find((item) => item.key === key)
    if (target) void upload(target)
  }, [items, upload])

  const reset = useCallback(() => {
    items.forEach((item) => URL.revokeObjectURL(item.preview))
    itemsRef.current = []
    setItems([])
  }, [items])

  return {
    items,
    add,
    remove,
    retry,
    reset,
    rejection,
    uploading: items.some((item) => item.state === 'uploading'),
    pending: items.filter((item) => item.state === 'pending'),
    failed: items.filter((item) => item.state === 'failed'),
    approvedIds: items.filter((item) => item.state === 'approved' && item.media).map((item) => item.media?.id ?? ''),
    hasVisual: items.some((item) => item.state === 'approved'),
  }
}
