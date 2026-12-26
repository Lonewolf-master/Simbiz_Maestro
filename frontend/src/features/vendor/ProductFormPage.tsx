/**
 * Product authoring (TP-0503/0504/0505/0506 frontend): create and edit vendor
 * products end-to-end.
 *
 * - Create: `/vendor/products/new?store=<storeId>` → POST
 *   /vendor/stores/:storeId/products, then redirects to the editor.
 * - Edit: `/vendor/products/:productId` → GET /vendor/products/:id, PATCH for
 *   content fields, dedicated endpoints for availability, publish/unpublish,
 *   variants and media.
 *
 * Behaviour notes mirrored from the API:
 * - Attributes validate against the category's *effective* schema (category +
 *   ancestors, nearest wins) — see categoryUtils.fetchEffectiveAttributes.
 * - Editing a published product returns it to pending_review (re-review).
 * - publish → pending_review for draft/rejected/archived; pending_review →
 *   published runs the completeness guard (category + ≥1 approved-linked
 *   media + valid attributes) and the configurable listing limit.
 * - Delete is only possible from draft/rejected/archived.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '../../components/Button.tsx'
import { Input, Select, Textarea } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { Icon } from '../../components/icons.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import { useVendor } from '../../app/vendor-context.ts'
import { queryClient } from '../../app/query.ts'
import { DropZone, UploadTile } from '../social/MediaPickers.tsx'
import { IMAGE_TYPES, useMediaUploads } from '../social/use-media-uploads.ts'
import {
  createVendorProduct,
  replaceVendorProductMedia,
  deleteVendorProduct,
  getVendorProduct,
  publishVendorProduct,
  setVendorProductAvailability,
  unpublishVendorProduct,
  updateVendorProduct,
  type VendorProductPatch,
} from '../api.ts'
import { AttributeFields } from './ProductAttributeFields.tsx'
import { ProductMediaSection } from './ProductMediaSection.tsx'
import { ProductVariantsSection } from './ProductVariantsSection.tsx'
import { ProductHistorySection } from './ProductHistorySection.tsx'
import { attributesToInputs, inputsToAttributes, type AttributeInputs } from './attributeForm.ts'
import { fetchEffectiveAttributes, flattenCategories, loadCategoryTree, type FlatCategory } from './categoryUtils.ts'
import {
  AVAILABILITY_LABELS,
  minorUnitsToPriceInput,
  priceToMinorUnits,
  PRODUCT_STATUS_LABELS,
  type AttributeDefinition,
  type Availability,
  type CategoryNode,
  type ProductStatus,
  type VendorProductDetail,
} from '../types.ts'

const COPY = {
  createTitle: 'New product',
  editTitle: 'Edit product',
  back: 'Back',
  basicsSection: 'Basics',
  name: 'Product name',
  description: 'Description',
  price: 'Price',
  currency: 'Currency',
  currencyHint: 'ISO 4217 code. XAF has no subunits — enter whole francs.',
  category: 'Category',
  categoryNone: 'Select a category…',
  categoryRequired: 'Choose a category to continue.',
  categoryPolicy:
    'Only physical goods can be listed — service offerings are not supported. Categories are limited to physical-goods categories.',
  categoryNotAllowed:
    'That category cannot be used for product listings. Choose an active physical-goods category.',
  slug: 'Custom slug (optional)',
  slugHint: 'Auto-generated from the name when empty.',
  availability: 'Availability',
  attributesSection: 'Category attributes',
  attributesLoading: 'Loading category attributes…',
  save: 'Save product',
  saving: 'Saving…',
  saved: 'Product saved.',
  created: 'Product created as a draft.',
  publish: 'Submit for review',
  approve: 'Approve & publish',
  unpublish: 'Unpublish',
  delete: 'Delete product',
  deleteTitle: 'Delete this product?',
  deleteBody: 'The product will be removed from your catalogue. This cannot be undone.',
  deleteConfirm: 'Delete',
  working: 'Working…',
  cancel: 'Cancel',
  loadError: 'Could not load this product.',
  notFound: 'Product not found or not owned by your vendor account.',
  retry: 'Retry',
  missingStore: 'Pick a store first — open “Add product” from a store on your dashboard.',
  goDashboard: 'Go to dashboard',
  publishedEditNote:
    'This product is published. Saving changes returns it to review before it is public again.',
  pendingNote: 'Awaiting review. It will appear publicly once approved.',
  draftNote: 'Drafts are hidden from shoppers until submitted and published.',
  rejectedNote: 'This product was rejected. Update it and submit it for review again.',
  archivedNote: 'Archived products are hidden. Submit for review to relist.',
  removedNote: 'This product was removed by moderation and can no longer be edited.',
  suspendedNote: 'This product is suspended and cannot be edited.',
  genericError: 'Something went wrong. Please try again.',
  historySection: 'History',
} as const

const AVAILABILITIES = Object.keys(AVAILABILITY_LABELS) as Availability[]

function invalidateStudio() {
  void queryClient.invalidateQueries({ queryKey: ['vendor'] })
  void queryClient.invalidateQueries({ queryKey: ['products'] })
  void queryClient.invalidateQueries({ queryKey: ['collection'] })
}

function statusNote(status: ProductStatus): string | null {
  switch (status) {
    case 'published': return COPY.publishedEditNote
    case 'pending_review': return COPY.pendingNote
    case 'draft': return COPY.draftNote
    case 'rejected': return COPY.rejectedNote
    case 'archived': return COPY.archivedNote
    case 'removed': return COPY.removedNote
    case 'suspended': return COPY.suspendedNote
    default: return null
  }
}

export function ProductFormPage() {
  const { productId } = useParams()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { toast } = useToast()
  const isCreate = productId === undefined
  const vendor = useVendor()
  // `?store=` wins when the vendor owns it; otherwise the studio's active store.
  const createStore = vendor.ownedStore(searchParams.get('store')) ?? vendor.activeStore
  const createStoreId = createStore?.id ?? ''
  const uploads = useMediaUploads(isCreate && createStoreId !== '' ? createStoreId : null, { allowVideo: false })

  const [tree, setTree] = useState<CategoryNode[] | null>(null)
  const [flatCategories, setFlatCategories] = useState<FlatCategory[]>([])
  const [product, setProduct] = useState<VendorProductDetail | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Form state
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [currency, setCurrency] = useState('XAF')
  const [categoryId, setCategoryId] = useState('')
  const [slug, setSlug] = useState('')
  const [availability, setAvailability] = useState<Availability>('available')
  const [attributeDefs, setAttributeDefs] = useState<AttributeDefinition[]>([])
  const [defsCategoryId, setDefsCategoryId] = useState<string | null>(null)
  const [attrInputs, setAttrInputs] = useState<AttributeInputs>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionBusy, setActionBusy] = useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)

  // Category tree (shared cache) + definitions for the selected category.
  useEffect(() => {
    let cancelled = false
    loadCategoryTree()
      .then((nodes) => {
        if (cancelled) return
        setTree(nodes)
        setFlatCategories(flattenCategories(nodes))
      })
      .catch(() => { if (!cancelled) setLoadError(COPY.loadError) })
    return () => { cancelled = true }
  }, [])

  // Attribute definitions follow the selected category: fetch the effective
  // schema (category + ancestors) whenever it changes, then prune inputs to
  // the defined keys. All setState happens inside async callbacks.
  useEffect(() => {
    if (tree === null || categoryId === '') return
    let cancelled = false
    fetchEffectiveAttributes(categoryId, tree)
      .then((defs) => {
        if (cancelled) return
        setAttributeDefs(defs)
        setDefsCategoryId(categoryId)
        const defined = new Set(defs.map((d) => d.key))
        setAttrInputs((prev) => {
          const next: AttributeInputs = {}
          for (const [k, v] of Object.entries(prev)) if (defined.has(k)) next[k] = v
          return next
        })
      })
      .catch(() => {
        if (cancelled) return
        setAttributeDefs([])
        setDefsCategoryId(categoryId)
      })
    return () => { cancelled = true }
  }, [tree, categoryId])

  const attributesPending = categoryId !== '' && defsCategoryId !== categoryId
  const effectiveDefs = defsCategoryId === categoryId ? attributeDefs : []

  // Edit mode: load the product once.
  useEffect(() => {
    if (isCreate || productId === undefined || product !== null) return
    let cancelled = false
    getVendorProduct(productId)
      .then((p) => {
        if (cancelled) return
        setProduct(p)
        setName(p.name)
        setDescription(p.description ?? '')
        setPrice(minorUnitsToPriceInput(p.price_minor_units, p.currency))
        setCurrency(p.currency)
        setCategoryId(p.category_id ?? '')
        setSlug(p.slug)
        setAvailability(p.availability)
        setAttrInputs(attributesToInputs(p.attributes))
      })
      .catch((err) => setLoadError(err instanceof ApiError && err.status === 404 ? COPY.notFound : COPY.loadError))
    return () => { cancelled = true }
  }, [isCreate, productId, product])

  const editable = product === null || (product.status !== 'removed' && product.status !== 'suspended')
  const note = product === null ? null : statusNote(product.status)

  const minorUnits = useMemo(() => priceToMinorUnits(price, currency), [price, currency])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (categoryId === '') {
      setFormError(COPY.categoryRequired)
      return
    }
    if (minorUnits === null) {
      setFormError('Enter a valid non-negative price.')
      return
    }
    if (attributesPending) {
      setFormError('Category attributes are still loading — try again in a moment.')
      return
    }
    const attributes = inputsToAttributes(effectiveDefs, attrInputs)
    setSaving(true)
    try {
      if (isCreate) {
        const created = await createVendorProduct(createStoreId, {
          name: name.trim(),
          description: description.trim(),
          price_minor_units: minorUnits,
          currency: currency.trim().toUpperCase(),
          category_id: categoryId,
          ...(slug.trim() !== '' ? { slug: slug.trim() } : {}),
          attributes,
          availability,
        })
        // Link the photos picked during creation (approved ones; pending
        // photos stay in the vendor's library until moderation approves them).
        if (uploads.approvedIds.length > 0) {
          try {
            await replaceVendorProductMedia(created.id, uploads.approvedIds.map((mediaId, index) => ({ media_id: mediaId, sort_order: index, is_primary: index === 0 })))
          } catch {
            toast('Product saved, but its photos could not be attached. Add them from the editor.', 'error')
          }
        }
        invalidateStudio()
        toast(uploads.pending.length > 0
          ? `${COPY.created} ${uploads.pending.length} photo(s) are awaiting review — link them from Photos once approved.`
          : COPY.created, 'success')
        navigate(`/vendor/products/${created.id}`, { replace: true })
        return
      }
      if (product === null) return
      const patch: VendorProductPatch = {
        name: name.trim(),
        description: description.trim(),
        price_minor_units: minorUnits,
        currency: currency.trim().toUpperCase(),
        category_id: categoryId,
        attributes,
      }
      if (slug.trim() !== '' && slug.trim() !== product.slug) patch.slug = slug.trim()
      await updateVendorProduct(product.id, patch)
      if (availability !== product.availability) {
        await setVendorProductAvailability(product.id, availability)
      }
      const refreshed = await getVendorProduct(product.id)
      setProduct(refreshed)
      setAttrInputs(attributesToInputs(refreshed.attributes))
      invalidateStudio()
      toast(COPY.saved, 'success')
    } catch (err) {
      const message =
        err instanceof ApiError && err.code === 'CATEGORY_NOT_ALLOWED'
          ? COPY.categoryNotAllowed
          : err instanceof ApiError
            ? err.message
            : COPY.genericError
      setFormError(message)
      toast(message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const lifecycle = async (action: 'publish' | 'unpublish') => {
    if (product === null) return
    setActionBusy(action)
    try {
      const updated = action === 'publish'
        ? await publishVendorProduct(product.id)
        : await unpublishVendorProduct(product.id)
      setProduct({ ...product, ...updated })
      invalidateStudio()
      toast(action === 'publish' ? 'Status updated.' : 'Product unpublished.', 'success')
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.genericError, 'error')
    } finally {
      setActionBusy(null)
    }
  }

  const confirmDelete = async () => {
    if (product === null) return
    setActionBusy('delete')
    try {
      await deleteVendorProduct(product.id)
      toast('Product deleted.', 'success')
      invalidateStudio()
      navigate('/vendor/products', { replace: true })
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.genericError, 'error')
      setActionBusy(null)
      setDeleteOpen(false)
    }
  }

  const reload = useCallback(() => {
    if (product === null) return
    getVendorProduct(product.id)
      .then(setProduct)
      .catch(() => { /* keep stale data; sections show their own errors */ })
  }, [product])

  if (isCreate && createStoreId === '') {
    return (
      <div className="studio-page">
        <div className="empty">
          <span className="empty__icon"><Icon name="store-front" size={24} /></span>
          <h3>{vendor.status === 'loading' ? 'Loading your store…' : 'No store selected'}</h3>
          {vendor.status !== 'loading' ? <Link to="/vendor/stores" className="btn btn--primary btn--sm">{COPY.goDashboard}</Link> : null}
        </div>
      </div>
    )
  }

  const productLoading = !isCreate && product === null && loadError === null
  if (tree === null || productLoading) {
    return <div className="studio-page"><LoadingBlock label="Loading…" /></div>
  }

  if (loadError !== null && (isCreate || product === null)) {
    return (
      <div className="studio-page">
        <div className="empty" role="alert">
          <span className="empty__icon"><Icon name="circle-alert" size={24} /></span>
          <h3>{loadError}</h3>
          <Link to="/vendor/products" className="btn btn--secondary btn--sm">Back to products</Link>
        </div>
      </div>
    )
  }

  const canDelete = product !== null && ['draft', 'rejected', 'archived'].includes(product.status)
  const showPublish = product !== null && ['draft', 'rejected', 'archived', 'pending_review'].includes(product.status)
  const storeName = product !== null ? vendor.ownedStore(product.store_id)?.name : createStore?.name
  const saveDisabled = name.trim() === '' || description.trim() === '' || attributesPending || uploads.uploading

  return (
    <div className="studio-page">
      <header className="studio-head">
        <div>
          <Link to="/vendor/products" className="studio-back"><Icon name="arrow-left" size={16} /> Products</Link>
          <h1>{isCreate ? COPY.createTitle : product?.name ?? COPY.editTitle}</h1>
          <p>
            {product !== null ? (
              <><span className={`chip chip--${product.status}`}>{PRODUCT_STATUS_LABELS[product.status]}</span> <span className="text-faint">/{product.slug}</span></>
            ) : (
              <>New listing in <strong>{storeName}</strong>. It is saved as a draft until you submit it.</>
            )}
          </p>
        </div>
        <div className="studio-head__actions">
          {product !== null && product.status === 'published' ? (
            <Link to={`/product/${product.slug}`} className="btn btn--secondary btn--md"><Icon name="external" size={16} /> View live</Link>
          ) : null}
          {editable ? (
            <Button type="submit" form="product-form" loading={saving} disabled={saveDisabled} className="studio-head__submit">
              {saving ? COPY.saving : isCreate ? 'Create product' : COPY.save}
            </Button>
          ) : null}
        </div>
      </header>

      {note !== null ? <div className="studio-banner" role="status"><Icon name="info" size={18} /><div><p>{note}</p></div></div> : null}

      <div className="studio-form">
        <form id="product-form" onSubmit={submit} className="studio-form__main">
          {isCreate ? (
            <section className="studio-card" aria-labelledby="photos-title">
              <div className="studio-card__head">
                <div>
                  <h2 id="photos-title">Photos</h2>
                  <p className="text-muted text-sm">The first photo is the cover. At least one approved photo is needed to publish.</p>
                </div>
              </div>
              {uploads.items.length === 0 ? (
                <DropZone onFiles={uploads.add} accept={IMAGE_TYPES.join(',')}>
                  <span className="dropzone__text">
                    <strong>Add product photos</strong>
                    <small>Drag and drop or browse · JPG, PNG, WebP, GIF up to 10 MB · up to 10 photos</small>
                  </span>
                </DropZone>
              ) : (
                <div className="upload-grid upload-grid--product">
                  {uploads.items.map((item, index) => (
                    <div key={item.key} className="upload-cell">
                      <UploadTile item={item} onRemove={() => uploads.remove(item.key)} onRetry={() => uploads.retry(item.key)} />
                      {index === 0 ? <span className="upload-cell__cover">Cover</span> : null}
                    </div>
                  ))}
                  {uploads.items.length < 10 ? <DropZone compact onFiles={uploads.add} accept={IMAGE_TYPES.join(',')} /> : null}
                </div>
              )}
              {uploads.rejection ? <p className="form-note form-note--error" role="alert">{uploads.rejection}</p> : null}
              {uploads.pending.length > 0 ? (
                <p className="form-note"><Icon name="clock" size={14} /> Photos awaiting moderation are kept in your library and can be linked from the editor once approved.</p>
              ) : null}
            </section>
          ) : null}

          <section className="studio-card" aria-labelledby="basics-title">
            <div className="studio-card__head"><h2 id="basics-title">{COPY.basicsSection}</h2></div>
            <div className="studio-fields">
              <Input label={COPY.name} required maxLength={500} value={name} onChange={(e) => setName(e.target.value)} disabled={!editable} placeholder="e.g. Handwoven raffia basket" />
              <Textarea label={COPY.description} required maxLength={10000} rows={5} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!editable} placeholder="Materials, size, condition, what is included…" />
              <div className="studio-fields__row">
                <Input label={COPY.price} required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} disabled={!editable} placeholder="0" />
                <Input label={COPY.currency} required maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} disabled={!editable} hint={COPY.currencyHint} />
              </div>
              <Select label={COPY.category} required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={!editable} hint={COPY.categoryPolicy}>
                <option value="">{COPY.categoryNone}</option>
                {flatCategories.map((c) => (
                  <option key={c.id} value={c.id}>{'— '.repeat(c.depth)}{c.label}</option>
                ))}
              </Select>
              <Input label={COPY.slug} optional value={slug} onChange={(e) => setSlug(e.target.value)} hint={COPY.slugHint} placeholder={isCreate ? 'auto-generated' : undefined} disabled={!editable} />
            </div>
          </section>

          <section className="studio-card" aria-labelledby="attributes-title">
            <div className="studio-card__head"><h2 id="attributes-title">{COPY.attributesSection}</h2></div>
            {categoryId === '' ? (
              <p className="text-muted text-sm">{COPY.categoryRequired}</p>
            ) : attributesPending ? (
              <LoadingBlock label={COPY.attributesLoading} />
            ) : effectiveDefs.length === 0 ? (
              <p className="text-muted text-sm">This category has no additional attributes.</p>
            ) : (
              <AttributeFields
                definitions={effectiveDefs}
                values={attrInputs}
                onChange={(key, value) => setAttrInputs((prev) => ({ ...prev, [key]: value }))}
                disabled={!editable}
              />
            )}
          </section>

          {product !== null ? (
            <>
              <section className="studio-card">
                <ProductMediaSection productId={product.id} storeId={product.store_id} media={product.media} onChanged={reload} />
              </section>
              <section className="studio-card">
                <ProductVariantsSection product={product} variants={product.variants} onChanged={reload} />
              </section>
              <section className="studio-card">
                <ProductHistorySection productId={product.id} />
              </section>
            </>
          ) : null}

          {formError !== null ? <p className="field__error" role="alert">{formError}</p> : null}

          {editable ? (
            <div className="studio-form__submit">
              <Button type="submit" loading={saving} disabled={saveDisabled} className="btn--block">
                {saving ? COPY.saving : isCreate ? 'Create product' : COPY.save}
              </Button>
            </div>
          ) : null}
        </form>

        <aside className="studio-form__side">
          <section className="studio-card" aria-labelledby="availability-title">
            <div className="studio-card__head"><h2 id="availability-title">{COPY.availability}</h2></div>
            <Select label="Shown to shoppers as" value={availability} onChange={(e) => setAvailability(e.target.value as Availability)} disabled={!editable}>
              {AVAILABILITIES.map((a) => <option key={a} value={a}>{AVAILABILITY_LABELS[a]}</option>)}
            </Select>
            {!isCreate ? <p className="form-note">Availability changes apply when you save.</p> : null}
          </section>

          {product !== null ? (
            <section className="studio-card" aria-labelledby="publishing-title">
              <div className="studio-card__head"><h2 id="publishing-title">Publishing</h2></div>
              <ol className="publish-steps">
                <li className={product.status !== 'draft' ? 'done' : 'current'}>Draft</li>
                <li className={product.status === 'pending_review' ? 'current' : product.status === 'published' ? 'done' : ''}>In review</li>
                <li className={product.status === 'published' ? 'current done' : ''}>Published</li>
              </ol>
              <div className="studio-stack-sm">
                {showPublish ? (
                  <Button variant="primary" className="btn--block" loading={actionBusy === 'publish'} disabled={actionBusy !== null} onClick={() => void lifecycle('publish')}>
                    {actionBusy === 'publish' ? COPY.working : product.status === 'pending_review' ? COPY.approve : COPY.publish}
                  </Button>
                ) : null}
                {product.status === 'published' ? (
                  <Button variant="secondary" className="btn--block" loading={actionBusy === 'unpublish'} disabled={actionBusy !== null} onClick={() => void lifecycle('unpublish')}>
                    {COPY.unpublish}
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button variant="danger" className="btn--block" onClick={() => setDeleteOpen(true)} disabled={actionBusy !== null}>
                    <Icon name="trash" size={14} /> {COPY.delete}
                  </Button>
                ) : null}
              </div>
            </section>
          ) : (
            <section className="studio-card">
              <div className="studio-card__head"><h2>What happens next</h2></div>
              <ol className="next-steps">
                <li>Your product is saved as a <strong>draft</strong>.</li>
                <li>Add variants if it comes in sizes or colours.</li>
                <li><strong>Submit for review</strong> — once approved it goes live and followers are notified.</li>
              </ol>
            </section>
          )}
        </aside>
      </div>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={COPY.deleteTitle}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteOpen(false)} disabled={actionBusy === 'delete'}>{COPY.cancel}</Button>
            <Button variant="danger" onClick={() => void confirmDelete()} loading={actionBusy === 'delete'}>{COPY.deleteConfirm}</Button>
          </>
        }
      >
        <p className="text-muted">{COPY.deleteBody}</p>
      </Modal>
    </div>
  )
}
