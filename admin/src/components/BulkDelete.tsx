import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import type { BulkDeleteResult, BulkTarget } from '../lib/endpoints.ts'
import { useToast } from './toast-context.ts'
import { Button, Dialog, Note, TextArea } from './ui.tsx'
import type { BulkAll, RowSelection } from './use-row-selection.ts'

/**
 * Bulk delete pieces for portal tables (DEC-0054): the bar shown while
 * selecting, the row and "select all" checkboxes, and the confirm dialog.
 */

/** A checkbox that can show "some selected" (indeterminate). */
export function SelectBox({ checked, indeterminate = false, disabled, label, onChange }: {
  checked: boolean
  indeterminate?: boolean
  disabled?: boolean
  label: string
  onChange: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current !== null) ref.current.indeterminate = indeterminate
  }, [indeterminate])
  return (
    <input
      ref={ref}
      type="checkbox"
      className="select-box"
      checked={checked}
      disabled={disabled}
      aria-label={label}
      title={disabled ? 'This one cannot be deleted from here' : undefined}
      onChange={onChange}
    />
  )
}

/** Header cell that ticks the rows on this page. Render only while selecting. */
export function SelectAllCell({ selection, noun }: { selection: RowSelection; noun: string }) {
  return (
    <th scope="col" className="select-cell">
      <SelectPageBox selection={selection} noun={noun} />
    </th>
  )
}

/** The "this page" checkbox, also used by lists that are not tables. */
export function SelectPageBox({ selection, noun }: { selection: RowSelection; noun: string }) {
  const count = selection.selectable.length
  return (
    <SelectBox
      checked={selection.allSelected}
      indeterminate={selection.selected.length > 0 && !selection.allSelected}
      disabled={count === 0}
      label={`Select the ${count} ${noun} on this page`}
      onChange={selection.toggleAll}
    />
  )
}

/** Row cell with that row's checkbox. Render only while selecting. */
export function SelectRowCell({ selection, id, name }: { selection: RowSelection; id: string; name: string }) {
  return (
    <td className="select-cell">
      <SelectBox checked={selection.isSelected(id)} disabled={!selection.canSelect(id)} label={`Select ${name}`} onChange={() => selection.toggle(id)} />
    </td>
  )
}

/**
 * Shown above the list while selecting: the count, "Select page (10)",
 * "Select all N" for every page (DEC-0060), Delete and Cancel.
 */
export function SelectionBar({ selection, noun, onDelete }: { selection: RowSelection; noun: { one: string; many: string }; onDelete: () => void }) {
  if (!selection.active) return null
  const count = selection.selected.length
  const pageCount = selection.selectable.length
  const name = (n: number) => (n === 1 ? noun.one : noun.many)
  const status = selection.allMatching
    ? `All ${selection.total} ${name(selection.total)} selected`
    : count === 0
      ? `Tap ${noun.many} to select them`
      : `${count} ${name(count)} selected${selection.allSelected && selection.canSelectAllMatching ? ' on this page' : ''}`
  return (
    <div className="selection-bar" role="toolbar" aria-label={`Selected ${noun.many}`}>
      <Button variant="ghost" size="sm" icon="x" onClick={selection.stop}>Cancel</Button>
      <span className="selection-bar__count" aria-live="polite">{status}</span>
      {selection.allMatching ? (
        <Button variant="secondary" size="sm" onClick={selection.toggleAll}>Clear selection</Button>
      ) : (
        <>
          <Button variant="secondary" size="sm" onClick={selection.toggleAll} disabled={pageCount === 0}>
            {selection.allSelected ? 'Clear page' : `Select page (${pageCount})`}
          </Button>
          {selection.canSelectAllMatching && (
            <Button variant="secondary" size="sm" icon="check" onClick={selection.selectAllMatching} title={`Every ${noun.one} that matches the search and filters, on every page`}>
              Select all {selection.total}
            </Button>
          )}
        </>
      )}
      <Button variant="danger" size="sm" icon="trash" disabled={count === 0 && !selection.allMatching} onClick={onDelete}>Delete</Button>
    </div>
  )
}

export interface BulkItem {
  id: string
  name: string
}

/**
 * Confirms a bulk delete, asks for the reason, then reports what was skipped.
 * With `all`, it deletes every item that matches the list's filters, on every
 * page, in one request (DEC-0060).
 */
export function BulkDeleteDialog({ open, items, all = null, noun, warning, reasonHint, run, onClose, onDone }: {
  open: boolean
  items: BulkItem[]
  all?: BulkAll | null
  noun: { one: string; many: string }
  warning: ReactNode
  reasonHint: string
  run: (target: BulkTarget, reason: string) => Promise<BulkDeleteResult>
  onClose: () => void
  onDone: (result: BulkDeleteResult) => void
}) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [result, setResult] = useState<BulkDeleteResult | null>(null)
  // What this dialog was opened for stays fixed until it closes, even when the
  // page clears its selection after the delete.
  const [opened, setOpened] = useState<{ open: boolean; all: BulkAll | null }>({ open: false, all: null })
  if (opened.open !== open) setOpened({ open, all: open ? all : opened.all })
  const target = opened.all
  const names = new Map(items.map((item) => [item.id, item.name]))
  const mutation = useMutation({
    mutationFn: () => run(
      target === null ? { ids: items.map((item) => item.id) } : { all: true, filters: target.filters, expected: target.total },
      reason.trim(),
    ),
    onSuccess: (done) => {
      onDone(done)
      const count = done.deleted.length
      if (count > 0) toast.show(`${count} ${count === 1 ? noun.one : noun.many} deleted.`)
      if (done.skipped.length === 0) close()
      else setResult(done)
    },
  })

  function close() {
    setReason('')
    setResult(null)
    mutation.reset()
    onClose()
  }

  const count = target === null ? items.length : target.total
  const label = `${target === null ? '' : 'all '}${count} ${count === 1 ? noun.one : noun.many}`
  const tooShort = reason.trim().length < 5

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!tooShort && !mutation.isPending) mutation.mutate()
  }

  if (result !== null) {
    return (
      <Dialog open={open} title="Some were not deleted" size="sm" onClose={close}>
        <div className="stack">
          {result.deleted.length > 0 && <Note tone="success">{result.deleted.length} deleted.</Note>}
          {target === null ? (
            <ul className="bulk-list">
              {result.skipped.map((item) => (
                <li key={item.id}><strong>{names.get(item.id) ?? 'Unknown'}</strong> — {item.reason}</li>
              ))}
            </ul>
          ) : (
            // Most of these were never on screen, so group them by reason.
            <ul className="bulk-list">
              {[...countBy(result.skipped.map((item) => item.reason))].map(([why, n]) => (
                <li key={why}><strong>{n} {n === 1 ? noun.one : noun.many}</strong> — {why}</li>
              ))}
            </ul>
          )}
          <div className="row row--end"><Button variant="primary" onClick={close}>Done</Button></div>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} title={`Delete ${label}?`} size="sm" onClose={close}>
      <form className="stack" onSubmit={submit}>
        {target === null ? (
          <ul className="bulk-list">
            {items.slice(0, 5).map((item) => <li key={item.id}>{item.name}</li>)}
            {count > 5 && <li className="muted">and {count - 5} more</li>}
          </ul>
        ) : (
          <p className="muted">Every {noun.one} that matches the current search and filters, on every page. Those that cannot be deleted are skipped and listed afterwards.</p>
        )}
        <Note tone="warning">{warning}</Note>
        <TextArea label="Reason" value={reason} rows={3} maxLength={500} required hint={reasonHint} onChange={(event) => setReason(event.target.value)} />
        {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
        <div className="row row--end">
          <Button variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" variant="danger" icon="trash" busy={mutation.isPending} disabled={tooShort}>Delete {label}</Button>
        </div>
      </form>
    </Dialog>
  )
}

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return counts
}
