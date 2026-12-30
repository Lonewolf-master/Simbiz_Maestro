import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import { PERMISSIONS } from '../../platform/authz/permissions.ts'
import type { AppConfig } from '../../platform/config/config.ts'
import {
  anonymousSessionIdFrom,
  resolveActorUserId,
  type EventEmitter,
} from '../../platform/events.ts'
import { collectMatchingIds, readBulkTarget, readReason } from '../../platform/http/bulk.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type {
  NotificationInput,
} from '../../platform/notifications.ts'
import type {
  AdminStoreItem,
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
  MAX_SUSPENSION_DAYS,
  STATUS_REASON_MAX_LENGTH,
  STORE_NAME_MAX_LENGTH,
  STORE_STATUSES,
  STORE_VISIBILITIES,
  isAdminStoreStatus,
  isStoreStatus,
  isStoreVisibility,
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
import { liftExpiredStoreSuspensions } from './vendor.jobs.ts'
import {
  adminStoreView,
  publicStoreView,
  storeView,
  vendorDashboardView,
  vendorView,
} from './vendor.view.ts'

const SUBSTORES_FLAG_KEY = 'feature.substores'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_SLUG_ATTEMPTS = 50

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Store status is set by platform administrators only (DEC-0034):
 * approve (pending -> active), suspend for a duration, close down, reopen.
 * Re-suspending a suspended store changes its end date. Vendors control only
 * visibility (draft/published) of an active store.
 */
const ADMIN_TRANSITIONS: Record<StoreStatus, readonly StoreStatus[]> = {
  pending: ['active', 'closed'],
  active: ['suspended', 'closed'],
  suspended: ['active', 'suspended', 'closed'],
  closed: ['active'],
}

const STATUS_NOTICES: Record<'active' | 'suspended' | 'closed', (name: string, until: Date | null) => Pick<NotificationInput, 'type' | 'title' | 'body'>> = {
  active: (name) => ({
    type: 'store.approved',
    title: { en: `${name} is approved`, fr: `${name} est approuvée` },
    body: {
      en: 'Your store is active. Publish products, posts and statuses, and choose whether the store is shown to the public.',
      fr: 'Votre boutique est active. Publiez des produits, publications et statuts, et choisissez si la boutique est visible.',
    },
  }),
  suspended: (name, until) => ({
    type: 'store.suspended',
    title: { en: `${name} is suspended`, fr: `${name} est suspendue` },
    body: {
      en: `An administrator suspended your store${until === null ? '' : ` until ${until.toUTCString()}`}. It is hidden from the public meanwhile.`,
      fr: `Un administrateur a suspendu votre boutique${until === null ? '' : ` jusqu'au ${until.toUTCString()}`}. Elle est masquée en attendant.`,
    },
  }),
  closed: (name) => ({
    type: 'store.closed',
    title: { en: `${name} was closed`, fr: `${name} a été fermée` },
    body: {
      en: 'An administrator closed your store. It is hidden from the public. Contact support for details.',
      fr: 'Un administrateur a fermé votre boutique. Elle est masquée. Contactez le support pour plus de détails.',
    },
  }),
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

function parsePositiveInt(value: unknown, fallback: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : null
}

function storeNotActiveMessage(status: StoreStatus): string {
  switch (status) {
    case 'pending': return 'This store is awaiting approval by a platform administrator.'
    case 'suspended': return 'This store is suspended by a platform administrator.'
    case 'closed': return 'This store was closed by a platform administrator.'
    default: return 'This store is not active.'
  }
}

function authOf(request: Request): { userId: string } | null {
  return request.auth === undefined ? null : { userId: request.auth.userId }
}

export function createVendorController(deps: VendorControllerDeps) {
  const { repository, authz, events } = deps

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
    if (store.status !== 'active' || store.visibility !== 'published') return null
    const vendor = await repository.findVendorById(store.vendor_id)
    if (vendor === null || vendor.status !== 'active') return null
    if (!store.is_main && !(await subStoresEnabled())) return null
    return store
  }

  /** Tells store administrators a store awaits approval (best effort). */
  async function notifyStoreAdmins(store: { id: string; name: string }) {
    const adminIds = await repository.listStoreAdminUserIds()
    for (const userId of adminIds) {
      await repository.notifyOwner({
        userId,
        type: 'admin.store_pending',
        title: { en: 'Store awaiting approval', fr: 'Boutique en attente d\u2019approbation' },
        body: { en: `${store.name} was created and needs approval.`, fr: `${store.name} a été créée et doit être approuvée.` },
        link: `/admin/stores/${store.id}`,
        dedupeSeed: `store_pending:${store.id}`,
      })
    }
  }

  /** Lifts suspensions whose duration has ended (see vendor.jobs.ts). */
  function liftExpired() {
    return liftExpiredStoreSuspensions(repository)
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

      // The vendor account is active at once; its store awaits approval by a
      // platform administrator before it can be used (DEC-0034).
      const status = 'active' as const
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
        metadata: { status, store_id: created.storeId, store_status: 'pending' },
      })

      // Tell the owner where the store stands (Notifications page).
      await repository.notifyOwner({
        userId: auth.userId,
        type: 'store.pending_approval',
        title: { en: 'Store submitted for approval', fr: 'Boutique soumise pour approbation' },
        body: {
          en: `We are reviewing ${businessName}. You can set it up meanwhile; you will be notified once it is approved.`,
          fr: `Nous examinons ${businessName}. Vous pouvez la préparer en attendant ; vous serez notifié dès son approbation.`,
        },
        link: '/vendor',
        dedupeSeed: `store_pending_owner:${created.storeId}`,
      })
      await notifyStoreAdmins({ id: created.storeId, name: businessName })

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
      await liftExpired()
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
        metadata: { is_main: isMain, parent_store_id: parentStoreId, status: 'pending' },
      })
      await notifyStoreAdmins({ id: storeId, name })

      const store = await repository.findStoreById(storeId)
      response.status(201).json(store === null ? { id: storeId } : storeView(store))
    },

    async listStores(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      await liftExpired()
      const stores = await repository.listStoresByVendor(vendor.id)
      response.status(200).json({ items: stores.map(storeView) })
    },

    async getStore(request: Request, response: Response) {
      const vendor = await requireVendor(request, response)
      if (vendor === null) return
      await liftExpired()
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

      // Status is set by platform administrators only (DEC-0034).
      if ('status' in body) {
        sendApiError(
          response, 403, 'STORE_STATUS_ADMIN_ONLY',
          'Only platform administrators can approve, suspend, close or reopen a store. Use visibility to show or hide it.',
          request.requestId,
        )
        return
      }

      // Visibility: the vendor shows (published) or hides (draft) an active store.
      let visibilityChanged = false
      if ('visibility' in body) {
        if (!isStoreVisibility(body.visibility)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `visibility must be one of: ${STORE_VISIBILITIES.join(', ')}.`, request.requestId)
          return
        }
        const target = body.visibility
        if (target !== store.visibility) {
          if (store.status !== 'active') {
            sendApiError(response, 409, 'STORE_NOT_ACTIVE', storeNotActiveMessage(store.status), request.requestId)
            return
          }
          // Showing a store to the public is a distinct capability
          // (store.publish) on top of store.manage; checked fresh per DEC-0015.
          if (target === 'published' && !(await authz.hasPermission(vendor.user_id, PERMISSIONS.storePublish))) {
            sendApiError(response, 403, 'FORBIDDEN', 'You do not have permission to perform this action.', request.requestId)
            return
          }
          fields.visibility = target
          visibilityChanged = true
          touched.push('visibility')
        }
      }

      if (touched.length === 0) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'No updatable fields provided.', request.requestId)
        return
      }

      await repository.updateStore(store.id, fields)
      await repository.insertAudit({
        actorUserId: vendor.user_id,
        action: visibilityChanged ? 'store.visibility_changed' : 'store.updated',
        targetType: 'store',
        targetId: store.id,
        metadata: visibilityChanged
          ? { from: store.visibility, to: fields.visibility, fields: touched }
          : { fields: touched },
      })

      if (visibilityChanged && fields.visibility === 'published') {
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

      // The owner confirms by typing the store's exact name (DEC-0034). A
      // second factor will be required here once 2FA exists (Open).
      const body = (request.body ?? {}) as Record<string, unknown>
      const confirmName = typeof body.confirm_name === 'string' ? body.confirm_name.trim() : ''
      if (confirmName === '') {
        sendApiError(response, 400, 'CONFIRMATION_REQUIRED', 'confirm_name must contain the store name.', request.requestId)
        return
      }
      if (confirmName !== store.name.trim()) {
        sendApiError(response, 400, 'CONFIRMATION_MISMATCH', 'confirm_name does not match the store name.', request.requestId)
        return
      }

      // A store with live sub-stores cannot be removed: no silent reparenting.
      if ((await repository.countChildStores(store.id)) > 0) {
        sendApiError(response, 409, 'STORE_HAS_CHILDREN', 'Store has sub-stores; remove or reparent them first.', request.requestId)
        return
      }

      // Soft delete (DEC-0014): the store and its products leave every public
      // surface; its posts and statuses disappear with it.
      const removedProducts = await repository.softDeleteStore(store.id)
      await repository.insertAudit({
        actorUserId: vendor.user_id,
        action: 'store.deleted',
        targetType: 'store',
        targetId: store.id,
        metadata: {
          is_main: store.is_main,
          previous_status: store.status,
          previous_visibility: store.visibility,
          products_removed: removedProducts,
        },
      })
      response.status(200).json({ id: store.id, deleted: true, products_removed: removedProducts })
    },

    /** GET /admin/stores — every store, pending first (admin.stores_manage). */
    async adminListStores(request: Request, response: Response) {
      await liftExpired()
      const query = (request.query ?? {}) as Record<string, unknown>
      const page = parsePositiveInt(query.page, 1, 10_000)
      const limit = parsePositiveInt(query.limit, 20, 100)
      if (page === null || limit === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page and limit must be positive integers (limit at most 100).', request.requestId)
        return
      }
      const status = query.status === undefined || query.status === '' ? undefined : query.status
      if (status !== undefined && !isStoreStatus(status)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `status must be one of: ${STORE_STATUSES.join(', ')}.`, request.requestId)
        return
      }
      const visibility = query.visibility === undefined || query.visibility === '' ? undefined : query.visibility
      if (visibility !== undefined && !isStoreVisibility(visibility)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', `visibility must be one of: ${STORE_VISIBILITIES.join(', ')}.`, request.requestId)
        return
      }
      const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : undefined
      const { items, total } = await repository.listAdminStores({ status, visibility, q, page, limit })
      response.status(200).json({
        items: items.map(adminStoreView),
        total,
        page,
        limit,
        total_pages: Math.ceil(total / limit),
        has_next: page * limit < total,
      })
    },

    /** GET /admin/stores/:id */
    async adminGetStore(request: Request, response: Response) {
      await liftExpired()
      const storeId = String(request.params.id ?? '')
      const store = UUID_PATTERN.test(storeId) ? await repository.findAdminStore(storeId) : null
      if (store === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      response.status(200).json(adminStoreView(store))
    },

    /**
     * PATCH /admin/stores/:id — approve/reopen (active), suspend for a
     * duration, or close down (never deletes). Body:
     * { status, reason?, duration_days? | suspended_until? }.
     */
    async adminUpdateStore(request: Request, response: Response) {
      const auth = authOf(request)
      if (auth === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeId = String(request.params.id ?? '')
      const store = UUID_PATTERN.test(storeId) ? await repository.findAdminStore(storeId) : null
      if (store === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      if (!isAdminStoreStatus(body.status)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'status must be one of: active, suspended, closed.', request.requestId)
        return
      }
      const target = body.status
      if (target === store.status && target !== 'suspended') {
        sendApiError(response, 409, 'INVALID_STATUS_TRANSITION', `Store is already ${target}.`, request.requestId)
        return
      }
      if (!ADMIN_TRANSITIONS[store.status].includes(target)) {
        sendApiError(response, 409, 'INVALID_STATUS_TRANSITION', `Cannot change store from ${store.status} to ${target}.`, request.requestId)
        return
      }

      let reason: string | null = null
      if (body.reason !== undefined && body.reason !== null && body.reason !== '') {
        if (typeof body.reason !== 'string' || body.reason.trim().length > STATUS_REASON_MAX_LENGTH) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `reason must be a string of at most ${STATUS_REASON_MAX_LENGTH} characters.`, request.requestId)
          return
        }
        reason = body.reason.trim()
      }

      let suspendedUntil: Date | null = null
      const hasDays = body.duration_days !== undefined && body.duration_days !== null
      const hasUntil = body.suspended_until !== undefined && body.suspended_until !== null
      if (target === 'suspended') {
        if (hasDays === hasUntil) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'Suspending needs exactly one of duration_days or suspended_until.', request.requestId)
          return
        }
        if (hasDays) {
          const days = Number(body.duration_days)
          if (!Number.isInteger(days) || days < 1 || days > MAX_SUSPENSION_DAYS) {
            sendApiError(response, 400, 'VALIDATION_ERROR', `duration_days must be a whole number from 1 to ${MAX_SUSPENSION_DAYS}.`, request.requestId)
            return
          }
          suspendedUntil = new Date(Date.now() + days * DAY_MS)
        } else {
          const until = typeof body.suspended_until === 'string' ? new Date(body.suspended_until) : new Date(Number.NaN)
          if (Number.isNaN(until.getTime()) || until.getTime() <= Date.now() || until.getTime() > Date.now() + MAX_SUSPENSION_DAYS * DAY_MS) {
            sendApiError(response, 400, 'VALIDATION_ERROR', `suspended_until must be a future ISO date within ${MAX_SUSPENSION_DAYS} days.`, request.requestId)
            return
          }
          suspendedUntil = until
        }
      } else if (hasDays || hasUntil) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'duration_days and suspended_until apply only when suspending.', request.requestId)
        return
      }

      await repository.setStoreStatus(store.id, { status: target, suspendedUntil, reason })
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'store.status_changed',
        targetType: 'store',
        targetId: store.id,
        metadata: {
          from: store.status,
          to: target,
          reason,
          suspended_until: suspendedUntil?.toISOString() ?? null,
          by: 'admin',
        },
      })
      await repository.notifyOwner({
        userId: store.owner_user_id,
        ...STATUS_NOTICES[target](store.name, suspendedUntil),
        link: target === 'active' ? '/vendor' : `/vendor/stores/${store.id}`,
        dedupeSeed: `store_status:${store.id}:${target}:${Date.now()}`,
      })

      const updated = await repository.findAdminStore(store.id)
      response.status(200).json(updated === null ? adminStoreView(store) : adminStoreView(updated))
    },

    /**
     * POST /admin/stores/delete — deletes several stores at once (DEC-0054):
     * { ids, reason }. Soft delete (DEC-0014), like a vendor deleting their
     * own store: the store and its products leave every public surface. A
     * store with live sub-stores is skipped unless those sub-stores are in the
     * same request (they are removed first). Each owner is told why.
     */
    async adminDeleteStores(request: Request, response: Response) {
      const auth = authOf(request)
      if (auth === null) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = (request.body ?? {}) as Record<string, unknown>
      const target = readBulkTarget(body)
      if ('error' in target) {
        sendApiError(response, 400, 'VALIDATION_ERROR', target.error, request.requestId)
        return
      }
      const reason = readReason(body)
      if ('error' in reason) {
        sendApiError(response, 400, 'VALIDATION_ERROR', reason.error, request.requestId)
        return
      }
      // Every store the list shows with its filters (DEC-0060).
      let ids: { ids: string[] }
      if ('all' in target) {
        const { status, visibility, q } = target.all.filters
        if ((status !== undefined && !isStoreStatus(status)) || (visibility !== undefined && !isStoreVisibility(visibility))) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'filters.status or filters.visibility is not a known value.', request.requestId)
          return
        }
        await liftExpired()
        const found = await collectMatchingIds(target.all, async (page, limit) => {
          const result = await repository.listAdminStores({ status, visibility, q: q?.slice(0, 100), page, limit })
          return { ids: result.items.map((store) => store.id), total: result.total }
        })
        if ('code' in found) {
          sendApiError(response, found.status, found.code, found.message, request.requestId)
          return
        }
        ids = found
      } else {
        ids = target
      }
      const skipped: { id: string; reason: string }[] = []
      const found: AdminStoreItem[] = []
      for (const id of ids.ids) {
        const store = await repository.findAdminStore(id)
        if (store === null) skipped.push({ id, reason: 'This store no longer exists.' })
        else found.push(store)
      }
      // Sub-stores first, so a parent chosen with all its sub-stores can go too.
      found.sort((a, b) => Number(b.parent_store_id !== null) - Number(a.parent_store_id !== null))
      const deleted: string[] = []
      let products = 0
      for (const store of found) {
        if ((await repository.countChildStores(store.id)) > 0) {
          skipped.push({ id: store.id, reason: 'It has sub-stores. Select them too, or remove them first.' })
          continue
        }
        const removed = await repository.softDeleteStore(store.id)
        products += removed
        deleted.push(store.id)
        await repository.insertAudit({
          actorUserId: auth.userId,
          action: 'store.deleted',
          targetType: 'store',
          targetId: store.id,
          metadata: { by: 'admin', reason: reason.reason, is_main: store.is_main, previous_status: store.status, previous_visibility: store.visibility, products_removed: removed },
        })
        await repository.notifyOwner({
          userId: store.owner_user_id,
          type: 'store.deleted',
          title: { en: `${store.name} was removed`, fr: `${store.name} a été supprimée` },
          body: { en: `SiMBBiZ removed this store and its products. Reason: ${reason.reason}`, fr: `SiMBBiZ a supprimé cette boutique et ses produits. Motif : ${reason.reason}` },
          link: '/vendor',
          dedupeSeed: `store_deleted:${store.id}`,
        })
      }
      response.status(200).json({ deleted, skipped, products_removed: products })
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
