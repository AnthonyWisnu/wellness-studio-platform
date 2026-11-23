import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { Db } from '../shared/db';
import { StudioSettingsService } from '../shared/studio-settings.service';
import { readActiveConsentVersions } from '../legal/legal.service';
import { type AuthRequest, validateSessionActor } from '../shared/security';
import { notDeletedSql, type ArchiveFilterMode } from '../shared/utils/soft-delete';
import type { CreateEventDto, RegisterEventDto } from './events.dto';
import { EventsAdminService } from './services/events-admin.service';

const CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomCode(length = 4): string {
  const bytes = randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CHARS[bytes[i] % CHARS.length];
  }
  return code;
}

@Injectable()
export class EventsService {
  constructor(
    private readonly db: Db,
    private readonly admin: EventsAdminService,
    private readonly studioSettings: StudioSettingsService,
  ) {}

  async listPublic() {
    const res = await this.db.query(
      `SELECT e.id, e.slug, e.title, e.description, e.location_name AS "locationName",
              e.location_address AS "locationAddress", e.location_maps_url AS "locationMapsUrl",
              e.start_date::text AS "startDate",
              e.end_date::text AS "endDate", e.status, e.banner_media_id AS "bannerMediaId",
              CASE WHEN e.banner_media_id IS NOT NULL THEN '/api/v1/public/media/' || e.banner_media_id ELSE NULL END AS "bannerUrl",
              (SELECT count(*)::int FROM event_activities a WHERE a.event_id=e.id) AS "activityCount",
              (SELECT count(*)::int FROM event_registrations r WHERE r.event_id=e.id AND (r.status IN ('registered','attended') OR (r.status='pending_payment' AND r.hold_expires_at>now()))) AS "totalRegistered"
       FROM community_events e
       WHERE e.status = 'published' AND ${notDeletedSql('e')} AND e.end_date >= (now() AT TIME ZONE (SELECT timezone FROM studio WHERE id=1))::date
       ORDER BY e.start_date ASC`,
    );
    return res.rows;
  }

  async getPublic(slug: string, includeDraft = false) {
    const eventRes = await this.db.query(
      `SELECT e.id, e.slug, e.title, e.description, e.location_name AS "locationName",
              e.location_address AS "locationAddress", e.location_maps_url AS "locationMapsUrl",
              e.start_date::text AS "startDate",
              e.end_date::text AS "endDate", e.status, e.banner_media_id AS "bannerMediaId",
              CASE WHEN e.banner_media_id IS NOT NULL THEN '/api/v1/public/media/' || e.banner_media_id ELSE NULL END AS "bannerUrl"
       FROM community_events e
       WHERE e.slug = $1 AND ${notDeletedSql('e')} AND ($2::boolean OR e.status = 'published')`,
      [slug, includeDraft],
    );
    if (!eventRes.rows[0]) throw new NotFoundException('Event komunitas tidak ditemukan');
    const event = eventRes.rows[0];

    const activitiesRes = await this.db.query(
      `SELECT a.id, a.title, a.category, a.coach_name AS "coachName",
              a.class_type_id AS "classTypeId", a.coach_id AS "coachId",
              a.is_guest_coach AS "isGuestCoach", a.guest_coach_name AS "guestCoachName",
              a.local_date::text AS "localDate", a.start_time AS "startTime", a.end_time AS "endTime", a.capacity,
              a.price_idr AS "priceIdr",
              a.capacity - (SELECT count(*)::int FROM event_registrations r WHERE r.activity_id=a.id AND (r.status IN ('registered','attended') OR (r.status='pending_payment' AND r.hold_expires_at>now()))) AS "seatsLeft"
       FROM event_activities a
       WHERE a.event_id = $1
       ORDER BY a.local_date ASC, a.start_time ASC`,
      [event.id],
    );
    return { ...event, activities: activitiesRes.rows };
  }

  async register(slug: string, dto: RegisterEventDto, explicitCustomerId?: string, req?: AuthRequest) {
    let customerId = explicitCustomerId;
    if (customerId === undefined && req?.session?.userId) {
      const validated = await validateSessionActor(this.db, req);
      if (
        validated.status === 'ok' &&
        validated.actor.role === 'customer' &&
        !validated.actor.password_change_required
      ) {
        customerId = validated.actor.id;
      }
    }
    const ip = req?.ip ? String(req.ip).slice(0, 64) : null;
    const ua = typeof req?.headers?.['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : null;
    return this.db.transaction(async (client) => {
      const eventRes = await client.query<{ id: string; status: string; ended: boolean }>(
        `SELECT e.id, e.status, e.end_date < (now() AT TIME ZONE s.timezone)::date AS ended
         FROM community_events e
         CROSS JOIN studio s
         WHERE e.slug = $1 AND ${notDeletedSql('e')} AND s.id = 1
         FOR SHARE OF e`,
        [slug],
      );
      if (!eventRes.rows[0] || eventRes.rows[0].status !== 'published' || eventRes.rows[0].ended) {
        throw new NotFoundException('Event tidak aktif atau tidak ditemukan');
      }
      const eventId = eventRes.rows[0].id;

      const actRes = await client.query<{ id: string; capacity: number; title: string; price_idr: number; open: boolean }>(
        `SELECT a.id, a.capacity, a.title, a.price_idr,
                ((a.local_date + a.start_time::time) AT TIME ZONE s.timezone) > now() AS open
         FROM event_activities a
         CROSS JOIN studio s
         WHERE a.id = $1 AND a.event_id = $2 AND s.id = 1
         FOR UPDATE OF a`,
        [dto.activityId, eventId],
      );
      if (!actRes.rows[0]) throw new NotFoundException('Sesi kegiatan event tidak ditemukan');
      const activity = actRes.rows[0];
      if (!activity.open) throw new ConflictException('Pendaftaran kegiatan telah ditutup');
      if (activity.price_idr > 0) {
        throw new BadRequestException('Masuk ke akun pelanggan untuk membayar kegiatan ini');
      }

      const regCountRes = await client.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM event_registrations WHERE activity_id=$1 AND (status IN ('registered','attended') OR (status='pending_payment' AND hold_expires_at>now()))",
        [activity.id],
      );
      if (regCountRes.rows[0].count >= activity.capacity) {
        throw new BadRequestException('Kapasitas untuk kegiatan ini sudah penuh');
      }

      const guestEmail = dto.guestEmail.trim().toLowerCase();
      const dupCheck = await client.query(
        "SELECT 1 FROM event_registrations WHERE activity_id=$1 AND guest_email=$2 AND (status IN ('registered','attended') OR (status='pending_payment' AND hold_expires_at>now()))",
        [activity.id, guestEmail],
      );
      if (dupCheck.rowCount && dupCheck.rowCount > 0) {
        throw new ConflictException('Email ini sudah terdaftar pada kegiatan yang sama');
      }

      const prefix = await this.studioSettings.getBookingCodePrefix(client);
      const now = new Date();
      const yy = String(now.getFullYear()).slice(2);
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const ticketCode = `${prefix}-EVT-${yy}${mm}${dd}-${randomCode(4)}`;

      const inserted = await client.query<{ id: string; access_token: string }>(
        `INSERT INTO event_registrations
         (event_id, activity_id, customer_id, guest_name, guest_email, guest_phone, ticket_code, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'registered')
         RETURNING id, access_token`,
        [eventId, activity.id, customerId ?? null, dto.guestName.trim(), guestEmail, dto.guestPhone?.trim() ?? '', ticketCode],
      );

      const consentVersions = await readActiveConsentVersions(client);
      await client.query(
        `INSERT INTO user_consents (user_id, guest_email, document_type, document_version, ip_address, user_agent)
         VALUES ($1, $2, 'terms', $3, $5, $6), ($1, $2, 'privacy', $4, $5, $6)`,
        [customerId ?? null, customerId ? null : guestEmail, consentVersions.terms, consentVersions.privacy, ip, ua],
      );

      return {
        id: inserted.rows[0].id,
        ticketCode,
        ticketAccessToken: inserted.rows[0].access_token,
        guestName: dto.guestName.trim(),
        guestEmail,
        activityTitle: activity.title,
        status: 'registered',
      };
    });
  }

  async getTicket(accessToken: string) {
    if (!/^[a-f0-9]{64}$/.test(accessToken)) throw new NotFoundException('Tiket event tidak ditemukan');
    const res = await this.db.query(
      `SELECT r.id, r.ticket_code AS "ticketCode", r.guest_name AS "guestName",
              r.status, r.created_at AS "createdAt",
              e.title AS "eventTitle", e.location_name AS "locationName",
              e.location_address AS "locationAddress", e.location_maps_url AS "locationMapsUrl",
              e.start_date::text AS "startDate", a.local_date::text AS "localDate",
              a.title AS "activityTitle", a.start_time AS "startTime", a.end_time AS "endTime"
       FROM event_registrations r
       JOIN community_events e ON e.id = r.event_id
       JOIN event_activities a ON a.id = r.activity_id
       WHERE r.access_token = $1 AND r.status IN ('registered', 'attended')`,
      [accessToken],
    );
    if (!res.rows[0]) throw new NotFoundException('Tiket event tidak ditemukan');
    return res.rows[0];
  }

  listAdmin(archived: ArchiveFilterMode = 'active') {
    return this.admin.listAdmin(archived);
  }
  createEvent(dto: CreateEventDto) {
    return this.admin.createEvent(dto);
  }
  updateEvent(id: string, dto: CreateEventDto, actorId?: string, req?: AuthRequest) {
    return this.admin.updateEvent(id, dto, actorId, req);
  }
  deleteEvent(id: string, actorId?: string, req?: AuthRequest) {
    return this.admin.deleteEvent(id, actorId, req);
  }
  restoreEvent(id: string, actorId?: string, req?: AuthRequest) {
    return this.admin.restoreEvent(id, actorId, req);
  }
  listRegistrations(eventId: string) {
    return this.admin.listRegistrations(eventId);
  }
  checkIn(regId: string) {
    return this.admin.checkIn(regId);
  }
  listCoach(coachId: string) {
    return this.admin.listCoach(coachId);
  }
}
