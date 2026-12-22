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
import { Badge, Card } from '../../components/Cards.tsx'
import { Button } from '../../components/Button.tsx'
import { Input, Select, Textarea } from '../../components/FormControls.tsx'
import { Modal } from '../../components/Modal.tsx'
import { LoadingBlock } from '../../components/Feedback.tsx'
import { SectionHeader } from '../../components/Navigation.tsx'
import { useToast } from '../../components/toast-context.ts'
import { ApiError } from '../../app/api.ts'
import {
  createVendorProduct,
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
  const createStoreId = searchParams.get('store') ?? ''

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
        toast(COPY.created, 'success')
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
      navigate(`/vendor/stores/${product.store_id}/products`, { replace: true })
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
      <div className="page">
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <p className="muted">{COPY.missingStore}</p>
            <Link to="/vendor" className="btn btn--primary">{COPY.goDashboard}</Link>
          </div>
        </Card>
      </div>
    )
  }

  const productLoading = !isCreate && product === null && loadError === null
  if (tree === null || productLoading) {
    return <div className="page"><LoadingBlock label="Loading…" /></div>
  }

  if (loadError !== null && (isCreate || product === null)) {
    return (
      <div className="page">
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <p role="alert" className="field__error">{loadError}</p>
            <Link to="/vendor" className="btn btn--secondary">{COPY.retry}</Link>
          </div>
        </Card>
      </div>
    )
  }

  const canDelete = product !== null && ['draft', 'rejected', 'archived'].includes(product.status)
  const showPublish = product !== null && ['draft', 'rejected', 'archived', 'pending_review'].includes(product.status)

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header className="row row--between row--wrap" style={{ gap: '0.75rem' }}>
        <div>
          <h1>{isCreate ? COPY.createTitle : `${COPY.editTitle} — ${product?.name ?? ''}`}</h1>
          {product !== null ? (
            <p className="muted small" style={{ marginTop: '0.25rem' }}>
              <Badge variant={product.status === 'published' ? 'primary' : product.status === 'pending_review' ? 'accent' : 'neutral'}>
                {PRODUCT_STATUS_LABELS[product.status]}
              </Badge>{' '}
              /{product.slug}
            </p>
          ) : null}
        </div>
        <div className="row" style={{ gap: '0.5rem' }}>
          {product !== null ? (
            <Link to={`/vendor/stores/${product.store_id}/products`} className="btn btn--ghost btn--sm">{COPY.back}</Link>
          ) : (
            <Link to="/vendor" className="btn btn--ghost btn--sm">{COPY.back}</Link>
          )}
        </div>
      </header>

      {note !== null ? <p className="muted small" role="status">{note}</p> : null}

      <form onSubmit={submit} className="stack" style={{ gap: '1.5rem' }}>
        <section aria-label={COPY.basicsSection}>
          <SectionHeader title={COPY.basicsSection} />
          <Card>
            <div className="card__body stack" style={{ gap: '1rem' }}>
              <Input label={COPY.name} required maxLength={500} value={name} onChange={(e) => setName(e.target.value)} disabled={!editable} />
              <Textarea label={COPY.description} required maxLength={10000} rows={4} value={description} onChange={(e) => setDescription(e.target.value)} disabled={!editable} />
              <div className="row row--wrap" style={{ gap: '1rem' }}>
                <div style={{ flex: '1 1 10rem' }}>
                  <Input label={COPY.price} required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} disabled={!editable} />
                </div>
                <div style={{ flex: '0 1 8rem' }}>
                  <Input label={COPY.currency} required maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} disabled={!editable} hint={COPY.currencyHint} />
                </div>
                <div style={{ flex: '1 1 12rem' }}>
                  <Select label={COPY.category} required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={!editable} hint={COPY.categoryPolicy}>
                    <option value="">{COPY.categoryNone}</option>
                    {flatCategories.map((c) => (
                      <option key={c.id} value={c.id}>{'— '.repeat(c.depth)}{c.label}</option>
                    ))}
                  </Select>
                </div>
                <div style={{ flex: '1 1 10rem' }}>
                  <Select label={COPY.availability} value={availability} onChange={(e) => setAvailability(e.target.value as Availability)} disabled={!editable}>
                    {AVAILABILITIES.map((a) => <option key={a} value={a}>{AVAILABILITY_LABELS[a]}</option>)}
                  </Select>
                </div>
              </div>
              {isCreate ? (
                <Input label={COPY.slug} optional value={slug} onChange={(e) => setSlug(e.target.value)} hint={COPY.slugHint} placeholder="auto-generated" />
              ) : (
                <Input label={COPY.slug} optional value={slug} onChange={(e) => setSlug(e.target.value)} hint={COPY.slugHint} />
              )}
            </div>
          </Card>
        </section>

        <section aria-label={COPY.attributesSection}>
          <SectionHeader title={COPY.attributesSection} />
          <Card>
            <div className="card__body">
              {categoryId === '' ? (
                <p className="muted small">{COPY.categoryRequired}</p>
              ) : attributesPending ? (
                <LoadingBlock label={COPY.attributesLoading} />
              ) : effectiveDefs.length === 0 ? (
                <p className="muted small">This category has no additional attributes.</p>
              ) : (
                <AttributeFields
                  definitions={effectiveDefs}
                  values={attrInputs}
                  onChange={(key, value) => setAttrInputs((prev) => ({ ...prev, [key]: value }))}
                  disabled={!editable}
                />
              )}
            </div>
          </Card>
        </section>

        {formError !== null ? <p className="field__error" role="alert">{formError}</p> : null}

        {editable ? (
          <div className="row row--wrap" style={{ gap: '0.75rem' }}>
            <Button type="submit" loading={saving} disabled={name.trim() === '' || description.trim() === '' || attributesPending}>
              {saving ? COPY.saving : COPY.save}
            </Button>
          </div>
        ) : null}
      </form>

      {product !== null ? (
        <>
          <Card>
            <div className="card__body stack" style={{ gap: '1rem' }}>
              <h2 style={{ fontSize: 'var(--text-lg)' }}>Publishing</h2>
              <div className="row row--wrap" style={{ gap: '0.75rem' }}>
                {showPublish ? (
                  <Button
                    variant="primary"
                    loading={actionBusy === 'publish'}
                    disabled={actionBusy !== null}
                    onClick={() => void lifecycle('publish')}
                  >
                    {actionBusy === 'publish' ? COPY.working : product.status === 'pending_review' ? COPY.approve : COPY.publish}
                  </Button>
                ) : null}
                {product.status === 'published' ? (
                  <Button
                    variant="secondary"
                    loading={actionBusy === 'unpublish'}
                    disabled={actionBusy !== null}
                    onClick={() => void lifecycle('unpublish')}
                  >
                    {COPY.unpublish}
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button variant="danger" onClick={() => setDeleteOpen(true)} disabled={actionBusy !== null}>
                    {COPY.delete}
                  </Button>
                ) : null}
              </div>
            </div>
          </Card>

          <Card>
            <div className="card__body">
              <ProductMediaSection productId={product.id} storeId={product.store_id} media={product.media} onChanged={reload} />
            </div>
          </Card>

          <Card>
            <div className="card__body">
              <ProductVariantsSection product={product} variants={product.variants} onChanged={reload} />
            </div>
          </Card>

          <Card>
            <div className="card__body">
              <ProductHistorySection productId={product.id} />
            </div>
          </Card>
        </>
      ) : null}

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
        <p className="muted">{COPY.deleteBody}</p>
      </Modal>
    </div>
  )
}
