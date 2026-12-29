import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import { listSettings, updateSetting, type SettingRow } from '../lib/endpoints.ts'
import { formatRelative } from '../lib/format.ts'
import { Button, Card, ErrorNote, Loading, Note, PageHeader } from '../components/ui.tsx'
import { useToast } from '../components/toast-context.ts'

export default function SettingsPage() {
  const query = useQuery({ queryKey: ['settings'], queryFn: listSettings })
  if (query.isPending) return <Loading rows={8} />
  if (query.isError) return <ErrorNote error={query.error} onRetry={() => void query.refetch()} />
  const groups = new Map<string, SettingRow[]>()
  for (const item of query.data.items) groups.set(item.group, [...(groups.get(item.group) ?? []), item])

  return (
    <div className="page page--narrow">
      <PageHeader title="Settings" description="Platform-wide switches and limits. Only the Super Admin can change them; every change is recorded with its old and new value." />
      {[...groups.entries()].map(([group, items]) => (
        <Card key={group} title={group}>
          <div className="settings">
            {items.map((item) => <SettingRowEditor key={item.key} setting={item} />)}
          </div>
        </Card>
      ))}
    </div>
  )
}

function SettingRowEditor({ setting }: { setting: SettingRow }) {
  const toast = useToast()
  const client = useQueryClient()
  const [draft, setDraft] = useState(typeof setting.value === 'number' ? String(setting.value) : '')
  const mutation = useMutation({
    mutationFn: (value: unknown) => updateSetting(setting.key, value),
    onSuccess: () => {
      toast.show(`${setting.label} updated.`)
      void client.invalidateQueries({ queryKey: ['settings'] })
    },
  })
  const meta = setting.updated_at !== null ? `Changed ${formatRelative(setting.updated_at)}${setting.updated_by !== null ? ` by ${setting.updated_by}` : ''}` : 'Default value'
  const id = `setting-${setting.key.replace(/\W/g, '-')}`

  if (setting.type === 'boolean') {
    const on = setting.value === true
    return (
      <div className="setting">
        <div className="setting__text">
          <label htmlFor={id} className="setting__label">{setting.label}</label>
          <p className="muted small">{setting.description}</p>
          <p className="muted small">{meta}</p>
          {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
        </div>
        <button
          id={id}
          type="button"
          role="switch"
          aria-checked={on}
          className={`switch${on ? ' is-on' : ''}`}
          disabled={mutation.isPending}
          onClick={() => mutation.mutate(!on)}
        >
          <span className="switch__thumb" />
          <span className="visually-hidden">{on ? 'On' : 'Off'}</span>
        </button>
      </div>
    )
  }

  const number = Number(draft)
  const valid = draft !== '' && Number.isInteger(number) && number >= (setting.min ?? 0) && number <= (setting.max ?? Number.MAX_SAFE_INTEGER)
  const changed = valid && number !== setting.value
  return (
    <div className="setting">
      <div className="setting__text">
        <label htmlFor={id} className="setting__label">{setting.label}</label>
        <p className="muted small">{setting.description} Allowed: {setting.min} to {setting.max}{setting.unit !== undefined ? ` ${setting.unit}` : ''}.</p>
        <p className="muted small">{meta}</p>
        {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
      </div>
      <form
        className="setting__control"
        onSubmit={(event) => {
          event.preventDefault()
          if (changed) mutation.mutate(number)
        }}
      >
        <input id={id} type="number" className="input input--sm input--number" min={setting.min} max={setting.max} step={1} value={draft} onChange={(event) => setDraft(event.target.value)} aria-invalid={!valid || undefined} />
        {setting.unit !== undefined && <span className="muted small">{setting.unit}</span>}
        <Button type="submit" size="sm" variant="primary" disabled={!changed} busy={mutation.isPending}>Save</Button>
      </form>
    </div>
  )
}
