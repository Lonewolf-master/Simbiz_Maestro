/** Shared post helpers: auth gate for engagement and the share action. */

import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../app/auth-context.ts'
import type { Post } from '../types.ts'

export function useRequireAuth() {
  const navigate = useNavigate()
  const location = useLocation()
  const { status } = useAuth()
  return (): boolean => {
    if (status === 'authenticated') return true
    navigate('/auth/sign-in', { state: { from: `${location.pathname}${location.search}` } })
    return false
  }
}

export async function sharePost(post: Post, notify: (message: string, tone: 'success' | 'info' | 'error') => void) {
  const path = post.placements?.includes('reels') ? `/reels?start=${post.id}` : post.store.slug ? `/store/${post.store.slug}` : '/updates'
  const url = `${window.location.origin}${path}`
  const title = post.store.name ?? 'SiMBBiZ'
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share({ title, text: post.body.slice(0, 120), url })
      return
    }
    await navigator.clipboard.writeText(url)
    notify('Link copied to clipboard.', 'success')
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    notify(url, 'info')
  }
}
