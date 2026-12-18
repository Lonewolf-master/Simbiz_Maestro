import { randomUUID } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string
  }
}

export const REQUEST_ID_HEADER = 'X-Request-Id'

const MAX_REQUEST_ID_LENGTH = 128
const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]*$/

export function isSafeRequestId(value: string): boolean {
  return value.length <= MAX_REQUEST_ID_LENGTH && SAFE_REQUEST_ID_PATTERN.test(value)
}

export function requestIdMiddleware(request: Request, response: Response, next: NextFunction) {
  const inbound = request.get(REQUEST_ID_HEADER)
  const requestId = inbound !== undefined && isSafeRequestId(inbound) ? inbound : randomUUID()

  request.requestId = requestId
  response.setHeader(REQUEST_ID_HEADER, requestId)
  next()
}
