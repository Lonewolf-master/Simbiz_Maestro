import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import {
  anonymousSessionIdFrom,
  resolveActorUserId,
  type EventEmitter,
} from '../../platform/events.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type {
  PublicStoreRecord,
  StoreRecord,
  StoreStatus,
  UpdateStoreFields,
  VendorRecord,
  VendorRepository,
} from './vendor.repository.ts'
import {
  BUSINESS_NAME_MAX_LENGTH,
  DESCRIPTION_MAX_LENGTH,
  OPENING_HOURS_MAX_LENGTH,
  SHORT_TEXT_MAX_LENGTH,
  STORE_NAME_MAX_LENGTH,
  isStoreStatus,
  isValidCustomSlug,
  isValidEmail,
  isValidPhone,
  isValidUuid,
  isValidWebsite,
  isValidWhatsappE164,
  optionalString,
  parseCoordinates,
  requiredString,
  slugify,
} from './vendor.validators.ts'
import {
  publicStoreView,
  storeView,
  vendorDashboardView,
  vendorView,
} from './vendor.view.ts'

const SUBSTORES_FLAG_KEY = 'feature.substores'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_SLUG_ATTEMPTS = 50

/**
 * Vendor-initiated store lifecycle (state-machines.md §4, adapted to the
 * draft/active/suspended/closed enum in migration 0003). `closed` is terminal
 * for vendor actions; admin transitions are a later task (Wave K).
 */
const ALLOWED_TRANSITIONS: Record<StoreStatus, readonly StoreStatus[]> = {
  draft: ['active', 'closed'],
  active: ['suspended', 'closed'],
  suspended: ['active', 'closed'],
  closed: [],
}

export interface VendorControllerDeps {
  repository: VendorRepository
  authz: AuthzService
  config: AppConfig
  /** Optional analytics emitter (T9); absent in tests that don't wire it. */
  events?: EventEmitter
}

type ParseResult<T> = { ok: true; value: T } | { ok: false; message: string }

function fail(message: string): ParseResult<never> {
  return { ok: false, message }
}

function authOf(request: Request): { userId: string } | null {
  return request.auth === undefined ? null : { userId: request.auth.userId }
}

export function createVendorController(deps: VendorControllerDeps) {
  const { repository, authz, config, events } = deps

  async function subStoresEnabled(): Promise<boolean> {
    const value = await repository.getConfigFlag(SUBSTORES_FLAG_KEY)
    return value === true
  }

  async function requireVendor(request: Request, response: Response): Promise<VendorRecord | null> {
    const auth = authOf(request)
    if (auth === null) {
      sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
      return null
    }
    const vendor = await repository.findVendorByUserId(auth.userId)
    if (vendor === null) {
      sendApiError(response, 404, 'NOT_FOUND', 'Vendor profile not found.', request.requestId)
      return null
    }
    return vendor
  }

  /** Resolves a unique slug: custom (validated) or generated from the name. */
  async function resolveSlug(
    requested: unknown,
    name: string,
    excludeStoreId?: string,
  ): Promise<{ ok: true; slug: string } | { ok: false; status: number; code: string; message: string }> {
    if (requested !== undefined && requested !== null && requested !== '') {
      if (!isValidCustomSlug(requested)) {
        return {
          ok: false,
          status: 400,
          code: 'VALIDATION_ERROR',
          message: `slug must be ${'2-80'} lowercase letters, digits, or single dashes.`,
        }
      }
      if (await repository.slugExists(requested, excludeStoreId)) {
        return { ok: false, status: 409, code: 'SLUG_TAKEN', message: 'This store slug is already in use.' }
      }
      return { ok: true, slug: requested }
    }
    const base = slugify(name)
    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-${attempt + 1}`
      if (!(await repository.slugExists(candidate, excludeStoreId))) {
        return { ok: true, slug: candidate }
      }
    }
    return {
      ok: false,
      status: 409,
      code: 'SLUG_EXHAUSTED',
      message: 'Could not allocate a unique store slug; please choose a custom slug.',
    }
  }

  interface StoreFieldValues {
    name?: string
    description?: string | null
    categoryId?: string | null
    whatsappE164?: string | null
    phone?: string | null
    email?: string | null
    website?: string | null
    country?: string | null
    city?: string | null
    area?: string | null
    latitude?: number | null
    longitude?: number | null
    logoMediaId?: string | null
    bannerMediaId?: string | null
    openingHours?: string | null
  }

  /**
   * Parses the shared store profile fields present in a request body.
   * `partial` distinguishes PATCH (absent keys are untouched) from POST
   * (absent optional keys become NULL). Unknown keys (slug, status,
   * parent_id) are ignored here and handled by the caller.
   */
  async function parseStoreProfileFields(
    body: Record<string, unknown>,
    partial: boolean,
  ): Promise<ParseResult<StoreFieldValues>> {
    const fields: StoreFieldValues = {}
    const setField = (field: keyof StoreFieldValues, value: unknown) => {
      ;(fields as Record<string, unknown>)[field] = value
    }

    if ('name' in body) {
      const name = requiredString(body.name, STORE_NAME_MAX_LENGTH)
      if (name === null) return fail('name must be a non-empty string.')
      fields.name = name
    } else if (!partial) {
      return fail('name is required.')
    }

    const textFields = [
      ['description', 'description', DESCRIPTION_MAX_LENGTH],
      ['country', 'country', SHORT_TEXT_MAX_LENGTH],
      ['city', 'city', SHORT_TEXT_MAX_LENGTH],
      ['area', 'area', SHORT_TEXT_MAX_LENGTH],
      ['opening_hours', 'openingHours', OPENING_HOURS_MAX_LENGTH],
    ] as const
    for (const [key, field, max] of textFields) {
      if (!(key in body)) {
        if (!partial) setField(field, null)
        continue
      }
      const raw = body[key]
      if (raw === null) {
        setField(field, null)
        continue
      }
      const value = optionalString(raw, max)
      if (value === null) return fail(`${key} is invalid or too long.`)
      setField(field, value ?? null)
    }

    if ('category_id' in body) {
      const raw = body.category_id
      if (raw === null || raw === undefined || raw === '') {
        fields.categoryId = null
      } else {
        if (!isValidUuid(raw)) return fail('category_id must be a UUID.')
        const category = await repository.findCategory(raw)
        if (category === null || !category.is_active || !category.is_physical_goods) {
          return fail('category_id does not reference an active physical-goods category.')
        }
        fields.categoryId = raw
      }
    } else if (!partial) {
      fields.categoryId = null
    }

    const contactFields: Array<[string, keyof StoreFieldValues, (v: unknown) => boolean, string]> = [
      ['whatsapp_e164', 'whatsappE164', isValidWhatsappE164, 'whatsapp_e164 must be a valid E.164 number (e.g. +237600000000).'],
      ['phone', 'phone', isValidPhone, 'phone is invalid.'],
      ['email', 'email', isValidEmail, 'email is invalid.'],
      ['website', 'website', isValidWebsite, 'website must be a valid http(s) URL.'],
    ]
    for (const [key, field, validator, message] of contactFields) {
      if (!(key in body)) {
        if (!partial) setField(field, null)
        continue
      }
      const raw = body[key]
      if (raw === null || raw === undefined || raw === '') {
        setField(field, null)
        continue
      }
      if (!validator(raw)) return fail(message)
      setField(field, String(raw).trim())
    }

    const coordsMeaningful =
      (body.latitude !== undefined && body.latitude !== null) ||
      (body.longitude !== undefined && body.longitude !== null)
    const coordsPresent = ('latitude' in body || 'longitude' in body) && coordsMeaningful
    if (coordsPresent) {
      const coords = parseCoordinates(body.latitude, body.longitude, true)
      if (coords === 'invalid' || coords === 'absent') {
        return fail('latitude and longitude must be provided together as valid coordinates.')
      }
      fields.latitude = coords.latitude
      fields.longitude = coords.longitude
    } else if (!partial) {
      fields.latitude = null
      fields.longitude = null
    }

    const mediaFields = [
      ['logo_media_id', 'logoMediaId'],
      ['banner_media_id', 'bannerMediaId'],
    ] as const
    for (const [key, field] of mediaFields) {
      if (!(key in body)) {
        if (!partial) setField(field, null)
        continue
      }
      const raw = body[key]
      if (raw === null || raw === undefined || raw === '') {
        setField(field, null)
        continue
      }
      if (!isValidUuid(raw)) return fail(`${key} must be a UUID.`)
      if (!(await repository.mediaAssetExists(raw))) {
        return fail(`${key} does not reference an existing media asset.`)
      }
      setField(field, raw)
    }

    return { ok: true, value: fields }
  }

  /** Loads a store owned by the caller's vendor, or responds 404. */
  async function ownedStore(
    request: Request,
    response: Response,
    vendor: VendorRecord,
  ): Promise<StoreRecord | null> {
    const storeId = String(request.params.id ?? '')
    if (!UUID_PATTERN.test(storeId)) {
      sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
      return null
    }
    const store = await repository.findStoreById(storeId)
    // 404 (not 403) for foreign stores: do not leak existence across vendors.
    if (store === null || store.vendor_id !== vendor.id) {
      sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
      return null
    }
    return store
  }

  /** Public visibility gate shared by the anonymous store endpoints. */
  async function publicStoreBySlug(slug: string): Promise<PublicStoreRecord | null> {
    const store = await repository.findStoreBySlug(slug)
    if (store === null) return null
    if (store.status !== 'active') return null
    const vendor = await repository.findVendorById(store.vendor_id)
    if (vendor === null || vendor.status !== 'active') return null
    if (!store.is_main && !(await subStoresEnabled())) return null
    return store
  }

  return {
    async onboarding(request: Request, response: Response) {
      const auth = authOf(request)
      if (auth === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const existing = await repository.findVendorByUserId(auth.userId)
      if (existing !== null) {
        sendApiError(response, 409, 'VENDOR_ALREADY_EXISTS', 'This account already has a vendor profile.', request.requestId)
        return
      }

      const body = (request.body ?? {}) as Record<string, unknown>
      const businessName = requiredString(body.business_name, BUSINESS_NAME_MAX_LENGTH)
      if (businessName === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'business_name is required.', request.requestId)
        return
      }
      let businessDescription: string | null = null
      if ('business_description' in body || 'description' in body) {
        const raw = body.business_description ?? body.description
        if (raw === null) {
          businessDescription = null
        } else {
          const parsed = optionalString(raw, DESCRIPTION_MAX_LENGTH)
          if (parsed === null) {
            sendApiError(response, 400, 'VALIDATION_ERROR', 'business_description is invalid or too long.', request.requestId)
            return
          }
          businessDescription = parsed ?? null
        }
      }

      // Policy acknowledgement is mandatory (UC-03); the flags themselves are
      // self-declared pending the open verification-evidence policy (ODP-0005).
      const consents = (body.consents ?? {}) as Record<string, unknown>
      if (consents.terms_accepted !== true) {
        sendApiError(response, 400, 'CONSENT_REQUIRED', 'consents.terms_accepted must be true.', request.requestId)
        return
      }

      // Optional onboarding category interest.
      let categoryId: string | null = null
      if (body.category_id !== undefined && body.category_id !== null && body.category_id !== '') {
        if (!isValidUuid(body.category_id)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'category_id must be a UUID.', request.requestId)
          return
        }
        const category = await repository.findCategory(body.category_id)
        if (category === null || !category.is_active || !category.is_physical_goods) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'category_id does not reference an active physical-goods category.', request.requestId)
          return
        }
        categoryId = body.category_id
      }

      // Optional contact + location blocks seed the auto-created main store.
      const contactBody = (body.contact ?? {}) as Record<string, unknown>
      const locationBody = (body.location ?? {}) as Record<string, unknown>
      const seedBody: Record<string, unknown> = {
        name: businessName,
        category_id: categoryId,
        whatsapp_e164: contactBody.whatsapp_e164,
        phone: contactBody.phone,
        email: contactBody.email,
        website: contactBody.website,
        country: locationBody.country,
        city: locationBody.city,
        area: locationBody.area,
        latitude: locationBody.latitude,
        longitude: locationBody.longitude,
      }
      const profileFields = await parseStoreProfileFields(seedBody, false)
      if (!profileFields.ok) {
        sendApiError(response, 400, 'VALIDATION_ERROR', profileFields.message, request.requestId)
        return
      }
      const seed = profileFields.value

      const application = {
        category_id: categoryId,
        contact: {
          whatsapp_e164: seed.whatsappE164 ?? null,
          phone: seed.phone ?? null,
          email: seed.email ?? null,
          website: seed.website ?? null,
        },
        location: {
          country: seed.country ?? null,
          city: seed.city ?? null,
          area: seed.area ?? null,
          latitude: seed.latitude ?? null,
          longitude: seed.longitude ?? null,
        },
        consents: {
          terms_accepted: true,
          accepted_at: new Date().toISOString(),
        },
      }

      const status = config.vendorAutoActivate === true ? 'active' : 'pending'
      const slugResult = await resolveSlug(undefined, businessName)
      if (!slugResult.ok) {
        sendApiError(response, slugResult.status, slugResult.code, slugResult.message, request.requestId)
        return
      }

      let created: { vendorId: string; storeId: string }
      try {
        created = await repository.createVendorWithMainStore({
          userId: auth.userId,
          status,
          businessName,
          businessDescription,
          application,
          store: {
            name: businessName,
            slug: slugResult.slug,
            description: businessDescription,
            categoryId,
            whatsappE164: seed.whatsappE164 ?? null,
            phone: seed.phone ?? null,
            email: seed.email ?? null,
            website: seed.website ?? null,
            country: seed.country ?? null,
            city: seed.city ?? null,
            area: seed.area ?? null,
            latitude: seed.latitude ?? null,
            longitude: seed.longitude ?? null,
          },
        })
      } catch (error) {
        // Defensive: a concurrent onboarding could race the user_id UNIQUE.
        if (
          typeof error === 'object' && error !== null &&
          (error as { code?: string }).code === '23505'
        ) {
          sendApiError(response, 409, 'VENDOR_ALREADY_EXISTS', 'This account already has a vendor profile.', request.requestId)
          return
        }
        throw error
      }

      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'vendor.onboarding_submitted',
        targetType: 'vendor',
        targetId: created.vendorId,
        metadata: { status, auto_activated: config.vendorAutoActivate === true },
      })

      // Tell the owner where their application stands (Notifications page).
      await repository.notifyOwner(status === 'active'
        ? {
            userId: auth.userId,
            type: 'vendor.approved',
            title: { en: 'Your store is approved', fr: 'Votre boutique est approuvée' },
            body: { en: `${businessName} can now publish products, posts and statuses.`, fr: `${businessName} peut maintenant publier des produits, publications et statuts.` },
            link: '/vendor',
            dedupeSeed: `vendor_approved:${created.vendorId}`,
          }
        : {
            userId: auth.userId,
            type: 'vendor.application_received',
            title: { en: 'Store application received', fr: 'Demande de boutique reçue' },
            body: { en: `We are reviewing ${businessName}. You will be notified once it is approved.`, fr: `Nous examinons ${businessName}. Vous serez notifié dès son approbation.` },
            link: '/vendor/onboarding',
            dedupeSeed: `vendor_application:${created.vendorId}`,
          })

      const vendor = await repository.findVendorById(created.vendorId)
      const store = await repository.findStoreById(created.storeId)
      response.status(201).json({
        vendor: vendor === null ? null : vendorView(vendor),
        main_store: store === null ? null : storeView(store),
      })
    },

    async onboardingStatus(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      response.status(200).json({
        vendor_id: vendor.id,
        status: vendor.status,
        verification_status: vendor.verification_status,
        certification_status: vendor.certification_status,
        submitted_at: vendor.created_at.toISOString(),
      })
    },

    async me(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      const stores = await repository.listStoresByVendor(vendor.id)
      response.status(200).json({
        ...vendorView(vendor),
        stores: stores.map(storeView),
      })
    },

    async updateMe(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      if (vendor.status === 'suspended') {
        sendApiError(response, 403, 'VENDOR_SUSPENDED', 'This vendor profile is suspended.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const fields: { businessName?: string; businessDescription?: string | null } = {}

      if ('business_name' in body) {
        const name = requiredString(body.business_name, BUSINESS_NAME_MAX_LENGTH)
        if (name === null) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'business_name must be a non-empty string.', request.requestId)
          return
        }
        fields.businessName = name
      }
      if ('business_description' in body || 'description' in body) {
        const raw = body.business_description ?? body.description
        if (raw === null) {
          fields.businessDescription = null
        } else {
          const parsed = optionalString(raw, DESCRIPTION_MAX_LENGTH)
          if (parsed === null) {
            sendApiError(response, 400, 'VALIDATION_ERROR', 'business_description is invalid or too long.', request.requestId)
            return
          }
          fields.businessDescription = parsed ?? null
        }
      }
      if (fields.businessName === undefined && fields.businessDescription === undefined) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'No updatable fields provided.', request.requestId)
        return
      }

      await repository.updateVendorProfile(vendor.id, fields)
      await repository.insertAudit({
        actorUserId: vendor.user_id,
        action: 'vendor.profile_updated',
        targetType: 'vendor',
        targetId: vendor.id,
        metadata: { fields: Object.keys(fields) },
      })

      const updated = await repository.findVendorById(vendor.id)
      response.status(200).json(updated === null ? vendorView(vendor) : vendorView(updated))
    },

    async dashboard(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      const stores = await repository.listStoresByVendor(vendor.id)
      response.status(200).json(vendorDashboardView({ vendor, stores }))
    },

    async createStore(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      if (vendor.status !== 'pending' && vendor.status !== 'active') {
        sendApiError(response, 403, 'VENDOR_NOT_ELIGIBLE', 'Vendor profile is not eligible to manage stores.', request.requestId)
        return
      }

      const body = (request.body ?? {}) as Record<string, unknown>
      const parentId = body.parent_id ?? body.parent_store_id ?? null
      if (parentId !== null && !isValidUuid(parentId)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'parent_id must be a UUID.', request.requestId)
        return
      }

      let isMain = false
      let parentStoreId: string | null = null
      if (parentId === null) {
        const main = await repository.findMainStore(vendor.id)
        if (main !== null) {
          sendApiError(response, 409, 'MAIN_STORE_EXISTS', 'This vendor already has a main store.', request.requestId)
          return
        }
        isMain = true
      } else {
        if (!(await subStoresEnabled())) {
          sendApiError(response, 403, 'FEATURE_DISABLED', 'Sub-stores are not enabled for the pilot.', request.requestId)
          return
        }
        const parent = await repository.findStoreById(parentId)
        if (parent === null || parent.vendor_id !== vendor.id) {
          sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
          return
        }
        parentStoreId = parent.id
      }

      // Name is required for creation.
      const name = requiredString(body.name, STORE_NAME_MAX_LENGTH)
      if (name === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'name is required.', request.requestId)
        return
      }

      const parsed = await parseStoreProfileFields(body, false)
      if (!parsed.ok) {
        sendApiError(response, 400, 'VALIDATION_ERROR', parsed.message, request.requestId)
        return
      }
      const fields = parsed.value

      const slugResult = await resolveSlug(body.slug, name)
      if (!slugResult.ok) {
        sendApiError(response, slugResult.status, slugResult.code, slugResult.message, request.requestId)
        return
      }

      const storeId = await repository.createStore({
        vendorId: vendor.id,
        parentStoreId,
        isMain,
        name,
        slug: slugResult.slug,
        status: 'draft',
        description: fields.description ?? null,
        categoryId: fields.categoryId ?? null,
        whatsappE164: fields.whatsappE164 ?? null,
        phone: fields.phone ?? null,
        email: fields.email ?? null,
        website: fields.website ?? null,
        country: fields.country ?? null,
        city: fields.city ?? null,
        area: fields.area ?? null,
        latitude: fields.latitude ?? null,
        longitude: fields.longitude ?? null,
        logoMediaId: fields.logoMediaId ?? null,
        bannerMediaId: fields.bannerMediaId ?? null,
        openingHours: fields.openingHours ?? null,
      })

      await repository.insertAudit({
        actorUserId: vendor.user_id,
        action: 'store.created',
        targetType: 'store',
        targetId: storeId,
        metadata: { is_main: isMain, parent_store_id: parentStoreId },
      })

      const store = await repository.findStoreById(storeId)
      response.status(201).json(store === null ? { id: storeId } : storeView(store))
    },

    async listStores(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      const stores = await repository.listStoresByVendor(vendor.id)
      response.status(200).json({ items: stores.map(storeView) })
    },

    async getStore(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      const store = await ownedStore(request, response, vendor)
      if (store === null) return
      response.status(200).json(storeView(store))
    },

    async updateStore(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      const store = await ownedStore(request, response, vendor)
      if (store === null) return
      if (vendor.status === 'suspended' || vendor.status === 'rejected') {
        sendApiError(response, 403, 'VENDOR_NOT_ELIGIBLE', 'Vendor profile is not eligible to manage stores.', request.requestId)
        return
      }

      const body = (request.body ?? {}) as Record<string, unknown>
      const fields: UpdateStoreFields = {}
      const touched: string[] = []

      const parsed = await parseStoreProfileFields(body, true)
      if (!parsed.ok) {
        sendApiError(response, 400, 'VALIDATION_ERROR', parsed.message, request.requestId)
        return
      }
      const profile = parsed.value
      if (profile.name !== undefined) { fields.name = profile.name; touched.push('name') }
      if (profile.description !== undefined) { fields.description = profile.description; touched.push('description') }
      if (profile.categoryId !== undefined) { fields.categoryId = profile.categoryId; touched.push('category_id') }
      if (profile.whatsappE164 !== undefined) { fields.whatsappE164 = profile.whatsappE164; touched.push('whatsapp_e164') }
      if (profile.phone !== undefined) { fields.phone = profile.phone; touched.push('phone') }
      if (profile.email !== undefined) { fields.email = profile.email; touched.push('email') }
      if (profile.website !== undefined) { fields.website = profile.website; touched.push('website') }
      if (profile.country !== undefined) { fields.country = profile.country; touched.push('country') }
      if (profile.city !== undefined) { fields.city = profile.city; touched.push('city') }
      if (profile.area !== undefined) { fields.area = profile.area; touched.push('area') }
      if (profile.latitude !== undefined) { fields.latitude = profile.latitude; touched.push('latitude') }
      if (profile.longitude !== undefined) { fields.longitude = profile.longitude; touched.push('longitude') }
      if (profile.logoMediaId !== undefined) { fields.logoMediaId = profile.logoMediaId; touched.push('logo_media_id') }
      if (profile.bannerMediaId !== undefined) { fields.bannerMediaId = profile.bannerMediaId; touched.push('banner_media_id') }
      if (profile.openingHours !== undefined) { fields.openingHours = profile.openingHours; touched.push('opening_hours') }

      // Slug change: validate format + uniqueness against other live stores.
      if ('slug' in body) {
        const slugResult = await resolveSlug(body.slug, store.name, store.id)
        if (!slugResult.ok) {
          sendApiError(response, slugResult.status, slugResult.code, slugResult.message, request.requestId)
          return
        }
        if (slugResult.slug !== store.slug) {
          fields.slug = slugResult.slug
          touched.push('slug')
        }
      }

      // Status transition rules (vendor-initiated subset of the state machine).
      let statusChanged = false
      if ('status' in body) {
        if (!isStoreStatus(body.status)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'status must be one of: draft, active, suspended, closed.', request.requestId)
          return
        }
        const target = body.status
        if (target !== store.status) {
          if (!ALLOWED_TRANSITIONS[store.status].includes(target)) {
            sendApiError(response, 409, 'INVALID_STATUS_TRANSITION', `Cannot transition store from ${store.status} to ${target}.`, request.requestId)
            return
          }
          if (target === 'active' && vendor.status !== 'active') {
            sendApiError(response, 403, 'VENDOR_NOT_ACTIVE', 'Vendor must be active to publish a store.', request.requestId)
            return
          }
          // Publishing is a distinct capability (store.publish) on top of
          // store.manage; checked fresh per DEC-0015.
          if (target === 'active' && !(await authz.hasPermission(vendor.user_id, PERMISSIONS.storePublish))) {
            sendApiError(response, 403, 'FORBIDDEN', 'You do not have permission to perform this action.', request.requestId)
            return
          }
          fields.status = target
          statusChanged = true
          touched.push('status')
        }
      }

      if (touched.length === 0) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'No updatable fields provided.', request.requestId)
        return
      }

      await repository.updateStore(store.id, fields)
      await repository.insertAudit({
        actorUserId: vendor.user_id,
        action: statusChanged ? 'store.status_changed' : 'store.updated',
        targetType: 'store',
        targetId: store.id,
        metadata: statusChanged
          ? { from: store.status, to: fields.status, fields: touched }
          : { fields: touched },
      })

      if (statusChanged && fields.status === 'active') {
        await repository.notifyOwner({
          userId: vendor.user_id,
          type: 'store.live',
          title: { en: `${store.name} is live`, fr: `${store.name} est en ligne` },
          body: { en: 'Shoppers can now find and follow your store.', fr: 'Les clients peuvent maintenant trouver et suivre votre boutique.' },
          link: store.slug ? `/store/${store.slug}` : '/vendor',
          dedupeSeed: `store_live:${store.id}`,
        })
      }

      const updated = await repository.findStoreById(store.id)
      response.status(200).json(updated === null ? storeView(store) : storeView(updated))
    },

    async deleteStore(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      const store = await ownedStore(request, response, vendor)
      if (store === null) return
      if (vendor.status === 'suspended' || vendor.status === 'rejected') {
        sendApiError(response, 403, 'VENDOR_NOT_ELIGIBLE', 'Vendor profile is not eligible to manage stores.', request.requestId)
        return
      }

      // Safe-delete rules (documented in module README): a store with live
      // sub-stores or published products cannot be removed, so no reparenting
      // or catalogue orphans are created silently.
      const [children, published] = await Promise.all([
        repository.countChildStores(store.id),
        repository.countPublishedProducts(store.id),
      ])
      if (children > 0) {
        sendApiError(response, 409, 'STORE_HAS_CHILDREN', 'Store has sub-stores; remove or reparent them first.', request.requestId)
        return
      }
      if (published > 0) {
        sendApiError(response, 409, 'STORE_HAS_PRODUCTS', 'Store has published products and cannot be deleted.', request.requestId)
        return
      }

      await repository.softDeleteStore(store.id)
      await repository.insertAudit({
        actorUserId: vendor.user_id,
        action: 'store.deleted',
        targetType: 'store',
        targetId: store.id,
        metadata: { is_main: store.is_main, previous_status: store.status },
      })
      response.status(200).json({ id: store.id, deleted: true })
    },

    async publicStore(request: Request, response: Response) {
      const slug = String(request.params.slug ?? '')
      const store = await publicStoreBySlug(slug)
      if (store === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      // T9: USER_VIEWED_STORE — fire-and-forget; actor resolved opportunistically.
      if (events !== undefined) {
        void resolveActorUserId(authz, request).then((actorUserId) => {
          events.emit({
            event_name: 'USER_VIEWED_STORE',
            actor_user_id: actorUserId,
            anonymous_session_id: anonymousSessionIdFrom(request),
            target_type: 'store',
            target_id: store.id,
            source_surface: 'web',
          })
        }).catch(() => { /* analytics must never break public reads */ })
      }
      response.status(200).json(publicStoreView(store))
    },

  }
}

export type VendorController = ReturnType<typeof createVendorController>
