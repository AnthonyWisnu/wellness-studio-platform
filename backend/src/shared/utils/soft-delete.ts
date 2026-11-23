import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { AuditService } from '../audit.service';
import type { AuthRequest } from '../security';

export const SOFT_DELETABLE_TABLES = {
  lockers: {
    table: 'lockers',
    resourceType: 'locker',
    label: 'Loker',
    hasActiveColumn: true,
    hasUpdatedAtColumn: false,
    duplicateRestoreMessage: 'Nomor loker yang sama sudah digunakan oleh loker aktif lain.',
  },
  class_types: {
    table: 'class_types',
    resourceType: 'class_type',
    label: 'Jenis kelas',
    hasActiveColumn: true,
    hasUpdatedAtColumn: true,
    duplicateRestoreMessage: 'Jenis kelas tidak dapat dipulihkan karena konflik data aktif.',
  },
  package_options: {
    table: 'package_options',
    resourceType: 'package_option',
    label: 'Pilihan paket',
    hasActiveColumn: true,
    hasUpdatedAtColumn: false,
    duplicateRestoreMessage: 'Durasi paket yang sama sudah aktif. Arsipkan paket tersebut sebelum memulihkan.',
  },
  community_events: {
    table: 'community_events',
    resourceType: 'community_event',
    label: 'Event komunitas',
    hasActiveColumn: false,
    hasUpdatedAtColumn: true,
    duplicateRestoreMessage: 'Slug event yang sama sudah digunakan oleh event aktif lain.',
  },
} as const;

export type SoftDeletableEntity = keyof typeof SOFT_DELETABLE_TABLES;
export type ArchiveFilterMode = 'active' | 'archived' | 'all';

export function parseArchiveFilter(raw?: string): ArchiveFilterMode {
  if (raw === 'archived' || raw === 'all') return raw;
  return 'active';
}

export function notDeletedSql(alias?: string): string {
  return alias ? `${alias}.deleted_at IS NULL` : 'deleted_at IS NULL';
}

export function archiveFilterSql(mode: ArchiveFilterMode = 'active', alias?: string): string {
  const col = alias ? `${alias}.deleted_at` : 'deleted_at';
  if (mode === 'archived') return `${col} IS NOT NULL`;
  if (mode === 'all') return 'TRUE';
  return `${col} IS NULL`;
}

export async function softDeleteEntity(
  client: PoolClient,
  opts: {
    entity: SoftDeletableEntity;
    id: string;
    actorId?: string | null;
    audit?: AuditService;
    req?: AuthRequest;
    reason?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<{ id: string }> {
  const cfg = SOFT_DELETABLE_TABLES[opts.entity];
  const assignments = ['deleted_at = now()'];
  if (cfg.hasActiveColumn) assignments.push('active = false');
  if (cfg.hasUpdatedAtColumn) assignments.push('updated_at = now()');

  const res = await client.query<{ id: string }>(
    `UPDATE ${cfg.table} SET ${assignments.join(', ')} WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
    [opts.id],
  );
  if (!res.rows[0]) {
    throw new NotFoundException(`${cfg.label} tidak ditemukan atau sudah diarsipkan`);
  }

  if (opts.audit) {
    await opts.audit.record(
      {
        actorId: opts.actorId ?? null,
        action: `archive_${cfg.resourceType}`,
        resourceType: cfg.resourceType,
        resourceId: opts.id,
        reason: opts.reason ?? null,
        metadata: opts.metadata,
        req: opts.req,
      },
      client,
    );
  }

  return res.rows[0];
}

export async function restoreEntity(
  client: PoolClient,
  opts: {
    entity: SoftDeletableEntity;
    id: string;
    actorId?: string | null;
    audit?: AuditService;
    req?: AuthRequest;
    metadata?: Record<string, unknown>;
  },
): Promise<{ id: string }> {
  const cfg = SOFT_DELETABLE_TABLES[opts.entity];
  const existing = await client.query<{ id: string; deleted_at: Date | null }>(
    `SELECT id, deleted_at FROM ${cfg.table} WHERE id = $1 FOR UPDATE`,
    [opts.id],
  );
  if (!existing.rows[0]) {
    throw new NotFoundException(`${cfg.label} tidak ditemukan`);
  }
  if (!existing.rows[0].deleted_at) {
    throw new ConflictException(`${cfg.label} sudah aktif dan tidak berada di arsip`);
  }

  const assignments = ['deleted_at = NULL'];
  if (cfg.hasActiveColumn) assignments.push('active = true');
  if (cfg.hasUpdatedAtColumn) assignments.push('updated_at = now()');

  try {
    await client.query(`UPDATE ${cfg.table} SET ${assignments.join(', ')} WHERE id = $1`, [opts.id]);
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw new ConflictException(cfg.duplicateRestoreMessage);
    }
    throw error;
  }

  if (opts.audit) {
    await opts.audit.record(
      {
        actorId: opts.actorId ?? null,
        action: `restore_${cfg.resourceType}`,
        resourceType: cfg.resourceType,
        resourceId: opts.id,
        metadata: opts.metadata,
        req: opts.req,
      },
      client,
    );
  }

  return { id: opts.id };
}

export async function isReferencedInSiteContent(
  client: PoolClient,
  field: 'featuredClassTypeIds' | 'featuredPackageOptionIds',
  id: string,
): Promise<boolean> {
  const res = await client.query(
    `SELECT 1
     FROM site_content sc
     CROSS JOIN LATERAL (VALUES (sc.draft), (sc.published)) AS doc(val)
     CROSS JOIN LATERAL jsonb_each(COALESCE(doc.val -> 'pages', '{}'::jsonb)) AS p(page_key, sections)
     CROSS JOIN LATERAL jsonb_array_elements(
       CASE WHEN jsonb_typeof(p.sections) = 'array' THEN p.sections ELSE '[]'::jsonb END
     ) AS sec
     WHERE sc.studio_id = 1
       AND COALESCE(sec -> $1, '[]'::jsonb) ? $2
     LIMIT 1`,
    [field, id],
  );
  return Boolean(res.rowCount);
}
