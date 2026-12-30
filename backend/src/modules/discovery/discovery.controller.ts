import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import {
  anonymousSessionIdFrom,
  resolveActorUserId,
  type AnalyticsEventInput,
  type EventEmitter,
} from '../../platform/events.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type {
  AttributeDefinitionRow,
  CollectionKind,
  DiscoveryRepository,
  ProductSort,
  PublicProductFilters,
  SearchType,
} from './discovery.repository.ts'
import {
  collectionView,
  publicProductDetailView,
  publicProductListItemView,
  publicStoreListItemView,
  publicStoreSearchItemView,
  renderPublicAttributes,
  searchEnvelope,
} from './discovery.view.ts'
import { parsePreviewPath, productPreview, storePreview } from './link-preview.ts'

/**
 * Public discovery endpoints (T7). Every handler is anonymous; the SQL layer
 * enforces the public-visibility invariant, so non-public entities resolve
 * to 404/empty pages and private fields never leave the repository.
 *
 * Privacy: query text is used for matching/ranking only — it is never logged,
 * stored, or sent to metrics (DEC-0011). Metrics receive date + category +
 * counters exclusively.
 */

// Mirrors the products.availability CHECK constraint (migration 0004). Kept
// local because cross-module imports are forbidden; the catalogue module owns
// the canonical enum.
const AVAILABILITIES = [
  'available',
  'out_of_stock',
  'temporarily_unavailable',
  'discontinued',
  'made_to_order',
] as const

const SORTS: readonly ProductSort[] = ['newest', 'price_asc', 'price_desc', 'popular', 'popular_placeholder']
const SEARCH_TYPES: readonly SearchType[] = ['products', 'stores', 'all']
const COLLECTION_KINDS: readonly CollectionKind[] = ['new', 'trending']

const DEFAULT_CURRENCY_CONFIG_KEY = 'platform.default_currency'
const MAX_QUERY_LENGTH = 200
const MAX_PAGE = 10_000
const MAX_ATTR_FILTERS = 10
const MAX_ATTR_VALUES = 20
const MAX_ATTR_VALUE_LENGTH = 100
const ATTR_KEY_PATTERN = /^attr\[([a-z][a-z0-9_]*)\]$/
const SLUG_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,199}$/
const CURRENCY_PATTERN = /^[A-Za-z]{3}$/

export interface DiscoveryControllerDeps {
  repository: DiscoveryRepository
  /** Optional analytics emitter (T9); absent in tests that don't wire it. */
  events?: EventEmitter
  /** Optional authz for opportunistic actor resolution on public reads. */
  authz?: AuthzService
}

function parsePositiveInt(value: unknown, defaultValue: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return defaultValue
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return null
  return parsed
}

function parseNonNegativeInt(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > Number.MAX_SAFE_INTEGER) return null
  return parsed
}

function parseSlugParam(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return SLUG_PATTERN.test(trimmed) ? trimmed : null
}

function isAvailability(value: unknown): value is (typeof AVAILABILITIES)[number] {
  return typeof value === 'string' && (AVAILABILITIES as readonly string[]).includes(value)
}

function isSort(value: unknown): value is ProductSort {
  return typeof value === 'string' && (SORTS as readonly string[]).includes(value)
}

function isSearchType(value: unknown): value is SearchType {
  return typeof value === 'string' && (SEARCH_TYPES as readonly string[]).includes(value)
}

function isCollectionKind(value: unknown): value is CollectionKind {
  return typeof value === 'string' && (COLLECTION_KINDS as readonly string[]).includes(value)
}

function parseBooleanFlag(value: unknown): boolean {
  return value === 'true' || value === '1'
}

/** Numeric bounds from an attribute definition's validation object, if any. */
function attrBounds(definition: AttributeDefinitionRow): { min: number | undefined; max: number | undefined } {
  const validation = definition.validation
  const min = typeof validation.min === 'number' ? validation.min : undefined
  const max = typeof validation.max === 'number' ? validation.max : undefined
  return { min, max }
}

function withinAttrBounds(definition: AttributeDefinitionRow, value: number): boolean {
  const { min, max } = attrBounds(definition)
  if (min !== undefined && value < min) return false
  if (max !== undefined && value > max) return false
  return true
}

/**
 * Validates one attribute-filter value against its definition (TP-0603).
 * Enum values must be members, booleans 'true'/'false', numerics parse and
 * respect validation.min/max; strings accept any non-empty value (length is
 * capped by the caller). Returns false for unsupported/invalid input.
 */
function attrFilterValueValid(definition: AttributeDefinitionRow, value: string): boolean {
  switch (definition.type) {
    case 'enum':
      return Array.isArray(definition.allowed_values)
        && definition.allowed_values.some((v) => String(v) === value)
    case 'boolean':
      return value === 'true' || value === 'false'
    case 'integer': {
      if (!/^-?\d+$/.test(value)) return false
      return withinAttrBounds(definition, Number(value))
    }
    case 'decimal': {
      const parsed = Number(value)
      if (!Number.isFinite(parsed)) return false
      return withinAttrBounds(definition, parsed)
    }
    default:
      return value !== ''
  }
}

export function createDiscoveryController(deps: DiscoveryControllerDeps) {
  const { repository, events, authz } = deps

  /** Fire-and-forget aggregate; never blocks or fails the request. */
  function trackMetric(categoryId: string | null, noResult: boolean): void {
    void repository.recordDiscoveryMetric(categoryId, noResult).catch(() => {
      // Metrics are best-effort; a failure must not affect public reads.
    })
  }

  /**
   * Fire-and-forget analytics event (T9). Resolves the actor opportunistically
   * (valid Bearer token) and the anonymous session from the
   * x-anonymous-session-id header; the emitter generates a random id when both
   * are absent. NEVER pass query text or other PII in properties.
   */
  async function trackEvent(request: Request, input: AnalyticsEventInput): Promise<void> {
    if (events === undefined) return
    const actorUserId = await resolveActorUserId(authz, request)
    events.emit({
      ...input,
      actor_user_id: actorUserId,
      anonymous_session_id: anonymousSessionIdFrom(request),
      source_surface: input.source_surface ?? 'web',
    })
  }

  /** Emits USER_SEARCHED_PRODUCT (+ SEARCH_RETURNED_NO_RESULTS on empty). */
  function trackSearch(request: Request, resultCount: number, searchType: string): void {
    void trackEvent(request, {
      event_name: 'USER_SEARCHED_PRODUCT',
      properties: { result_count: resultCount, search_type: searchType },
    })
    if (resultCount === 0) {
      void trackEvent(request, {
        event_name: 'SEARCH_RETURNED_NO_RESULTS',
        properties: { search_type: searchType },
      })
    }
  }

  /** Shared query-param parsing for the product list surfaces. */
  async function parseProductQuery(
    query: Record<string, unknown>,
    request: Request,
    response: Response,
    options: { allowStoreFilter: boolean },
  ): Promise<PublicProductFilters | null> {
    const page = parsePositiveInt(query.page, 1, MAX_PAGE)
    const limit = parsePositiveInt(query.limit, 20, 50)
    if (page === null || limit === null) {
      sendApiError(response, 400, 'VALIDATION_ERROR', 'page and limit must be positive integers (limit max 50).', request.requestId)
      return null
    }

    let sort: ProductSort = 'newest'
    if (query.sort !== undefined && query.sort !== '') {
      if (!isSort(query.sort)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `sort must be one of: ${SORTS.join(', ')}.`, request.requestId)
        return null
      }
      sort = query.sort
    }

    let availability: string | undefined
    if (query.availability !== undefined && query.availability !== '') {
      if (!isAvailability(query.availability)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `availability must be one of: ${AVAILABILITIES.join(', ')}.`, request.requestId)
        return null
      }
      availability = query.availability
    }

    const minPrice = parseNonNegativeInt(query.min_price)
    const maxPrice = parseNonNegativeInt(query.max_price)
    if ((query.min_price !== undefined && query.min_price !== '' && minPrice === null)
      || (query.max_price !== undefined && query.max_price !== '' && maxPrice === null)) {
      sendApiError(response, 400, 'VALIDATION_ERROR', 'min_price and max_price must be non-negative integers (minor units).', request.requestId)
      return null
    }
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      sendApiError(response, 400, 'VALIDATION_ERROR', 'min_price must not exceed max_price.', request.requestId)
      return null
    }

    let currency: string | undefined
    if (query.currency !== undefined && query.currency !== '') {
      if (typeof query.currency !== 'string' || !CURRENCY_PATTERN.test(query.currency)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'currency must be a 3-letter ISO 4217 code.', request.requestId)
        return null
      }
      currency = query.currency.toUpperCase()
    } else {
      // Default browse currency is the platform currency (DEC-0017, seeded
      // XAF); clients can override explicitly.
      const configured = await repository.getConfigValue(DEFAULT_CURRENCY_CONFIG_KEY)
      if (typeof configured === 'string' && CURRENCY_PATTERN.test(configured)) {
        currency = configured.toUpperCase()
      }
    }

    let q: string | undefined
    if (query.q !== undefined && query.q !== '') {
      if (typeof query.q !== 'string' || query.q.trim() === '' || query.q.length > MAX_QUERY_LENGTH) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `q must be a non-empty string of at most ${MAX_QUERY_LENGTH} characters.`, request.requestId)
        return null
      }
      q = query.q.trim()
    }

    let categorySlug: string | undefined
    if (query.category !== undefined && query.category !== '') {
      const slug = parseSlugParam(query.category)
      if (slug === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'category must be a valid category slug.', request.requestId)
        return null
      }
      categorySlug = slug
    }

    let storeSlug: string | undefined
    if (options.allowStoreFilter && query.store !== undefined && query.store !== '') {
      const slug = parseSlugParam(query.store)
      if (slug === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'store must be a valid store slug.', request.requestId)
        return null
      }
      storeSlug = slug
    }

    // Attribute-equality filters (TP-0603): `attr[<key>]=<value>` params,
    // repeatable for OR within a key. Keys must be is_filterable definitions —
    // scoped to the requested category's effective schema when `category` is
    // given, otherwise the taxonomy-wide filterable set.
    const attrParams = new Map<string, string[]>()
    for (const [paramKey, raw] of Object.entries(query)) {
      const match = ATTR_KEY_PATTERN.exec(paramKey)
      if (match === null) continue
      const key = match[1] as string
      const rawValues = Array.isArray(raw) ? raw : [raw]
      const values = rawValues
        .filter((v): v is string => typeof v === 'string')
        .map((v) => v.trim())
        .filter((v) => v !== '')
      if (values.length === 0) continue
      if (attrParams.has(key)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `Duplicate attribute filter: ${key}.`, request.requestId)
        return null
      }
      attrParams.set(key, values)
    }

    let attributes: Record<string, string[]> | undefined
    if (attrParams.size > 0) {
      if (attrParams.size > MAX_ATTR_FILTERS) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `At most ${MAX_ATTR_FILTERS} attribute filters are allowed.`, request.requestId)
        return null
      }
      for (const values of attrParams.values()) {
        if (values.length > MAX_ATTR_VALUES || values.some((v) => v.length > MAX_ATTR_VALUE_LENGTH)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `Attribute filter values must be at most ${MAX_ATTR_VALUE_LENGTH} characters (${MAX_ATTR_VALUES} values max).`, request.requestId)
          return null
        }
      }

      // Category scope validates values against the effective (nearest-wins)
      // schema; the global scope validates keys only, since the same key may
      // be defined differently across categories.
      let filterableDefs: Map<string, AttributeDefinitionRow> | null = null
      let allowedKeys: Set<string>
      if (categorySlug !== undefined) {
        const categoryId = await repository.findPublicCategoryIdBySlug(categorySlug)
        const definitions = categoryId === null
          ? []
          : await repository.listEffectiveAttributeDefinitions(categoryId)
        const filterable = definitions.filter((d) => d.is_filterable)
        allowedKeys = new Set(filterable.map((d) => d.key))
        filterableDefs = new Map(filterable.map((d) => [d.key, d]))
      } else {
        allowedKeys = new Set(await repository.listAllFilterableAttributeKeys())
      }
      for (const [key, values] of attrParams) {
        if (!allowedKeys.has(key)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `Unknown or non-filterable attribute: ${key}.`, request.requestId)
          return null
        }
        const definition = filterableDefs?.get(key)
        if (definition !== undefined && values.some((v) => !attrFilterValueValid(definition, v))) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `Invalid value for attribute filter: ${key}.`, request.requestId)
          return null
        }
      }
      attributes = Object.fromEntries(attrParams)
    }

    return {
      categorySlug,
      includeSubcategories: parseBooleanFlag(query.include_subcategories),
      storeSlug,
      minPrice: minPrice ?? undefined,
      maxPrice: maxPrice ?? undefined,
      currency,
      availability,
      q,
      attributes,
      sort,
      page,
      limit,
    }
  }

  async function metricCategoryFor(filters: PublicProductFilters): Promise<string | null> {
    if (filters.categorySlug === undefined) return null
    return repository.findPublicCategoryIdBySlug(filters.categorySlug)
  }

  return {
    async listProducts(request: Request, response: Response) {
      const query = (request.query ?? {}) as Record<string, unknown>
      const filters = await parseProductQuery(query, request, response, { allowStoreFilter: true })
      if (filters === null) return

      const { items, total } = await repository.listPublicProducts(filters)
      const categoryId = await metricCategoryFor(filters)
      trackMetric(categoryId, total === 0)
      // A text query on the browse endpoint is a search (no query text stored).
      if (filters.q !== undefined) trackSearch(request, total, 'products')
      response.status(200).json(searchEnvelope(items.map(publicProductListItemView), total, filters.page, filters.limit))
    },

    async getProduct(request: Request, response: Response) {
      const ref = String(request.params.slugOrId ?? '')
      if (ref === '' || ref.length > 200) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const product = await repository.findPublicProductBySlugOrId(ref)
      if (product === null) {
        // Non-public products (draft/pending/rejected/suspended/archived/
        // removed, or hidden by store/vendor/category state) are
        // indistinguishable from missing — no existence leak.
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const [variants, media, store, definitions] = await Promise.all([
        repository.listPublicVariants(product.id),
        repository.listPublicMedia(product.id),
        repository.findPublicStoreSummary(product.store_id),
        product.category_id === null
          ? Promise.resolve([])
          : repository.listEffectiveAttributeDefinitions(product.category_id),
      ])
      const attributes = renderPublicAttributes(product.attributes, definitions)
      void trackEvent(request, {
        event_name: 'USER_VIEWED_PRODUCT',
        target_type: 'product',
        target_id: product.id,
        properties: { surface: 'product_detail' },
      })
      response.status(200).json(publicProductDetailView({
        product,
        attributes,
        variants,
        media,
        store,
      }))
    },

    async search(request: Request, response: Response) {
      const query = (request.query ?? {}) as Record<string, unknown>
      const page = parsePositiveInt(query.page, 1, MAX_PAGE)
      const limit = parsePositiveInt(query.limit, 20, 50)
      if (page === null || limit === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page and limit must be positive integers (limit max 50).', request.requestId)
        return
      }
      if (typeof query.q !== 'string' || query.q.trim() === '' || query.q.length > MAX_QUERY_LENGTH) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `q must be a non-empty string of at most ${MAX_QUERY_LENGTH} characters.`, request.requestId)
        return
      }
      const q = query.q.trim()
      let type: SearchType = 'all'
      if (query.type !== undefined && query.type !== '') {
        if (!isSearchType(query.type)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `type must be one of: ${SEARCH_TYPES.join(', ')}.`, request.requestId)
          return
        }
        type = query.type
      }

      // Rate limiting is applied at the route layer; query text is used for
      // matching/ranking only and is never logged or persisted.
      if (type === 'all') {
        const [products, stores] = await Promise.all([
          repository.searchProducts(q, page, limit),
          repository.searchStores(q, page, limit),
        ])
        trackMetric(null, products.total === 0 && stores.total === 0)
        trackSearch(request, products.total + stores.total, 'all')
        response.status(200).json({
          products: searchEnvelope(products.items.map(publicProductListItemView), products.total, page, limit),
          stores: searchEnvelope(stores.items.map(publicStoreSearchItemView), stores.total, page, limit),
        })
        return
      }
      if (type === 'products') {
        const result = await repository.searchProducts(q, page, limit)
        trackMetric(null, result.total === 0)
        trackSearch(request, result.total, 'products')
        response.status(200).json(searchEnvelope(result.items.map(publicProductListItemView), result.total, page, limit))
        return
      }
      const result = await repository.searchStores(q, page, limit)
      trackMetric(null, result.total === 0)
      trackSearch(request, result.total, 'stores')
      response.status(200).json(searchEnvelope(result.items.map(publicStoreSearchItemView), result.total, page, limit))
    },

    /**
     * GET /link-preview?path=/product/{slug}|/store/{slug} (DEC-0059): the
     * title, description and image a shared link shows in WhatsApp and other
     * apps. Public items only; anything else is 404. Not counted as a view.
     */
    async linkPreview(request: Request, response: Response) {
      const target = parsePreviewPath(request.query?.path)
      if (target === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const substoresOn = async () => (await repository.getConfigValue('feature.substores')) === true
      if (target.kind === 'store') {
        const store = await repository.findStorePreview(target.slug)
        if (store === null || (!store.is_main && !(await substoresOn()))) {
          sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
          return
        }
        response.setHeader('Cache-Control', 'public, max-age=300')
        response.status(200).json(storePreview(store))
        return
      }
      const product = await repository.findPublicProductBySlugOrId(target.slug)
      if (product === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      // The store's banner and logo stand in when the product has no image.
      const store = product.store_slug === null ? null : await repository.findStorePreview(product.store_slug)
      response.setHeader('Cache-Control', 'public, max-age=300')
      response.status(200).json(productPreview(product, store))
    },

    async listStoreProducts(request: Request, response: Response) {
      const slug = parseSlugParam(request.params.slug)
      if (slug === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const store = await repository.findPublicStoreBySlug(slug)
      if (store === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      // Sub-stores are gated behind feature.substores (same rule as the
      // vendor module's public storefront endpoints; TODO-0005).
      if (!store.is_main) {
        const flag = await repository.getConfigValue('feature.substores')
        if (flag !== true) {
          sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
          return
        }
      }

      const query = (request.query ?? {}) as Record<string, unknown>
      const filters = await parseProductQuery(query, request, response, { allowStoreFilter: false })
      if (filters === null) return

      const { items, total } = await repository.listPublicProducts({ ...filters, storeId: store.id })
      trackMetric(null, total === 0)
      response.status(200).json(searchEnvelope(items.map(publicProductListItemView), total, filters.page, filters.limit))
    },

    /** GET /users/me/feed/products — newest products from followed stores. */
    async listFollowingProducts(request: Request, response: Response) {
      const userId = request.auth?.userId
      if (userId === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const query = (request.query ?? {}) as Record<string, unknown>
      const filters = await parseProductQuery(query, request, response, { allowStoreFilter: false })
      if (filters === null) return
      const { items, total } = await repository.listPublicProducts({ ...filters, followedBy: userId, sort: 'newest' })
      response.status(200).json(searchEnvelope(items.map(publicProductListItemView), total, filters.page, filters.limit))
    },

    /** GET /stores?sort=popular|new — public store directory. */
    async listStores(request: Request, response: Response) {
      const query = (request.query ?? {}) as Record<string, unknown>
      const page = parsePositiveInt(query.page, 1, MAX_PAGE)
      const limit = parsePositiveInt(query.limit, 20, 50)
      if (page === null || limit === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page and limit must be positive integers (limit max 50).', request.requestId)
        return
      }
      const sortParam = query.sort ?? 'popular'
      if (sortParam !== 'popular' && sortParam !== 'new') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'sort must be popular or new.', request.requestId)
        return
      }
      const { items, total } = await repository.listPublicStores({ sort: sortParam, page, limit })
      response.status(200).json(searchEnvelope(items.map(publicStoreListItemView), total, page, limit))
    },

    async listCollection(request: Request, response: Response) {
      const kindParam = String(request.params.kind ?? '')
      if (!isCollectionKind(kindParam)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const query = (request.query ?? {}) as Record<string, unknown>
      const limit = parsePositiveInt(query.limit, 12, 50)
      if (limit === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'limit must be a positive integer (max 50).', request.requestId)
        return
      }
      const rows = await repository.listCollectionProducts(kindParam, limit)
      trackMetric(null, rows.length === 0)
      response.status(200).json(collectionView(kindParam, rows.map(publicProductListItemView)))
    },
  }
}

export type DiscoveryController = ReturnType<typeof createDiscoveryController>
