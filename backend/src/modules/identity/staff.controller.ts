import type { Request, Response } from 'express'
import type { DeliveryContextFor } from '../../platform/http/delivery-context.ts'
import type { EmailSender } from '../../platform/messaging/email.ts'
import { sendApiError } from '../../platform/http/errors.ts'
import { maskEmail } from '../../platform/security/codes.ts'
import type { IdentityRepository } from './identity.repository.ts'
import type { OneTimeCodeService } from './one-time-codes.ts'
import type { SecurityRepository } from './security.repository.ts'
import { MANAGEABLE_ROLE_KEYS, type ManageableRole, type StaffRepository, type StaffRow } from './staff.repository.ts'
import { DISPLAY_NAME_MAX_LENGTH, isValidEmail, isValidPhone, normalizeLocale, optionalString } from './validators.ts'

/**
 * Staff and ambassador accounts (DEC-0041). Only the Super Admin
 * (`staff.manage`) creates them. A new account has no password: an 8-digit
 * activation code goes to its email, and the owner sets their own password
 * with it (POST /auth/activate). The Super Admin sees a confirmation with the
 * masked address. Without a working email channel nothing is created.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const STATUSES = ['pending_activation', 'active', 'suspended', 'deactivated']

export interface StaffControllerDeps {
  repository: IdentityRepository
  security: SecurityRepository
  staff: StaffRepository
  codes: OneTimeCodeService
  email: EmailSender
  deliveryContext: DeliveryContextFor
}

function isManageableRole(value: unknown): value is ManageableRole {
  return typeof value === 'string' && (MANAGEABLE_ROLE_KEYS as readonly string[]).includes(value)
}

function staffView(row: StaffRow) {
  return {
    id: row.id,
    email: row.email,
    display_name: row.display_name,
    phone: row.phone,
    status: row.status,
    roles: row.roles,
    mfa_enabled: row.mfa_enabled,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
    created_by: row.created_by_name,
  }
}

function meta(request: Request) {
  return { ip: request.ip ?? undefined, userAgent: request.get('user-agent') ?? undefined }
}

function pageParams(request: Request) {
  const page = Math.max(1, Number.parseInt(String(request.query.page ?? '1'), 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(request.query.limit ?? '25'), 10) || 25))
  return { page, limit }
}

export function createStaffController(deps: StaffControllerDeps) {
  const { repository, security, staff, codes, email, deliveryContext } = deps

  async function loadTarget(request: Request, response: Response): Promise<StaffRow | null> {
    const id = String(request.params.id ?? '')
    if (!UUID_PATTERN.test(id)) {
      sendApiError(response, 404, 'NOT_FOUND', 'Staff member not found.', request.requestId)
      return null
    }
    const row = await staff.find(id)
    if (row === null) {
      sendApiError(response, 404, 'NOT_FOUND', 'Staff member not found.', request.requestId)
      return null
    }
    return row
  }

  return {
    async list(request: Request, response: Response) {
      const { page, limit } = pageParams(request)
      const role = typeof request.query.role === 'string' && request.query.role !== '' ? request.query.role : undefined
      const status = typeof request.query.status === 'string' && STATUSES.includes(request.query.status) ? request.query.status : undefined
      const q = optionalString(request.query.q, 120) ?? undefined
      const result = await staff.list({ page, limit, ...(role !== undefined ? { role } : {}), ...(status !== undefined ? { status } : {}), ...(q !== undefined ? { q } : {}) })
      response.status(200).json({
        items: result.items.map(staffView),
        page,
        limit,
        total: result.total,
        total_pages: Math.max(1, Math.ceil(result.total / limit)),
        has_next: page * limit < result.total,
        email_delivery_available: email.available,
      })
    },

    async create(request: Request, response: Response) {
      const actorId = request.auth?.userId ?? ''
      const body = (request.body ?? {}) as Record<string, unknown>
      if (!isValidEmail(body.email)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Enter a valid email address.', request.requestId)
        return
      }
      const displayName = optionalString(body.display_name, DISPLAY_NAME_MAX_LENGTH)
      if (displayName === null || displayName === undefined) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Enter the person’s name.', request.requestId)
        return
      }
      if (!isManageableRole(body.role)) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Role must be super admin, admin or ambassador.', request.requestId)
        return
      }
      let phone: string | undefined
      if (body.phone !== undefined && body.phone !== null && body.phone !== '') {
        if (!isValidPhone(body.phone)) {
          sendApiError(response, 400, 'VALIDATION_ERROR', 'Enter the phone number in international format, e.g. +237 6XX XXX XXX.', request.requestId)
          return
        }
        phone = String(body.phone).trim()
      }
      const locale = normalizeLocale(body.locale ?? 'en') ?? 'en'

      // Refuse before creating anything: an account nobody can activate is useless.
      if (!email.available) {
        sendApiError(response, 503, 'EMAIL_DELIVERY_UNAVAILABLE',
          'Email sending is not set up yet, so the activation code cannot be delivered. No account was created.',
          request.requestId)
        return
      }

      const address = String(body.email).trim().toLowerCase()
      if ((await repository.findUserByIdentifier(address)) !== null) {
        sendApiError(response, 409, 'EMAIL_ALREADY_REGISTERED', 'An account with this email already exists.', request.requestId)
        return
      }

      let userId: string
      try {
        userId = await security.createPendingAccount({
          email: address,
          displayName,
          ...(phone !== undefined ? { phone } : {}),
          locale,
          roleKey: body.role,
          createdBy: actorId,
        })
      } catch (error) {
        const constraint = (error as { constraint?: string }).constraint
        if ((error as { code?: string }).code === '23505') {
          sendApiError(response, 409,
            constraint === 'users_phone_unique' ? 'PHONE_ALREADY_REGISTERED' : 'EMAIL_ALREADY_REGISTERED',
            constraint === 'users_phone_unique' ? 'An account with this phone number already exists.' : 'An account with this email already exists.',
            request.requestId)
          return
        }
        throw error
      }

      await repository.insertAudit({
        actorUserId: actorId,
        action: 'staff.created',
        targetType: 'user',
        targetId: userId,
        metadata: { role: body.role, email_masked: maskEmail(address) },
      })

      let activation: Record<string, unknown>
      try {
        const issued = await codes.issue({
          recipient: { id: userId, email: address, phone: phone ?? null, display_name: displayName },
          purpose: 'account_activation',
          channel: 'email',
          // Ambassadors activate in the web app; staff in the admin portal.
          context: await deliveryContext(request, body.role === 'ambassador' ? 'web' : 'admin'),
          createdBy: actorId,
          ...meta(request),
        })
        activation = issued.status === 'sent'
          ? { status: 'sent', channel: 'email', destination: issued.destination, expires_at: issued.expiresAt.toISOString() }
          : { status: 'not_sent' }
      } catch {
        activation = { status: 'failed' }
      }
      await repository.insertAudit({
        actorUserId: actorId,
        action: 'staff.activation_code_sent',
        targetType: 'user',
        targetId: userId,
        metadata: { outcome: activation.status },
      })

      const created = await staff.find(userId)
      response.status(201).json({
        staff: created === null ? { id: userId } : staffView(created),
        activation,
        message: activation.status === 'sent'
          ? `Account created. An activation code was sent to ${String(activation.destination)}. It must be used within 24 hours to set a password.`
          : 'Account created, but the activation email could not be sent. Use “Resend code”.',
      })
    },

    async resendActivation(request: Request, response: Response) {
      const target = await loadTarget(request, response)
      if (target === null) return
      if (target.status !== 'pending_activation') {
        sendApiError(response, 409, 'ALREADY_ACTIVATED', 'This account is already activated.', request.requestId)
        return
      }
      if (!email.available) {
        sendApiError(response, 503, 'EMAIL_DELIVERY_UNAVAILABLE', 'Email sending is not set up yet.', request.requestId)
        return
      }
      const issued = await codes.issue({
        recipient: { id: target.id, email: target.email, phone: target.phone, display_name: target.display_name },
        purpose: 'account_activation',
        channel: 'email',
        context: await deliveryContext(request, target.roles.includes('ambassador') && target.roles.length === 1 ? 'web' : 'admin'),
        createdBy: request.auth?.userId ?? null,
        ...meta(request),
      })
      if (issued.status === 'throttled') {
        response.setHeader('Retry-After', String(issued.retryAfterSeconds))
        sendApiError(response, 429, 'RATE_LIMITED', `Wait ${issued.retryAfterSeconds} seconds before sending another code.`, request.requestId)
        return
      }
      if (issued.status !== 'sent') {
        sendApiError(response, 503, 'EMAIL_DELIVERY_UNAVAILABLE', 'Email sending is not set up yet.', request.requestId)
        return
      }
      await repository.insertAudit({
        actorUserId: request.auth?.userId ?? null,
        action: 'staff.activation_code_sent',
        targetType: 'user',
        targetId: target.id,
        metadata: { outcome: 'sent', resend: true },
      })
      response.status(200).json({ status: 'sent', destination: issued.destination, expires_at: issued.expiresAt.toISOString() })
    },

    async changeRole(request: Request, response: Response) {
      const actorId = request.auth?.userId ?? ''
      const body = (request.body ?? {}) as Record<string, unknown>
      const target = await loadTarget(request, response)
      if (target === null) return
      if (!isManageableRole(body.role) || (body.action !== 'grant' && body.action !== 'revoke')) {
        sendApiError(response, 400, 'VALIDATION_ERROR', 'Send role (super admin, admin or ambassador) and action (grant or revoke).', request.requestId)
        return
      }
      if (target.id === actorId) {
        sendApiError(response, 403, 'FORBIDDEN', 'You cannot change your own roles.', request.requestId)
        return
      }
      if (target.roles.includes('super_admin')) {
        sendApiError(response, 403, 'FORBIDDEN', 'Super Admin roles cannot be changed from the portal.', request.requestId)
        return
      }
      const changed = body.action === 'grant'
        ? await staff.grantRole(target.id, body.role, actorId)
        : await staff.revokeRole(target.id, body.role)
      if (body.action === 'revoke' && changed) {
        // Lost portal access must take effect now, not when the token expires.
        await staff.revokeAdminSessions(target.id)
        await repository.incrementAuthEpoch(target.id)
      }
      if (changed) {
        await repository.insertAudit({
          actorUserId: actorId,
          action: body.action === 'grant' ? 'staff.role_granted' : 'staff.role_revoked',
          targetType: 'user',
          targetId: target.id,
          metadata: { role: body.role },
        })
        if (body.action === 'grant' && body.role === 'super_admin' && target.roles.includes('admin')) {
          await repository.insertAudit({
            actorUserId: actorId,
            action: 'staff.role_revoked',
            targetType: 'user',
            targetId: target.id,
            metadata: { role: 'admin', reason: 'super_admin_granted' },
          })
        }
      }
      const updated = await staff.find(target.id)
      response.status(200).json({ changed, staff: updated === null ? null : staffView(updated) })
    },

    async resetMfa(request: Request, response: Response) {
      const actorId = request.auth?.userId ?? ''
      const target = await loadTarget(request, response)
      if (target === null) return
      if (target.id === actorId) {
        sendApiError(response, 403, 'FORBIDDEN', 'You cannot reset your own authenticator. Ask another Super Admin.', request.requestId)
        return
      }
      await security.removeTotp(target.id)
      await staff.revokeAdminSessions(target.id)
      await repository.incrementAuthEpoch(target.id)
      await repository.insertAudit({ actorUserId: actorId, action: 'staff.mfa_reset', targetType: 'user', targetId: target.id })
      response.status(200).json({ status: 'mfa_reset', message: 'The authenticator was removed. They will set it up again at their next sign-in.' })
    },
  }
}
