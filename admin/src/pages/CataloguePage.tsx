/**
 * Category taxonomy (TP-0501): the category tree and each category's
 * attribute definitions. Moved here from the web app; the API enforces
 * admin.catalogue_manage and an admin-portal session.
 */

import { useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { errorMessage } from '../lib/api.ts'
import {
  createAttribute,
  createCategory,
  deleteAttribute,
  getCategory,
  listCategories,
  localizedName,
  updateAttribute,
  updateCategory,
  type AdminCategory,
  type AttributeDefinition,
  type AttributeInput,
  type CategoryInput,
} from '../lib/catalogue.ts'
import { Badge, Button, Card, Dialog, Empty, ErrorNote, IconButton, Loading, Note, PageHeader, SelectField, TextArea, TextField } from '../components/ui.tsx'
import { useToast } from '../components/toast-context.ts'

const ATTRIBUTE_TYPES = ['string', 'integer', 'decimal', 'boolean', 'enum', 'list'] as const

interface TreeNode {
  category: AdminCategory
  children: TreeNode[]
}

function buildTree(items: AdminCategory[]): TreeNode[] {
  const byParent = new Map<string | null, AdminCategory[]>()
  for (const item of items) byParent.set(item.parent_id, [...(byParent.get(item.parent_id) ?? []), item])
  for (const list of byParent.values()) list.sort((a, b) => a.sort_order - b.sort_order || a.slug.localeCompare(b.slug))
  const build = (category: AdminCategory, seen: Set<string>): TreeNode[] => {
    if (seen.has(category.id)) return []
    const next = new Set(seen).add(category.id)
    return [{ category, children: (byParent.get(category.id) ?? []).flatMap((child) => build(child, next)) }]
  }
  return (byParent.get(null) ?? []).flatMap((root) => build(root, new Set()))
}

/** The category and all its descendants: never offered as its parent (no cycles). */
function descendantIds(items: AdminCategory[], id: string): Set<string> {
  const childrenOf = new Map<string | null, string[]>()
  for (const item of items) childrenOf.set(item.parent_id, [...(childrenOf.get(item.parent_id) ?? []), item.id])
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

type CategoryEdit = { mode: 'create' } | { mode: 'edit'; category: AdminCategory } | null
type AttributeEdit = { mode: 'create' } | { mode: 'edit'; attribute: AttributeDefinition } | null

export default function CataloguePage() {
  const toast = useToast()
  const client = useQueryClient()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [categoryEdit, setCategoryEdit] = useState<CategoryEdit>(null)
  const [attributeEdit, setAttributeEdit] = useState<AttributeEdit>(null)
  const [removing, setRemoving] = useState<AttributeDefinition | null>(null)

  const list = useQuery({ queryKey: ['categories'], queryFn: listCategories })
  const detail = useQuery({ queryKey: ['category', selectedId], queryFn: () => getCategory(selectedId ?? ''), enabled: selectedId !== null })
  const tree = useMemo(() => buildTree(list.data?.items ?? []), [list.data])

  const remove = useMutation({
    mutationFn: (attribute: AttributeDefinition) => deleteAttribute(attribute.category_id, attribute.id),
    onSuccess: () => {
      toast.show('Attribute deleted.')
      setRemoving(null)
      void client.invalidateQueries({ queryKey: ['category', selectedId] })
    },
  })

  const refresh = () => {
    void client.invalidateQueries({ queryKey: ['categories'] })
    void client.invalidateQueries({ queryKey: ['category'] })
  }

  if (list.isPending) return <Loading rows={8} />
  if (list.isError) return <ErrorNote error={list.error} onRetry={() => void list.refetch()} />
  const items = list.data.items
  const selected = detail.data !== undefined && detail.data.id === selectedId ? detail.data : null

  return (
    <div className="page">
      <PageHeader
        title="Categories"
        description="Product categories and the details vendors fill in for each. Subcategories inherit their parents’ attributes."
        actions={<Button variant="primary" icon="plus" onClick={() => setCategoryEdit({ mode: 'create' })}>New category</Button>}
      />
      {items.length === 0 ? (
        <Card><Empty icon="layers" title="No categories yet">Create the first category to get started.</Empty></Card>
      ) : (
        <div className="split">
          <Card title="Tree" className="split__side">
            <CategoryTree nodes={tree} selectedId={selectedId} onSelect={setSelectedId} />
          </Card>
          <div className="split__main">
            {selectedId === null ? (
              <Card><p className="muted">Select a category to edit it and manage its attributes.</p></Card>
            ) : detail.isError ? (
              <ErrorNote error={detail.error} onRetry={() => void detail.refetch()} />
            ) : selected === null ? (
              <Card><Loading /></Card>
            ) : (
              <>
                <Card
                  title={localizedName(selected.names, selected.slug)}
                  subtitle={`/${selected.slug} · sort ${selected.sort_order}`}
                  actions={<Button size="sm" icon="edit" onClick={() => setCategoryEdit({ mode: 'edit', category: selected })}>Edit</Button>}
                >
                  <div className="badges">
                    {!selected.is_active && <Badge>Inactive</Badge>}
                    {selected.is_physical_goods ? <Badge tone="primary">Physical goods</Badge> : <Badge>Non-physical</Badge>}
                    {selected.allows_services && <Badge>Services allowed</Badge>}
                  </div>
                  {selected.description !== null && selected.description !== '' && <p className="muted">{selected.description}</p>}
                </Card>
                <Card
                  title="Attributes"
                  subtitle="Vendors fill these in when listing a product in this category."
                  actions={<Button size="sm" icon="plus" onClick={() => setAttributeEdit({ mode: 'create' })}>New attribute</Button>}
                >
                  {selected.attribute_definitions.length === 0 ? (
                    <p className="muted">No attributes yet.</p>
                  ) : (
                    <ul className="plain-list">
                      {selected.attribute_definitions.map((attribute) => (
                        <li key={attribute.id}>
                          <span>
                            <code>{attribute.key}</code>{' '}
                            <span className="muted small">
                              {localizedName(attribute.label ?? {}, attribute.key)} · {attribute.type}
                              {attribute.required ? ' · required' : ''}
                              {attribute.is_filterable ? ' · filterable' : ''}
                              {attribute.unit ? ` · ${attribute.unit}` : ''}
                            </span>
                          </span>
                          <span className="row">
                            <IconButton icon="edit" label={`Edit ${attribute.key}`} onClick={() => setAttributeEdit({ mode: 'edit', attribute })} />
                            <IconButton icon="trash" label={`Delete ${attribute.key}`} onClick={() => setRemoving(attribute)} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {categoryEdit !== null && (
        <CategoryDialog
          key={categoryEdit.mode === 'edit' ? categoryEdit.category.id : 'create'}
          edit={categoryEdit}
          items={items}
          onClose={() => setCategoryEdit(null)}
          onSaved={(created) => {
            toast.show(created ? 'Category created.' : 'Category saved.')
            setCategoryEdit(null)
            refresh()
          }}
        />
      )}
      {attributeEdit !== null && selected !== null && (
        <AttributeDialog
          key={attributeEdit.mode === 'edit' ? attributeEdit.attribute.id : 'create'}
          edit={attributeEdit}
          categoryId={selected.id}
          onClose={() => setAttributeEdit(null)}
          onSaved={(created) => {
            toast.show(created ? 'Attribute created.' : 'Attribute saved.')
            setAttributeEdit(null)
            void client.invalidateQueries({ queryKey: ['category', selected.id] })
          }}
        />
      )}
      <Dialog
        open={removing !== null}
        size="sm"
        title="Delete attribute?"
        onClose={() => { remove.reset(); setRemoving(null) }}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="danger" busy={remove.isPending} onClick={() => removing !== null && remove.mutate(removing)}>Delete</Button>
          </>
        }
      >
        <p>“{removing?.key}” is removed from this category. Products that already use it keep their stored values.</p>
        {remove.isError && <Note tone="danger">{errorMessage(remove.error)}</Note>}
      </Dialog>
    </div>
  )
}

function CategoryTree({ nodes, selectedId, onSelect, depth = 0 }: { nodes: TreeNode[]; selectedId: string | null; onSelect: (id: string) => void; depth?: number }) {
  return (
    <ul className="tree" role={depth === 0 ? 'tree' : 'group'} aria-label={depth === 0 ? 'Categories' : undefined}>
      {nodes.map(({ category, children }) => (
        <li key={category.id} role="treeitem" aria-selected={category.id === selectedId}>
          <button
            type="button"
            className={`tree__item${category.id === selectedId ? ' is-selected' : ''}`}
            style={{ paddingLeft: `${0.6 + depth * 1.1}rem` }}
            onClick={() => onSelect(category.id)}
          >
            <span>
              {localizedName(category.names, category.slug)}
              {!category.is_active && <span className="muted small"> (inactive)</span>}
            </span>
            <span className="muted small">{category.slug}</span>
          </button>
          {children.length > 0 && <CategoryTree nodes={children} selectedId={selectedId} onSelect={onSelect} depth={depth + 1} />}
        </li>
      ))}
    </ul>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>{label}</span>
    </label>
  )
}

function CategoryDialog({ edit, items, onClose, onSaved }: { edit: NonNullable<CategoryEdit>; items: AdminCategory[]; onClose: () => void; onSaved: (created: boolean) => void }) {
  const category = edit.mode === 'edit' ? edit.category : null
  const [nameEn, setNameEn] = useState(category?.names.en ?? '')
  const [nameFr, setNameFr] = useState(category?.names.fr ?? '')
  const [slug, setSlug] = useState(category?.slug ?? '')
  const [description, setDescription] = useState(category?.description ?? '')
  const [parentId, setParentId] = useState(category?.parent_id ?? '')
  const [sortOrder, setSortOrder] = useState(String(category?.sort_order ?? 0))
  const [isActive, setIsActive] = useState(category?.is_active ?? true)
  const [isPhysical, setIsPhysical] = useState(category?.is_physical_goods ?? true)
  const [allowsServices, setAllowsServices] = useState(category?.allows_services ?? false)
  const excluded = useMemo(() => (category === null ? new Set<string>() : descendantIds(items, category.id)), [items, category])

  const mutation = useMutation({
    mutationFn: () => {
      const input: CategoryInput = {
        names: { en: nameEn.trim(), fr: nameFr.trim() },
        description: description.trim() === '' ? null : description.trim(),
        parent_id: parentId === '' ? null : parentId,
        sort_order: Number(sortOrder) || 0,
        is_active: isActive,
        is_physical_goods: isPhysical,
        allows_services: allowsServices,
        ...(slug.trim() !== '' ? { slug: slug.trim() } : {}),
      }
      return category === null ? createCategory(input) : updateCategory(category.id, input)
    },
    onSuccess: () => onSaved(category === null),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    mutation.mutate()
  }

  return (
    <Dialog open title={category === null ? 'New category' : 'Edit category'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="grid-2 grid-2--tight">
          <TextField label="Name (English)" value={nameEn} onChange={(event) => setNameEn(event.target.value)} required />
          <TextField label="Name (French)" value={nameFr} onChange={(event) => setNameFr(event.target.value)} required />
        </div>
        <TextField label="Slug" hint="Optional; made from the English name when blank." value={slug} onChange={(event) => setSlug(event.target.value)} />
        <TextArea label="Description" rows={3} value={description} onChange={(event) => setDescription(event.target.value)} />
        <div className="grid-2 grid-2--tight">
          <SelectField label="Parent category" value={parentId} onChange={(event) => setParentId(event.target.value)}>
            <option value="">None (top level)</option>
            {items.filter((item) => !excluded.has(item.id)).map((item) => <option key={item.id} value={item.id}>{localizedName(item.names, item.slug)}</option>)}
          </SelectField>
          <TextField label="Sort order" type="number" min={0} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
        </div>
        <Check label="Active (shoppers can see it)" checked={isActive} onChange={setIsActive} />
        <Check label="Physical goods category" checked={isPhysical} onChange={setIsPhysical} />
        <Check label="Also allow service listings" checked={allowsServices} onChange={setAllowsServices} />
        {mutation.isError && <Note tone="danger">{errorMessage(mutation.error)}</Note>}
        <div className="row row--end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={mutation.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  )
}

function AttributeDialog({ edit, categoryId, onClose, onSaved }: { edit: NonNullable<AttributeEdit>; categoryId: string; onClose: () => void; onSaved: (created: boolean) => void }) {
  const attribute = edit.mode === 'edit' ? edit.attribute : null
  const [key, setKey] = useState(attribute?.key ?? '')
  const [labelEn, setLabelEn] = useState(attribute?.label?.en ?? '')
  const [labelFr, setLabelFr] = useState(attribute?.label?.fr ?? '')
  const [type, setType] = useState<string>(attribute?.type ?? 'string')
  const [required, setRequired] = useState(attribute?.required ?? false)
  const [filterable, setFilterable] = useState(attribute?.is_filterable ?? false)
  const [unit, setUnit] = useState(attribute?.unit ?? '')
  const [sortOrder, setSortOrder] = useState(String(attribute?.sort_order ?? 0))
  const [allowedValues, setAllowedValues] = useState(Array.isArray(attribute?.allowed_values) ? attribute.allowed_values.map(String).join('\n') : '')
  const [validationJson, setValidationJson] = useState(attribute?.validation ? JSON.stringify(attribute.validation, null, 2) : '')
  const [localError, setLocalError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (input: AttributeInput) => (attribute === null ? createAttribute(categoryId, input) : updateAttribute(categoryId, attribute.id, input)),
    onSuccess: () => onSaved(attribute === null),
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setLocalError(null)
    let validation: Record<string, unknown> | undefined
    if (validationJson.trim() !== '') {
      try {
        const parsed: unknown = JSON.parse(validationJson)
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          setLocalError('Validation must be a JSON object.')
          return
        }
        validation = parsed as Record<string, unknown>
      } catch {
        setLocalError('Validation is not valid JSON.')
        return
      }
    }
    const values = allowedValues.split('\n').map((value) => value.trim()).filter((value) => value !== '')
    if (type === 'enum' && values.length === 0) {
      setLocalError('A choice list needs at least one allowed value.')
      return
    }
    const input: AttributeInput = {
      label: { en: labelEn.trim(), fr: labelFr.trim() },
      type: type as AttributeInput['type'],
      required,
      is_filterable: filterable,
      unit: unit.trim() === '' ? null : unit.trim(),
      sort_order: Number(sortOrder) || 0,
      allowed_values: type === 'enum' ? values : null,
      ...(validation !== undefined ? { validation } : {}),
    }
    if (attribute === null) input.key = key.trim()
    else if (key.trim() !== '' && key.trim() !== attribute.key) input.key = key.trim()
    mutation.mutate(input)
  }

  return (
    <Dialog open title={attribute === null ? 'New attribute' : 'Edit attribute'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <TextField label="Key" hint="Lowercase snake_case, for example fabric_weight." value={key} onChange={(event) => setKey(event.target.value)} required pattern="[a-z][a-z0-9_]*" />
        <div className="grid-2 grid-2--tight">
          <TextField label="Label (English)" value={labelEn} onChange={(event) => setLabelEn(event.target.value)} required />
          <TextField label="Label (French)" value={labelFr} onChange={(event) => setLabelFr(event.target.value)} required />
        </div>
        <div className="grid-2 grid-2--tight">
          <SelectField label="Type" value={type} onChange={(event) => setType(event.target.value)}>
            {ATTRIBUTE_TYPES.map((value) => <option key={value} value={value}>{value}</option>)}
          </SelectField>
          <TextField label="Unit" value={unit} onChange={(event) => setUnit(event.target.value)} />
        </div>
        <div className="row">
          <Check label="Required" checked={required} onChange={setRequired} />
          <Check label="Filterable" checked={filterable} onChange={setFilterable} />
        </div>
        <TextField label="Sort order" type="number" min={0} value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} />
        {type === 'enum' && <TextArea label="Allowed values" hint="One value per line." rows={4} value={allowedValues} onChange={(event) => setAllowedValues(event.target.value)} />}
        <TextArea label="Validation (JSON)" hint='Optional, for example {"min": 0, "max": 100}.' rows={3} className="input input--area mono" value={validationJson} onChange={(event) => setValidationJson(event.target.value)} />
        {(localError !== null || mutation.isError) && <Note tone="danger">{localError ?? errorMessage(mutation.error)}</Note>}
        <div className="row row--end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={mutation.isPending}>Save</Button>
        </div>
      </form>
    </Dialog>
  )
}
