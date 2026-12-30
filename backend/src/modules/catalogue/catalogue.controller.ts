import { randomBytes } from 'node:crypto'
import type { Request, Response } from 'express'
import type { AnalyticsEventInput, EventEmitter } from '../../platform/events.ts'
import { readBulkTarget, readReason } from '../../platform/http/bulk.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import { validateAttributes, type AttributeDefinition } from './attributes.ts'
import type {
  AttributeDefinitionRecord,
  CatalogueRepository,
  CategoryRecord,
  OwnedStoreContext,
  ProductAvailability,
  ProductRecord,
  ProductStatus,
} from './catalogue.repository.ts'
import {
  PRODUCT_AVAILABILITIES,
  PRODUCT_STATUSES,
} from './catalogue.repository.ts'
import {
  attributeDefinitionView,
  auditEntryView,
  categoryTreeView,
  categoryView,
  productMediaView,
  productVariantView,
  productView,
} from './catalogue.view.ts'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const CURRENCY_PATTERN = /^[A-Z]{3}$/
const ATTRIBUTE_TYPES = ['string', 'integer', 'decimal', 'boolean', 'enum', 'list'] as const
const MAX_SLUG_ATTEMPTS = 50
const MAX_RANDOM_SLUG_ATTEMPTS = 10
const DUPLICATE_PRODUCT_MESSAGE = 'This store already has a product with this name.'
const MAX_MEDIA_LINKS = 50
const MAX_VARIANTS_PER_PRODUCT = 50
const HISTORY_LIMIT = 50
const MAX_REASON_LENGTH = 500
const MAX_DETAILS_LENGTH = 2000
const MAX_NAME_LENGTH = 500
const MAX_DESCRIPTION_LENGTH = 10_000
const DEFAULT_CURRENCY_CONFIG_KEY = 'platform.default_currency'

export interface CatalogueControllerDeps {
  repository: CatalogueRepository
  /** Optional analytics emitter (T9); absent in tests that don't wire it. */
  events?: EventEmitter
}

function authOf(request: Request): { userId: string } | null {
  return request.auth === undefined ? null : { userId: request.auth.userId }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parsePositiveInt(value: unknown, defaultValue: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return defaultValue
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return null
  return parsed
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
}

function isProductStatus(value: unknown): value is ProductStatus {
  return typeof value === 'string' && (PRODUCT_STATUSES as readonly string[]).includes(value)
}

function isProductAvailability(value: unknown): value is ProductAvailability {
  return typeof value === 'string' && (PRODUCT_AVAILABILITIES as readonly string[]).includes(value)
}

function toAttributeDefinitions(records: AttributeDefinitionRecord[]): AttributeDefinition[] {
  return records.map((record) => ({
    key: record.key,
    type: record.type,
    required: record.required,
    allowed_values: record.allowed_values,
    unit: record.unit,
    validation: record.validation,
  }))
}

export function createCatalogueController(deps: CatalogueControllerDeps) {
  const { repository, events } = deps

  /** Fire-and-forget vendor analytics event (T9). */
  function track(userId: string, input: AnalyticsEventInput): void {
    events?.emit({ ...input, actor_user_id: userId, source_surface: 'vendor_portal' })
  }

  function sendError(response: Response, request: Request, status: number, code: string, message: string) {
    sendApiError(response, status, code, message, request.requestId)
  }

  async function requireAuthUser(request: Request, response: Response): Promise<string | null> {
    const auth = authOf(request)
    if (auth === null) {
      sendError(response, request, 401, 'UNAUTHORIZED', 'Authentication is required.')
      return null
    }
    return auth.userId
  }

  interface VendorContext {
    vendorId: string
    userId: string
    status: string
  }

  /** Resolves the caller's vendor profile; 404 when the account has none. */
  async function requireVendor(request: Request, response: Response): Promise<VendorContext | null> {
    const userId = await requireAuthUser(request, response)
    if (userId === null) return null
    const vendor = await repository.findVendorStatusByUserId(userId)
    if (vendor === null) {
      sendError(response, request, 404, 'NOT_FOUND', 'Vendor profile not found.')
      return null
    }
    return { vendorId: vendor.id, userId, status: vendor.status }
  }

  /** Write eligibility mirrors the store rules: pending/active vendors only. */
  function vendorEligible(request: Request, response: Response, vendor: VendorContext): boolean {
    if (vendor.status === 'pending' || vendor.status === 'active') return true
    sendError(response, request, 403, 'VENDOR_NOT_ELIGIBLE', 'Vendor profile is not eligible to manage products.')
    return false
  }

  /** Resolves a store owned by the caller's vendor; foreign stores -> 404. */
  async function ownedStoreContext(
    request: Request,
    response: Response,
    vendor: VendorContext,
  ): Promise<OwnedStoreContext | null> {
    const storeId = String(request.params.storeId ?? request.params.id ?? '')
    if (!UUID_PATTERN.test(storeId)) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return null
    }
    const context = await repository.findStoreWithVendor(storeId)
    if (context === null || context.vendor.user_id !== vendor.userId) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return null
    }
    return context
  }

  /** Resolves a live product owned by the caller's vendor; foreign -> 404. */
  async function ownedProduct(
    request: Request,
    response: Response,
    vendor: VendorContext,
  ): Promise<{ product: ProductRecord; context: OwnedStoreContext } | null> {
    const productId = String(request.params.id ?? '')
    if (!UUID_PATTERN.test(productId)) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return null
    }
    const product = await repository.findProductById(productId)
    if (product === null || product.deleted_at !== null) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return null
    }
    const context = await repository.findStoreWithVendor(product.store_id)
    if (context === null || context.vendor.user_id !== vendor.userId) {
      sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
      return null
    }
    return { product, context }
  }

  /** Loads effective attribute definitions (category + ancestors, merged). */
  async function definitionsForCategory(categoryId: string | null): Promise<AttributeDefinition[]> {
    if (categoryId === null) return []
    const records = await repository.listEffectiveAttributeDefinitions(categoryId)
    return toAttributeDefinitions(records)
  }

  /**
   * Physical-goods policy (DEC-0003, FR-CAT-013): a product category must be
   * active, flagged is_physical_goods, and must not allow services.
   */
  async function requireProductCategory(
    request: Request,
    response: Response,
    categoryId: string,
  ): Promise<CategoryRecord | null> {
    if (!UUID_PATTERN.test(categoryId)) {
      sendError(response, request, 400, 'VALIDATION_ERROR', 'category_id must be a UUID.')
      return null
    }
    const category = await repository.findCategoryById(categoryId)
    if (category === null || !category.is_active || !category.is_physical_goods || category.allows_services) {
      sendError(response, request, 400, 'CATEGORY_NOT_ALLOWED', 'category_id does not reference an active physical-goods category.')
      return null
    }
    return category
  }

  function sendAttributeErrors(
    request: Request,
    response: Response,
    errors: { key: string; message: string }[],
  ): void {
    const detail = errors
      .slice(0, 5)
      .map((error) => (error.key === '' ? error.message : `${error.key}: ${error.message}`))
      .join(' ')
    const suffix = errors.length > 5 ? ` (+${errors.length - 5} more)` : ''
    sendError(response, request, 400, 'ATTRIBUTE_VALIDATION_FAILED', `Invalid attributes. ${detail}${suffix}`)
  }

  async function validateProductAttributes(
    request: Request,
    response: Response,
    categoryId: string | null,
    payload: unknown,
    partial: boolean,
  ): Promise<Record<string, unknown> | null> {
    const definitions = await definitionsForCategory(categoryId)
    const result = validateAttributes(definitions, payload, { partial })
    if (!result.ok) {
      sendAttributeErrors(request, response, result.errors)
      return null
    }
    return result.value
  }

  async function resolveProductSlug(
    request: Request,
    response: Response,
    requested: unknown,
    name: string,
    excludeId?: string,
  ): Promise<string | null> {
    if (requested !== undefined && requested !== null && requested !== '') {
      if (typeof requested !== 'string' || requested.length < 2 || requested.length > 80 || !SLUG_PATTERN.test(requested)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'slug must be 2-80 lowercase letters, digits, or single dashes.')
        return null
      }
      if (await repository.productSlugExists(requested, excludeId)) {
        sendError(response, request, 409, 'SLUG_TAKEN', 'This product slug is already in use.')
        return null
      }
      return requested
    }
    const base = slugify(name)
    const root = base === '' ? 'product' : base
    const allocated = await allocateSlug(root, (candidate) => repository.productSlugExists(candidate, excludeId))
    if (allocated !== null) return allocated
    sendError(response, request, 409, 'SLUG_EXHAUSTED', 'Could not allocate a unique product slug; please choose a custom slug.')
    return null
  }

  async function resolveCurrency(
    request: Request,
    response: Response,
    raw: unknown,
    required: boolean,
  ): Promise<string | null> {
    if (raw === undefined || raw === null || raw === '') {
      if (!required) return null
      const configured = await repository.getConfigValue(DEFAULT_CURRENCY_CONFIG_KEY)
      if (typeof configured === 'string' && CURRENCY_PATTERN.test(configured)) return configured
      sendError(response, request, 400, 'CURRENCY_REQUIRED', 'currency is required (no platform default is configured).')
      return null
    }
    if (typeof raw !== 'string') {
      sendError(response, request, 400, 'CURRENCY_INVALID', 'currency must be an ISO 4217 code (e.g. XAF).')
      return null
    }
    const currency = raw.trim().toUpperCase()
    if (!CURRENCY_PATTERN.test(currency)) {
      sendError(response, request, 400, 'CURRENCY_INVALID', 'currency must be a 3-letter ISO 4217 code (e.g. XAF).')
      return null
    }
    return currency
  }

  function parsePrice(request: Request, response: Response, raw: unknown): number | null {
    if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < 0) {
      sendError(response, request, 400, 'PRICE_INVALID', 'price_minor_units must be a non-negative integer (minor units).')
      return null
    }
    return raw
  }

  async function defaultCurrency(): Promise<string> {
    const configured = await repository.getConfigValue(DEFAULT_CURRENCY_CONFIG_KEY)
    return typeof configured === 'string' && CURRENCY_PATTERN.test(configured) ? configured : 'XAF'
  }

  /** State machine edges a vendor may trigger (state-machines.md §3, pilot). */
  const PUBLISH_EDGES: Readonly<Record<string, ProductStatus>> = {
    draft: 'pending_review',
    rejected: 'pending_review',
    archived: 'pending_review',
    pending_review: 'published',
  }
  const UNPUBLISH_EDGES: Readonly<Record<string, ProductStatus>> = {
    published: 'archived',
    pending_review: 'draft',
  }

  /** Publication completeness guard (state-machines.md §3.4). */
  async function publicationBlockers(product: ProductRecord): Promise<string[]> {
    const blockers: string[] = []
    if (product.category_id === null) blockers.push('category_id')
    if ((await repository.countProductMedia(product.id)) === 0) blockers.push('media')
    const definitions = await definitionsForCategory(product.category_id)
    const attributeCheck = validateAttributes(definitions, product.attributes)
    if (!attributeCheck.ok) blockers.push('attributes')
    return blockers
  }

  async function audit(
    actorUserId: string,
    action: string,
    productId: string,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await repository.insertAudit({
      actorUserId,
      action,
      targetType: 'product',
      targetId: productId,
      metadata,
    })
  }

  async function resolveAdminSlug(
    request: Request,
    response: Response,
    requested: unknown,
    fallbackName: string | undefined,
    excludeId?: string,
  ): Promise<string | null> {
    if (requested !== undefined && requested !== null && requested !== '') {
      if (typeof requested !== 'string' || requested.length < 2 || requested.length > 80 || !SLUG_PATTERN.test(requested)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'slug must be 2-80 lowercase letters, digits, or single dashes.')
        return null
      }
      if (await repository.slugExistsForCategory(requested, excludeId)) {
        sendError(response, request, 409, 'SLUG_TAKEN', 'This category slug is already in use.')
        return null
      }
      return requested
    }
    if (fallbackName === undefined) return null
    const base = slugify(fallbackName)
    const root = base === '' ? 'category' : base
    const allocated = await allocateSlug(root, (candidate) => repository.slugExistsForCategory(candidate, excludeId))
    if (allocated !== null) return allocated
    sendError(response, request, 409, 'SLUG_EXHAUSTED', 'Could not allocate a unique category slug.')
    return null
  }

  return {
    // ------------------------------------------------------------------
    // Public taxonomy reads
    // ------------------------------------------------------------------

    async listCategories(request: Request, response: Response) {
      const all = await repository.listActiveCategoryTree()
      // Product-eligible categories only: physical goods, no services (DEC-0003).
      const eligible = all.filter((c) => c.is_physical_goods && !c.allows_services)
      const roots = eligible.filter((c) => c.parent_id === null || !eligible.some((p) => p.id === c.parent_id))
      response.status(200).json({ items: categoryTreeView(roots, eligible) })
    },

    async getCategory(request: Request, response: Response) {
      const slug = String(request.params.slug ?? '')
      const category = await repository.findCategoryBySlug(slug)
      if (category === null || !category.is_active) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const [definitions, effective, children] = await Promise.all([
        repository.listAttributeDefinitions(category.id),
        repository.listEffectiveAttributeDefinitions(category.id),
        repository.listChildCategories(category.id),
      ])
      const activeChildren = children.filter((c) => c.is_active)
      response.status(200).json({
        ...categoryView(category),
        attribute_definitions: definitions.map(attributeDefinitionView),
        // Effective (ancestor-inherited) filterable defs: products in this
        // category and its subcategories carry inherited attribute values.
        filterable_attributes: effective.filter((d) => d.is_filterable).map(attributeDefinitionView),
        children: activeChildren.map(categoryView),
      })
    },

    async getCategoryAttributes(request: Request, response: Response) {
      const slug = String(request.params.slug ?? '')
      const category = await repository.findCategoryBySlug(slug)
      if (category === null || !category.is_active) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const definitions = await repository.listAttributeDefinitions(category.id)
      response.status(200).json({ items: definitions.map(attributeDefinitionView) })
    },

    // ------------------------------------------------------------------
    // Admin taxonomy reads & writes (seed of the Wave K admin portal)
    // ------------------------------------------------------------------

    async adminListCategories(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const categories = await repository.listAllCategories()
      response.status(200).json({ items: categories.map(categoryView) })
    },

    async adminGetCategory(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const categoryId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(categoryId)) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const category = await repository.findCategoryById(categoryId)
      if (category === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const definitions = await repository.listAttributeDefinitions(category.id)
      response.status(200).json({
        ...categoryView(category),
        attribute_definitions: definitions.map(attributeDefinitionView),
      })
    },

    async adminCreateCategory(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const body = (request.body ?? {}) as Record<string, unknown>

      const names = parseNames(body.names ?? body.name_i18n)
      if (names === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'names must be an object with non-empty en and fr strings.')
        return
      }
      const slug = await resolveAdminSlug(request, response, body.slug, names.en as string)
      if (slug === null) return

      let parentId: string | null = null
      if (body.parent_id !== undefined && body.parent_id !== null && body.parent_id !== '') {
        if (!UUID_PATTERN.test(String(body.parent_id))) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'parent_id must be a UUID.')
          return
        }
        const parent = await repository.findCategoryById(String(body.parent_id))
        if (parent === null) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'parent_id does not reference an existing category.')
          return
        }
        parentId = parent.id
      }

      const description = optionalText(body.description, MAX_DESCRIPTION_LENGTH)
      if (description === 'invalid') {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'description is invalid or too long.')
        return
      }
      const sortOrder = optionalInt(body.sort_order, 0, 0, 1_000_000)
      if (sortOrder === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'sort_order must be a non-negative integer.')
        return
      }

      const id = await repository.createCategory({
        slug,
        names,
        description,
        parentId,
        sortOrder,
        isActive: optionalBool(body.is_active, true),
        isPhysicalGoods: optionalBool(body.is_physical_goods, true),
        allowsServices: optionalBool(body.allows_services, false),
      })
      await repository.insertAudit({
        actorUserId: userId,
        action: 'admin.category_created',
        targetType: 'category',
        targetId: id,
        metadata: { slug },
      })
      const created = await repository.findCategoryById(id)
      response.status(201).json(created === null ? { id } : categoryView(created))
    },

    async adminUpdateCategory(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const categoryId = String(request.params.id ?? '')
      if (!UUID_PATTERN.test(categoryId)) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const existing = await repository.findCategoryById(categoryId)
      if (existing === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const fields: Parameters<CatalogueRepository['updateCategory']>[1] = {}
      const touched: string[] = []

      if ('names' in body || 'name_i18n' in body) {
        const names = parseNames(body.names ?? body.name_i18n)
        if (names === null) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'names must be an object with non-empty en and fr strings.')
          return
        }
        fields.names = names
        touched.push('names')
      }
      if ('slug' in body) {
        const slug = await resolveAdminSlug(request, response, body.slug, undefined, categoryId)
        if (slug === null) return
        fields.slug = slug
        touched.push('slug')
      }
      if ('description' in body) {
        const description = body.description === null ? null : optionalText(body.description, MAX_DESCRIPTION_LENGTH)
        if (description === 'invalid') {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'description is invalid or too long.')
          return
        }
        fields.description = description
        touched.push('description')
      }
      if ('parent_id' in body) {
        const raw = body.parent_id
        if (raw === null || raw === '') {
          fields.parentId = null
        } else {
          if (!UUID_PATTERN.test(String(raw))) {
            sendError(response, request, 400, 'VALIDATION_ERROR', 'parent_id must be a UUID or null.')
            return
          }
          if (String(raw) === categoryId) {
            sendError(response, request, 400, 'VALIDATION_ERROR', 'A category cannot be its own parent.')
            return
          }
          const parent = await repository.findCategoryById(String(raw))
          if (parent === null) {
            sendError(response, request, 400, 'VALIDATION_ERROR', 'parent_id does not reference an existing category.')
            return
          }
          fields.parentId = parent.id
        }
        touched.push('parent_id')
      }
      if ('sort_order' in body) {
        const sortOrder = optionalInt(body.sort_order, -1, 0, 1_000_000)
        if (sortOrder === null) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'sort_order must be a non-negative integer.')
          return
        }
        fields.sortOrder = sortOrder
        touched.push('sort_order')
      }
      for (const [key, field] of [
        ['is_active', 'isActive'],
        ['is_physical_goods', 'isPhysicalGoods'],
        ['allows_services', 'allowsServices'],
      ] as const) {
        if (key in body) {
          if (typeof body[key] !== 'boolean') {
            sendError(response, request, 400, 'VALIDATION_ERROR', `${key} must be a boolean.`)
            return
          }
          ;(fields as Record<string, unknown>)[field] = body[key]
          touched.push(key)
        }
      }

      if (touched.length === 0) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'No updatable fields provided.')
        return
      }
      await repository.updateCategory(categoryId, fields)
      await repository.insertAudit({
        actorUserId: userId,
        action: 'admin.category_updated',
        targetType: 'category',
        targetId: categoryId,
        metadata: { fields: touched },
      })
      const updated = await repository.findCategoryById(categoryId)
      response.status(200).json(updated === null ? categoryView(existing) : categoryView(updated))
    },

    async adminCreateAttribute(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const categoryId = String(request.params.id ?? '')
      const category = UUID_PATTERN.test(categoryId) ? await repository.findCategoryById(categoryId) : null
      if (category === null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const parsed = parseAttributeDefinitionBody((request.body ?? {}) as Record<string, unknown>, true)
      if (!parsed.ok) {
        sendError(response, request, 400, 'VALIDATION_ERROR', parsed.message)
        return
      }
      const v = parsed.value
      // `creating` guarantees key/label/type are present.
      if (v.key === undefined || v.label === undefined || v.type === undefined) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'key, label, and type are required.')
        return
      }
      try {
        const id = await repository.createAttributeDefinition({
          categoryId,
          key: v.key,
          label: v.label,
          type: v.type,
          required: v.required ?? false,
          allowedValues: v.allowedValues ?? null,
          unit: v.unit ?? null,
          sortOrder: v.sortOrder ?? 0,
          isFilterable: v.isFilterable ?? false,
          validation: v.validation ?? {},
        })
        await repository.insertAudit({
          actorUserId: userId,
          action: 'admin.attribute_created',
          targetType: 'category',
          targetId: categoryId,
          metadata: { attribute_id: id, key: v.key },
        })
        const created = await repository.findAttributeDefinition(id)
        response.status(201).json(created === null ? { id } : attributeDefinitionView(created))
      } catch (error) {
        if (isUniqueViolation(error)) {
          sendError(response, request, 409, 'ATTRIBUTE_KEY_TAKEN', 'An attribute with this key already exists for the category.')
          return
        }
        throw error
      }
    },

    async adminUpdateAttribute(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const categoryId = String(request.params.id ?? '')
      const attributeId = String(request.params.attributeId ?? '')
      const attribute = UUID_PATTERN.test(attributeId) ? await repository.findAttributeDefinition(attributeId) : null
      if (attribute === null || attribute.category_id !== categoryId) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const parsed = parseAttributeDefinitionBody((request.body ?? {}) as Record<string, unknown>, false)
      if (!parsed.ok) {
        sendError(response, request, 400, 'VALIDATION_ERROR', parsed.message)
        return
      }
      const fields = parsed.value
      if (Object.keys(fields).length === 0) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'No updatable fields provided.')
        return
      }
      try {
        await repository.updateAttributeDefinition(attributeId, fields)
        await repository.insertAudit({
          actorUserId: userId,
          action: 'admin.attribute_updated',
          targetType: 'category',
          targetId: categoryId,
          metadata: { attribute_id: attributeId, fields: Object.keys(fields) },
        })
        const updated = await repository.findAttributeDefinition(attributeId)
        response.status(200).json(updated === null ? attributeDefinitionView(attribute) : attributeDefinitionView(updated))
      } catch (error) {
        if (isUniqueViolation(error)) {
          sendError(response, request, 409, 'ATTRIBUTE_KEY_TAKEN', 'An attribute with this key already exists for the category.')
          return
        }
        throw error
      }
    },

    async adminDeleteAttribute(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const categoryId = String(request.params.id ?? '')
      const attributeId = String(request.params.attributeId ?? '')
      const attribute = UUID_PATTERN.test(attributeId) ? await repository.findAttributeDefinition(attributeId) : null
      if (attribute === null || attribute.category_id !== categoryId) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      await repository.deleteAttributeDefinition(attributeId)
      await repository.insertAudit({
        actorUserId: userId,
        action: 'admin.attribute_deleted',
        targetType: 'category',
        targetId: categoryId,
        metadata: { attribute_id: attributeId, key: attribute.key },
      })
      response.status(200).json({ id: attributeId, deleted: true })
    },

    /**
     * POST /admin/categories/delete — deletes several categories (DEC-0055):
     * { ids, reason }. A category is deleted only when no live product or
     * store uses it and every subcategory is deleted with it; the rest are
     * listed in `skipped`. Categories have no soft delete: the row and its
     * attribute definitions are erased, and the audit log keeps the names.
     */
    async adminDeleteCategories(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const body = (request.body ?? {}) as Record<string, unknown>
      const target = readBulkTarget(body)
      if ('error' in target) {
        sendError(response, request, 400, 'VALIDATION_ERROR', target.error)
        return
      }
      const reason = readReason(body)
      if ('error' in reason) {
        sendError(response, request, 400, 'VALIDATION_ERROR', reason.error)
        return
      }
      const all = await repository.listAllCategories()
      // "Select all" (DEC-0060): every category in the tree. Used ones are skipped below.
      if ('all' in target && all.length > target.all.expected) {
        sendError(response, request, 409, 'SELECTION_CHANGED', `${all.length} categories exist now, not ${target.all.expected}. Nothing was deleted. Check the list and try again.`)
        return
      }
      const ids = 'all' in target ? { ids: all.map((category) => category.id) } : target
      const byId = new Map(all.map((category) => [category.id, category]))
      const skipped = new Map<string, string>()
      const chosen = ids.ids.filter((id) => {
        if (byId.has(id)) return true
        skipped.set(id, 'This category no longer exists.')
        return false
      })
      const usage = await repository.categoryUsage(chosen)
      for (const id of chosen) {
        const use = usage.get(id) ?? { products: 0, stores: 0 }
        if (use.products > 0 || use.stores > 0) {
          const parts = [use.products > 0 ? `${use.products} product${use.products === 1 ? '' : 's'}` : '', use.stores > 0 ? `${use.stores} store${use.stores === 1 ? '' : 's'}` : ''].filter(Boolean)
          const single = parts.length === 1 && (use.products === 1 || use.stores === 1)
          skipped.set(id, `${parts.join(' and ')} still ${single ? 'uses' : 'use'} it. Move ${single ? 'it' : 'them'} to another category first.`)
        }
      }
      // A parent can go only if every subcategory goes too; repeat until stable.
      for (let changed = true; changed;) {
        changed = false
        for (const id of chosen) {
          if (skipped.has(id)) continue
          const child = all.find((category) => category.parent_id === id && (!chosen.includes(category.id) || skipped.has(category.id)))
          if (child !== undefined) {
            skipped.set(id, 'It has subcategories that are not being deleted. Select them too.')
            changed = true
          }
        }
      }
      const depth = (id: string): number => {
        let level = 0
        for (let parent = byId.get(id)?.parent_id ?? null; parent !== null && level < 50; parent = byId.get(parent)?.parent_id ?? null) level++
        return level
      }
      const deletable = chosen.filter((id) => !skipped.has(id)).sort((a, b) => depth(b) - depth(a))
      const deleted: string[] = []
      for (const id of deletable) {
        const category = byId.get(id) as CategoryRecord
        if (!(await repository.deleteCategory(id))) {
          skipped.set(id, 'This category no longer exists.')
          continue
        }
        deleted.push(id)
        await repository.insertAudit({
          actorUserId: userId,
          action: 'admin.category_deleted',
          targetType: 'category',
          targetId: id,
          metadata: { slug: category.slug, names: category.names, parent_id: category.parent_id, reason: reason.reason },
        })
      }
      response.status(200).json({ deleted, skipped: [...skipped].map(([id, why]) => ({ id, reason: why })) })
    },

    // ------------------------------------------------------------------
    // Vendor product CRUD
    // ------------------------------------------------------------------

    async createProduct(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const context = await ownedStoreContext(request, response, vendor)
      if (context === null) return

      const body = (request.body ?? {}) as Record<string, unknown>
      const name = typeof body.name === 'string' ? body.name.trim() : ''
      if (name === '' || name.length > MAX_NAME_LENGTH) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `name is required (max ${MAX_NAME_LENGTH} characters).`)
        return
      }
      const description = typeof body.description === 'string' ? body.description.trim() : ''
      if (description === '' || description.length > MAX_DESCRIPTION_LENGTH) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `description is required (max ${MAX_DESCRIPTION_LENGTH} characters).`)
        return
      }
      const price = parsePrice(request, response, body.price_minor_units)
      if (price === null) return
      const currencyRaw = body.currency ?? (await defaultCurrency())
      const currency = await resolveCurrency(request, response, currencyRaw, true)
      if (currency === null) return

      const categoryId = typeof body.category_id === 'string' ? body.category_id : ''
      const category = await requireProductCategory(request, response, categoryId)
      if (category === null) return

      const attributes = await validateProductAttributes(
        request, response, category.id, body.attributes ?? {}, false,
      )
      if (attributes === null) return

      let availability: ProductAvailability = 'available'
      if ('availability' in body) {
        if (!isProductAvailability(body.availability)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `availability must be one of: ${PRODUCT_AVAILABILITIES.join(', ')}.`)
          return
        }
        availability = body.availability
      }

      // Product names are unique per store (DEC-0033).
      if (await repository.productNameExistsInStore(context.store.id, name)) {
        sendError(response, request, 409, 'DUPLICATE_PRODUCT', DUPLICATE_PRODUCT_MESSAGE)
        return
      }

      // Listing limit (FR-CAT-010, DEC-0006): counts all non-deleted products
      // across the vendor's stores against the effective entitlement/config cap.
      const limit = await repository.resolveListingLimit(vendor.vendorId)
      if (limit !== null) {
        const count = await repository.countVendorProducts(vendor.vendorId)
        if (count >= limit) {
          sendError(response, request, 409, 'LISTING_LIMIT_REACHED', `Listing limit reached (${limit}). Upgrade the plan or remove products first.`)
          return
        }
      }

      const slug = await resolveProductSlug(request, response, body.slug, name)
      if (slug === null) return

      let productId: string
      try {
        productId = await repository.createProduct({
          storeId: context.store.id,
          categoryId: category.id,
          name,
          slug,
          description,
          priceMinorUnits: price,
          currency,
          availability,
          attributes,
        })
      } catch (error) {
        if (sendProductConflict(request, response, error)) return
        throw error
      }
      await audit(vendor.userId, 'product.created', productId, {
        store_id: context.store.id,
        category_id: category.id,
        slug,
      })
      track(vendor.userId, {
        event_name: 'VENDOR_CREATED_PRODUCT',
        target_type: 'product',
        target_id: productId,
      })
      const created = await repository.findProductById(productId)
      response.status(201).json(created === null ? { id: productId } : productView(created))
    },

    async listStoreProducts(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const context = await ownedStoreContext(request, response, vendor)
      if (context === null) return

      const query = (request.query ?? {}) as Record<string, unknown>
      const page = parsePositiveInt(query.page, 1, 10_000)
      const limit = parsePositiveInt(query.limit, 20, 50)
      if (page === null || limit === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'page and limit must be positive integers.')
        return
      }
      let status: ProductStatus | undefined
      if (query.status !== undefined && query.status !== '') {
        if (!isProductStatus(query.status)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `status must be one of: ${PRODUCT_STATUSES.join(', ')}.`)
          return
        }
        status = query.status
      }
      const { items, total } = await repository.listProductsByStore(context.store.id, { status, page, limit })
      const thumbs = await repository.productThumbnails(items.map((item) => item.id))
      response.status(200).json({
        items: items.map((item) => ({
          ...productView(item),
          image_url: thumbs.get(item.id)?.url ?? null,
          image_status: thumbs.get(item.id)?.status ?? null,
        })),
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit),
        has_next: page * limit < total,
      })
    },

    async getProduct(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const [variants, media] = await Promise.all([
        repository.listVariantsByProduct(owned.product.id),
        repository.listProductMedia(owned.product.id),
      ])
      const assets = await repository.listMediaAssetsByIds(media.map((m) => m.media_id))
      const assetById = new Map(assets.map((a) => [a.id, a]))
      response.status(200).json({
        ...productView(owned.product),
        variants: variants.map(productVariantView),
        media: media.map((link) => productMediaView(link, assetById.get(link.media_id))),
      })
    },

    async updateProduct(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const { product } = owned
      if (product.status === 'removed' || product.status === 'suspended') {
        sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', `Cannot edit a ${product.status} product.`)
        return
      }

      const body = (request.body ?? {}) as Record<string, unknown>
      const fields: Parameters<CatalogueRepository['updateProduct']>[1] = {}
      const touched: string[] = []

      if ('name' in body) {
        const name = typeof body.name === 'string' ? body.name.trim() : ''
        if (name === '' || name.length > MAX_NAME_LENGTH) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `name must be a non-empty string (max ${MAX_NAME_LENGTH} characters).`)
          return
        }
        if (await repository.productNameExistsInStore(product.store_id, name, product.id)) {
          sendError(response, request, 409, 'DUPLICATE_PRODUCT', DUPLICATE_PRODUCT_MESSAGE)
          return
        }
        fields.name = name
        touched.push('name')
      }
      if ('description' in body) {
        if (body.description === null) {
          fields.description = null
        } else {
          const description = typeof body.description === 'string' ? body.description.trim() : ''
          if (description === '' || description.length > MAX_DESCRIPTION_LENGTH) {
            sendError(response, request, 400, 'VALIDATION_ERROR', `description must be a non-empty string (max ${MAX_DESCRIPTION_LENGTH} characters).`)
            return
          }
          fields.description = description
        }
        touched.push('description')
      }
      if ('price_minor_units' in body) {
        const price = parsePrice(request, response, body.price_minor_units)
        if (price === null) return
        fields.priceMinorUnits = price
        touched.push('price_minor_units')
      }
      if ('currency' in body) {
        const currency = await resolveCurrency(request, response, body.currency, true)
        if (currency === null) return
        fields.currency = currency
        touched.push('currency')
      }
      let effectiveCategoryId = product.category_id
      if ('category_id' in body) {
        const raw = body.category_id
        if (raw === null || raw === '') {
          effectiveCategoryId = null
          fields.categoryId = null
        } else {
          if (typeof raw !== 'string') {
            sendError(response, request, 400, 'VALIDATION_ERROR', 'category_id must be a UUID.')
            return
          }
          const category = await requireProductCategory(request, response, raw)
          if (category === null) return
          effectiveCategoryId = category.id
          fields.categoryId = category.id
        }
        touched.push('category_id')
      }
      if ('attributes' in body) {
        const attributes = await validateProductAttributes(
          request, response, effectiveCategoryId, body.attributes, false,
        )
        if (attributes === null) return
        fields.attributes = attributes
        touched.push('attributes')
      }
      if ('slug' in body) {
        const slug = await resolveProductSlug(request, response, body.slug, fields.name ?? product.name, product.id)
        if (slug === null) return
        if (slug !== product.slug) {
          fields.slug = slug
          touched.push('slug')
        }
      }

      if (touched.length === 0) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'No updatable fields provided.')
        return
      }

      // Edit policy (documented in README): any content edit on a published
      // product returns it to pending_review so changed content is re-reviewed
      // before it is public again (state-machines.md §3).
      let statusChanged = false
      if (product.status === 'published' && fields.status === undefined) {
        fields.status = 'pending_review'
        statusChanged = true
      }

      try {
        await repository.updateProduct(product.id, fields)
      } catch (error) {
        if (sendProductConflict(request, response, error)) return
        throw error
      }
      await audit(vendor.userId, statusChanged ? 'product.updated_requires_review' : 'product.updated', product.id, {
        fields: touched,
        ...(statusChanged ? { from: 'published', to: 'pending_review' } : {}),
      })
      const updated = await repository.findProductById(product.id)
      response.status(200).json(updated === null ? productView(product) : productView(updated))
    },

    async deleteProduct(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const { product } = owned

      // Safe-delete: live listings (pending_review/published/suspended) must be
      // transitioned first so the public catalogue never loses an item silently.
      if (product.status === 'pending_review' || product.status === 'published' || product.status === 'suspended') {
        sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', `Cannot delete a ${product.status} product; change its status first.`)
        return
      }
      await repository.softDeleteProduct(product.id)
      await audit(vendor.userId, 'product.deleted', product.id, { previous_status: product.status })
      response.status(200).json({ id: product.id, deleted: true })
    },

    async setAvailability(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const { product } = owned
      if (product.status === 'removed') {
        sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', 'Cannot update availability of a removed product.')
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      if (!isProductAvailability(body.availability)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `availability must be one of: ${PRODUCT_AVAILABILITIES.join(', ')}.`)
        return
      }
      if (body.availability === product.availability) {
        response.status(200).json(productView(product))
        return
      }
      await repository.updateProduct(product.id, { availability: body.availability })
      track(vendor.userId, {
        event_name: 'VENDOR_UPDATED_AVAILABILITY',
        target_type: 'product',
        target_id: product.id,
        properties: { availability: body.availability },
      })
      await audit(vendor.userId, 'product.availability_changed', product.id, {
        from: product.availability,
        to: body.availability,
      })
      const updated = await repository.findProductById(product.id)
      response.status(200).json(updated === null ? productView(product) : productView(updated))
    },

    async publishProduct(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const { product } = owned

      // A store must be approved (active) before its products go public
      // (DEC-0034). Drafting and editing stay open while it awaits approval.
      if (owned.context.store.status !== 'active') {
        sendError(response, request, 409, 'STORE_NOT_ACTIVE', 'Products can be published once a platform administrator approves this store.')
        return
      }

      const target = PUBLISH_EDGES[product.status]
      if (target === undefined) {
        sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', `Cannot publish a product in status ${product.status}.`)
        return
      }

      if (target === 'pending_review') {
        // Submission guard: attributes must validate before review (FR-CAT-005).
        const attributes = await validateProductAttributes(
          request, response, product.category_id, product.attributes, false,
        )
        if (attributes === null) return
        await repository.setProductStatus(product.id, 'pending_review')
        await audit(vendor.userId, 'product.submitted_for_review', product.id, { from: product.status })
        const updated = await repository.findProductById(product.id)
        response.status(200).json(updated === null ? productView(product) : productView(updated))
        return
      }

      // pending_review -> published: completeness + listing limit guards.
      const blockers = await publicationBlockers(product)
      if (blockers.length > 0) {
        sendError(response, request, 409, 'PRODUCT_INCOMPLETE', `Product is not ready for publication; missing or invalid: ${blockers.join(', ')}.`)
        return
      }
      const limit = await repository.resolveListingLimit(vendor.vendorId)
      if (limit !== null) {
        const published = await repository.countVendorPublishedProducts(vendor.vendorId)
        if (published >= limit) {
          sendError(response, request, 409, 'LISTING_LIMIT_REACHED', `Published listing limit reached (${limit}).`)
          return
        }
      }
      await repository.setProductStatus(product.id, 'published')
      track(vendor.userId, {
        event_name: 'VENDOR_PUBLISHED_PRODUCT',
        target_type: 'product',
        target_id: product.id,
      })
      await audit(vendor.userId, 'product.published', product.id, { from: product.status })
      // Followers of the store hear about new products (one notice per store
      // per day, preference-aware) — FR-SOC-011 / FR-NOT-001.
      const storeInfo = await repository.findStoreWithVendor(product.store_id)
      if (storeInfo !== null) {
        await repository.notifyStoreFollowers({
          storeId: product.store_id,
          type: 'store.new_product',
          title: {
            en: `New from ${storeInfo.store.name}`,
            fr: `Nouveauté chez ${storeInfo.store.name}`,
          },
          body: { en: product.name, fr: product.name },
          link: `/product/${product.slug}`,
          dedupeSeed: `store_product:${product.store_id}`,
          excludeUserId: vendor.userId,
        })
      }
      const updated = await repository.findProductById(product.id)
      response.status(200).json(updated === null ? productView(product) : productView(updated))
    },

    async unpublishProduct(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const { product } = owned

      const target = UNPUBLISH_EDGES[product.status]
      if (target === undefined) {
        sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', `Cannot unpublish a product in status ${product.status}.`)
        return
      }
      await repository.setProductStatus(product.id, target)
      await audit(vendor.userId, target === 'archived' ? 'product.unpublished' : 'product.withdrawn', product.id, {
        from: product.status,
        to: target,
      })
      const updated = await repository.findProductById(product.id)
      response.status(200).json(updated === null ? productView(product) : productView(updated))
    },

    async productHistory(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const entries = await repository.listProductAudit(owned.product.id, HISTORY_LIMIT)
      response.status(200).json({ items: entries.map(auditEntryView) })
    },

    // ------------------------------------------------------------------
    // Variants
    // ------------------------------------------------------------------

    async createVariant(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const { product } = owned
      if (product.status === 'removed') {
        sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', 'Cannot add variants to a removed product.')
        return
      }

      const body = (request.body ?? {}) as Record<string, unknown>
      const optionValues = 'option_values' in body ? body.option_values : {}
      if (!isPlainObject(optionValues)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'option_values must be a JSON object.')
        return
      }

      let sku: string | null = null
      if (body.sku !== undefined && body.sku !== null && body.sku !== '') {
        if (typeof body.sku !== 'string' || body.sku.trim().length > 100) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'sku must be a string (max 100 characters).')
          return
        }
        sku = body.sku.trim()
        if (await repository.variantSkuExists(sku)) {
          sendError(response, request, 409, 'SKU_TAKEN', 'This SKU is already in use.')
          return
        }
      }

      let price: number | null = null
      if (body.price_minor_units !== undefined && body.price_minor_units !== null) {
        price = parsePrice(request, response, body.price_minor_units)
        if (price === null) return
      }
      let currency: string | null = null
      if (body.currency !== undefined && body.currency !== null && body.currency !== '') {
        currency = await resolveCurrency(request, response, body.currency, true)
        if (currency === null) return
      }

      let availability: ProductAvailability = 'available'
      if ('availability' in body) {
        if (!isProductAvailability(body.availability)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `availability must be one of: ${PRODUCT_AVAILABILITIES.join(', ')}.`)
          return
        }
        availability = body.availability
      }
      const sortOrder = optionalInt(body.sort_order, 0, 0, 1_000_000)
      if (sortOrder === null) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'sort_order must be a non-negative integer.')
        return
      }

      // Variant attributes use the same category schema in partial mode:
      // required product-level attributes are not re-enforced per variant.
      const attributes = await validateProductAttributes(
        request, response, product.category_id, body.attributes ?? {}, true,
      )
      if (attributes === null) return

      const existing = await repository.listVariantsByProduct(product.id)
      if (existing.length >= MAX_VARIANTS_PER_PRODUCT) {
        sendError(response, request, 409, 'VARIANT_LIMIT_REACHED', `A product may have at most ${MAX_VARIANTS_PER_PRODUCT} variants.`)
        return
      }

      const variantId = await repository.createVariant({
        productId: product.id,
        sku,
        optionValues: optionValues as Record<string, unknown>,
        priceMinorUnits: price,
        currency,
        attributes,
        availability,
        sortOrder,
      })
      await audit(vendor.userId, 'product.variant_created', product.id, { variant_id: variantId, sku })
      const created = await repository.findVariantById(variantId)
      response.status(201).json(created === null ? { id: variantId } : productVariantView(created))
    },

    async updateVariant(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const variantId = String(request.params.variantId ?? '')
      const variant = UUID_PATTERN.test(variantId) ? await repository.findVariantById(variantId) : null
      if (variant === null || variant.product_id !== owned.product.id || variant.deleted_at !== null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }

      const body = (request.body ?? {}) as Record<string, unknown>
      const fields: Parameters<CatalogueRepository['updateVariant']>[1] = {}
      const touched: string[] = []

      if ('sku' in body) {
        if (body.sku === null || body.sku === '') {
          fields.sku = null
        } else {
          if (typeof body.sku !== 'string' || body.sku.trim().length > 100) {
            sendError(response, request, 400, 'VALIDATION_ERROR', 'sku must be a string (max 100 characters) or null.')
            return
          }
          const sku = body.sku.trim()
          if (await repository.variantSkuExists(sku, variant.id)) {
            sendError(response, request, 409, 'SKU_TAKEN', 'This SKU is already in use.')
            return
          }
          fields.sku = sku
        }
        touched.push('sku')
      }
      if ('option_values' in body) {
        if (!isPlainObject(body.option_values)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'option_values must be a JSON object.')
          return
        }
        fields.optionValues = body.option_values
        touched.push('option_values')
      }
      if ('price_minor_units' in body) {
        if (body.price_minor_units === null) {
          fields.priceMinorUnits = null
        } else {
          const price = parsePrice(request, response, body.price_minor_units)
          if (price === null) return
          fields.priceMinorUnits = price
        }
        touched.push('price_minor_units')
      }
      if ('currency' in body) {
        if (body.currency === null || body.currency === '') {
          fields.currency = null
        } else {
          const currency = await resolveCurrency(request, response, body.currency, true)
          if (currency === null) return
          fields.currency = currency
        }
        touched.push('currency')
      }
      if ('attributes' in body) {
        const attributes = await validateProductAttributes(
          request, response, owned.product.category_id, body.attributes, true,
        )
        if (attributes === null) return
        fields.attributes = attributes
        touched.push('attributes')
      }
      if ('availability' in body) {
        if (!isProductAvailability(body.availability)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `availability must be one of: ${PRODUCT_AVAILABILITIES.join(', ')}.`)
          return
        }
        fields.availability = body.availability
        touched.push('availability')
      }
      if ('sort_order' in body) {
        const sortOrder = optionalInt(body.sort_order, -1, 0, 1_000_000)
        if (sortOrder === null) {
          sendError(response, request, 400, 'VALIDATION_ERROR', 'sort_order must be a non-negative integer.')
          return
        }
        fields.sortOrder = sortOrder
        touched.push('sort_order')
      }

      if (touched.length === 0) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'No updatable fields provided.')
        return
      }
      await repository.updateVariant(variant.id, fields)
      await audit(vendor.userId, 'product.variant_updated', owned.product.id, { variant_id: variant.id, fields: touched })
      const updated = await repository.findVariantById(variant.id)
      response.status(200).json(updated === null ? productVariantView(variant) : productVariantView(updated))
    },

    async deleteVariant(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const variantId = String(request.params.variantId ?? '')
      const variant = UUID_PATTERN.test(variantId) ? await repository.findVariantById(variantId) : null
      if (variant === null || variant.product_id !== owned.product.id || variant.deleted_at !== null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      await repository.softDeleteVariant(variant.id)
      await audit(vendor.userId, 'product.variant_deleted', owned.product.id, { variant_id: variant.id })
      response.status(200).json({ id: variant.id, deleted: true })
    },

    // ------------------------------------------------------------------
    // Media links
    // ------------------------------------------------------------------

    async replaceProductMedia(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null || !vendorEligible(request, response, vendor)) return
      const owned = await ownedProduct(request, response, vendor)
      if (owned === null) return
      const { product, context } = owned
      if (product.status === 'removed') {
        sendError(response, request, 409, 'INVALID_STATUS_TRANSITION', 'Cannot update media of a removed product.')
        return
      }

      const body = (request.body ?? {}) as Record<string, unknown>
      const rawItems = body.items ?? body.media
      if (!Array.isArray(rawItems)) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'items must be an array of { media_id, sort_order?, is_primary? }.')
        return
      }
      if (rawItems.length > MAX_MEDIA_LINKS) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `A product may link at most ${MAX_MEDIA_LINKS} media assets.`)
        return
      }

      const links: { mediaId: string; sortOrder: number; isPrimary: boolean }[] = []
      const seen = new Set<string>()
      let primaryCount = 0
      for (const [index, raw] of rawItems.entries()) {
        if (!isPlainObject(raw)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `items[${index}] must be an object.`)
          return
        }
        const mediaId = raw.media_id ?? raw.id
        if (typeof mediaId !== 'string' || !UUID_PATTERN.test(mediaId)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `items[${index}].media_id must be a UUID.`)
          return
        }
        if (seen.has(mediaId)) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `items[${index}].media_id is duplicated.`)
          return
        }
        seen.add(mediaId)
        const sortOrder = raw.sort_order === undefined ? index : optionalInt(raw.sort_order, -1, 0, 1_000_000)
        if (sortOrder === null) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `items[${index}].sort_order must be a non-negative integer.`)
          return
        }
        const isPrimary = raw.is_primary === true
        if (isPrimary) primaryCount += 1
        links.push({ mediaId, sortOrder, isPrimary })
      }
      if (primaryCount > 1) {
        sendError(response, request, 400, 'VALIDATION_ERROR', 'At most one media item may be marked is_primary.')
        return
      }

      // Ownership + approval gate: only media assets owned by this vendor
      // (directly or via one of its stores) and approved by moderation may be
      // linked (upload pipeline itself is Wave G/T10).
      const storeIds = await repository.listStoreIdsByVendor(context.vendor.id)
      const assets = await repository.findMediaAssetsForOwner(
        links.map((l) => l.mediaId),
        context.vendor.user_id,
        storeIds,
      )
      const eligibleIds = new Set(assets.filter((a) => a.status === 'approved').map((a) => a.id))
      const rejected = links.filter((l) => !eligibleIds.has(l.mediaId)).map((l) => l.mediaId)
      if (rejected.length > 0) {
        sendError(response, request, 400, 'MEDIA_NOT_ELIGIBLE', `${rejected.length} media asset(s) are not owned by this vendor or are not approved.`)
        return
      }

      // Exactly one primary: default the first link when none was flagged.
      const ordered = [...links].sort((a, b) => a.sortOrder - b.sortOrder)
      const hasPrimary = ordered.some((l) => l.isPrimary)
      const finalLinks = ordered.map((link, index) => ({
        mediaId: link.mediaId,
        sortOrder: link.sortOrder,
        isPrimary: hasPrimary ? link.isPrimary : index === 0,
      }))

      await repository.replaceProductMedia(product.id, finalLinks)
      await audit(vendor.userId, 'product.media_replaced', product.id, { count: finalLinks.length })
      const media = await repository.listProductMedia(product.id)
      const assetsById = new Map(assets.map((a) => [a.id, a]))
      response.status(200).json({
        items: media.map((link) => productMediaView(link, assetsById.get(link.media_id))),
      })
    },

    // ------------------------------------------------------------------
    // Reporting & history
    // ------------------------------------------------------------------

    async reportProduct(request: Request, response: Response) {
      const userId = await requireAuthUser(request, response)
      if (userId === null) return
      const productId = String(request.params.id ?? '')
      const product = UUID_PATTERN.test(productId) ? await repository.findProductById(productId) : null
      if (product === null || product.deleted_at !== null) {
        sendError(response, request, 404, 'NOT_FOUND', 'The requested resource was not found.')
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
      if (reason === '' || reason.length > MAX_REASON_LENGTH) {
        sendError(response, request, 400, 'VALIDATION_ERROR', `reason is required (max ${MAX_REASON_LENGTH} characters).`)
        return
      }
      let details: string | null = null
      if (body.details !== undefined && body.details !== null) {
        if (typeof body.details !== 'string' || body.details.length > MAX_DETAILS_LENGTH) {
          sendError(response, request, 400, 'VALIDATION_ERROR', `details must be a string (max ${MAX_DETAILS_LENGTH} characters).`)
          return
        }
        details = body.details
      }
      const reportId = await repository.insertReport({
        reporterUserId: userId,
        targetType: 'product',
        targetId: product.id,
        reason,
        details,
      })
      await repository.insertAudit({
        actorUserId: userId,
        action: 'product.reported',
        targetType: 'product',
        targetId: product.id,
        metadata: { report_id: reportId },
      })
      response.status(201).json({ id: reportId, target_type: 'product', target_id: product.id, status: 'open' })
    },
  }
}

// ---------------------------------------------------------------------------
// Shared body parsers for admin taxonomy writes
// ---------------------------------------------------------------------------

function parseNames(raw: unknown): Record<string, unknown> | null {
  if (raw === undefined || raw === null) return null
  if (!isPlainObject(raw)) return null
  const en = raw.en
  const fr = raw.fr
  if (typeof en !== 'string' || en.trim() === '' || typeof fr !== 'string' || fr.trim() === '') return null
  return { en: en.trim(), fr: fr.trim() }
}

function optionalText(raw: unknown, max: number): string | null | 'invalid' {
  if (raw === undefined || raw === null) return null
  if (typeof raw !== 'string') return 'invalid'
  const trimmed = raw.trim()
  if (trimmed.length > max) return 'invalid'
  return trimmed === '' ? null : trimmed
}

function optionalInt(raw: unknown, fallback: number, min: number, max: number): number | null {
  if (raw === undefined || raw === null || raw === '') return fallback
  const parsed = Number(raw)
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) return null
  return parsed
}

function optionalBool(raw: unknown, fallback: boolean): boolean {
  return typeof raw === 'boolean' ? raw : fallback
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505'
}

function violatedConstraint(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null ? (error as { constraint?: string }).constraint : undefined
}

/**
 * Maps a unique-index race on product writes to the same 409s the pre-checks
 * return. Returns false when the error is not one of those conflicts.
 */
function sendProductConflict(request: Request, response: Response, error: unknown): boolean {
  if (!isUniqueViolation(error)) return false
  const constraint = violatedConstraint(error)
  if (constraint === 'products_store_name_unique') {
    sendApiError(response, 409, 'DUPLICATE_PRODUCT', DUPLICATE_PRODUCT_MESSAGE, request.requestId)
    return true
  }
  if (constraint === 'products_slug_unique') {
    sendApiError(response, 409, 'SLUG_TAKEN', 'This product slug is already in use.', request.requestId)
    return true
  }
  return false
}

/**
 * Picks a free slug: the root, then root-2 … root-N, then root plus a random
 * suffix, so a busy name never exhausts (previously SLUG_EXHAUSTED after 50).
 * Returns null only if every random candidate also collides.
 */
async function allocateSlug(root: string, exists: (candidate: string) => Promise<boolean>): Promise<string | null> {
  for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`
    if (!(await exists(candidate))) return candidate
  }
  const stem = root.slice(0, 70).replace(/-+$/, '')
  for (let attempt = 0; attempt < MAX_RANDOM_SLUG_ATTEMPTS; attempt += 1) {
    const candidate = `${stem}-${randomBytes(4).toString('hex')}`
    if (!(await exists(candidate))) return candidate
  }
  return null
}

interface AttributeBodyFields {
  key?: string
  label?: Record<string, unknown>
  type?: (typeof ATTRIBUTE_TYPES)[number]
  required?: boolean
  allowedValues?: unknown[] | null
  unit?: string | null
  sortOrder?: number
  isFilterable?: boolean
  validation?: Record<string, unknown>
}

type AttributeBodyResult =
  | { ok: true; value: AttributeBodyFields }
  | { ok: false; message: string }

/**
 * Parses an admin attribute-definition body. `creating` requires key, label,
 * and type; updates accept any subset. `allowed_values` must be a JSON array
 * of primitives; `type='enum'` requires it on create (mirrors the DB CHECK).
 */
function parseAttributeDefinitionBody(body: Record<string, unknown>, creating: boolean): AttributeBodyResult {
  const fields: AttributeBodyFields = {}

  if ('key' in body || creating) {
    const key = body.key
    if (typeof key !== 'string' || key.trim() === '' || key.length > 100 || !/^[a-z][a-z0-9_]*$/.test(key.trim())) {
      return { ok: false, message: 'key must be a lowercase snake_case string (max 100 characters).' }
    }
    fields.key = key.trim()
  }
  if ('label' in body || creating) {
    const label = parseNames(body.label)
    if (label === null) {
      return { ok: false, message: 'label must be an object with non-empty en and fr strings.' }
    }
    fields.label = label
  }
  if ('type' in body || creating) {
    const type = body.type
    if (typeof type !== 'string' || !(ATTRIBUTE_TYPES as readonly string[]).includes(type)) {
      return { ok: false, message: `type must be one of: ${ATTRIBUTE_TYPES.join(', ')}.` }
    }
    fields.type = type as (typeof ATTRIBUTE_TYPES)[number]
  }
  if (creating && fields.type === 'enum') {
    const allowed = body.allowed_values
    if (!Array.isArray(allowed) || allowed.length === 0) {
      return { ok: false, message: 'allowed_values must be a non-empty array when type is enum.' }
    }
  }
  if ('allowed_values' in body) {
    const allowed = body.allowed_values
    if (allowed === null) {
      fields.allowedValues = null
    } else if (Array.isArray(allowed) && allowed.every((v) => ['string', 'number', 'boolean'].includes(typeof v))) {
      fields.allowedValues = allowed
    } else {
      return { ok: false, message: 'allowed_values must be an array of strings, numbers, or booleans (or null).' }
    }
  }
  if ('required' in body) {
    if (typeof body.required !== 'boolean') return { ok: false, message: 'required must be a boolean.' }
    fields.required = body.required
  }
  if ('unit' in body) {
    const unit = body.unit
    if (unit === null || unit === '') {
      fields.unit = null
    } else if (typeof unit === 'string' && unit.length <= 50) {
      fields.unit = unit
    } else {
      return { ok: false, message: 'unit must be a string (max 50 characters) or null.' }
    }
  }
  if ('sort_order' in body) {
    const sortOrder = optionalInt(body.sort_order, -1, 0, 1_000_000)
    if (sortOrder === null) return { ok: false, message: 'sort_order must be a non-negative integer.' }
    fields.sortOrder = sortOrder
  }
  if ('is_filterable' in body) {
    if (typeof body.is_filterable !== 'boolean') return { ok: false, message: 'is_filterable must be a boolean.' }
    fields.isFilterable = body.is_filterable
  }
  if ('validation' in body) {
    if (!isPlainObject(body.validation)) return { ok: false, message: 'validation must be a JSON object.' }
    fields.validation = body.validation
  }
  if (creating && fields.key === undefined) {
    return { ok: false, message: 'key is required.' }
  }
  if (creating && fields.label === undefined) {
    return { ok: false, message: 'label is required.' }
  }
  if (creating && fields.type === undefined) {
    return { ok: false, message: 'type is required.' }
  }
  return { ok: true, value: fields }
}

export type CatalogueController = ReturnType<typeof createCatalogueController>
