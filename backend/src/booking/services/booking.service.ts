import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Db } from '../../shared/db';
import { appLogger } from '../../shared/logging/app-logger';
import { StudioSettingsService } from '../../shared/studio-settings.service';
import { MailService } from '../../mail/mail.service';
import { monthlyQuota, type DateRange } from '../../membership/quota';
import { PaymentsService } from '../../payments/payments';
import type { BookingDto, BookingListFilter } from '../dto/booking.dto';
import { generateBookingCode } from '../utils/booking-code';

type SessionRow = {
  id: string;
  local_date: string;
  starts_at: Date;
  status: string;
  capacity: number;
  price_idr: number;
  level: string;
  booking_cutoff_minutes: number;
  seat_hold_minutes: number;
  monthly_class_quota: number;
  guest_schedule_days: number;
  member_schedule_days: number;
  timezone: string;
};

@Injectable()
export class BookingService {
  constructor(
    private readonly db: Db,
    private readonly payments: PaymentsService,
    private readonly studioSettings: StudioSettingsService,
    @Optional() private readonly mail?: MailService,
  ) {}

  async getOptions(customerId: string, sessionId: string) {
    return this.db.transaction(async (client) => {
      const session = await this.getSession(client, sessionId, false);
      const options = await this.eligibility(client, customerId, session);
      const wallet = await client.query<{ balance_idr: string }>(
        'SELECT balance_idr FROM wallet_accounts WHERE customer_id=$1',
        [customerId],
      );
      return { ...options, balanceIdr: Number(wallet.rows[0]?.balance_idr ?? 0) };
    });
  }

  async createBooking(customerId: string, body: BookingDto, key: string | undefined) {
    if (!key || key.length < 8 || key.length > 128) {
      throw new BadRequestException('Header Idempotency-Key wajib 8-128 karakter');
    }
    if (body.paymentChoice === 'quota' && body.useBalance) {
      throw new BadRequestException('Saldo tidak dipakai bersama jatah member');
    }
    await this.payments.expirePending(customerId);
    const created = await this.db.transaction(async (client) => {
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR NO KEY UPDATE', [customerId]);
      const prior = await client.query<{
        id: string;
        booking_code: string | null;
        session_id: string;
        status: string;
        source: string;
        price_idr: number;
        wallet_reserved_idr: number;
        gateway_due_idr: number;
        hold_expires_at: Date | null;
        order_id: string | null;
        snap_token: string | null;
        redirect_url: string | null;
      }>(
        'SELECT b.id,b.booking_code,b.session_id,b.status,b.source,b.price_idr,b.wallet_reserved_idr,b.gateway_due_idr,b.hold_expires_at,p.order_id,p.snap_token,p.redirect_url FROM bookings b LEFT JOIN payment_transactions p ON p.booking_id=b.id WHERE b.customer_id=$1 AND b.idempotency_key=$2',
        [customerId, key],
      );
      if (prior.rows[0]) {
        if (prior.rows[0].session_id !== body.sessionId) {
          throw new ConflictException('Idempotency-Key sudah dipakai untuk sesi lain');
        }
        if (prior.rows[0].source !== 'free' && prior.rows[0].source !== body.paymentChoice) {
          throw new ConflictException('Idempotency-Key sudah dipakai untuk pilihan pembayaran lain');
        }
        const b = prior.rows[0];
        return {
          id: b.id,
          bookingCode: b.booking_code,
          status: b.status,
          source: b.source,
          priceIdr: b.price_idr,
          walletReservedIdr: b.wallet_reserved_idr,
          gatewayDueIdr: b.gateway_due_idr,
          holdExpiresAt: b.hold_expires_at,
          isReplay: true,
          payment:
            b.order_id && b.status === 'pending_payment'
              ? { orderId: b.order_id, snapToken: b.snap_token, redirectUrl: b.redirect_url }
              : null,
        };
      }

      const session = await this.getSession(client, body.sessionId, true);
      const options = await this.eligibility(client, customerId, session);
      if (!options.bookable) throw new ConflictException(options.reason);
      if (options.seatsLeft <= 0) throw new ConflictException('Kelas penuh');
      const duplicate = await client.query(
        `SELECT 1 FROM bookings WHERE customer_id=$1 AND session_id=$2 AND status IN ('confirmed','pending_payment')`,
        [customerId, session.id],
      );
      if (duplicate.rowCount) throw new ConflictException('Sudah ada booking aktif pada sesi ini');

      let source: 'free' | 'quota' | 'single';
      let status: 'confirmed' | 'pending_payment';
      let walletReservedIdr = 0;
      let gatewayDueIdr = 0;

      if (session.price_idr === 0) {
        source = 'free';
        status = 'confirmed';
      } else if (body.paymentChoice === 'quota') {
        if (!options.quotaAvailable) throw new ConflictException('Jatah kelas tidak tersedia');
        source = 'quota';
        status = 'confirmed';
      } else {
        source = 'single';
        if (body.useBalance) {
          const wallet = await client.query<{ balance_idr: string }>(
            'SELECT balance_idr FROM wallet_accounts WHERE customer_id=$1 FOR UPDATE',
            [customerId],
          );
          walletReservedIdr = Math.min(Number(wallet.rows[0]?.balance_idr ?? 0), session.price_idr);
        }
        gatewayDueIdr = session.price_idr - walletReservedIdr;
        status = gatewayDueIdr > 0 ? 'pending_payment' : 'confirmed';
      }

      const prefix = await this.studioSettings.getBookingCodePrefix(client);
      const bookingCode = await generateBookingCode(client, session.local_date, prefix);
      const result = await client.query<{ id: string; holdExpiresAt: Date | null }>(
        `INSERT INTO bookings (customer_id,session_id,status,source,price_idr,wallet_reserved_idr,gateway_due_idr,hold_expires_at,idempotency_key,confirmed_at,booking_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7,CASE WHEN $3='pending_payment' THEN now()+($8::int * interval '1 minute') ELSE NULL END,$9,CASE WHEN $3='confirmed' THEN now() ELSE NULL END,$10)
         RETURNING id,hold_expires_at AS "holdExpiresAt"`,
        [
          customerId,
          session.id,
          status,
          source,
          session.price_idr,
          walletReservedIdr,
          gatewayDueIdr,
          session.seat_hold_minutes,
          key,
          bookingCode,
        ],
      );
      const bookingId = result.rows[0].id;
      if (walletReservedIdr > 0) {
        await this.payments.walletEntry(
          client,
          customerId,
          bookingId,
          -walletReservedIdr,
          'class_purchase',
          `booking:${bookingId}:initial-debit`,
        );
      }
      const payment = gatewayDueIdr > 0 ? await this.payments.createBookingIntent(client, bookingId, gatewayDueIdr) : null;
      return {
        id: bookingId,
        bookingCode,
        status,
        source,
        priceIdr: session.price_idr,
        walletReservedIdr,
        gatewayDueIdr,
        holdExpiresAt: result.rows[0].holdExpiresAt,
        isReplay: false,
        payment,
      };
    });

    const { isReplay, ...bookingResult } = created;
    if (!isReplay && bookingResult.status === 'confirmed') {
      await this.notifyBookingConfirmed(bookingResult.id);
    }

    if (bookingResult.status === 'pending_payment' && bookingResult.payment) {
      try {
        return { ...bookingResult, payment: await this.payments.prepareSnap(bookingResult.payment.orderId) };
      } catch (error) {
        appLogger.warn('BookingService', 'Gagal membuat sesi Midtrans Snap setelah booking tertahan', {
          bookingId: bookingResult.id,
          orderId: bookingResult.payment.orderId,
          walletReservedIdr: bookingResult.walletReservedIdr,
          error,
        });
        const paymentNotice =
          bookingResult.walletReservedIdr > 0
            ? 'Layanan pembayaran Midtrans sedang sibuk. Kursi dan saldo Anda sudah tersimpan sementara di Dashboard; pilih "Lanjutkan Bayar" atau klik "Batalkan" untuk mengembalikan saldo seketika.'
            : 'Layanan pembayaran Midtrans sedang sibuk. Kursi Anda sudah tertahan sementara di Dashboard; silakan pilih "Lanjutkan Bayar" sebentar lagi atau "Batalkan" jika ingin melepas kursi.';
        return {
          ...bookingResult,
          paymentGatewayUnavailable: true,
          paymentNotice,
        };
      }
    }
    return bookingResult;
  }

  private async notifyBookingConfirmed(bookingId: string): Promise<void> {
    if (!this.mail) return;
    try {
      const info = await this.db.query<{
        email: string;
        fullName: string;
        bookingCode: string | null;
        classTitle: string;
        startsAt: Date;
        studioName: string;
        timezone: string;
      }>(
        `SELECT u.email, u.full_name AS "fullName", b.booking_code AS "bookingCode",
                t.title AS "classTitle", s.starts_at AS "startsAt",
                st.name AS "studioName", st.timezone
         FROM bookings b
         JOIN app_users u ON u.id = b.customer_id
         JOIN class_sessions s ON s.id = b.session_id
         JOIN class_types t ON t.id = s.class_type_id
         CROSS JOIN studio st
         WHERE b.id = $1 AND st.id = 1`,
        [bookingId],
      );
      const row = info.rows[0];
      if (!row) return;
      await this.mail.sendBookingConfirmation({
        to: row.email,
        fullName: row.fullName,
        studioName: row.studioName,
        classTitle: row.classTitle,
        startsAt: row.startsAt,
        timezone: row.timezone,
        bookingCode: row.bookingCode || bookingId,
      });
    } catch (error) {
      appLogger.warn('BookingService', 'Notifikasi email konfirmasi booking dilewati', { bookingId, error });
    }
  }

  async listCustomerBookings(customerId: string, filter: BookingListFilter) {
    const found = await this.db.query(
      `SELECT b.id,b.booking_code AS "bookingCode",b.status,b.source,b.price_idr AS "priceIdr",
              b.wallet_reserved_idr AS "walletReservedIdr",b.gateway_due_idr AS "gatewayDueIdr",
              b.hold_expires_at AS "holdExpiresAt",b.created_at AS "createdAt",
              b.cancelled_at AS "cancelledAt",b.cancellation_origin AS "cancellationOrigin",
              b.quota_retained AS "quotaRetained",s.local_date::text AS "localDate",
              s.starts_at AS "startsAt",s.ends_at AS "endsAt",
              CASE WHEN s.status='scheduled' AND s.ends_at <= now() THEN 'finished' ELSE s.status END AS "sessionStatus",
              t.title
       FROM bookings b
       JOIN class_sessions s ON s.id=b.session_id
       JOIN class_types t ON t.id=s.class_type_id
       WHERE b.customer_id=$1
       ORDER BY b.created_at DESC LIMIT $2 OFFSET $3`,
      [customerId, filter.limit ?? 20, ((filter.page ?? 1) - 1) * (filter.limit ?? 20)],
    );
    return found.rows;
  }

  async getBookingDetail(customerId: string, bookingId: string) {
    const found = await this.db.query(
      `SELECT b.id,b.booking_code AS "bookingCode",b.session_id AS "sessionId",b.status,b.source,
              b.price_idr AS "priceIdr",b.wallet_reserved_idr AS "walletReservedIdr",
              b.gateway_due_idr AS "gatewayDueIdr",b.hold_expires_at AS "holdExpiresAt",
              b.created_at AS "createdAt",b.cancelled_at AS "cancelledAt",
              b.cancellation_origin AS "cancellationOrigin",b.quota_retained AS "quotaRetained",
              s.starts_at AS "startsAt",s.ends_at AS "endsAt",s.status AS "sessionStatus",
              COALESCE((SELECT sum(w.amount_idr) FROM wallet_entries w WHERE w.booking_id=b.id AND w.kind IN ('class_refund','reservation_release')),0)::int AS "creditedBalanceIdr",
              p.status AS "paymentStatus",
              CASE WHEN b.status='pending_payment' THEN p.snap_token ELSE NULL END AS "snapToken",
              CASE WHEN b.status='pending_payment' THEN p.redirect_url ELSE NULL END AS "redirectUrl"
       FROM bookings b
       JOIN class_sessions s ON s.id=b.session_id
       LEFT JOIN payment_transactions p ON p.booking_id=b.id
       WHERE b.id=$1 AND b.customer_id=$2`,
      [bookingId, customerId],
    );
    if (!found.rows[0]) throw new NotFoundException();
    return found.rows[0];
  }

  private async getSession(client: PoolClient, id: string, lock: boolean): Promise<SessionRow> {
    const found = await client.query<SessionRow>(
      `SELECT s.id,s.local_date::text,s.starts_at,s.status,s.capacity,s.price_idr,t.level,
              p.booking_cutoff_minutes,p.seat_hold_minutes,p.monthly_class_quota,
              p.guest_schedule_days,p.member_schedule_days,st.timezone
       FROM class_sessions s
       JOIN class_types t ON t.id=s.class_type_id
       JOIN studio_policy p ON p.studio_id=1
       JOIN studio st ON st.id=1
       WHERE s.id=$1 ${lock ? 'FOR UPDATE OF s' : ''}`,
      [id],
    );
    if (!found.rows[0]) throw new NotFoundException('Sesi tidak ditemukan');
    return found.rows[0];
  }

  private async eligibility(client: PoolClient, customerId: string, session: SessionRow) {
    const ranges = await client.query<DateRange>(
      `SELECT starts_on::text,ends_on::text FROM memberships
       WHERE customer_id=$1 AND starts_on < (date_trunc('month',$2::date) + interval '1 month')::date
         AND ends_on >= date_trunc('month',$2::date)::date`,
      [customerId, session.local_date],
    );
    const memberOnDate = ranges.rows.some((r) => r.starts_on <= session.local_date && r.ends_on >= session.local_date);
    const currentMembership = await client.query(
      'SELECT 1 FROM memberships WHERE customer_id=$1 AND starts_on <= (now() AT TIME ZONE $2)::date AND ends_on >= (now() AT TIME ZONE $2)::date LIMIT 1',
      [customerId, session.timezone],
    );
    const maxDays = currentMembership.rowCount ? session.member_schedule_days : session.guest_schedule_days;
    const window = await client.query<{ within: boolean }>(
      'SELECT $1::date >= (now() AT TIME ZONE $2)::date AND $1::date < (now() AT TIME ZONE $2)::date + $3::int AS within',
      [session.local_date, session.timezone, maxDays],
    );
    const month = session.local_date.slice(0, 7);
    const quotaTotal = monthlyQuota(session.monthly_class_quota, month, ranges.rows);
    const used = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM bookings b JOIN class_sessions s ON s.id=b.session_id
       WHERE b.customer_id=$1 AND b.source='quota' AND to_char(s.local_date,'YYYY-MM')=$2
         AND (b.status='confirmed' OR b.status='cancelled' AND b.quota_retained=true)`,
      [customerId, month],
    );
    const seats = await client.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM bookings
       WHERE session_id=$1 AND (status='confirmed' OR status='pending_payment' AND hold_expires_at>now())`,
      [session.id],
    );
    let reason: string | null = null;
    if (session.status !== 'scheduled') reason = 'Sesi tidak aktif';
    else if (!window.rows[0].within) reason = 'Di luar jendela jadwal';
    else if (Date.now() >= session.starts_at.getTime() - session.booking_cutoff_minutes * 60000) reason = 'Booking sudah ditutup';
    else if (session.level !== 'beginner' && !memberOnDate) reason = 'Tingkat ini memerlukan paket aktif pada tanggal sesi';
    return {
      bookable: !reason,
      reason,
      seatsLeft: session.capacity - seats.rows[0].count,
      memberOnDate,
      quotaTotal,
      quotaUsed: used.rows[0].count,
      quotaAvailable: session.price_idr > 0 && memberOnDate && used.rows[0].count < quotaTotal,
      singlePriceIdr: session.price_idr,
    };
  }
}
