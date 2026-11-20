import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { AuthRequest } from '../security';

const SAFE_CORRELATION_ID = /^[A-Za-z0-9._-]{8,64}$/;

export function correlationIdMiddleware(req: AuthRequest, res: Response, next: NextFunction): void {
  const incomingHeader = req.headers['x-request-id'] ?? req.headers['x-correlation-id'];
  const raw = Array.isArray(incomingHeader) ? incomingHeader[0] : incomingHeader;
  const correlationId =
    typeof raw === 'string' && SAFE_CORRELATION_ID.test(raw.trim()) ? raw.trim() : randomUUID();
  req.correlationId = correlationId;
  res.setHeader('X-Request-Id', correlationId);
  next();
}
