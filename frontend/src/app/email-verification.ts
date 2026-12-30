/**
 * Email verification for email-and-password accounts (DEC-0057): the sign-up
 * screen shows a number; the emailed link shows three; the right pick confirms
 * the email and the sign-up screen signs in by itself.
 */

import { apiGet, apiPost, type TokenPair } from './api.ts'

export interface EmailVerification {
  id: string
  token: string
  number: number
  /** Masked address, e.g. a•••@gmail.com. */
  email: string
  email_sent: boolean
  expires_in_seconds: number
  resend_in_seconds: number
}

export interface VerificationRequired {
  status: 'verification_required'
  verification: EmailVerification
}

export type VerificationStatus = 'pending' | 'approved' | 'denied' | 'completed' | 'superseded' | 'expired'

export function isVerificationRequired(value: unknown): value is VerificationRequired {
  return typeof value === 'object' && value !== null && (value as { status?: unknown }).status === 'verification_required'
}

const path = (id: string, rest = '') => `/auth/email-verifications/${encodeURIComponent(id)}${rest}`

export function verificationStatus(verification: Pick<EmailVerification, 'id' | 'token'>, signal?: AbortSignal) {
  return apiGet<{ status: VerificationStatus; expires_in_seconds: number; resend_in_seconds: number }>(path(verification.id), {
    auth: false,
    headers: { 'x-verification-token': verification.token },
    ...(signal ? { signal } : {}),
  })
}

export function completeVerification(verification: Pick<EmailVerification, 'id' | 'token'>) {
  return apiPost<{ tokens: TokenPair }>(path(verification.id, '/complete'), { token: verification.token }, { auth: false })
}

export function resendVerification(verification: Pick<EmailVerification, 'id' | 'token'>) {
  return apiPost<{ status: 'sent'; resend_in_seconds: number }>(path(verification.id, '/resend'), { token: verification.token }, { auth: false })
}

/** The emailed link: the three numbers. */
export function verificationChoices(id: string, linkToken: string) {
  return apiPost<{ choices: number[]; email: string; expires_in_seconds: number }>(path(id, '/choices'), { token: linkToken }, { auth: false })
}

export function confirmVerification(id: string, linkToken: string, number: number) {
  return apiPost<{ status: 'approved' | 'denied'; message: string }>(path(id, '/confirm'), { token: linkToken, number }, { auth: false })
}
