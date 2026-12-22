/**
 * Reels page: `/reels` — full-screen vertical video feed backed by
 * GET /posts/reels (video posts from the posts module).
 */

import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listReels } from '../api.ts'
import type { Post } from '../types.ts'
import { ReelsViewer } from './maestro.tsx'
import { DEFAULT_REELS } from './mockReels.ts'

export function ReelsPage() {
  const navigate = useNavigate()
  const [reels, setReels] = useState<Post[] | null>(null)

  useEffect(() => {
    let cancelled = false
    listReels(1, 30)
      .then((data) => {
        if (cancelled) return
        setReels(data.items.length > 0 ? data.items : DEFAULT_REELS)
      })
      .catch(() => { if (!cancelled) setReels(DEFAULT_REELS) })
    return () => { cancelled = true }
  }, [navigate])

  if (reels === null) {
    return <div className="page--bare" style={{ minHeight: '40vh' }} />
  }
  return <ReelsViewer reels={reels} startIndex={0} onClose={() => navigate(-1)} />
}
