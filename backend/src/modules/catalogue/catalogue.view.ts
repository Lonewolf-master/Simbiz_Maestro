import type {
  AttributeDefinitionRecord,
  AuditEntry,
  CategoryRecord,
  LinkedMediaAsset,
  ProductMediaRecord,
  ProductRecord,
  ProductVariantRecord,
} from './catalogue.repository.ts'

function iso(value: Date | null): string | null {
  return value === null ? null : value.toISOString()
}

export function categoryView(category: CategoryRecord) {
  return {
    id: category.id,
    parent_id: category.parent_id,
    slug: category.slug,
    names: category.names,
    description: category.description,
    sort_order: category.sort_order,
    is_active: category.is_active,
    is_physical_goods: category.is_physical_goods,
    allows_services: category.allows_services,
    created_at: iso(category.created_at),
    updated_at: iso(category.updated_at),
  }
}

export function categoryTreeView(roots: CategoryRecord[], all: CategoryRecord[]) {
  const childrenOf = new Map<string | null, CategoryRecord[]>()
  for (const category of all) {
    const list = childrenOf.get(category.parent_id) ?? []
    list.push(category)
    childrenOf.set(category.parent_id, list)
  }
  const build = (category: CategoryRecord): Record<string, unknown> => ({
    ...categoryView(category),
    children: (childrenOf.get(category.id) ?? []).map(build),
  })
  return roots.map(build)
}

export function attributeDefinitionView(definition: AttributeDefinitionRecord) {
  return {
    id: definition.id,
    category_id: definition.category_id,
    key: definition.key,
    label: definition.label,
    type: definition.type,
    required: definition.required,
    allowed_values: definition.allowed_values,
    unit: definition.unit,
    sort_order: definition.sort_order,
    is_filterable: definition.is_filterable,
    validation: definition.validation,
    created_at: iso(definition.created_at),
    updated_at: iso(definition.updated_at),
  }
}

export function productView(product: ProductRecord) {
  return {
    id: product.id,
    store_id: product.store_id,
    category_id: product.category_id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    price_minor_units: product.price_minor_units,
    currency: product.currency,
    status: product.status,
    availability: product.availability,
    attributes: product.attributes,
    published_at: iso(product.published_at),
    created_at: iso(product.created_at),
    updated_at: iso(product.updated_at),
    deleted_at: iso(product.deleted_at),
  }
}

export function productVariantView(variant: ProductVariantRecord) {
  return {
    id: variant.id,
    product_id: variant.product_id,
    sku: variant.sku,
    option_values: variant.option_values,
    price_minor_units: variant.price_minor_units,
    currency: variant.currency,
    attributes: variant.attributes,
    availability: variant.availability,
    sort_order: variant.sort_order,
    created_at: iso(variant.created_at),
    updated_at: iso(variant.updated_at),
    deleted_at: iso(variant.deleted_at),
  }
}

export function productMediaView(link: ProductMediaRecord, asset?: LinkedMediaAsset) {
  return {
    id: link.id,
    product_id: link.product_id,
    media_id: link.media_id,
    sort_order: link.sort_order,
    is_primary: link.is_primary,
    created_at: iso(link.created_at),
    media: asset === undefined
      ? null
      : {
          provider: asset.provider,
          url: asset.url,
          secure_url: asset.secure_url,
          kind: asset.kind,
          status: asset.status,
        },
  }
}

export function auditEntryView(entry: AuditEntry) {
  return {
    id: entry.id,
    actor_user_id: entry.actor_user_id,
    action: entry.action,
    target_type: entry.target_type,
    target_id: entry.target_id,
    metadata: entry.metadata,
    created_at: iso(entry.created_at),
  }
}
