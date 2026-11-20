import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Db } from './db';
import { appLogger, redactSensitive } from './logging/app-logger';
import type { AuthRequest } from './security';

export type AuditContext = {
  ipAddress?: string | null;
  userAgent?: string | null;
  correlationId?: string | null;
};

export type AuditEntry = {
  actorId?: string | null;
  targetUserId?: string | null;
  action: string;
  reason?: string | null;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  req?: AuthRequest;
  context?: AuditContext;
};

export function extractAuditContext(req?: AuthRequest): AuditContext {
  if (!req) return {};
  const uaHeader = req.headers?.['user-agent'];
  const rawUa = Array.isArray(uaHeader) ? uaHeader[0] : uaHeader;
  return {
    ipAddress: typeof req.ip === 'string' ? req.ip.slice(0, 64) : null,
    userAgent: typeof rawUa === 'string' ? rawUa.slice(0, 255) : null,
    correlationId: req.correlationId ?? null,
  };
}

@Injectable()
export class AuditService {
  constructor(private readonly db: Db) {}

  async record(entry: AuditEntry, client?: PoolClient): Promise<void> {
    const ctx = entry.context ?? extractAuditContext(entry.req);
    const safeMetadata = entry.metadata ? redactSensitive(entry.metadata) : {};
    const sql = `INSERT INTO audit_logs
      (actor_id, target_user_id, action, reason, ip_address, user_agent, correlation_id, resource_type, resource_id, metadata)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`;
    const values = [
      entry.actorId ?? null,
      entry.targetUserId ?? null,
      entry.action,
      entry.reason ?? null,
      ctx.ipAddress ?? null,
      ctx.userAgent ?? null,
      ctx.correlationId ?? null,
      entry.resourceType ?? null,
      entry.resourceId ?? null,
      JSON.stringify(safeMetadata),
    ];

    if (client) {
      await client.query(sql, values);
      return;
    }

    try {
      await this.db.query(sql, values);
    } catch (error) {
      appLogger.error('AuditService', 'Gagal menulis catatan audit', {
        action: entry.action,
        correlationId: ctx.correlationId,
        error,
      });
    }
  }
}
