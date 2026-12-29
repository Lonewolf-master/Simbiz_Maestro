/**
 * A <video> that downloads nothing until it is near the screen.
 *
 * Feeds can hold many videos. With `preload="metadata"` the browser still
 * opens a request for each one as soon as the page renders; here the `src` is
 * only set once the element comes within `rootMargin` of the viewport (an
 * IntersectionObserver), and it stays set afterwards so scrolling back does
 * not reload it. Until then the element keeps its size and shows its
 * background, so the layout does not move.
 */

import { useCallback, type Ref, type VideoHTMLAttributes } from 'react'
import { useNearViewport } from './use-near-viewport.ts'

export interface LazyVideoProps extends Omit<VideoHTMLAttributes<HTMLVideoElement>, 'src'> {
  src: string
  /** How far outside the viewport loading starts. Default: 300px. */
  rootMargin?: string
  ref?: Ref<HTMLVideoElement>
}

export function LazyVideo({ src, rootMargin, preload = 'metadata', ref, ...rest }: LazyVideoProps) {
  const [observe, near] = useNearViewport<HTMLVideoElement>(rootMargin)

  const setRef = useCallback(
    (node: HTMLVideoElement | null) => {
      observe(node)
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [observe, ref],
  )

  return <video {...rest} ref={setRef} src={near ? src : undefined} preload={near ? preload : 'none'} />
}
