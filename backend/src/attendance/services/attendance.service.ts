import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PoolClient } from 'pg';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { readPolicyHealthRetentionDays } from '../../shared/studio-settings.service';
import { checkInAtLobby } from '../lobby-check-in';
import { decryptHealth } from '../../health/health-crypto';
import { AuthRequest } from '../../shared/security';

type SessionRow = { id: string; coach_id: string; status: string; starts_at: Date; ends_at: Date };

@Injectable()
export class AttendanceService {
  constructor(
    private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async coachSessions(coachId: string, date?: string) {
    return (
      await this.db.query(
        `SELECT s.id,s.local_date::text AS "localDate",s.starts_at AS "startsAt",s.ends_at AS "endsAt",s.status,s.capacity,t.title,t.level,t.category,
                (SELECT count(*)::int FROM bookings b WHERE b.session_id=s.id AND b.status='confirmed') AS "participantCount",
                (SELECT count(*)::int FROM attendance a WHERE a.session_id=s.id AND a.present=true) AS "attendedCount"
         FROM class_sessions s
         JOIN class_types t ON t.id=s.class_type_id
         WHERE s.coach_id=$1
           AND ($2::date IS NOT NULL OR s.ends_at >= now()-interval '1 year')
           AND ($2::date IS NULL OR s.local_date=$2::date)
         ORDER BY
           CASE WHEN s.ends_at >= now() AND s.status <> 'cancelled' THEN 0 ELSE 1 END ASC,
           CASE WHEN s.ends_at >= now() AND s.status <> 'cancelled' THEN extract(epoch FROM s.starts_at) ELSE -extract(epoch FROM s.starts_at) END ASC
         LIMIT 100`,
        [coachId, date ?? null],
      )
    ).rows;
  }

  async coachSummary(coachId: string) {
    const [counts, sessions, performance] = await Promise.all([
      this.db.query<{ assignedCount: number; upcomingCount: number; participantCount: number }>(
        `SELECT count(*) FILTER (WHERE s.status='scheduled')::int AS "assignedCount",
                count(*) FILTER (WHERE s.status='scheduled' AND s.ends_at>=now())::int AS "upcomingCount",
                coalesce(sum((SELECT count(*) FROM bookings b WHERE b.session_id=s.id AND b.status='confirmed')) FILTER (WHERE s.status='scheduled' AND s.ends_at>=now()),0)::int AS "participantCount"
         FROM class_sessions s WHERE s.coach_id=$1`,
        [coachId],
      ),
      this.db.query(
        `SELECT s.id,s.local_date::text AS "localDate",s.starts_at AS "startsAt",s.ends_at AS "endsAt",s.status,s.capacity,t.title,t.level,t.category,
                (SELECT count(*)::int FROM bookings b WHERE b.session_id=s.id AND b.status='confirmed') AS "participantCount",
                (SELECT count(*)::int FROM attendance a WHERE a.session_id=s.id AND a.present=true) AS "attendedCount"
         FROM class_sessions s
         JOIN class_types t ON t.id=s.class_type_id
         WHERE s.coach_id=$1 AND s.status='scheduled' AND s.ends_at>=now()
         ORDER BY s.starts_at ASC
         LIMIT 6`,
        [coachId],
      ),
      this.db.query<{ completedCount: number; attendedCount: number }>(
        `SELECT
          count(DISTINCT s.id) FILTER (WHERE s.ends_at < now() AND s.status IN ('scheduled', 'finished'))::int AS "completedCount",
          count(a.booking_id) FILTER (WHERE a.present = true AND a.source <> 'legacy_unknown')::int AS "attendedCount"
        FROM class_sessions s
        LEFT JOIN attendance a ON a.session_id = s.id
        WHERE s.coach_id = $1`,
        [coachId],
      ),
    ]);
    const perf = performance.rows[0] ?? { completedCount: 0, attendedCount: 0 };
    return { ...counts.rows[0], ...perf, sessions: sessions.rows };
  }

  async participants(coachId: string, sessionId: string, req?: AuthRequest) {
    const result = await this.db.transaction(async (client) => {
      const session = await client.query<SessionRow>(
        'SELECT id,coach_id,status,starts_at,ends_at FROM class_sessions WHERE id=$1 AND coach_id=$2',
        [sessionId, coachId],
      );
      if (!session.rows[0]) throw new NotFoundException('Kelas pelatih tidak ditemukan');
      if (session.rows[0].status === 'cancelled') throw new ConflictException('Sesi dibatalkan');
      await client.query(
        `SELECT id FROM app_users WHERE id IN (SELECT customer_id FROM bookings WHERE session_id=$1 AND status='confirmed') ORDER BY id FOR UPDATE`,
        [sessionId],
      );
      const retentionDays = await readPolicyHealthRetentionDays(client);
      // Jendela baca catatan kesehatan: 60 menit sebelum kelas dimulai hingga kelas berakhir.
      await client.query(
        `INSERT INTO health_snapshots (booking_id,customer_id,note,delete_after)
        SELECT b.id,b.customer_id,revision.note,s.ends_at + ($2::int * interval '1 day')
        FROM bookings b JOIN class_sessions s ON s.id=b.session_id
        JOIN LATERAL (
          SELECT r.note FROM health_profile_revisions r
          WHERE r.customer_id=b.customer_id AND r.recorded_at<=GREATEST(s.starts_at, now())
          ORDER BY r.recorded_at DESC,r.id DESC LIMIT 1
        ) revision ON true
        WHERE b.session_id=$1 AND b.status='confirmed'
          AND s.starts_at - interval '60 minutes' <= now() AND s.ends_at >= now()
        ON CONFLICT (booking_id) DO NOTHING`,
        [sessionId, retentionDays],
      );
      const found = await client.query(
        `SELECT b.id AS "bookingId",
                u.id AS "customerId",
                u.full_name AS "fullName",
                CASE WHEN u.avatar_media_id IS NOT NULL THEN '/api/v1/media/avatars/' || u.avatar_media_id ELSE NULL END AS "avatarUrl",
                CASE WHEN a.source <> 'legacy_unknown' THEN a.present ELSE NULL END AS present,
                a.recorded_at AS "recordedAt",
                EXISTS(SELECT 1 FROM lobby_check_ins l WHERE l.booking_id=b.id) AS "lobbyCheckedIn",
                lk.code AS "lockerCode",
                CASE WHEN s.starts_at - interval '60 minutes' <= now() AND s.ends_at >= now() AND hs.delete_after > now() THEN hs.note ELSE NULL END AS "healthNote",
                CASE WHEN s.starts_at - interval '60 minutes' <= now() AND s.ends_at >= now() AND hs.delete_after > now() AND hs.id IS NOT NULL THEN 'snapshot' ELSE NULL END AS "healthSource"
         FROM bookings b
         JOIN app_users u ON u.id=b.customer_id
         JOIN class_sessions s ON s.id=b.session_id
         CROSS JOIN studio st
         LEFT JOIN attendance a ON a.booking_id=b.id
         LEFT JOIN health_snapshots hs ON hs.booking_id=b.id
         LEFT JOIN locker_assignments la ON la.customer_id=u.id AND la.released_at IS NULL
           AND EXISTS (
             SELECT 1 FROM memberships mm
             WHERE mm.id=la.membership_id AND mm.customer_id=la.customer_id
               AND mm.starts_on <= (now() AT TIME ZONE st.timezone)::date
               AND mm.ends_on >= (now() AT TIME ZONE st.timezone)::date
           )
         LEFT JOIN lockers lk ON lk.id=la.locker_id
         WHERE b.session_id=$1 AND b.status='confirmed' AND st.id=1
         ORDER BY u.full_name,u.id`,
        [sessionId],
      );
      return {
        sessionId,
        startsAt: session.rows[0].starts_at,
        endsAt: session.rows[0].ends_at,
        participants: found.rows.map((row) => ({
          ...row,
          healthNote: row.healthNote ? decryptHealth(row.healthNote, row.customerId) : null,
        })),
      };
    });
    const exposedCount = result.participants.filter((p) => Boolean(p.healthNote)).length;
    if (exposedCount > 0) {
      await this.audit.record({
        actorId: coachId,
        action: 'view_health_notes',
        resourceType: 'class_session',
        resourceId: sessionId,
        metadata: { exposedParticipantCount: exposedCount },
        req,
      });
    }
    return result;
  }

  private async eligible(client: PoolClient, sessionId: string, customerId: string, coachId?: string) {
    const session = await client.query<SessionRow>(
      'SELECT id,coach_id,status,starts_at,ends_at FROM class_sessions WHERE id=$1 FOR UPDATE',
      [sessionId],
    );
    if (!session.rows[0] || (coachId && session.rows[0].coach_id !== coachId)) {
      throw new NotFoundException('Kelas tidak ditemukan');
    }
    if (session.rows[0].status === 'cancelled') throw new ConflictException('Sesi dibatalkan');
    if (Date.now() < session.rows[0].starts_at.getTime()) {
      throw new ConflictException('Absensi tersedia saat kelas dimulai');
    }
    if (coachId && Date.now() > session.rows[0].ends_at.getTime() + 24 * 60 * 60 * 1000) {
      throw new ConflictException('Batas perubahan absensi pelatih sudah lewat');
    }
    const booking = await client.query<{ id: string }>(
      `SELECT id FROM bookings WHERE session_id=$1 AND customer_id=$2 AND status='confirmed' FOR UPDATE`,
      [sessionId, customerId],
    );
    if (!booking.rows[0]) throw new NotFoundException('Peserta terdaftar tidak ditemukan');
    return booking.rows[0].id;
  }

  async mark(coachId: string, sessionId: string, customerId: string, present: boolean) {
    return this.db.transaction(async (client) => {
      const bookingId = await this.eligible(client, sessionId, customerId, coachId);
      const saved = await client.query<{ present: boolean; recorded_at: Date }>(
        `INSERT INTO attendance (session_id,customer_id,booking_id,present,recorded_by,source) VALUES ($1,$2,$3,$4,$5,'coach') ON CONFLICT (session_id,customer_id) DO UPDATE SET present=$4,recorded_by=$5,recorded_at=now(),source='coach' RETURNING present,recorded_at`,
        [sessionId, customerId, bookingId, present, coachId],
      );
      return { sessionId, customerId, present: saved.rows[0].present, recordedAt: saved.rows[0].recorded_at };
    });
  }

  async correct(adminId: string, sessionId: string, customerId: string, present: boolean, reason: string) {
    const cleaned = reason.trim();
    if (cleaned.length < 5) throw new ConflictException('Alasan koreksi minimal 5 karakter');
    return this.db.transaction(async (client) => {
      const bookingId = await this.eligible(client, sessionId, customerId);
      const previous = await client.query<{ present: boolean }>(
        'SELECT present FROM attendance WHERE session_id=$1 AND customer_id=$2 FOR UPDATE',
        [sessionId, customerId],
      );
      await client.query(
        `INSERT INTO attendance (session_id,customer_id,booking_id,present,recorded_by,source) VALUES ($1,$2,$3,$4,$5,'admin_correction') ON CONFLICT (session_id,customer_id) DO UPDATE SET present=$4,recorded_by=$5,recorded_at=now(),source='admin_correction'`,
        [sessionId, customerId, bookingId, present, adminId],
      );
      await client.query(
        `INSERT INTO attendance_corrections (session_id,customer_id,booking_id,actor_id,previous_present,new_present,reason) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [sessionId, customerId, bookingId, adminId, previous.rows[0]?.present ?? null, present, cleaned],
      );
      return {
        sessionId,
        customerId,
        present,
        previousPresent: previous.rows[0]?.present ?? null,
        reason: cleaned,
      };
    });
  }

  async corrections(sessionId: string) {
    return (
      await this.db.query(
        `SELECT c.id,c.customer_id AS "customerId",u.full_name AS "customerName",c.previous_present AS "previousPresent",c.new_present AS "newPresent",c.reason,c.corrected_at AS "correctedAt",a.full_name AS "adminName" FROM attendance_corrections c JOIN app_users u ON u.id=c.customer_id JOIN app_users a ON a.id=c.actor_id WHERE c.session_id=$1 ORDER BY c.corrected_at DESC LIMIT 100`,
        [sessionId],
      )
    ).rows;
  }

  async adminParticipants(sessionId: string) {
    const session = await this.db.query('SELECT id FROM class_sessions WHERE id=$1', [sessionId]);
    if (!session.rows[0]) throw new NotFoundException('Sesi tidak ditemukan');
    return (
      await this.db.query(
        `SELECT b.id AS "bookingId",b.customer_id AS "customerId",u.full_name AS "fullName",CASE WHEN a.source <> 'legacy_unknown' THEN a.present ELSE NULL END AS present,a.recorded_at AS "recordedAt" FROM bookings b JOIN app_users u ON u.id=b.customer_id LEFT JOIN attendance a ON a.booking_id=b.id WHERE b.session_id=$1 AND b.status='confirmed' ORDER BY u.full_name,u.id`,
        [sessionId],
      )
    ).rows;
  }

  checkInByBooking(staffId: string, bookingCode: string) {
    return checkInAtLobby(this.db, staffId, bookingCode);
  }
}
