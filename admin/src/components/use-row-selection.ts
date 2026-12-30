import { useCallback, useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'

/** How long a press must last to start selecting (DEC-0054). */
const LONG_PRESS_MS = 500
/** A press that moves further than this is a scroll, not a long press. */
const MOVE_TOLERANCE_PX = 10

/**
 * Row selection for bulk actions (DEC-0054). Pressing and holding a row (touch
 * or mouse) turns selection on with that row chosen; after that a tap toggles
 * a row instead of opening it. `start()` does the same for a "Select" button,
 * so keyboard users get there too. Escape or `stop()` leaves selection.
 *
 * `ids` are the rows on screen: choices outside them are dropped, so moving to
 * another page or filter never deletes rows the person can no longer see.
 * `linked` lists rows that follow a row's tick (a category's subcategories).
 */
export function useRowSelection(ids: readonly string[], canSelect: (id: string) => boolean = () => true, linked?: (id: string) => readonly string[]) {
  const [active, setActive] = useState(false)
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set())
  const press = useRef<{ x: number; y: number; timer: number } | null>(null)
  const swallowClick = useRef(false)

  const selectable = ids.filter(canSelect)
  const selected = selectable.filter((id) => chosen.has(id))
  const allSelected = selectable.length > 0 && selected.length === selectable.length

  const stop = useCallback(() => {
    setActive(false)
    setChosen(new Set())
  }, [])

  const start = useCallback((id?: string) => {
    setActive(true)
    setChosen(id !== undefined && canSelect(id) ? new Set([id, ...(linked?.(id) ?? [])].filter(canSelect)) : new Set())
  }, [canSelect, linked])

  const toggle = (id: string) => {
    if (!canSelect(id)) return
    setChosen((current) => {
      const next = new Set(current)
      const on = !next.has(id)
      for (const each of [id, ...(linked?.(id) ?? [])]) {
        if (!canSelect(each)) continue
        if (on) next.add(each)
        else next.delete(each)
      }
      return next
    })
  }

  const toggleAll = () => setChosen(allSelected ? new Set() : new Set(selectable))

  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent) => {
      // Escape inside an open dialog closes the dialog, not the selection.
      if (event.key === 'Escape' && document.querySelector('dialog[open]') === null) stop()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [active, stop])

  useEffect(() => () => {
    if (press.current !== null) window.clearTimeout(press.current.timer)
  }, [])

  const cancelPress = () => {
    if (press.current === null) return
    window.clearTimeout(press.current.timer)
    press.current = null
  }

  /** Spread on a row: long press to start, tap to toggle while selecting. */
  const rowProps = (id: string) => ({
    'data-selected': active && chosen.has(id) ? 'true' : undefined,
    onPointerDown: (event: PointerEvent) => {
      swallowClick.current = false
      if (active || (event.pointerType === 'mouse' && event.button !== 0)) return
      cancelPress()
      press.current = {
        x: event.clientX,
        y: event.clientY,
        timer: window.setTimeout(() => {
          press.current = null
          swallowClick.current = true
          navigator.vibrate?.(15)
          start(id)
        }, LONG_PRESS_MS),
      }
    },
    onPointerMove: (event: PointerEvent) => {
      if (press.current !== null && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > MOVE_TOLERANCE_PX) cancelPress()
    },
    onPointerUp: cancelPress,
    onPointerCancel: cancelPress,
    onPointerLeave: cancelPress,
    onClickCapture: (event: MouseEvent) => {
      // The click that ends a long press must not open the row.
      if (swallowClick.current) {
        swallowClick.current = false
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (!active) return
      // The row's own checkbox handles itself.
      if ((event.target as HTMLElement).closest('input[type="checkbox"]') !== null) return
      event.preventDefault()
      event.stopPropagation()
      toggle(id)
    },
    // A long press on a phone would otherwise open the link or text menu.
    onContextMenu: (event: MouseEvent) => {
      if (press.current !== null || active || swallowClick.current) event.preventDefault()
    },
  })

  return { active, selected, selectable, allSelected, isSelected: (id: string) => chosen.has(id), canSelect, start, stop, toggle, toggleAll, rowProps }
}

export type RowSelection = ReturnType<typeof useRowSelection>
