import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import type { BulkDeleteResult } from '../lib/endpoints.ts'
import { useToast } from './toast-context.ts'
import { Button, Dialog, Note, TextArea } from './ui.tsx'
import type { RowSelection } from './use-row-selection.ts'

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

/** Header cell with "select all on this page". Render only while selecting. */
export function SelectAllCell({ selection, noun }: { selection: RowSelection; noun: string }) {
  return (
    <th scope="col" className="select-cell">
      <SelectBox
        checked={selection.allSelected}
        indeterminate={selection.selected.length > 0 && !selection.allSelected}
        disabled={selection.selectable.length === 0}
        label={`Select all ${noun} on this page`}
        onChange={selection.toggleAll}
      />
    </th>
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

/** Shown above the table while selecting: count, Delete and Cancel. */
export function SelectionBar({ selection, noun, onDelete }: { selection: RowSelection; noun: { one: string; many: string }; onDelete: () => void }) {
  if (!selection.active) return null
  const count = selection.selected.length
  return (
    <div className="selection-bar" role="toolbar" aria-label={`Selected ${noun.many}`}>
      <Button variant="ghost" size="sm" icon="x" onClick={selection.stop}>Cancel</Button>
      <span className="selection-bar__count" aria-live="polite">
        {count === 0 ? `Tap ${noun.many} to select them` : `${count} ${count === 1 ? noun.one : noun.many} selected`}
      </span>
      <Button variant="secondary" size="sm" onClick={selection.toggleAll} disabled={selection.selectable.length === 0}>
        {selection.allSelected ? 'Clear all' : 'Select all'}
      </Button>
      <Button variant="danger" size="sm" icon="trash" disabled={count === 0} onClick={onDelete}>Delete</Button>
    </div>
  )
}

export interface BulkItem {
  id: string
  name: string
}

/** Confirms a bulk delete, asks for the reason, then reports what was skipped. */
export function BulkDeleteDialog({ open, items, noun, warning, reasonHint, run, onClose, onDone }: {
  open: boolean
  items: BulkItem[]
  noun: { one: string; many: string }
  warning: ReactNode
  reasonHint: string
  run: (ids: string[], reason: string) => Promise<BulkDeleteResult>
  onClose: () => void
  onDone: (result: BulkDeleteResult) => void
}) {
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [result, setResult] = useState<BulkDeleteResult | null>(null)
  const names = new Map(items.map((item) => [item.id, item.name]))
  const mutation = useMutation({
    mutationFn: () => run(items.map((item) => item.id), reason.trim()),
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

  const count = items.length
  const label = `${count} ${count === 1 ? noun.one : noun.many}`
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
          <ul className="bulk-list">
            {result.skipped.map((item) => (
              <li key={item.id}><strong>{names.get(item.id) ?? 'Unknown'}</strong> — {item.reason}</li>
            ))}
          </ul>
          <div className="row row--end"><Button variant="primary" onClick={close}>Done</Button></div>
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} title={`Delete ${label}?`} size="sm" onClose={close}>
      <form className="stack" onSubmit={submit}>
        <ul className="bulk-list">
          {items.slice(0, 5).map((item) => <li key={item.id}>{item.name}</li>)}
          {count > 5 && <li className="muted">and {count - 5} more</li>}
        </ul>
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
