/**
 * Admin taxonomy management (TP-0501): category tree + per-category attribute
 * definitions. Guarded client-side by the `admin.catalogue_manage` permission;
 * the API enforces the same permission server-side.
 *
 * Scope notes:
 * - This is a focused admin screen, not the full Wave K admin portal (TP-1101);
 *   it lives at /admin/categories until the portal shell exists.
 * - The public /categories endpoints only return active, physical-goods-eligible
 *   categories, so admins use the dedicated /admin/categories reads which
 *   include inactive and non-physical categories.
 */

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Badge, Card } from '../../components/Cards.tsx'
import { Button, IconButton } from '../../components/Button.tsx'
import { Input, Select, Textarea, FormField } from '../../components/FormControls.tsx'
import { LoadingBlock, EmptyState } from '../../components/Feedback.tsx'
import { Modal } from '../../components/Modal.tsx'
import { Icon } from '../../components/icons.tsx'
import { ApiError } from '../../app/api.ts'
import { useAuth } from '../../app/auth-context.ts'
import { useToast } from '../../components/toast-context.ts'
import {
  adminCreateAttribute,
  adminCreateCategory,
  adminDeleteAttribute,
  adminGetCategory,
  adminListCategories,
  adminUpdateAttribute,
  adminUpdateCategory,
  type AdminAttributeInput,
  type AdminCategoryInput,
} from '../api.ts'
import { localizedName, type AdminCategory, type AdminCategoryDetail, type AttributeDefinition } from '../types.ts'

const PERMISSION = 'admin.catalogue_manage'

const ATTRIBUTE_TYPES = ['string', 'integer', 'decimal', 'boolean', 'enum', 'list'] as const

const COPY = {
  title: 'Category taxonomy',
  subtitle: 'Manage product categories and their attribute schemas.',
  newCategory: 'New category',
  editCategory: 'Edit category',
  createCategory: 'Create category',
  save: 'Save',
  cancel: 'Cancel',
  delete: 'Delete',
  loadError: 'Could not load categories.',
  detailError: 'Could not load the category.',
  retry: 'Retry',
  emptyTitle: 'No categories',
  emptyBody: 'The taxonomy is empty. Create the first category to get started.',
  forbiddenTitle: 'Admin access required',
  forbiddenBody: 'You do not have permission to manage the category taxonomy.',
  selectHint: 'Select a category to edit it and manage its attributes.',
  attributesTitle: 'Attribute definitions',
  attributesHint: 'Vendors fill these in when listing a product in this category. Subcategories inherit ancestor definitions.',
  newAttribute: 'New attribute',
  editAttribute: 'Edit attribute',
  deleteAttributeTitle: 'Delete attribute?',
  deleteAttributeBody: (key: string) => `"${key}" will be removed from this category. Products that already use it keep their stored values.`,
  noAttributes: 'No attribute definitions yet.',
  inactive: 'Inactive',
  physical: 'Physical goods',
  services: 'Services allowed',
  nonPhysical: 'Non-physical',
  namesEn: 'Name (English)',
  namesFr: 'Name (French)',
  slug: 'Slug',
  slugHint: 'Optional — generated from the English name when blank.',
  description: 'Description',
  parent: 'Parent category',
  noParent: '— none (root) —',
  sortOrder: 'Sort order',
  isActive: 'Active (visible to shoppers)',
  isPhysicalGoods: 'Physical goods category',
  allowsServices: 'Also allow service listings',
  attrKey: 'Key',
  attrKeyHint: 'Lowercase snake_case, e.g. fabric_weight.',
  attrLabelEn: 'Label (English)',
  attrLabelFr: 'Label (French)',
  attrType: 'Type',
  attrRequired: 'Required',
  attrFilterable: 'Filterable',
  attrUnit: 'Unit',
  attrSortOrder: 'Sort order',
  attrAllowedValues: 'Allowed values',
  attrAllowedValuesHint: 'One value per line (enum type only).',
  attrValidation: 'Validation JSON',
  attrValidationHint: 'Optional JSON object, e.g. {"min": 0, "max": 100}.',
  saved: 'Saved.',
  created: 'Created.',
  deleted: 'Deleted.',
  genericError: 'Something went wrong. Please try again.',
} as const

/* ---------- Guard ---------- */

export function TaxonomyAdminPage() {
  const { status, permissions } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <div className="page"><LoadingBlock label="Checking your session…" /></div>
  if (status === 'anonymous') {
    return <Navigate to="/auth/sign-in" state={{ from: `${location.pathname}${location.search}` }} replace />
  }
  if (!permissions.includes(PERMISSION)) {
    return (
      <div className="page">
        <EmptyState icon="user" title={COPY.forbiddenTitle} description={COPY.forbiddenBody} />
      </div>
    )
  }
  return <TaxonomyAdmin />
}

/* ---------- Tree helpers ---------- */

interface TreeNode {
  category: AdminCategory
  children: TreeNode[]
}

function buildTree(items: AdminCategory[]): TreeNode[] {
  const byParent = new Map<string | null, AdminCategory[]>()
  for (const item of items) {
    const list = byParent.get(item.parent_id) ?? []
    list.push(item)
    byParent.set(item.parent_id, list)
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug))
  }
  const build = (category: AdminCategory, seen: Set<string>): TreeNode[] => {
    if (seen.has(category.id)) return []
    seen.add(category.id)
    const children = (byParent.get(category.id) ?? [])
      .flatMap((child) => build(child, new Set(seen)))
    return [{ category, children }]
  }
  return (byParent.get(null) ?? [])
    .sort((a, b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug))
    .flatMap((root) => build(root, new Set()))
}

/** Ids of `id` plus all descendants — excluded from parent options to avoid cycles. */
function descendantIds(items: AdminCategory[], id: string): Set<string> {
  const childrenOf = new Map<string | null, string[]>()
  for (const item of items) {
    const list = childrenOf.get(item.parent_id) ?? []
    list.push(item.id)
    childrenOf.set(item.parent_id, list)
  }
  const result = new Set<string>([id])
  const stack = [id]
  while (stack.length > 0) {
    const current = stack.pop() as string
    for (const child of childrenOf.get(current) ?? []) {
      if (!result.has(child)) {
        result.add(child)
        stack.push(child)
      }
    }
  }
  return result
}

/* ---------- Main admin view ---------- */

function TaxonomyAdmin() {
  const { toast } = useToast()
  const [items, setItems] = useState<AdminCategory[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<AdminCategoryDetail | null>(null)
  const [detailRefresh, setDetailRefresh] = useState(0)
  const [categoryModal, setCategoryModal] = useState<
    { mode: 'create' } | { mode: 'edit'; category: AdminCategory } | null
  >(null)
  const [attributeModal, setAttributeModal] = useState<
    { mode: 'create' } | { mode: 'edit'; attribute: AttributeDefinition } | null
  >(null)
  const [deleteAttribute, setDeleteAttribute] = useState<AttributeDefinition | null>(null)

  const load = useCallback(() => {
    adminListCategories()
      .then((res) => {
        setItems(res.items)
        setError(null)
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : COPY.loadError))
  }, [])

  useEffect(() => { load() }, [load])

  // Detail fetch: state is only set inside async callbacks.
  useEffect(() => {
    if (selectedId === null) return
    let cancelled = false
    adminGetCategory(selectedId)
      .then((d) => { if (!cancelled) setDetail(d) })
      .catch(() => { if (!cancelled) setDetail(null) })
    return () => { cancelled = true }
  }, [selectedId, detailRefresh])

  const tree = useMemo(() => (items === null ? [] : buildTree(items)), [items])
  const selected = detail !== null && detail.id === selectedId ? detail : null
  const detailLoading = selectedId !== null && selected === null

  const refreshDetail = () => setDetailRefresh((n) => n + 1)

  const handleCategorySaved = (created: boolean) => {
    toast(created ? COPY.created : COPY.saved, 'success')
    setCategoryModal(null)
    load()
    refreshDetail()
  }

  const handleAttributeSaved = (created: boolean) => {
    toast(created ? COPY.created : COPY.saved, 'success')
    setAttributeModal(null)
    refreshDetail()
  }

  const handleDeleteAttribute = async () => {
    if (deleteAttribute === null || selected === null) return
    try {
      await adminDeleteAttribute(selected.id, deleteAttribute.id)
      toast(COPY.deleted, 'success')
      setDeleteAttribute(null)
      refreshDetail()
    } catch (err) {
      toast(err instanceof ApiError ? err.message : COPY.genericError, 'error')
    }
  }

  if (error !== null && items === null) {
    return (
      <div className="page">
        <Card>
          <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
            <p role="alert" className="field__error">{error}</p>
            <Button variant="secondary" onClick={() => { setError(null); load() }}>{COPY.retry}</Button>
          </div>
        </Card>
      </div>
    )
  }

  if (items === null) {
    return <div className="page"><LoadingBlock label="Loading taxonomy…" /></div>
  }

  return (
    <div className="page stack" style={{ gap: '1.5rem' }}>
      <header className="row row--between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
        <div>
          <h1>{COPY.title}</h1>
          <p className="muted" style={{ marginTop: '0.25rem' }}>{COPY.subtitle}</p>
        </div>
        <Button onClick={() => setCategoryModal({ mode: 'create' })}>
          <Icon name="plus" size={16} /> {COPY.newCategory}
        </Button>
      </header>

      {items.length === 0 ? (
        <EmptyState icon="grid" title={COPY.emptyTitle} description={COPY.emptyBody} />
      ) : (
        <div className="row" style={{ gap: '1.5rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <Card style={{ flex: '1 1 18rem', minWidth: '16rem' }}>
            <div className="card__body">
              <CategoryTree
                nodes={tree}
                selectedId={selectedId}
                onSelect={setSelectedId}
              />
            </div>
          </Card>

          <div style={{ flex: '2 1 28rem', minWidth: '18rem' }} className="stack">
            {selectedId === null ? (
              <Card><div className="card__body"><p className="muted">{COPY.selectHint}</p></div></Card>
            ) : detailLoading ? (
              <Card><div className="card__body"><LoadingBlock label="Loading category…" /></div></Card>
            ) : selected === null ? (
              <Card>
                <div className="card__body stack" style={{ gap: '1rem', alignItems: 'center', textAlign: 'center' }}>
                  <p role="alert" className="field__error">{COPY.detailError}</p>
                  <Button variant="secondary" onClick={refreshDetail}>{COPY.retry}</Button>
                </div>
              </Card>
            ) : (
              <>
                <Card>
                  <div className="card__body stack" style={{ gap: '0.75rem' }}>
                    <div className="row row--between" style={{ gap: '1rem', flexWrap: 'wrap' }}>
                      <div>
                        <h2 style={{ margin: 0 }}>{localizedName(selected.names, selected.slug)}</h2>
                        <p className="card__subtitle" style={{ marginTop: '0.25rem' }}>
                          /{selected.slug} · sort {selected.sort_order}
                        </p>
                      </div>
                      <div className="row" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                        {!selected.is_active ? <Badge variant="neutral">{COPY.inactive}</Badge> : null}
                        {selected.is_physical_goods ? <Badge variant="primary">{COPY.physical}</Badge> : <Badge variant="outline">{COPY.nonPhysical}</Badge>}
                        {selected.allows_services ? <Badge variant="accent">{COPY.services}</Badge> : null}
                        <Button variant="secondary" size="sm" onClick={() => setCategoryModal({ mode: 'edit', category: selected })}>
                          {COPY.editCategory}
                        </Button>
                      </div>
                    </div>
                    {selected.description ? <p className="muted" style={{ margin: 0 }}>{selected.description}</p> : null}
                  </div>
                </Card>

                <Card>
                  <div className="card__body stack" style={{ gap: '0.75rem' }}>
                    <div className="row row--between" style={{ gap: '1rem' }}>
                      <div>
                        <h3 style={{ margin: 0 }}>{COPY.attributesTitle}</h3>
                        <p className="muted small" style={{ marginTop: '0.25rem' }}>{COPY.attributesHint}</p>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => setAttributeModal({ mode: 'create' })}>
                        <Icon name="plus" size={14} /> {COPY.newAttribute}
                      </Button>
                    </div>
                    {selected.attribute_definitions.length === 0 ? (
                      <p className="muted">{COPY.noAttributes}</p>
                    ) : (
                      <ul className="stack" style={{ gap: '0.5rem', listStyle: 'none', margin: 0, padding: 0 }}>
                        {selected.attribute_definitions.map((attr) => (
                          <li key={attr.id} className="row row--between" style={{ gap: '0.75rem' }}>
                            <div>
                              <code>{attr.key}</code>
                              <span className="muted small" style={{ marginLeft: '0.5rem' }}>
                                {localizedName(attr.label ?? {}, attr.key)} · {attr.type}
                                {attr.required ? ' · required' : ''}
                                {attr.unit ? ` · ${attr.unit}` : ''}
                              </span>
                            </div>
                            <div className="row" style={{ gap: '0.25rem' }}>
                              <IconButton
                                icon={<Icon name="edit" size={16} />}
                                aria-label={`Edit ${attr.key}`}
                                onClick={() => setAttributeModal({ mode: 'edit', attribute: attr })}
                              />
                              <IconButton
                                icon={<Icon name="x" size={16} />}
                                aria-label={`Delete ${attr.key}`}
                                onClick={() => setDeleteAttribute(attr)}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {categoryModal !== null ? (
        <CategoryFormModal
          key={categoryModal.mode === 'edit' ? categoryModal.category.id : 'create'}
          mode={categoryModal.mode}
          category={categoryModal.mode === 'edit' ? categoryModal.category : null}
          items={items}
          onClose={() => setCategoryModal(null)}
          onSaved={handleCategorySaved}
        />
      ) : null}

      {attributeModal !== null && selected !== null ? (
        <AttributeFormModal
          key={attributeModal.mode === 'edit' ? attributeModal.attribute.id : 'create'}
          mode={attributeModal.mode}
          categoryId={selected.id}
          attribute={attributeModal.mode === 'edit' ? attributeModal.attribute : null}
          onClose={() => setAttributeModal(null)}
          onSaved={handleAttributeSaved}
        />
      ) : null}

      <Modal
        open={deleteAttribute !== null}
        onClose={() => setDeleteAttribute(null)}
        title={COPY.deleteAttributeTitle}
      >
        <p>{deleteAttribute === null ? '' : COPY.deleteAttributeBody(deleteAttribute.key)}</p>
        <div className="row" style={{ gap: '0.5rem', justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={() => setDeleteAttribute(null)}>{COPY.cancel}</Button>
          <Button variant="danger" onClick={() => void handleDeleteAttribute()}>{COPY.delete}</Button>
        </div>
      </Modal>
    </div>
  )
}

/* ---------- Category tree list ---------- */

function CategoryTree({
  nodes,
  selectedId,
  onSelect,
  depth = 0,
}: {
  nodes: TreeNode[]
  selectedId: string | null
  onSelect: (id: string) => void
  depth?: number
}) {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {nodes.map(({ category, children }) => (
        <li key={category.id}>
          <button
            type="button"
            className="row row--between"
            style={{
              gap: '0.5rem',
              width: '100%',
              padding: '0.4rem 0.5rem',
              paddingLeft: `${0.5 + depth * 1.25}rem`,
              border: 'none',
              borderRadius: '0.5rem',
              background: category.id === selectedId ? 'var(--color-primary-soft, rgba(37,99,235,0.08))' : 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
            }}
            onClick={() => onSelect(category.id)}
            aria-pressed={category.id === selectedId}
          >
            <span>
              {localizedName(category.names, category.slug)}
              {!category.is_active ? <span className="muted small"> ({COPY.inactive})</span> : null}
            </span>
            <span className="muted small">{category.slug}</span>
          </button>
          {children.length > 0 ? (
            <CategoryTree nodes={children} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />
          ) : null}
        </li>
      ))}
    </ul>
  )
}

/* ---------- Category create/edit modal ---------- */

function CategoryFormModal({
  mode,
  category,
  items,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit'
  category: AdminCategory | null
  items: AdminCategory[]
  onClose: () => void
  onSaved: (created: boolean) => void
}) {
  const [nameEn, setNameEn] = useState(category?.names?.en ?? '')
  const [nameFr, setNameFr] = useState(category?.names?.fr ?? '')
  const [slug, setSlug] = useState(category?.slug ?? '')
  const [description, setDescription] = useState(category?.description ?? '')
  const [parentId, setParentId] = useState<string>(category?.parent_id ?? '')
  const [sortOrder, setSortOrder] = useState(String(category?.sort_order ?? 0))
  const [isActive, setIsActive] = useState(category?.is_active ?? true)
  const [isPhysicalGoods, setIsPhysicalGoods] = useState(category?.is_physical_goods ?? true)
  const [allowsServices, setAllowsServices] = useState(category?.allows_services ?? false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const excluded = useMemo(
    () => (category === null ? new Set<string>() : descendantIds(items, category.id)),
    [items, category],
  )
  const parentOptions = items.filter((c) => !excluded.has(c.id))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const input: AdminCategoryInput = {
      names: { en: nameEn.trim(), fr: nameFr.trim() },
      description: description.trim() === '' ? null : description.trim(),
      parent_id: parentId === '' ? null : parentId,
      sort_order: Number(sortOrder) || 0,
      is_active: isActive,
      is_physical_goods: isPhysicalGoods,
      allows_services: allowsServices,
    }
    if (slug.trim() !== '') input.slug = slug.trim()
    try {
      if (mode === 'create') {
        await adminCreateCategory(input)
        onSaved(true)
      } else if (category !== null) {
        await adminUpdateCategory(category.id, input)
        onSaved(false)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : COPY.genericError)
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'create' ? COPY.createCategory : COPY.editCategory}
      footer={(
        <div className="row" style={{ gap: '0.5rem', justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>{COPY.cancel}</Button>
          <Button type="submit" form="category-form" loading={busy}>{COPY.save}</Button>
        </div>
      )}
    >
      <form id="category-form" onSubmit={(e) => void submit(e)} className="stack">
        {error !== null ? <p role="alert" className="field__error">{error}</p> : null}
        <Input label={COPY.namesEn} value={nameEn} onChange={(e) => setNameEn(e.target.value)} required />
        <Input label={COPY.namesFr} value={nameFr} onChange={(e) => setNameFr(e.target.value)} required />
        <Input label={COPY.slug} hint={COPY.slugHint} value={slug} onChange={(e) => setSlug(e.target.value)} />
        <Textarea label={COPY.description} value={description} onChange={(e) => setDescription(e.target.value)} />
        <Select label={COPY.parent} value={parentId} onChange={(e) => setParentId(e.target.value)}>
          <option value="">{COPY.noParent}</option>
          {parentOptions.map((c) => (
            <option key={c.id} value={c.id}>{localizedName(c.names, c.slug)}</option>
          ))}
        </Select>
        <Input label={COPY.sortOrder} type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        <CheckRow label={COPY.isActive} checked={isActive} onChange={setIsActive} />
        <CheckRow label={COPY.isPhysicalGoods} checked={isPhysicalGoods} onChange={setIsPhysicalGoods} />
        <CheckRow label={COPY.allowsServices} checked={allowsServices} onChange={setAllowsServices} />
      </form>
    </Modal>
  )
}

/* ---------- Attribute create/edit modal ---------- */

function AttributeFormModal({
  mode,
  categoryId,
  attribute,
  onClose,
  onSaved,
}: {
  mode: 'create' | 'edit'
  categoryId: string
  attribute: AttributeDefinition | null
  onClose: () => void
  onSaved: (created: boolean) => void
}) {
  const [key, setKey] = useState(attribute?.key ?? '')
  const [labelEn, setLabelEn] = useState(attribute?.label?.en ?? '')
  const [labelFr, setLabelFr] = useState(attribute?.label?.fr ?? '')
  const [type, setType] = useState<string>(attribute?.type ?? 'string')
  const [required, setRequired] = useState(attribute?.required ?? false)
  const [isFilterable, setIsFilterable] = useState(attribute?.is_filterable ?? false)
  const [unit, setUnit] = useState(attribute?.unit ?? '')
  const [sortOrder, setSortOrder] = useState(String(attribute?.sort_order ?? 0))
  const [allowedValues, setAllowedValues] = useState(
    Array.isArray(attribute?.allowed_values) ? attribute.allowed_values.map(String).join('\n') : '',
  )
  const [validationJson, setValidationJson] = useState(
    attribute?.validation ? JSON.stringify(attribute.validation, null, 2) : '',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)

    let validation: Record<string, unknown> | undefined
    if (validationJson.trim() !== '') {
      try {
        const parsed: unknown = JSON.parse(validationJson)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          setError('Validation must be a JSON object.')
          setBusy(false)
          return
        }
        validation = parsed as Record<string, unknown>
      } catch {
        setError('Validation is not valid JSON.')
        setBusy(false)
        return
      }
    }

    const input: AdminAttributeInput = {
      label: { en: labelEn.trim(), fr: labelFr.trim() },
      type: type as AdminAttributeInput['type'],
      required,
      is_filterable: isFilterable,
      unit: unit.trim() === '' ? null : unit.trim(),
      sort_order: Number(sortOrder) || 0,
      ...(validation !== undefined ? { validation } : {}),
    }
    if (type === 'enum') {
      const values = allowedValues.split('\n').map((v) => v.trim()).filter((v) => v !== '')
      if (values.length === 0) {
        setError('Enum attributes need at least one allowed value.')
        setBusy(false)
        return
      }
      input.allowed_values = values
    } else {
      input.allowed_values = null
    }
    if (mode === 'create') {
      input.key = key.trim()
    } else {
      // Key is updatable but renaming is rare; send it only when changed.
      if (key.trim() !== '' && key.trim() !== attribute?.key) input.key = key.trim()
    }

    try {
      if (mode === 'create') {
        await adminCreateAttribute(categoryId, input)
        onSaved(true)
      } else if (attribute !== null) {
        await adminUpdateAttribute(categoryId, attribute.id, input)
        onSaved(false)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : COPY.genericError)
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={mode === 'create' ? COPY.newAttribute : COPY.editAttribute}
      footer={(
        <div className="row" style={{ gap: '0.5rem', justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={onClose} disabled={busy}>{COPY.cancel}</Button>
          <Button type="submit" form="attribute-form" loading={busy}>{COPY.save}</Button>
        </div>
      )}
    >
      <form id="attribute-form" onSubmit={(e) => void submit(e)} className="stack">
        {error !== null ? <p role="alert" className="field__error">{error}</p> : null}
        <Input
          label={COPY.attrKey}
          hint={COPY.attrKeyHint}
          value={key}
          onChange={(e) => setKey(e.target.value)}
          required
          pattern="[a-z][a-z0-9_]*"
        />
        <Input label={COPY.attrLabelEn} value={labelEn} onChange={(e) => setLabelEn(e.target.value)} required />
        <Input label={COPY.attrLabelFr} value={labelFr} onChange={(e) => setLabelFr(e.target.value)} required />
        <Select label={COPY.attrType} value={type} onChange={(e) => setType(e.target.value)}>
          {ATTRIBUTE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
        <div className="row" style={{ gap: '1.5rem', flexWrap: 'wrap' }}>
          <CheckRow label={COPY.attrRequired} checked={required} onChange={setRequired} />
          <CheckRow label={COPY.attrFilterable} checked={isFilterable} onChange={setIsFilterable} />
        </div>
        <Input label={COPY.attrUnit} value={unit} onChange={(e) => setUnit(e.target.value)} />
        <Input label={COPY.attrSortOrder} type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} />
        {type === 'enum' ? (
          <Textarea
            label={COPY.attrAllowedValues}
            hint={COPY.attrAllowedValuesHint}
            value={allowedValues}
            onChange={(e) => setAllowedValues(e.target.value)}
            rows={4}
          />
        ) : null}
        <Textarea
          label={COPY.attrValidation}
          hint={COPY.attrValidationHint}
          value={validationJson}
          onChange={(e) => setValidationJson(e.target.value)}
          rows={3}
          style={{ fontFamily: 'monospace' }}
        />
      </form>
    </Modal>
  )
}

function CheckRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <FormField label={label}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </FormField>
  )
}
