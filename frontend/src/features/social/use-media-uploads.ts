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

export type UploadState = 'uploading' | 'approved' | 'pending' | 'failed'

export interface UploadItem {
  key: string
  file: File
  preview: string
  kind: 'image' | 'video'
  state: UploadState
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
    patch(item.key, { state: 'uploading', error: undefined })
    try {
      const media = await uploadMediaFile(item.file, storeId, item.kind)
      patch(item.key, { media, state: media.status === 'approved' ? 'approved' : media.status === 'pending' ? 'pending' : 'failed', error: media.status === 'rejected' ? 'This file was rejected.' : undefined })
    } catch (error) {
      patch(item.key, { state: 'failed', error: error instanceof Error ? error.message : 'Upload failed.' })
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
    setItems((list) => {
      const room = Math.max(0, max - list.length)
      if (accepted.length > room) setRejection(`You can attach up to ${max} files.`)
      const next = accepted.slice(0, room)
      next.forEach((item) => void upload(item))
      return [...list, ...next]
    })
  }, [allowVideo, max, upload])

  const remove = useCallback((key: string) => {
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
