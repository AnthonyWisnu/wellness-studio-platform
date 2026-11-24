import { ConflictException, NotFoundException } from '@nestjs/common';
import { Db } from '../shared/db';

export const LOBBY_CHECK_IN_EARLY_MINUTES = 60;

/** Memvalidasi bahwa check-in lobi hanya dicatat dalam jendela kedatangan (60 menit sebelum mulai s.d. akhir kelas). */
export function assertLobbyCheckInWindowOpen(
  startsAt: Date,
  endsAt: Date,
  timezone: string,
  now: Date = new Date(),
  contextLabel = 'kelas',
): void {
  const nowMs = now.getTime();
  const opensAtMs = startsAt.getTime() - LOBBY_CHECK_IN_EARLY_MINUTES * 60_000;
  if (nowMs < opensAtMs) {
    const opensAtLabel = new Intl.DateTimeFormat('id-ID', {
      timeZone: timezone,
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(opensAtMs));
    throw new ConflictException(
      `Belum masuk waktu check-in lobi. Check-in dibuka ${LOBBY_CHECK_IN_EARLY_MINUTES} menit sebelum ${contextLabel} dimulai (${opensAtLabel}).`,
    );
  }
  if (nowMs > endsAt.getTime()) {
    throw new ConflictException(`Sesi ${contextLabel} sudah berakhir sehingga check-in lobi tidak dapat dicatat`);
  }
}

/** Records front-desk lobby arrival separately from coach mat attendance. */
export function checkInAtLobby(db: Db, staffId: string, code: string) {
  return db.transaction(async (client) => {
    const booking = await client.query<{
      id: string;
      bookingCode: string | null;
      sessionId: string;
      customerId: string;
      status: string;
      sessionStatus: string;
      customerName: string;
      avatarUrl: string | null;
      classTitle: string;
      startsAt: Date;
      endsAt: Date;
      timezone: string;
    }>(
      `SELECT b.id, b.booking_code AS "bookingCode", b.session_id AS "sessionId",
              b.customer_id AS "customerId", b.status, s.status AS "sessionStatus",
              u.full_name AS "customerName",
              CASE WHEN u.avatar_media_id IS NOT NULL THEN '/api/v1/media/avatars/' || u.avatar_media_id ELSE NULL END AS "avatarUrl",
              t.title AS "classTitle", s.starts_at AS "startsAt", s.ends_at AS "endsAt",
              st.timezone
       FROM bookings b
       JOIN class_sessions s ON s.id = b.session_id
       JOIN class_types t ON t.id = s.class_type_id
       JOIN app_users u ON u.id = b.customer_id
       CROSS JOIN studio st
       WHERE st.id = 1 AND (b.id::text = $1 OR upper(b.booking_code) = upper($1::text))
       FOR UPDATE OF b`,
      [code],
    );
    const row = booking.rows[0];
    if (!row) throw new NotFoundException('Tiket booking tidak ditemukan');
    if (row.status !== 'confirmed' || row.sessionStatus === 'cancelled') {
      throw new ConflictException('Tiket belum aktif atau kelas dibatalkan');
    }

    const existing = await client.query<{ checked_at: Date }>(
      'SELECT checked_at FROM lobby_check_ins WHERE booking_id = $1',
      [row.id],
    );
    const alreadyCheckedIn = Boolean(existing.rows[0]);
    let recordedAt = existing.rows[0]?.checked_at;

    if (!alreadyCheckedIn) {
      assertLobbyCheckInWindowOpen(row.startsAt, row.endsAt, row.timezone);
      const inserted = await client.query<{ checked_at: Date }>(
        `INSERT INTO lobby_check_ins(booking_id, checked_by)
         VALUES($1, $2)
         ON CONFLICT(booking_id) DO NOTHING
         RETURNING checked_at`,
        [row.id, staffId],
      );
      if (inserted.rows[0]) {
        recordedAt = inserted.rows[0].checked_at;
      } else {
        const refetched = await client.query<{ checked_at: Date }>(
          'SELECT checked_at FROM lobby_check_ins WHERE booking_id = $1',
          [row.id],
        );
        recordedAt = refetched.rows[0]?.checked_at;
      }
    }

    const locker = await client.query<{ code: string }>(
      `SELECT l.code
       FROM locker_assignments a
       JOIN lockers l ON l.id = a.locker_id
       WHERE a.customer_id = $1 AND a.released_at IS NULL
       LIMIT 1`,
      [row.customerId],
    );
    return {
      success: true,
      alreadyCheckedIn,
      bookingId: row.id,
      bookingCode: row.bookingCode,
      sessionId: row.sessionId,
      customerId: row.customerId,
      customerName: row.customerName,
      avatarUrl: row.avatarUrl,
      classTitle: row.classTitle,
      startsAt: row.startsAt,
      endsAt: row.endsAt,
      recordedAt: recordedAt!,
      lockerCode: locker.rows[0]?.code ?? null,
    };
  });
}
