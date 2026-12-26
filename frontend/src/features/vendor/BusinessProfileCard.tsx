/**
 * Business profile (vendor-level, not per store): the business name shoppers
 * see on branches and the owner's description. Saved via PATCH /vendor/me,
 * then the shared vendor context is refreshed so every studio screen and the
 * storefronts pick up the change.
 */

import { useState, type FormEvent } from 'react'
import { Button } from '../../components/Button.tsx'
import { Input, Textarea } from '../../components/FormControls.tsx'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { updateVendorProfile } from '../api.ts'

const NAME_MAX = 160
const DESCRIPTION_MAX = 2000

export function BusinessProfileCard() {
  const vendor = useVendor()
  const { user } = useAuth()
  const { toast } = useToast()
  const profile = vendor.vendor
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [busy, setBusy] = useState(false)

  if (profile === null) return null

  const startEditing = () => {
    setName(profile.business_name)
    setDescription(profile.business_description ?? '')
    setEditing(true)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const trimmed = name.trim()
    if (trimmed === '' || busy) return
    setBusy(true)
    try {
      await updateVendorProfile({ business_name: trimmed, business_description: description.trim() === '' ? null : description.trim() })
      await vendor.refresh()
      toast('Business profile updated', 'success')
      setEditing(false)
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update the business profile.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="studio-card" aria-labelledby="business-profile">
      <div className="studio-card__head">
        <h2 id="business-profile">Business profile</h2>
        {!editing ? (
          <button type="button" className="btn btn--secondary btn--sm" onClick={startEditing}>
            <Icon name="edit" size={14} /> Edit
          </button>
        ) : null}
      </div>
      {editing ? (
        <form className="studio-form-stack" onSubmit={submit}>
          <Input label="Business name" required maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} hint="Shown on your storefronts and in shopper notifications." />
          <Textarea label="About the business" optional rows={3} maxLength={DESCRIPTION_MAX} value={description} onChange={(e) => setDescription(e.target.value)} />
          <div className="studio-form-actions">
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy} disabled={name.trim() === ''}>Save</Button>
          </div>
        </form>
      ) : (
        <dl className="studio-facts">
          <div><dt>Business name</dt><dd>{profile.business_name}</dd></div>
          <div><dt>Owner</dt><dd>{user?.display_name ?? '—'}</dd></div>
          <div><dt>Account status</dt><dd className="cap">{profile.status}</dd></div>
          <div><dt>About</dt><dd>{profile.business_description || <span className="text-faint">Not added yet</span>}</dd></div>
        </dl>
      )}
    </section>
  )
}
