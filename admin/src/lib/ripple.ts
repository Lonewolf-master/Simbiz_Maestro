/**
 * Material ripple: a circle of the control's own colour grows from the press
 * point and fades on release. One document listener serves every control;
 * nothing runs when the person asked for reduced motion.
 */

const SELECTOR = [
  '.btn',
  '.icon-btn',
  '.nav-link',
  '.menu__item',
  '.segmented button',
  '.theme-option',
  '.tree__item',
  '.user-menu__trigger',
  '.queue',
  '.stat--link',
].join(', ')

function motionReduced(): boolean {
  return document.documentElement.dataset.reduceMotion === 'true' || window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function installRipple(): () => void {
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || motionReduced()) return
    const host = event.target instanceof Element ? event.target.closest<HTMLElement>(SELECTOR) : null
    if (host === null || host.matches(':disabled, [aria-disabled="true"]')) return
    const rect = host.getBoundingClientRect()
    const size = Math.hypot(rect.width, rect.height) * 2
    const ripple = document.createElement('span')
    ripple.className = 'ripple'
    ripple.setAttribute('aria-hidden', 'true')
    ripple.style.width = `${size}px`
    ripple.style.height = `${size}px`
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`
    host.appendChild(ripple)

    const release = () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      ripple.classList.add('is-fading')
      window.setTimeout(() => ripple.remove(), 400)
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
  }
  document.addEventListener('pointerdown', onPointerDown, { passive: true })
  return () => document.removeEventListener('pointerdown', onPointerDown)
}
