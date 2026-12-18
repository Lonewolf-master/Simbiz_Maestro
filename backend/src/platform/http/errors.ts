import type { Response } from 'express'

export interface ApiErrorBody {
  error: {
    code: string
    message: string
    requestId?: string
  }
}

/**
 * Standard error envelope: `{ error: { code, message, requestId? } }`.
 * Messages must be safe to expose to clients; never include internals,
 * stack traces, or sensitive detail.
 */
export function sendApiError(
  response: Response,
  status: number,
  code: string,
  message: string,
  requestId?: string,
): void {
  const body: ApiErrorBody = { error: { code, message } }
  if (requestId !== undefined && requestId !== '') body.error.requestId = requestId
  response.status(status).json(body)
}
