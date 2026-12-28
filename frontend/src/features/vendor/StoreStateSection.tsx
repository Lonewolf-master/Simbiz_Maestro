/**
 * Store state on the manage page (DEC-0034):
 * - approval status is shown read-only: platform administrators approve,
 *   suspend, close and reopen stores;
 * - the vendor shows (published) or hides (draft) an approved store;
 * - the vendor can delete the store after reading what it removes and typing
 *   the store's exact name.
 */

import { useState } from 'react'
import { Button } from '../../components/Button.tsx'
import { Input } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { deleteVendorStore, updateVendorStore } from '../api.ts'
import { storeStateLabel, storeStateTone, type StoreVisibility, type VendorStore } from '../types.ts'

function formatDate(iso: string | null): string {
  if (iso === null) return ''
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

/** What the owner can and cannot do in the store's current state. */
function stateExplanation(store: VendorStore): { title: string; body: string } {
  switch (store.status) {
    case 'pending':
      return {
        title: 'Waiting for approval',
        body: 'A SiMBBiZ administrator reviews every new store. Meanwhile you can complete the profile, branding and draft products. Publishing products and sharing posts opens once the store is approved.',
      }
    case 'suspended':
      return {
        title: store.suspended_until === null ? 'Suspended' : `Suspended until ${formatDate(store.suspended_until)}`,
        body: 'An administrator suspended this store, so it is hidden from the public. It becomes active again automatically when the suspension ends.',
      }
    case 'closed':
      return {
        title: 'Closed by an administrator',
        body: 'This store is hidden from the public. Contact SiMBBiZ support if you think this is a mistake.',
      }
    default:
      return store.visibility === 'published'
        ? { title: 'Live', body: 'Your store is approved and shown to the public.' }
        : { title: 'Hidden (draft)', body: 'Your store is approved but hidden. Shoppers cannot find it, its products, posts or statuses until you publish it.' }
  }
}

export function StoreStateCard({ store, onUpdated }: { store: VendorStore; onUpdated: (store: VendorStore) => void }) {
  const { toast } = useToast()
  const [busy, setBusy] = useState<StoreVisibility | null>(null)
  const explanation = stateExplanation(store)
  const canChangeVisibility = store.status === 'active'

  const setVisibility = async (visibility: StoreVisibility) => {
    if (visibility === store.visibility || busy !== null) return
    setBusy(visibility)
    try {
      const updated = await updateVendorStore(store.id, { visibility })
      onUpdated(updated)
      toast(visibility === 'published' ? 'Your store is live.' : 'Your store is hidden from the public.', 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not change visibility.', 'error')
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="studio-card store-state" aria-labelledby="store-state-title">
      <div className="studio-card__head">
        <div>
          <h2 id="store-state-title">Status &amp; visibility</h2>
          <p className="text-muted text-sm">Approval is managed by SiMBBiZ administrators. You choose whether an approved store is shown.</p>
        </div>
      </div>

      <div className={`store-state__banner store-state__banner--${storeStateTone(store)}`} role="status">
        <span className={`status-dot status-dot--${storeStateTone(store)}`} aria-hidden="true" />
        <div>
          <strong>{explanation.title}</strong>
          <p>{explanation.body}</p>
          {store.status_reason !== null && (store.status === 'suspended' || store.status === 'closed') ? (
            <p className="store-state__reason">Reason: {store.status_reason}</p>
          ) : null}
        </div>
      </div>

      <div className="store-state__visibility" role="radiogroup" aria-label="Store visibility" aria-disabled={!canChangeVisibility}>
        {([
          ['published', 'Published', 'Shown to the public', 'eye'],
          ['draft', 'Draft', 'Hidden from the public', 'eye-off'],
        ] as const).map(([value, label, hint, icon]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={store.visibility === value}
            className={`store-state__option${store.visibility === value ? ' is-selected' : ''}`}
            disabled={!canChangeVisibility || busy !== null}
            onClick={() => void setVisibility(value)}
          >
            {busy === value ? <span className="spinner spinner--sm" /> : <Icon name={icon} size={18} />}
            <span>
              <strong>{label}</strong>
              <small>{hint}</small>
            </span>
          </button>
        ))}
      </div>
      {!canChangeVisibility ? (
        <p className="text-muted text-sm">Visibility can be changed once the store is approved and active ({storeStateLabel(store).toLowerCase()} now).</p>
      ) : null}
    </section>
  )
}

export function DeleteStoreSection({
  store,
  productCount,
  childStoreCount,
  onDeleted,
}: {
  store: VendorStore
  productCount: number
  childStoreCount: number
  onDeleted: () => void
}) {
  const { toast } = useToast()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const matches = typed.trim() === store.name.trim()
  const blocked = childStoreCount > 0

  const close = () => {
    if (deleting) return
    setOpen(false)
    setTyped('')
  }

  const copyName = async () => {
    try {
      await navigator.clipboard.writeText(store.name)
      toast('Store name copied.', 'success')
    } catch {
      toast('Copy failed — select the name and copy it instead.', 'error')
    }
  }

  const confirmDelete = async () => {
    if (!matches || blocked) return
    setDeleting(true)
    try {
      await deleteVendorStore(store.id, typed.trim())
      toast(`${store.name} was deleted.`, 'success')
      setOpen(false)
      onDeleted()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not delete the store.', 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section className="studio-card danger-zone" aria-labelledby="danger-title">
      <div className="studio-card__head">
        <div>
          <h2 id="danger-title">Delete store</h2>
          <p className="text-muted text-sm">Remove this store and everything in it from SiMBBiZ.</p>
        </div>
      </div>
      <div>
        <Button variant="danger" onClick={() => setOpen(true)}><Icon name="trash" size={16} /> Delete store</Button>
      </div>

      <Modal
        open={open}
        onClose={close}
        title={`Delete ${store.name}?`}
        footer={(
          <div className="danger-dialog__actions">
            <Button variant="secondary" onClick={close} disabled={deleting}>Cancel</Button>
            <Button variant="danger" onClick={() => void confirmDelete()} disabled={!matches || blocked} loading={deleting}>
              Delete store permanently
            </Button>
          </div>
        )}
      >
        <div className="danger-dialog">
          <div className="danger-dialog__alert" role="alert">
            <Icon name="alert" size={18} />
            <p><strong>This cannot be undone from the app.</strong> Read what happens before you continue.</p>
          </div>

          <ul className="danger-dialog__list">
            <li>The storefront and its link (<code>/store/{store.slug}</code>) stop working for everyone.</li>
            <li>
              {productCount === 1 ? 'Its product is' : `All ${productCount} of its products are`} deleted and disappear from search,
              feeds, collections and shoppers&rsquo; saved lists.
            </li>
            <li>Its posts, reels and statuses disappear.</li>
            <li>Followers lose the store; its reviews, comments and likes are no longer shown.</li>
            <li>Shoppers can no longer reach you through this store&rsquo;s WhatsApp, phone or email buttons.</li>
            <li>The store name and link become available to anyone else.</li>
            {store.is_main ? (
              <li>Your vendor account stays. To sell again you would create a new store and wait for approval again.</li>
            ) : null}
          </ul>

          {blocked ? (
            <p className="danger-dialog__blocked">
              This store has {childStoreCount === 1 ? 'a sub-store' : `${childStoreCount} sub-stores`}. Delete {childStoreCount === 1 ? 'it' : 'them'} first.
            </p>
          ) : (
            <>
              <p className="danger-dialog__prompt">To confirm, copy the store name below and paste it into the field.</p>
              <div className="danger-dialog__name">
                <code>{store.name}</code>
                <button type="button" className="btn btn--secondary btn--sm" onClick={() => void copyName()}>
                  <Icon name="copy" size={14} /> Copy
                </button>
              </div>
              <Input
                label="Store name"
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                placeholder="Paste the store name"
                autoComplete="off"
                spellCheck={false}
                error={typed !== '' && !matches ? 'The name does not match.' : undefined}
              />
            </>
          )}
        </div>
      </Modal>
    </section>
  )
}
