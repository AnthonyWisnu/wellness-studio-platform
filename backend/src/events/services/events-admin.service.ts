import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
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
import { assertLobbyCheckInWindowOpen } from '../../attendance/lobby-check-in';
import type { CreateEventDto } from '../events.dto';
import { saveEventActivities, validateEventSchedule } from '../event-activities';
import { EventCheckoutService } from '../event-checkout.service';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 100);
}

/** Layanan manajemen admin dan jadwal pelatih untuk event komunitas. */
@Injectable()
export class EventsAdminService {
  constructor(
    private readonly db: Db,
    private readonly checkout: EventCheckoutService,
    private readonly audit: AuditService,
  ) {}

  async listAdmin(archived: ArchiveFilterMode = 'active') {
    const res = await this.db.query(
      `SELECT e.id, e.slug, e.title, e.description, e.location_name AS "locationName",
              e.location_address AS "locationAddress", e.location_maps_url AS "locationMapsUrl",
              e.start_date::text AS "startDate",
              e.end_date::text AS "endDate", e.status, e.banner_media_id AS "bannerMediaId",
              e.created_at AS "createdAt", e.deleted_at AS "deletedAt",
              (SELECT count(*)::int FROM event_activities a WHERE a.event_id=e.id) AS "activityCount",
              (SELECT count(*)::int FROM event_registrations r WHERE r.event_id=e.id AND (r.status IN ('registered','attended') OR (r.status='pending_payment' AND r.hold_expires_at>now()))) AS "totalRegistered"
       FROM community_events e
       WHERE ${archiveFilterSql(archived, 'e')}
       ORDER BY e.start_date DESC`,
    );
    return res.rows;
  }

  async createEvent(dto: CreateEventDto) {
    validateEventSchedule(dto);
    const slug = (dto.slug ? slugify(dto.slug) : slugify(dto.title)) || `event-${Date.now()}`;
    try {
      return await this.db.transaction(async (client) => {
        if (dto.bannerMediaId) {
          const media = await client.query("SELECT 1 FROM media_assets WHERE id=$1 AND purpose='public' FOR SHARE", [
            dto.bannerMediaId,
          ]);
          if (!media.rowCount) {
            throw new BadRequestException('Gambar banner tidak ditemukan pada pustaka media publik');
          }
        }
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO community_events
           (slug, title, description, location_name, location_address, location_maps_url, start_date, end_date, status, banner_media_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
           RETURNING id`,
          [
            slug,
            dto.title.trim(),
            dto.description?.trim() ?? '',
            dto.locationName.trim(),
            dto.locationAddress?.trim() ?? '',
            dto.locationMapsUrl?.trim() ?? '',
            dto.startDate,
            dto.endDate,
            dto.status ?? 'published',
            dto.bannerMediaId ?? null,
          ],
        );
        const eventId = inserted.rows[0].id;
        await saveEventActivities(client, eventId, dto.activities, dto.startDate === dto.endDate ? dto.startDate : undefined);
        return { id: eventId, slug };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('Slug event sudah digunakan oleh event aktif lain');
      }
      throw error;
    }
  }

  async updateEvent(id: string, dto: CreateEventDto, actorId?: string, req?: AuthRequest) {
    validateEventSchedule(dto);
    return this.db.transaction(async (client) => {
      const probe = await client.query<{ id: string; start_date: string; end_date: string; status: string }>(
        `SELECT id, start_date::text, end_date::text, status FROM community_events WHERE id=$1 AND ${notDeletedSql()} FOR UPDATE`,
        [id],
      );
      if (!probe.rows[0]) throw new NotFoundException('Event tidak ditemukan');

      const registered = await client.query('SELECT 1 FROM event_registrations WHERE event_id=$1 LIMIT 1', [id]);
      if (registered.rowCount && (probe.rows[0].start_date !== dto.startDate || probe.rows[0].end_date !== dto.endDate)) {
        throw new ConflictException('Tanggal event yang memiliki peserta tidak dapat diubah');
      }
      if (dto.bannerMediaId) {
        const media = await client.query("SELECT 1 FROM media_assets WHERE id=$1 AND purpose='public' FOR SHARE", [
          dto.bannerMediaId,
        ]);
        if (!media.rowCount) {
          throw new BadRequestException('Gambar banner tidak ditemukan pada pustaka media publik');
        }
      }

      await client.query(
        `UPDATE community_events
         SET title=$1, description=$2, location_name=$3, location_address=$4, location_maps_url=$5,
             start_date=$6, end_date=$7, status=$8, banner_media_id=$9, updated_at=now()
         WHERE id=$10`,
        [
          dto.title.trim(),
          dto.description?.trim() ?? '',
          dto.locationName.trim(),
          dto.locationAddress?.trim() ?? '',
          dto.locationMapsUrl?.trim() ?? '',
          dto.startDate,
          dto.endDate,
          dto.status ?? 'published',
          dto.bannerMediaId ?? null,
          id,
        ],
      );

      await saveEventActivities(client, id, dto.activities, dto.startDate === dto.endDate ? dto.startDate : undefined);

      if (dto.status === 'cancelled') {
        await this.checkout.refundCancelled(client, id);
        await this.audit.record(
          {
            actorId: actorId ?? null,
            action: 'cancel_event',
            resourceType: 'community_event',
            resourceId: id,
            metadata: { title: dto.title.trim() },
            req,
          },
          client,
        );
      }

      return { id, updated: true };
    });
  }

  async deleteEvent(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      const event = await client.query<{ id: string; title: string; status: string; active_window: boolean }>(
        `SELECT e.id, e.title, e.status,
                (e.end_date >= (now() AT TIME ZONE st.timezone)::date) AS active_window
         FROM community_events e
         CROSS JOIN studio st
         WHERE e.id = $1 AND ${notDeletedSql('e')} AND st.id = 1
         FOR UPDATE OF e`,
        [id],
      );
      if (!event.rows[0]) throw new NotFoundException('Event tidak ditemukan');
      const pendingReg = await client.query(
        `SELECT 1 FROM event_registrations
         WHERE event_id = $1 AND status = 'pending_payment' AND hold_expires_at > now()
         LIMIT 1`,
        [id],
      );
      if (pendingReg.rowCount) {
        throw new ConflictException('Event masih memiliki transaksi pendaftaran yang menunggu pembayaran');
      }
      if (event.rows[0].status !== 'cancelled' && event.rows[0].active_window) {
        const activeReg = await client.query(
          `SELECT 1 FROM event_registrations
           WHERE event_id = $1 AND status = 'registered'
           LIMIT 1`,
          [id],
        );
        if (activeReg.rowCount) {
          throw new ConflictException(
            'Event aktif yang masih memiliki peserta terdaftar tidak dapat diarsipkan. Batalkan event terlebih dahulu agar pengembalian dana diproses.',
          );
        }
      }
      await softDeleteEntity(client, {
        entity: 'community_events',
        id,
        actorId,
        audit: this.audit,
        req,
        metadata: { title: event.rows[0].title, status: event.rows[0].status },
      });
      return { ok: true, deleted: true, archived: true, id };
    });
  }

  async restoreEvent(id: string, actorId?: string, req?: AuthRequest) {
    return this.db.transaction(async (client) => {
      await restoreEntity(client, { entity: 'community_events', id, actorId, audit: this.audit, req });
      return { restored: true, id };
    });
  }

  async listRegistrations(eventId: string) {
    const res = await this.db.query(
      `SELECT r.id, r.ticket_code AS "ticketCode", r.guest_name AS "guestName",
              r.guest_email AS "guestEmail", r.guest_phone AS "guestPhone",
              r.status, r.attended_at AS "attendedAt", r.created_at AS "createdAt",
              a.title AS "activityTitle", a.start_time AS "startTime", a.end_time AS "endTime",
              COALESCE(a.local_date, e.start_date)::text AS "localDate",
              ((COALESCE(a.local_date, e.start_date) + a.start_time::time) AT TIME ZONE st.timezone) AS "activityStartsAt",
              ((COALESCE(a.local_date, e.start_date) + a.end_time::time) AT TIME ZONE st.timezone) AS "activityEndsAt",
              st.timezone
       FROM event_registrations r
       JOIN event_activities a ON a.id = r.activity_id
       JOIN community_events e ON e.id = r.event_id
       CROSS JOIN studio st
       WHERE r.event_id = $1 AND st.id = 1
       ORDER BY r.created_at DESC`,
      [eventId],
    );
    return res.rows;
  }

  async checkIn(regId: string) {
    const cleanCode = regId.trim();
    return this.db.transaction(async (client) => {
      const found = await client.query<{
        id: string;
        ticketCode: string;
        guestName: string;
        status: string;
        attendedAt: Date | null;
        eventStatus: string;
        eventDeletedAt: Date | null;
        startsAt: Date | null;
        endsAt: Date | null;
        timezone: string;
      }>(
        `SELECT r.id, r.ticket_code AS "ticketCode", r.guest_name AS "guestName",
                r.status, r.attended_at AS "attendedAt",
                e.status AS "eventStatus", e.deleted_at AS "eventDeletedAt",
                CASE WHEN COALESCE(a.local_date, e.start_date) IS NOT NULL
                  THEN ((COALESCE(a.local_date, e.start_date) + a.start_time::time) AT TIME ZONE st.timezone)
                  ELSE NULL END AS "startsAt",
                CASE WHEN COALESCE(a.local_date, e.start_date) IS NOT NULL
                  THEN ((COALESCE(a.local_date, e.start_date) + a.end_time::time) AT TIME ZONE st.timezone)
                  ELSE NULL END AS "endsAt",
                st.timezone
         FROM event_registrations r
         JOIN event_activities a ON a.id = r.activity_id
         JOIN community_events e ON e.id = r.event_id
         CROSS JOIN studio st
         WHERE st.id = 1 AND (r.id::text = $1 OR upper(r.ticket_code) = upper($1::text))
         FOR UPDATE OF r`,
        [cleanCode],
      );
      const row = found.rows[0];
      if (!row) throw new NotFoundException('Registrasi peserta tidak ditemukan');
      if (row.eventDeletedAt || row.eventStatus === 'cancelled' || row.eventStatus === 'draft') {
        throw new ConflictException('Event tidak aktif atau belum dipublikasikan sehingga check-in belum tersedia');
      }
      if (row.status === 'attended') {
        return { id: row.id, ticketCode: row.ticketCode, guestName: row.guestName, status: row.status };
      }
      if (row.status !== 'registered') {
        throw new ConflictException('Hanya tiket peserta terdaftar yang dapat ditandai hadir');
      }
      if (!row.startsAt || !row.endsAt) {
        throw new ConflictException('Jadwal kegiatan event belum ditetapkan sehingga check-in belum dibuka');
      }
      assertLobbyCheckInWindowOpen(
        new Date(row.startsAt),
        new Date(row.endsAt),
        row.timezone,
        new Date(),
        'kegiatan event',
      );
      const updated = await client.query<{ id: string; ticketCode: string; guestName: string; status: string }>(
        `UPDATE event_registrations
         SET status='attended', attended_at=COALESCE(attended_at, now())
         WHERE id=$1
         RETURNING id, ticket_code AS "ticketCode", guest_name AS "guestName", status`,
        [row.id],
      );
      return updated.rows[0];
    });
  }

  async listCoach(coachId: string) {
    const res = await this.db.query(
      `SELECT e.id, e.slug, e.title, e.description, e.location_name AS "locationName",
              e.location_address AS "locationAddress", e.location_maps_url AS "locationMapsUrl",
              e.start_date::text AS "startDate",
              e.end_date::text AS "endDate", e.status, e.banner_media_id AS "bannerMediaId",
              CASE WHEN e.banner_media_id IS NOT NULL THEN '/api/v1/public/media/' || e.banner_media_id ELSE NULL END AS "bannerUrl",
              a.id AS "activityId", a.title AS "activityTitle", a.category AS "activityCategory",
              a.local_date::text AS "localDate", a.start_time AS "startTime", a.end_time AS "endTime", a.capacity,
              (SELECT count(*)::int FROM event_registrations r WHERE r.activity_id=a.id AND (r.status IN ('registered','attended') OR (r.status='pending_payment' AND r.hold_expires_at>now()))) AS "registeredCount"
       FROM event_activities a
       JOIN community_events e ON e.id = a.event_id
       WHERE a.coach_id = $1
         AND e.status IN ('published', 'completed')
       ORDER BY e.start_date ASC, a.start_time ASC`,
      [coachId],
    );
    return res.rows;
  }
}
