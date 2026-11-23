import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import type { AuthRequest } from '../../shared/security';
import {
  archiveFilterSql,
  notDeletedSql,
  restoreEntity,
  softDeleteEntity,
  type ArchiveFilterMode,
} from '../../shared/utils/soft-delete';
import { escapeLike } from '../../shared/validators/input-helpers';
import type { AssignDto, BatchLockerDto, LockerDto, LockerStatusDto, MemberSearch } from '../dto/locker.dto';

@Injectable()
export class LockersService {
  private readonly audit: AuditService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
  ) {
    this.audit = audit ?? new AuditService(db);
  }

  async releaseExpired(): Promise<void> {
    await this.db.query(`UPDATE locker_assignments a SET released_at=now()
      FROM studio s WHERE s.id=1 AND a.released_at IS NULL AND NOT EXISTS (
        SELECT 1 FROM memberships m WHERE m.id=a.membership_id AND m.customer_id=a.customer_id
          AND m.starts_on <= (now() AT TIME ZONE s.timezone)::date
          AND m.ends_on >= (now() AT TIME ZONE s.timezone)::date
      )`);
  }

  async mine(customerId: string) {
    const found = await this.db.query<{
      enabled: boolean;
      code: string | null;
      assignedAt: Date | null;
      membershipEndsOn: string | null;
    }>(
      `SELECT p.locker_enabled AS enabled, l.code, a.assigned_at AS "assignedAt", m.ends_on::text AS "membershipEndsOn"
       FROM studio_policy p
       JOIN studio st ON st.id = 1
       LEFT JOIN locker_assignments a ON a.customer_id = $1 AND a.released_at IS NULL
         AND EXISTS (
           SELECT 1 FROM memberships mm WHERE mm.id = a.membership_id AND mm.customer_id = a.customer_id
             AND mm.starts_on <= (now() AT TIME ZONE st.timezone)::date
             AND mm.ends_on >= (now() AT TIME ZONE st.timezone)::date
         )
       LEFT JOIN lockers l ON l.id = a.locker_id
       LEFT JOIN memberships m ON m.id = a.membership_id
       WHERE p.studio_id = 1`,
      [customerId],
    );
    const value = found.rows[0];
    return {
      enabled: value.enabled,
      code: value.enabled ? value.code : null,
      assignedAt: value.enabled ? value.assignedAt : null,
      membershipEndsOn: value.enabled ? value.membershipEndsOn : null,
    };
  }

  async listAdmin(archived: ArchiveFilterMode = 'active') {
    const enabled = (await this.db.query<{ locker_enabled: boolean }>('SELECT locker_enabled FROM studio_policy WHERE studio_id=1'))
      .rows[0].locker_enabled;
    const rows = (
      await this.db.query(`SELECT l.id,l.code,l.active,l.deleted_at AS "deletedAt",a.customer_id AS "customerId",u.full_name AS "customerName",u.email AS "customerEmail",a.assigned_at AS "assignedAt",m.ends_on::text AS "membershipEndsOn"
        FROM lockers l
        CROSS JOIN studio st
        LEFT JOIN locker_assignments a ON a.locker_id=l.id AND a.released_at IS NULL
          AND EXISTS (
            SELECT 1 FROM memberships mm WHERE mm.id=a.membership_id AND mm.customer_id=a.customer_id
              AND mm.starts_on <= (now() AT TIME ZONE st.timezone)::date
              AND mm.ends_on >= (now() AT TIME ZONE st.timezone)::date
          )
        LEFT JOIN app_users u ON u.id=a.customer_id LEFT JOIN memberships m ON m.id=a.membership_id
        WHERE st.id=1 AND ${archiveFilterSql(archived, 'l')}
        ORDER BY l.code`)
    ).rows;
    return { enabled, lockers: rows };
  }

  async eligibleCustomers(search: MemberSearch) {
    return (
      await this.db.query(
        `SELECT u.id,u.full_name AS "fullName",u.email,m.ends_on::text AS "membershipEndsOn"
         FROM app_users u JOIN memberships m ON m.customer_id=u.id JOIN studio s ON s.id=1
         WHERE u.role='customer' AND m.starts_on <= (now() AT TIME ZONE s.timezone)::date
           AND m.ends_on >= (now() AT TIME ZONE s.timezone)::date
           AND NOT EXISTS (
             SELECT 1 FROM locker_assignments a
             JOIN memberships am ON am.id = a.membership_id
             WHERE a.customer_id=u.id AND a.released_at IS NULL
               AND am.starts_on <= (now() AT TIME ZONE s.timezone)::date
               AND am.ends_on >= (now() AT TIME ZONE s.timezone)::date
           )
           AND ($1::text='' OR u.full_name ILIKE '%'||$1||'%' ESCAPE '\\' OR u.email::text ILIKE '%'||$1||'%' ESCAPE '\\')
         ORDER BY u.full_name LIMIT 30`,
        [search.q.trim() ? escapeLike(search.q.trim()) : ''],
      )
    ).rows;
  }

  async create(body: LockerDto) {
    const code = body.code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(code)) {
      throw new BadRequestException('Nomor loker hanya boleh huruf, angka, dan tanda hubung');
    }
    try {
      return (await this.db.query('INSERT INTO lockers (code) VALUES ($1) RETURNING id,code,active', [code])).rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Nomor loker sudah ada');
      throw error;
    }
  }

  async createBatch(body: BatchLockerDto) {
    const prefix = body.prefix.trim().toUpperCase();
    if (!/^[A-Z0-9-]{0,10}$/.test(prefix)) {
      throw new BadRequestException('Prefix hanya boleh huruf kapital, angka, dan tanda hubung');
    }
    if (body.startNum > body.endNum) {
      throw new BadRequestException('Nomor awal tidak boleh lebih besar dari nomor akhir');
    }
    if (body.endNum - body.startNum + 1 > 100) {
      throw new BadRequestException('Maksimal pembuatan sekaligus adalah 100 loker');
    }
    const padDigits = Math.max(2, String(body.endNum).length);
    const codes: string[] = [];
    for (let i = body.startNum; i <= body.endNum; i++) {
      codes.push(`${prefix}${String(i).padStart(padDigits, '0')}`);
    }
    return this.db.transaction(async (client) => {
      const createdCodes: string[] = [];
      const skippedCodes: string[] = [];
      for (const code of codes) {
        const res = await client.query<{ code: string }>(
          'INSERT INTO lockers (code) VALUES ($1) ON CONFLICT (upper(code)) WHERE deleted_at IS NULL DO NOTHING RETURNING code',
          [code],
        );
        if (res.rows[0]) createdCodes.push(res.rows[0].code);
        else skippedCodes.push(code);
      }
      return { totalRequested: codes.length, createdCount: createdCodes.length, createdCodes, skippedCodes };
    });
  }

  async updateCode(lockerId: string, body: LockerDto) {
    const code = body.code.trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-]{0,31}$/.test(code)) {
      throw new BadRequestException('Nomor loker hanya boleh huruf, angka, dan tanda hubung');
    }
    try {
      return await this.db.transaction(async (client) => {
        const locker = await client.query<{ id: string }>(
          `SELECT id FROM lockers WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
          [lockerId],
        );
        if (!locker.rows[0]) throw new NotFoundException('Loker tidak ditemukan');
        return (
          await client.query(
            `UPDATE lockers SET code=$1 WHERE id=$2 AND ${notDeletedSql()} RETURNING id,code,active`,
            [code, lockerId],
          )
        ).rows[0];
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('Nomor loker sudah digunakan oleh loker lain');
      }
      throw error;
    }
  }

  async deleteLocker(lockerId: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      const locker = await client.query<{ id: string; code?: string }>(
        `SELECT id, code FROM lockers WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
        [lockerId],
      );
      if (!locker.rows[0]) throw new NotFoundException('Loker tidak ditemukan');
      const activeAssignment = await client.query(
        'SELECT 1 FROM locker_assignments WHERE locker_id=$1 AND released_at IS NULL LIMIT 1',
        [lockerId],
      );
      if (activeAssignment.rowCount) {
        throw new ConflictException('Loker sedang digunakan member aktif. Lepas penetapan terlebih dahulu.');
      }
      await softDeleteEntity(client, {
        entity: 'lockers',
        id: lockerId,
        actorId,
        audit: this.audit,
        req,
        metadata: locker.rows[0].code ? { code: locker.rows[0].code } : undefined,
      });
      return { deleted: true, archived: true, id: lockerId };
    });
  }

  async restoreLocker(lockerId: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      await restoreEntity(client, { entity: 'lockers', id: lockerId, actorId, audit: this.audit, req });
      return { restored: true, id: lockerId };
    });
  }

  async updateStatus(lockerId: string, body: LockerStatusDto) {
    return this.db.transaction(async (client) => {
      const locker = await client.query(
        `SELECT id FROM lockers WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
        [lockerId],
      );
      if (!locker.rows[0]) throw new BadRequestException('Loker tidak ditemukan');
      if (!body.active) {
        const assigned = await client.query(
          'SELECT 1 FROM locker_assignments WHERE locker_id=$1 AND released_at IS NULL LIMIT 1',
          [lockerId],
        );
        if (assigned.rowCount) {
          throw new ConflictException('Loker sedang digunakan. Lepas penetapan sebelum menandai perawatan.');
        }
      }
      return (
        await client.query(
          `UPDATE lockers SET active=$1 WHERE id=$2 AND ${notDeletedSql()} RETURNING id,code,active`,
          [body.active, lockerId],
        )
      ).rows[0];
    });
  }

  async assign(adminId: string, lockerId: string, body: AssignDto) {
    await this.releaseExpired();
    try {
      return await this.db.transaction(async (client) => {
        const customer = await client.query<{ role: string }>('SELECT role FROM app_users WHERE id=$1 FOR UPDATE', [
          body.customerId,
        ]);
        if (customer.rows[0]?.role !== 'customer') throw new BadRequestException('Pelanggan tidak ditemukan');
        const locker = await client.query<{ active: boolean }>(
          `SELECT active FROM lockers WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
          [lockerId],
        );
        if (!locker.rows[0]) throw new BadRequestException('Loker tidak ditemukan');
        if (!locker.rows[0].active) throw new ConflictException('Loker tidak aktif');
        const policy = await client.query<{ locker_enabled: boolean }>(
          'SELECT locker_enabled FROM studio_policy WHERE studio_id=1',
        );
        if (!policy.rows[0].locker_enabled) throw new ConflictException('Fitur loker tidak aktif');
        const member = await client.query<{ id: string }>(
          `SELECT m.id FROM memberships m JOIN studio s ON s.id=1 WHERE m.customer_id=$1
           AND m.starts_on <= (now() AT TIME ZONE s.timezone)::date AND m.ends_on >= (now() AT TIME ZONE s.timezone)::date LIMIT 1`,
          [body.customerId],
        );
        if (!member.rows[0]) throw new ConflictException('Pelanggan tidak memiliki paket aktif hari ini');
        const existing = await client.query(
          'SELECT 1 FROM locker_assignments WHERE released_at IS NULL AND (locker_id=$1 OR customer_id=$2) LIMIT 1',
          [lockerId, body.customerId],
        );
        if (existing.rowCount) throw new ConflictException('Loker atau pelanggan sudah memiliki penetapan aktif');
        return (
          await client.query(
            'INSERT INTO locker_assignments (locker_id,customer_id,assigned_by,membership_id) VALUES ($1,$2,$3,$4) RETURNING id,assigned_at AS "assignedAt"',
            [lockerId, body.customerId, adminId, member.rows[0].id],
          )
        ).rows[0];
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('Loker atau pelanggan sudah memiliki penetapan aktif');
      }
      throw error;
    }
  }

  async release(lockerId: string) {
    const found = await this.db.query(
      'UPDATE locker_assignments SET released_at=now() WHERE locker_id=$1 AND released_at IS NULL RETURNING id',
      [lockerId],
    );
    if (!found.rows[0]) throw new BadRequestException('Loker tidak memiliki penetapan aktif');
    return { released: true };
  }
}
