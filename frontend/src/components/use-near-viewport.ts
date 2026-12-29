import { useEffect, useState } from 'react'

/** True once the element has come within `rootMargin` of the viewport. */
export function useNearViewport<T extends Element>(rootMargin = '300px'): [(node: T | null) => void, boolean] {
  const [node, setNode] = useState<T | null>(null)
  // Without IntersectionObserver (very old browsers) load straight away.
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (node === null || near) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true)
          observer.disconnect()
        }
      },
      { rootMargin },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [node, near, rootMargin])

  return [setNode, near]
}
