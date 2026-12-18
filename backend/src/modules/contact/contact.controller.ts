import type { Request, Response } from 'express'
import type { AuthzService } from '../../platform/authz/authz.ts'
import type { EventEmitter } from '../../platform/events.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import type {
  ContactRepository,
  ContactTarget,
  InquiryStatus,
  StoreContactRecord,
} from './contact.repository.ts'
import { INQUIRY_STATUSES } from './contact.repository.ts'
import {
  ANONYMOUS_SESSION_ID_MAX_LENGTH,
  CLIENT_EVENT_ID_MAX_LENGTH,
  NOTES_MAX_LENGTH,
  isValidEmail,
  isValidPhone,
  isValidUuid,
  isValidWebsite,
  isValidWhatsappE164,
  optionalBoundedString,
} from './contact.validators.ts'

/**
 * Contact endpoints (T8): vendor contact config, WhatsApp click-to-chat
 * tracking, vendor-recorded inquiries, and own-store contact analytics.
 *
 * Hard rules:
 * - POST /contact/click records an analytics event and returns a wa.me URL.
 *   It NEVER creates an inquiry, NEVER claims a conversation, and is never
 *   evidence of a sale (DEC-0005). Auth is optional: authenticated users are
 *   recorded by user_id; anonymous callers must supply anonymous_session_id.
 * - Inquiries are recorded manually by the vendor (the platform has no
 *   WhatsApp Business API in the pilot); status follows the pilot enum.
 * - `confirmed_sale` is a vendor-attested outcome label only — it is not
 *   verified by the platform and must not be presented as proof.
 */

const MAX_PAGE = 10_000

/** Vendor-allowed inquiry transitions (pilot state machine, §state-machines 6). */
const INQUIRY_TRANSITIONS: Record<InquiryStatus, readonly InquiryStatus[]> = {
  new: ['in_discussion', 'unknown'],
  in_discussion: ['confirmed_sale', 'not_sold', 'unknown'],
  confirmed_sale: [],
  not_sold: [],
  unknown: ['in_discussion'],
}

export interface ContactControllerDeps {
  repository: ContactRepository
  authz: AuthzService
  /** Optional analytics emitter (T9); absent in tests that don't wire it. */
  events?: EventEmitter
}

type Body = Record<string, unknown>

function bodyOf(request: Request): Body {
  const body = request.body
  return typeof body === 'object' && body !== null ? (body as Body) : {}
}

function isInquiryStatus(value: unknown): value is InquiryStatus {
  return typeof value === 'string' && (INQUIRY_STATUSES as readonly string[]).includes(value)
}

function parsePageParams(request: Request): { page: number; limit: number } | null {
  const page = Number(request.query.page ?? 1)
  const limit = Number(request.query.limit ?? 20)
  if (!Number.isInteger(page) || page < 1 || page > MAX_PAGE) return null
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return null
  return { page, limit }
}

/** wa.me URL: digits-only E.164 + optional urlencoded context text. */
function waMeUrl(e164: string, text: string): string {
  const digits = e164.replace(/^\+/, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function clickMessage(target: ContactTarget): string {
  if (target.target_type === 'product' && target.product_name !== null) {
    return `Hi ${target.store_name}, I'm interested in ${target.product_name} (product ID: ${target.target_id}) listed on Simbiz Maestro.`
  }
  return `Hi ${target.store_name}, I found your store on Simbiz Maestro and would like to get in touch.`
}

export function createContactController(deps: ContactControllerDeps) {
  const { repository, authz, events } = deps

  /** Resolves the caller's vendor + owned store, or responds and returns null. */
  async function ownedStore(
    request: Request,
    response: Response,
    storeId: string,
  ): Promise<{ vendorId: string; store: StoreContactRecord } | null> {
    const auth = request.auth
    if (auth === undefined) {
      sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
      return null
    }
    const store = await repository.findOwnedStore(auth.userId, storeId)
    // 404 (not 403): do not leak existence of other vendors' stores.
    if (store === null) {
      sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
      return null
    }
    return { vendorId: store.vendor_id, store }
  }

  async function vendorStoreIds(userId: string): Promise<string[]> {
    const vendor = await repository.findVendorByUserId(userId)
    if (vendor === null) return []
    return repository.listVendorStoreIds(vendor.id)
  }

  return {
    // ---- Vendor contact configuration --------------------------------------

    async updateContact(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = bodyOf(request)
      const storeId = body.store_id
      if (!isValidUuid(storeId)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'store_id must be a UUID.', request.requestId)
        return
      }
      const owned = await ownedStore(request, response, storeId)
      if (owned === null) return

      const fields: { whatsappE164?: string | null; phone?: string | null; email?: string | null; website?: string | null } = {}
      const contactFields: Array<[string, keyof typeof fields, (v: unknown) => boolean, string]> = [
        ['whatsapp_e164', 'whatsappE164', isValidWhatsappE164, 'whatsapp_e164 must be a valid E.164 number (e.g. +237600000000).'],
        ['phone', 'phone', isValidPhone, 'phone is invalid.'],
        ['email', 'email', isValidEmail, 'email is invalid.'],
        ['website', 'website', isValidWebsite, 'website must be a valid http(s) URL.'],
      ]
      let touched = false
      for (const [key, field, validator, message] of contactFields) {
        if (!(key in body)) continue
        touched = true
        const raw = body[key]
        if (raw === null || raw === undefined || raw === '') {
          fields[field] = null
          continue
        }
        if (!validator(raw)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', message, request.requestId)
          return
        }
        fields[field] = String(raw).trim()
      }
      if (!touched) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'No contact fields provided.', request.requestId)
        return
      }

      await repository.updateStoreContact(storeId, fields)
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'vendor.contact_updated',
        targetType: 'store',
        targetId: storeId,
        metadata: { fields: Object.keys(fields) },
      })
      const updated = await repository.findOwnedStore(auth.userId, storeId)
      response.status(200).json({
        store_id: storeId,
        contact: updated === null ? null : {
          whatsapp_e164: updated.whatsapp_e164,
          phone: updated.phone,
          email: updated.email,
          website: updated.website,
        },
      })
    },

    // ---- Contact click tracking ---------------------------------------------

    async recordClick(request: Request, response: Response) {
      const body = bodyOf(request)

      // Optional auth: authenticated users are recorded by user_id; anonymous
      // callers must supply anonymous_session_id (contact_clicks CHECK).
      let userId: string | null = null
      const claims = await authz.authenticate(request.get('authorization'))
      if (claims !== null) userId = claims.userId

      const anonymousSessionId = optionalBoundedString(
        body.anonymous_session_id,
        ANONYMOUS_SESSION_ID_MAX_LENGTH,
      )
      if (anonymousSessionId === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'anonymous_session_id is invalid.', request.requestId)
        return
      }
      if (userId === null && (anonymousSessionId === undefined || anonymousSessionId === '')) {
        sendApiError(
          response,
          400,
          'ANONYMOUS_SESSION_REQUIRED',
          'anonymous_session_id is required for unauthenticated contact clicks.',
          request.requestId,
        )
        return
      }

      const targetType = body.target_type
      if (targetType !== 'product' && targetType !== 'store') {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_type must be "product" or "store".', request.requestId)
        return
      }
      if (!isValidUuid(body.target_id)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'target_id must be a UUID.', request.requestId)
        return
      }

      let clientEventId: string | null = null
      if ('client_event_id' in body && body.client_event_id !== null && body.client_event_id !== undefined && body.client_event_id !== '') {
        const parsed = optionalBoundedString(body.client_event_id, CLIENT_EVENT_ID_MAX_LENGTH)
        if (parsed === null || parsed === undefined) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `client_event_id must be a string up to ${CLIENT_EVENT_ID_MAX_LENGTH} characters.`, request.requestId)
          return
        }
        clientEventId = parsed
      }

      // Target must be publicly visible — non-public resolves to 404.
      const target = targetType === 'product'
        ? await repository.findPublicProductTarget(String(body.target_id))
        : await repository.findPublicStoreTarget(String(body.target_id))
      if (target === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      if (target.whatsapp_e164 === null) {
        sendApiError(response, 409, 'CONTACT_NOT_CONFIGURED', 'This store has not configured a WhatsApp contact channel.', request.requestId)
        return
      }

      const dedupeKey = clientEventId === null ? null : `evt:${clientEventId}`
      const outcome = await repository.insertContactClick({
        userId,
        anonymousSessionId: anonymousSessionId ?? null,
        targetType,
        targetId: target.target_id,
        storeId: target.store_id,
        dedupeKey,
      })

      // T9: USER_CLICKED_WHATSAPP — analytics only; never an inquiry or sale
      // (DEC-0005). No message text is ever placed in properties.
      if (outcome.outcome === 'created') {
        events?.emit({
          event_name: 'USER_CLICKED_WHATSAPP',
          actor_user_id: userId,
          anonymous_session_id: anonymousSessionId ?? null,
          target_type: targetType,
          target_id: target.target_id,
          store_id: target.store_id,
          source_surface: 'web',
          properties: { channel: 'whatsapp' },
        })
      }

      // The click is analytics-only: no inquiry is created, no conversation
      // is claimed. The client opens the returned wa.me URL itself.
      response.status(outcome.outcome === 'created' ? 201 : 200).json({
        click_id: outcome.id,
        deduplicated: outcome.outcome === 'duplicate',
        contact_url: waMeUrl(target.whatsapp_e164, clickMessage(target)),
        store: { slug: target.store_slug, name: target.store_name },
      })
    },

    // ---- Vendor inquiries ----------------------------------------------------

    async listInquiries(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeIds = await vendorStoreIds(auth.userId)
      const paging = parsePageParams(request)
      if (paging === null) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'page/limit are invalid.', request.requestId)
        return
      }
      const filters: { storeId?: string; status?: InquiryStatus; page: number; limit: number } = {
        page: paging.page,
        limit: paging.limit,
      }
      if (request.query.store_id !== undefined && request.query.store_id !== '') {
        if (!isValidUuid(request.query.store_id)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'store_id must be a UUID.', request.requestId)
          return
        }
        // Foreign store ids resolve to 404 even when the caller owns no
        // stores at all — ownership is never leaked.
        if (!storeIds.includes(String(request.query.store_id))) {
          sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
          return
        }
        filters.storeId = String(request.query.store_id)
      }
      if (storeIds.length === 0) {
        response.status(200).json({ items: [], pagination: { page: paging.page, limit: paging.limit, total: 0, has_next: false } })
        return
      }
      if (request.query.status !== undefined && request.query.status !== '') {
        if (!isInquiryStatus(request.query.status)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `status must be one of: ${INQUIRY_STATUSES.join(', ')}.`, request.requestId)
          return
        }
        filters.status = request.query.status
      }
      const { items, total } = await repository.listInquiries(storeIds, filters)
      response.status(200).json({
        items: items.map(inquiryView),
        pagination: { page: paging.page, limit: paging.limit, total, has_next: paging.page * paging.limit < total },
      })
    },

    async createInquiry(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const body = bodyOf(request)
      if (!isValidUuid(body.store_id)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'store_id must be a UUID.', request.requestId)
        return
      }
      const owned = await ownedStore(request, response, String(body.store_id))
      if (owned === null) return

      let productId: string | null = null
      if ('product_id' in body && body.product_id !== null && body.product_id !== undefined && body.product_id !== '') {
        if (!isValidUuid(body.product_id)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'product_id must be a UUID.', request.requestId)
          return
        }
        if (!(await repository.productBelongsToStore(String(body.product_id), owned.store.id))) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'product_id does not belong to this store.', request.requestId)
          return
        }
        productId = String(body.product_id)
      }

      let customerUserId: string | null = null
      if ('customer_user_id' in body && body.customer_user_id !== null && body.customer_user_id !== undefined && body.customer_user_id !== '') {
        if (!isValidUuid(body.customer_user_id)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'customer_user_id must be a UUID.', request.requestId)
          return
        }
        if (!(await repository.userExists(String(body.customer_user_id)))) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'customer_user_id does not reference an existing user.', request.requestId)
          return
        }
        customerUserId = String(body.customer_user_id)
      }

      let clickId: string | null = null
      if ('source_contact_click_id' in body && body.source_contact_click_id !== null && body.source_contact_click_id !== undefined && body.source_contact_click_id !== '') {
        if (!isValidUuid(body.source_contact_click_id)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'source_contact_click_id must be a UUID.', request.requestId)
          return
        }
        if (!(await repository.contactClickBelongsToStore(String(body.source_contact_click_id), owned.store.id))) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'source_contact_click_id does not reference a click for this store.', request.requestId)
          return
        }
        clickId = String(body.source_contact_click_id)
      }

      let notes: string | null = null
      if ('notes' in body && body.notes !== null && body.notes !== undefined && body.notes !== '') {
        const parsed = optionalBoundedString(body.notes, NOTES_MAX_LENGTH)
        if (parsed === null || parsed === undefined) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `notes must be a string up to ${NOTES_MAX_LENGTH} characters.`, request.requestId)
          return
        }
        notes = parsed
      }

      // New inquiries always start at 'new' — the client cannot seed a
      // later status (state machine integrity).
      const inquiryId = await repository.createInquiry({
        storeId: owned.store.id,
        productId,
        customerUserId,
        sourceContactClickId: clickId,
        notes,
      })
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'inquiry.created',
        targetType: 'inquiry',
        targetId: inquiryId,
        metadata: { store_id: owned.store.id, product_id: productId, source_contact_click_id: clickId },
      })
      const created = await repository.findInquiry(inquiryId)
      response.status(201).json(created === null ? { id: inquiryId } : inquiryView(created))
    },

    async updateInquiry(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const inquiryId = String(request.params.id ?? '')
      if (!isValidUuid(inquiryId)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const inquiry = await repository.findInquiry(inquiryId)
      if (inquiry === null) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }
      const storeIds = await vendorStoreIds(auth.userId)
      // 404 for foreign inquiries — ownership is never leaked.
      if (!storeIds.includes(inquiry.store_id)) {
        sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
        return
      }

      const body = bodyOf(request)
      const fields: { status?: InquiryStatus; notes?: string | null } = {}
      if ('status' in body) {
        if (!isInquiryStatus(body.status)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', `status must be one of: ${INQUIRY_STATUSES.join(', ')}.`, request.requestId)
          return
        }
        const allowed = INQUIRY_TRANSITIONS[inquiry.status]
        if (body.status !== inquiry.status && !allowed.includes(body.status)) {
          sendApiError(
            response,
            409,
            'INVALID_STATUS_TRANSITION',
            `Cannot transition inquiry from "${inquiry.status}" to "${body.status}".`,
            request.requestId,
          )
          return
        }
        fields.status = body.status
      }
      if ('notes' in body) {
        if (body.notes === null) {
          fields.notes = null
        } else {
          const parsed = optionalBoundedString(body.notes, NOTES_MAX_LENGTH)
          if (parsed === null || parsed === undefined) {
            sendApiError(response, 400, 'VALIDATION_ERROR', `notes must be a string up to ${NOTES_MAX_LENGTH} characters.`, request.requestId)
            return
          }
          fields.notes = parsed
        }
      }
      if (fields.status === undefined && fields.notes === undefined) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'No updatable fields provided.', request.requestId)
        return
      }

      await repository.updateInquiry(inquiry.id, fields)
      // T9: VENDOR_CONFIRMED_SALE — vendor-attested outcome label only; the
      // platform does not verify the sale (DEC-0005).
      if (fields.status === 'confirmed_sale' && inquiry.status !== 'confirmed_sale') {
        events?.emit({
          event_name: 'VENDOR_CONFIRMED_SALE',
          actor_user_id: auth.userId,
          target_type: 'inquiry',
          target_id: inquiry.id,
          store_id: inquiry.store_id,
          source_surface: 'vendor_portal',
          properties: { from_status: inquiry.status },
        })
      }
      await repository.insertAudit({
        actorUserId: auth.userId,
        action: 'inquiry.updated',
        targetType: 'inquiry',
        targetId: inquiry.id,
        metadata: { fields: Object.keys(fields), from_status: inquiry.status, to_status: fields.status ?? inquiry.status },
      })
      const updated = await repository.findInquiry(inquiry.id)
      response.status(200).json(updated === null ? inquiryView(inquiry) : inquiryView(updated))
    },

    // ---- Contact analytics -----------------------------------------------------

    async contactAnalytics(request: Request, response: Response) {
      const auth = request.auth
      if (auth === undefined) {
        sendApiError(response, 401, 'UNAUTHORIZED', 'Authentication is required.', request.requestId)
        return
      }
      const storeIds = await vendorStoreIds(auth.userId)
      if (storeIds.length === 0) {
        response.status(200).json({ items: [] })
        return
      }
      let storeIdFilter: string | null = null
      if (request.query.store_id !== undefined && request.query.store_id !== '') {
        if (!isValidUuid(request.query.store_id)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'store_id must be a UUID.', request.requestId)
          return
        }
        if (!storeIds.includes(String(request.query.store_id))) {
          sendApiError(response, 404, 'NOT_FOUND', 'The requested resource was not found.', request.requestId)
          return
        }
        storeIdFilter = String(request.query.store_id)
      }
      const items = await repository.contactAnalytics(storeIds, storeIdFilter)
      response.status(200).json({
        items: items.map((row) => ({
          store_id: row.store_id,
          store_slug: row.store_slug,
          store_name: row.store_name,
          clicks_total: row.clicks_total,
          clicks_last_30d: row.clicks_last_30d,
          inquiries_total: row.inquiries_total,
          inquiries_by_status: {
            new: row.inquiries_new,
            in_discussion: row.inquiries_in_discussion,
            confirmed_sale: row.inquiries_confirmed_sale,
            not_sold: row.inquiries_not_sold,
            unknown: row.inquiries_unknown,
          },
        })),
      })
    },
  }
}

function inquiryView(row: {
  id: string
  store_id: string
  product_id: string | null
  customer_user_id: string | null
  source_contact_click_id: string | null
  status: InquiryStatus
  notes: string | null
  created_at: Date
  updated_at: Date
  store_slug: string | null
  store_name: string | null
  product_name: string | null
}) {
  return {
    id: row.id,
    store_id: row.store_id,
    store_slug: row.store_slug,
    store_name: row.store_name,
    product_id: row.product_id,
    product_name: row.product_name,
    customer_user_id: row.customer_user_id,
    source_contact_click_id: row.source_contact_click_id,
    status: row.status,
    notes: row.notes,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  }
}

export type ContactController = ReturnType<typeof createContactController>
