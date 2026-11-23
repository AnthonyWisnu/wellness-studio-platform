import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DEFAULT_HEALTH_SNAPSHOT_RETENTION_DAYS, DEFAULT_MIN_WITHDRAWAL_IDR } from '../../config/app-config';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { StudioSettingsService } from '../../shared/studio-settings.service';
import type { AuthRequest } from '../../shared/security';
import {
  archiveFilterSql,
  isReferencedInSiteContent,
  notDeletedSql,
  restoreEntity,
  softDeleteEntity,
  type ArchiveFilterMode,
} from '../../shared/utils/soft-delete';
import type {
  AdminSessionFilter,
  ClassTypeDto,
  ClassTypeStatusDto,
  PackageChangeDto,
  PackageDto,
  PolicyDto,
  ScheduleRuleDto,
  SessionDto,
  UpdateScheduleRuleDto,
} from '../admin.dto';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

@Injectable()
export class CatalogAdminService {
  constructor(
    private readonly db: Db,
    private readonly audit: AuditService,
    private readonly studioSettings: StudioSettingsService,
  ) {}

  async getPolicies() {
    const found = await this.db.query<{
      guestScheduleDays: number;
      memberScheduleDays: number;
      bookingCutoffMinutes: number;
      cancellationCutoffMinutes: number;
      seatHoldMinutes: number;
      monthlyClassQuota: number;
      lockerEnabled: boolean;
      healthRetentionDays?: number;
      minWithdrawalIdr?: number;
    }>(
      `SELECT guest_schedule_days AS "guestScheduleDays", member_schedule_days AS "memberScheduleDays",
              booking_cutoff_minutes AS "bookingCutoffMinutes", cancellation_cutoff_minutes AS "cancellationCutoffMinutes",
              seat_hold_minutes AS "seatHoldMinutes", monthly_class_quota AS "monthlyClassQuota",
              locker_enabled AS "lockerEnabled",
              health_snapshot_retention_days AS "healthRetentionDays",
              min_withdrawal_idr AS "minWithdrawalIdr"
       FROM studio_policy WHERE studio_id = 1`,
    );
    const bookingCodePrefix = await this.studioSettings.getBookingCodePrefix();
    const row = found.rows[0] ?? {};
    return {
      ...row,
      healthRetentionDays: row.healthRetentionDays ?? DEFAULT_HEALTH_SNAPSHOT_RETENTION_DAYS,
      minWithdrawalIdr: row.minWithdrawalIdr ?? DEFAULT_MIN_WITHDRAWAL_IDR,
      bookingCodePrefix,
    };
  }

  async setPolicies(adminId: string, body: PolicyDto, req: AuthRequest) {
    await this.db.transaction(async (client) => {
      let updatedPrefix: string | undefined;
      if (body.bookingCodePrefix !== undefined) {
        updatedPrefix = await this.studioSettings.updateBookingCodePrefix(body.bookingCodePrefix, client);
      }
      await client.query(
        `UPDATE studio_policy
         SET guest_schedule_days=$1, member_schedule_days=$2, booking_cutoff_minutes=$3,
             cancellation_cutoff_minutes=$4, seat_hold_minutes=$5, monthly_class_quota=$6,
             locker_enabled=$7,
             health_snapshot_retention_days=COALESCE($8, health_snapshot_retention_days),
             min_withdrawal_idr=COALESCE($9, min_withdrawal_idr),
             updated_at=now()
         WHERE studio_id=1`,
        [
          body.guestScheduleDays,
          body.memberScheduleDays,
          body.bookingCutoffMinutes,
          body.cancellationCutoffMinutes,
          body.seatHoldMinutes,
          body.monthlyClassQuota,
          body.lockerEnabled,
          body.healthRetentionDays ?? null,
          body.minWithdrawalIdr ?? null,
        ],
      );
      await this.audit.record(
        {
          actorId: adminId,
          action: 'update_studio_policy',
          resourceType: 'studio_policy',
          resourceId: 'studio:1',
          metadata: {
            guestScheduleDays: body.guestScheduleDays,
            memberScheduleDays: body.memberScheduleDays,
            bookingCutoffMinutes: body.bookingCutoffMinutes,
            cancellationCutoffMinutes: body.cancellationCutoffMinutes,
            seatHoldMinutes: body.seatHoldMinutes,
            monthlyClassQuota: body.monthlyClassQuota,
            lockerEnabled: body.lockerEnabled,
            ...(body.healthRetentionDays !== undefined ? { healthRetentionDays: body.healthRetentionDays } : {}),
            ...(body.minWithdrawalIdr !== undefined ? { minWithdrawalIdr: body.minWithdrawalIdr } : {}),
            ...(updatedPrefix !== undefined ? { bookingCodePrefix: updatedPrefix } : {}),
          },
          req,
        },
        client,
      );
    });
    return this.getPolicies();
  }

  async listClassTypes(archived: ArchiveFilterMode = 'active') {
    return (
      await this.db.query(
        `SELECT * FROM class_types WHERE ${archiveFilterSql(archived)} ORDER BY created_at DESC`,
      )
    ).rows;
  }

  async createClassType(b: ClassTypeDto) {
    const found = await this.db.query(
      'INSERT INTO class_types (title,category,level,description,duration_minutes,default_capacity,default_price_idr) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id',
      [b.title, b.category, b.level, b.description, b.durationMinutes, b.defaultCapacity, b.defaultPriceIdr],
    );
    return found.rows[0];
  }

  async changeClassType(id: string, b: ClassTypeDto) {
    return this.db.transaction(async (client) => {
      const existing = await client.query<{ level: string }>(
        `SELECT level FROM class_types WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
        [id],
      );
      if (!existing.rows[0]) throw new BadRequestException('Jenis kelas tidak ditemukan');
      if (existing.rows[0].level !== b.level) {
        const sessions = await client.query('SELECT 1 FROM class_sessions WHERE class_type_id=$1 LIMIT 1', [id]);
        if (sessions.rowCount) {
          throw new ConflictException('Tingkat jenis kelas yang sudah memiliki sesi tidak dapat diubah');
        }
      }
      return (
        await client.query(
          `UPDATE class_types SET title=$1,category=$2,level=$3,description=$4,duration_minutes=$5,default_capacity=$6,default_price_idr=$7,updated_at=now() WHERE id=$8 AND ${notDeletedSql()} RETURNING id`,
          [b.title, b.category, b.level, b.description, b.durationMinutes, b.defaultCapacity, b.defaultPriceIdr, id],
        )
      ).rows[0];
    });
  }

  async setClassTypeStatus(id: string, b: ClassTypeStatusDto) {
    const found = await this.db.query<{ id: string; active: boolean }>(
      `UPDATE class_types SET active=$1, updated_at=now() WHERE id=$2 AND ${notDeletedSql()} RETURNING id, active`,
      [b.active, id],
    );
    if (!found.rows[0]) throw new NotFoundException('Jenis kelas tidak ditemukan');
    return found.rows[0];
  }

  async deleteClassType(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      const existing = await client.query<{ id: string; title: string }>(
        `SELECT id, title FROM class_types WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
        [id],
      );
      if (!existing.rows[0]) throw new NotFoundException('Jenis kelas tidak ditemukan');
      const [upcomingSessions, activeRules, inSiteContent] = await Promise.all([
        client.query(
          `SELECT 1 FROM class_sessions
           WHERE class_type_id=$1 AND status='scheduled' AND ends_at > now()
           LIMIT 1`,
          [id],
        ),
        client.query(
          `SELECT 1 FROM schedule_rules
           WHERE class_type_id=$1 AND active=true AND (ends_on IS NULL OR ends_on >= current_date)
           LIMIT 1`,
          [id],
        ),
        isReferencedInSiteContent(client, 'featuredClassTypeIds', id),
      ]);
      if (upcomingSessions.rowCount || activeRules.rowCount) {
        throw new ConflictException(
          'Jenis kelas masih digunakan pada sesi mendatang atau jadwal berulang aktif. Selesaikan atau hapus jadwal aktifnya terlebih dahulu.',
        );
      }
      if (inSiteContent) {
        throw new ConflictException(
          'Jenis kelas masih ditampilkan sebagai unggulan di Konten Publik. Hapus dari Konten Publik terlebih dahulu.',
        );
      }
      await softDeleteEntity(client, {
        entity: 'class_types',
        id,
        actorId,
        audit: this.audit,
        req,
        metadata: { title: existing.rows[0].title },
      });
      return { deleted: true, archived: true, id };
    });
  }

  async restoreClassType(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      await restoreEntity(client, { entity: 'class_types', id, actorId, audit: this.audit, req });
      return { restored: true, id };
    });
  }

  async listPackages(archived: ArchiveFilterMode = 'active') {
    return (
      await this.db.query(
        `SELECT * FROM package_options WHERE ${archiveFilterSql(archived)} ORDER BY duration_months`,
      )
    ).rows;
  }

  async createPackage(b: PackageDto) {
    try {
      return (
        await this.db.query(
          'INSERT INTO package_options (duration_months,price_idr) VALUES ($1,$2) RETURNING id',
          [b.durationMonths, b.priceIdr],
        )
      ).rows[0];
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Durasi paket sudah ada');
      throw error;
    }
  }

  async changePackage(id: string, b: PackageChangeDto) {
    const found = await this.db.query(
      `UPDATE package_options SET price_idr=$1,active=$2 WHERE id=$3 AND ${notDeletedSql()} RETURNING id,price_idr AS "priceIdr",active`,
      [b.priceIdr, b.active, id],
    );
    if (!found.rows[0]) throw new BadRequestException('Pilihan paket tidak ditemukan');
    return found.rows[0];
  }

  async deletePackage(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      const existing = await client.query<{ id: string; duration_months: number }>(
        `SELECT id, duration_months FROM package_options WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
        [id],
      );
      if (!existing.rows[0]) throw new NotFoundException('Pilihan paket tidak ditemukan');
      const [pendingPurchase, inSiteContent] = await Promise.all([
        client.query(
          `SELECT 1 FROM package_purchases
           WHERE package_option_id=$1 AND status='pending_payment' AND (expires_at IS NULL OR expires_at > now())
           LIMIT 1`,
          [id],
        ),
        isReferencedInSiteContent(client, 'featuredPackageOptionIds', id),
      ]);
      if (pendingPurchase.rowCount) {
        throw new ConflictException(
          'Paket sedang memiliki transaksi pembelian yang menunggu pembayaran. Tunggu hingga selesai atau kedaluwarsa.',
        );
      }
      if (inSiteContent) {
        throw new ConflictException(
          'Paket masih ditampilkan sebagai unggulan di Konten Publik. Hapus dari Konten Publik terlebih dahulu.',
        );
      }
      await softDeleteEntity(client, {
        entity: 'package_options',
        id,
        actorId,
        audit: this.audit,
        req,
        metadata: { durationMonths: existing.rows[0].duration_months },
      });
      return { deleted: true, archived: true, id };
    });
  }

  async restorePackage(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      await restoreEntity(client, { entity: 'package_options', id, actorId, audit: this.audit, req });
      return { restored: true, id };
    });
  }

  async listSessions(filter: AdminSessionFilter) {
    return (
      await this.db.query(
        'SELECT s.id,s.class_type_id,s.coach_id,s.local_date::text AS local_date,s.starts_at,s.ends_at,s.status,s.capacity,s.price_idr,t.title,u.full_name AS coach_name FROM class_sessions s JOIN class_types t ON t.id=s.class_type_id JOIN app_users u ON u.id=s.coach_id WHERE ($1::date IS NULL OR s.local_date=$1::date) ORDER BY s.starts_at DESC LIMIT 100',
        [filter.date ?? null],
      )
    ).rows;
  }

  async dashboardSummary() {
    const [counts, sessions] = await Promise.all([
      this.db.query<{ upcomingCount: number; todayCount: number; coachCount: number }>(
        `SELECT count(*)::int AS "upcomingCount",count(*) FILTER (WHERE s.local_date=(now() AT TIME ZONE st.timezone)::date)::int AS "todayCount",count(DISTINCT s.coach_id)::int AS "coachCount" FROM class_sessions s CROSS JOIN studio st WHERE st.id=1 AND s.status='scheduled' AND s.starts_at>=now()`,
      ),
      this.db.query(
        `SELECT s.id,s.class_type_id,s.coach_id,s.local_date::text AS local_date,s.starts_at,s.ends_at,s.status,s.capacity,s.price_idr,t.title,u.full_name AS coach_name FROM class_sessions s JOIN class_types t ON t.id=s.class_type_id JOIN app_users u ON u.id=s.coach_id WHERE s.status='scheduled' AND s.starts_at>=now() ORDER BY s.starts_at ASC LIMIT 8`,
      ),
    ]);
    return { ...counts.rows[0], sessions: sessions.rows };
  }

  async createSession(b: SessionDto) {
    if (!HHMM.test(b.localStartTime)) throw new BadRequestException('Jam harus HH:mm');
    const result = await this.db.query(
      `INSERT INTO class_sessions (class_type_id,coach_id,local_date,starts_at,ends_at,capacity,price_idr)
       SELECT t.id,u.id,$3::date,($3::date + $4::time) AT TIME ZONE st.timezone,(($3::date + $4::time) AT TIME ZONE st.timezone) + t.duration_minutes * interval '1 minute',$5,$6
       FROM class_types t JOIN app_users u ON u.id=$2 AND u.role='coach' AND u.disabled_at IS NULL CROSS JOIN studio st
       WHERE t.id=$1 AND t.active=true AND ${notDeletedSql('t')} AND st.id=1 RETURNING id`,
      [b.classTypeId, b.coachId, b.localDate, b.localStartTime, b.capacity, b.priceIdr],
    );
    if (!result.rows[0]) throw new BadRequestException('Jenis kelas (aktif) atau pelatih tidak valid');
    return result.rows[0];
  }

  async changeSession(id: string, b: SessionDto) {
    if (!HHMM.test(b.localStartTime)) throw new BadRequestException('Jam harus HH:mm');
    return this.db.transaction(async (client) => {
      const existing = await client.query<{ id: string; status: string }>(
        'SELECT id,status FROM class_sessions WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (!existing.rows[0]) throw new BadRequestException('Sesi tidak ditemukan');
      if (existing.rows[0].status !== 'scheduled') throw new ConflictException('Sesi tidak aktif');
      const booking = await client.query('SELECT 1 FROM bookings WHERE session_id=$1 LIMIT 1', [id]);
      if (booking.rowCount) {
        throw new ConflictException('Sesi sudah pernah dipesan; batalkan sesi sesuai alur pengembalian');
      }
      const changed = await client.query(
        `UPDATE class_sessions s
         SET class_type_id=t.id,coach_id=u.id,local_date=$3::date,starts_at=($3::date+$4::time) AT TIME ZONE st.timezone,
             ends_at=(($3::date+$4::time) AT TIME ZONE st.timezone)+t.duration_minutes*interval '1 minute',capacity=$5,price_idr=$6
         FROM class_types t JOIN app_users u ON u.id=$2 AND u.role='coach' AND u.disabled_at IS NULL CROSS JOIN studio st
         WHERE s.id=$7 AND t.id=$1 AND t.active=true AND ${notDeletedSql('t')} AND st.id=1 RETURNING s.id`,
        [b.classTypeId, b.coachId, b.localDate, b.localStartTime, b.capacity, b.priceIdr, id],
      );
      if (!changed.rows[0]) throw new BadRequestException('Jenis kelas (aktif) atau pelatih tidak valid');
      return changed.rows[0];
    });
  }

  async deleteSession(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      const existing = await client.query<{ id: string; status: string; ended?: boolean }>(
        'SELECT id, status, (ends_at <= now()) AS ended FROM class_sessions WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (!existing.rows[0]) throw new NotFoundException('Sesi tidak ditemukan');
      if (existing.rows[0].status === 'finished' || existing.rows[0].ended === true) {
        throw new ConflictException('Sesi yang sudah selesai tidak dapat dihapus permanen');
      }
      const [booking, attendance] = await Promise.all([
        client.query('SELECT 1 FROM bookings WHERE session_id=$1 LIMIT 1', [id]),
        client.query('SELECT 1 FROM attendance WHERE session_id=$1 LIMIT 1', [id]),
      ]);
      if (booking.rowCount || attendance.rowCount) {
        throw new ConflictException(
          'Sesi memiliki riwayat booking atau kehadiran. Gunakan aksi Batalkan agar pengembalian dana/kuota dan audit tetap tercatat.',
        );
      }
      await client.query('DELETE FROM class_sessions WHERE id=$1', [id]);
      await this.audit.record(
        {
          actorId: actorId ?? null,
          action: 'delete_class_session',
          resourceType: 'class_session',
          resourceId: id,
          metadata: { previousStatus: existing.rows[0].status },
          req,
        },
        client,
      );
      return { deleted: true, id };
    });
  }

  async listRules() {
    return (
      await this.db.query(
        'SELECT r.*,t.title,u.full_name AS coach_name FROM schedule_rules r JOIN class_types t ON t.id=r.class_type_id JOIN app_users u ON u.id=r.coach_id ORDER BY r.starts_on DESC',
      )
    ).rows;
  }

  async createRule(b: ScheduleRuleDto) {
    if (!HHMM.test(b.localStartTime)) throw new BadRequestException('Jam harus HH:mm');
    const dates = await this.db.query<{ days: number }>('SELECT ($2::date-$1::date)::int AS days', [
      b.startsOn,
      b.endsOn,
    ]);
    if (dates.rows[0].days < 0 || dates.rows[0].days > 180) {
      throw new BadRequestException('Rentang jadwal 0-180 hari');
    }
    return this.db.transaction(async (client) => {
      const rule = await client.query<{ id: string }>(
        `INSERT INTO schedule_rules (class_type_id,coach_id,iso_weekday,local_start_time,starts_on,ends_on,capacity,price_idr)
         SELECT t.id,u.id,$3,$4::time,$5::date,$6::date,$7,$8
         FROM class_types t JOIN app_users u ON u.id=$2 AND u.role='coach' AND u.disabled_at IS NULL WHERE t.id=$1 AND t.active=true AND ${notDeletedSql('t')} RETURNING id`,
        [b.classTypeId, b.coachId, b.isoWeekday, b.localStartTime, b.startsOn, b.endsOn, b.capacity, b.priceIdr],
      );
      if (!rule.rows[0]) throw new BadRequestException('Jenis kelas (aktif) atau pelatih tidak valid');
      const sessions = await client.query(
        `INSERT INTO class_sessions (class_type_id,schedule_rule_id,coach_id,local_date,starts_at,ends_at,capacity,price_idr)
         SELECT r.class_type_id,r.id,r.coach_id,x.d::date,(x.d::date+r.local_start_time) AT TIME ZONE st.timezone,
                ((x.d::date+r.local_start_time) AT TIME ZONE st.timezone)+t.duration_minutes*interval '1 minute',r.capacity,r.price_idr
         FROM schedule_rules r JOIN class_types t ON t.id=r.class_type_id CROSS JOIN studio st
         CROSS JOIN LATERAL generate_series(r.starts_on,r.ends_on,interval '1 day') AS x(d)
         WHERE r.id=$1 AND extract(isodow FROM x.d)=$2 AND x.d::date >= (now() AT TIME ZONE st.timezone)::date`,
        [rule.rows[0].id, b.isoWeekday],
      );
      return { id: rule.rows[0].id, sessionsCreated: sessions.rowCount };
    });
  }

  async updateRule(id: string, b: UpdateScheduleRuleDto) {
    if (b.localStartTime && !HHMM.test(b.localStartTime)) throw new BadRequestException('Jam harus HH:mm');
    return this.db.transaction(async (client) => {
      const existing = await client.query<{ id: string; iso_weekday: number; active: boolean }>(
        'SELECT id, iso_weekday, active FROM schedule_rules WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!existing.rows[0]) throw new BadRequestException('Aturan jadwal tidak ditemukan');
      if (b.coachId !== undefined) {
        const coach = await client.query(
          "SELECT 1 FROM app_users WHERE id = $1 AND role = 'coach' AND disabled_at IS NULL",
          [b.coachId],
        );
        if (!coach.rowCount) throw new BadRequestException('Pelatih tidak valid atau sudah dinonaktifkan');
      }
      const updated = await client.query(
        `UPDATE schedule_rules
         SET coach_id = COALESCE($2, coach_id), capacity = COALESCE($3, capacity),
             price_idr = COALESCE($4, price_idr), local_start_time = COALESCE($5::time, local_start_time),
             iso_weekday = COALESCE($6, iso_weekday), active = COALESCE($7, active)
         WHERE id = $1 RETURNING *`,
        [id, b.coachId ?? null, b.capacity ?? null, b.priceIdr ?? null, b.localStartTime ?? null, b.isoWeekday ?? null, b.active ?? null],
      );
      const weekdayChanged = b.isoWeekday !== undefined && b.isoWeekday !== existing.rows[0].iso_weekday;
      const shouldSyncSessions =
        b.coachId !== undefined ||
        b.capacity !== undefined ||
        b.priceIdr !== undefined ||
        b.localStartTime !== undefined ||
        weekdayChanged;
      if (shouldSyncSessions) {
        await client.query(
          `UPDATE class_sessions s
           SET coach_id = r.coach_id,
               capacity = r.capacity,
               price_idr = r.price_idr,
               local_date = CASE
                 WHEN $2::boolean THEN (date_trunc('week', s.local_date)::date + (r.iso_weekday - 1))
                 ELSE s.local_date
               END,
               starts_at = (
                 (CASE
                   WHEN $2::boolean THEN (date_trunc('week', s.local_date)::date + (r.iso_weekday - 1))
                   ELSE s.local_date
                 END) + r.local_start_time
               ) AT TIME ZONE st.timezone,
               ends_at = (
                 (CASE
                   WHEN $2::boolean THEN (date_trunc('week', s.local_date)::date + (r.iso_weekday - 1))
                   ELSE s.local_date
                 END) + r.local_start_time
               ) AT TIME ZONE st.timezone + (t.duration_minutes * interval '1 minute')
           FROM schedule_rules r
           JOIN class_types t ON t.id = r.class_type_id
           CROSS JOIN studio st
           WHERE r.id = $1
             AND st.id = 1
             AND s.schedule_rule_id = r.id
             AND s.status = 'scheduled'
             AND s.starts_at > now()
             AND s.id NOT IN (SELECT session_id FROM bookings WHERE status IN ('confirmed', 'pending_payment'))
             AND (
               (CASE
                 WHEN $2::boolean THEN (date_trunc('week', s.local_date)::date + (r.iso_weekday - 1))
                 ELSE s.local_date
               END) + r.local_start_time
             ) AT TIME ZONE st.timezone > now()
             AND (
               NOT $2::boolean OR NOT EXISTS (
                 SELECT 1 FROM class_sessions clash
                 WHERE clash.schedule_rule_id = s.schedule_rule_id
                   AND clash.id <> s.id
                   AND clash.local_date = (date_trunc('week', s.local_date)::date + (r.iso_weekday - 1))
               )
             )`,
          [id, weekdayChanged],
        );
      }
      return updated.rows[0];
    });
  }

  async deleteRule(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      const rule = await client.query('SELECT id FROM schedule_rules WHERE id = $1 FOR UPDATE', [id]);
      if (!rule.rows[0]) throw new BadRequestException('Aturan jadwal tidak ditemukan');
      const activeBooking = await client.query(
        `SELECT b.id FROM bookings b JOIN class_sessions s ON s.id = b.session_id
         WHERE s.schedule_rule_id = $1 AND s.starts_at >= now() AND b.status IN ('confirmed', 'pending_payment')
         LIMIT 1`,
        [id],
      );
      if (activeBooking.rowCount) {
        throw new ConflictException(
          'Aturan jadwal ini memiliki sesi mendatang yang sudah dibooking oleh member. Batalkan sesi atau booking peserta terlebih dahulu.',
        );
      }
      const deletedFuture = await client.query(
        `DELETE FROM class_sessions
         WHERE schedule_rule_id = $1
           AND starts_at >= now()
           AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.session_id = class_sessions.id)
           AND NOT EXISTS (SELECT 1 FROM attendance a WHERE a.session_id = class_sessions.id)`,
        [id],
      );
      await client.query('UPDATE class_sessions SET schedule_rule_id = NULL WHERE schedule_rule_id = $1', [id]);
      await client.query('DELETE FROM schedule_rules WHERE id = $1', [id]);
      await this.audit.record(
        {
          actorId: actorId ?? null,
          action: 'delete_schedule_rule',
          resourceType: 'schedule_rule',
          resourceId: id,
          metadata: { futureSessionsRemoved: deletedFuture.rowCount ?? 0 },
          req,
        },
        client,
      );
      return { deleted: true, futureSessionsRemoved: deletedFuture.rowCount ?? 0 };
    });
  }
}
