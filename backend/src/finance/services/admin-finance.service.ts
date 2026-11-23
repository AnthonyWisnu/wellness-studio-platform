import { BadRequestException, Injectable, NotFoundException, Optional, ServiceUnavailableException } from '@nestjs/common';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import type { AuthRequest } from '../../shared/security';
import { escapeLike } from '../../shared/validators/input-helpers';
import type { DatedPageFilter, SearchPageFilter } from '../../shared/dto/pagination.dto';
import { PaymentsService } from '../../payments/payments';
import type { BookingFilter, LedgerFilter, PaymentFilter } from '../dto/finance-filter.dto';
import {
  buildPaymentsCsv,
  MAX_PAYMENT_EXPORT_ROWS,
  type PaymentExportRow,
} from '../utils/csv';

export type FinanceExportResult = {
  body: string | Buffer;
  contentType: string;
  extension: 'csv' | 'xlsx';
  filenamePrefix: string;
  truncated: boolean;
  rowCount: number;
  limit: number;
  timezone: string;
};

export type PaymentsCsvExportResult = {
  csv: string;
  truncated: boolean;
  rowCount: number;
  limit: number;
  timezone: string;
};

const ORDER_ID_PATTERN = /^[A-Za-z0-9_-]{6,80}$/;

function pageOf(filter: SearchPageFilter) {
  return { page: filter.page ?? 1, limit: filter.limit ?? 20 };
}

export function validateDateRange(filter: Pick<DatedPageFilter, 'from' | 'to'>) {
  if (filter.from && filter.to && filter.from > filter.to) {
    throw new BadRequestException('Tanggal awal tidak boleh setelah tanggal akhir');
  }
  return [filter.from ?? null, filter.to ?? null] as const;
}

function parseNeedsReview(value?: string): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

@Injectable()
export class AdminFinanceService {
  constructor(
    private readonly db: Db,
    @Optional() private readonly payments?: PaymentsService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  bookingsWhereClause(): string {
    return `FROM bookings b JOIN app_users u ON u.id=b.customer_id
      JOIN class_sessions s ON s.id=b.session_id JOIN class_types t ON t.id=s.class_type_id
      LEFT JOIN payment_transactions p ON p.booking_id=b.id
      WHERE ($1::text IS NULL OR u.full_name ILIKE '%'||$1||'%' ESCAPE '\\' OR u.email::text ILIKE '%'||$1||'%' ESCAPE '\\' OR COALESCE(p.order_id,'') ILIKE '%'||$1||'%' ESCAPE '\\')
        AND ($2::text IS NULL OR b.status=$2) AND ($3::date IS NULL OR s.local_date >= $3::date)
        AND ($4::date IS NULL OR s.local_date <= $4::date)`;
  }

  bookingFilterValues(filter: BookingFilter) {
    const [from, to] = validateDateRange(filter);
    return [filter.q?.trim() ? escapeLike(filter.q.trim()) : null, filter.status ?? null, from, to];
  }

  async listBookings(filter: BookingFilter) {
    const { page, limit } = pageOf(filter);
    const values = this.bookingFilterValues(filter);
    const where = this.bookingsWhereClause();
    const [total, rows] = await Promise.all([
      this.db.query<{
        count: number;
        confirmedRevenueIdr?: string;
        confirmedCount?: number;
        pendingCount?: number;
        cancelledCount?: number;
      }>(
        `SELECT
           count(*)::int AS count,
           COALESCE(SUM(b.price_idr) FILTER (WHERE b.status='confirmed'), 0)::text AS "confirmedRevenueIdr",
           COUNT(*) FILTER (WHERE b.status='confirmed')::int AS "confirmedCount",
           COUNT(*) FILTER (WHERE b.status='pending_payment')::int AS "pendingCount",
           COUNT(*) FILTER (WHERE b.status='cancelled')::int AS "cancelledCount"
         ${where}`,
        values,
      ),
      this.db.query(
        `SELECT b.id,b.customer_id AS "customerId",u.full_name AS "customerName",u.email AS "customerEmail",
          b.status,b.source,b.price_idr AS "priceIdr",b.wallet_reserved_idr AS "walletReservedIdr",
          b.gateway_due_idr AS "gatewayDueIdr",b.hold_expires_at AS "holdExpiresAt",b.created_at AS "createdAt",
          b.cancelled_at AS "cancelledAt",b.cancellation_origin AS "cancellationOrigin",b.quota_retained AS "quotaRetained",
          s.id AS "sessionId",s.local_date::text AS "localDate",s.starts_at AS "startsAt",t.title,
          p.status AS "paymentStatus",p.order_id AS "orderId" ${where}
          ORDER BY b.created_at DESC,b.id DESC LIMIT $5 OFFSET $6`,
        [...values, limit, (page - 1) * limit],
      ),
    ]);
    const agg = total.rows[0];
    return {
      items: rows.rows,
      page,
      limit,
      total: agg.count,
      summary: {
        confirmedRevenueIdr: Number(agg.confirmedRevenueIdr || 0),
        confirmedCount: Number(agg.confirmedCount ?? rows.rows.filter((r) => r.status === 'confirmed').length),
        pendingCount: Number(agg.pendingCount ?? 0),
        cancelledCount: Number(agg.cancelledCount ?? 0),
      },
    };
  }

  paymentsWhereClause(): string {
    return `FROM payment_transactions p LEFT JOIN bookings b ON b.id=p.booking_id
      LEFT JOIN class_sessions s ON s.id=b.session_id LEFT JOIN class_types t ON t.id=s.class_type_id
      LEFT JOIN package_purchases pp ON pp.id=p.package_purchase_id
      LEFT JOIN package_options po ON po.id=pp.package_option_id
      LEFT JOIN event_registrations er ON er.id=p.event_registration_id
      LEFT JOIN event_activities ea ON ea.id=er.activity_id
      LEFT JOIN app_users u ON u.id=COALESCE(b.customer_id,pp.customer_id,er.customer_id)
      CROSS JOIN studio st WHERE st.id=1
        AND ($1::text IS NULL
          OR COALESCE(u.full_name, er.guest_name, '') ILIKE '%'||$1||'%' ESCAPE '\\'
          OR COALESCE(u.email::text, er.guest_email::text, '') ILIKE '%'||$1||'%' ESCAPE '\\'
          OR p.order_id ILIKE '%'||$1||'%' ESCAPE '\\')
        AND ($2::text IS NULL OR p.status=$2)
        AND ($3::text IS NULL OR ($3='class' AND p.booking_id IS NOT NULL) OR ($3='package' AND p.package_purchase_id IS NOT NULL) OR ($3='event' AND p.event_registration_id IS NOT NULL))
        AND ($4::date IS NULL OR (p.created_at AT TIME ZONE st.timezone)::date >= $4::date)
        AND ($5::date IS NULL OR (p.created_at AT TIME ZONE st.timezone)::date <= $5::date)
        AND ($6::boolean IS NULL OR p.needs_finance_review = $6)`;
  }

  paymentFilterValues(filter: PaymentFilter) {
    const [from, to] = validateDateRange(filter);
    return [
      filter.q?.trim() ? escapeLike(filter.q.trim()) : null,
      filter.status ?? null,
      filter.kind ?? null,
      from,
      to,
      parseNeedsReview(filter.needsReview),
    ];
  }

  async listPayments(filter: PaymentFilter) {
    const { page, limit } = pageOf(filter);
    const values = this.paymentFilterValues(filter);
    const where = this.paymentsWhereClause();
    const [total, rows] = await Promise.all([
      this.db.query<{
        count: number;
        cleanRevenueIdr?: string;
        cleanCount?: number;
        pendingCount?: number;
        reviewCount?: number;
        reviewAmountIdr?: string;
      }>(
        `SELECT
           count(*)::int AS count,
           COALESCE(SUM(p.gross_amount_idr) FILTER (WHERE p.status = 'success' AND p.needs_finance_review = false), 0)::text AS "cleanRevenueIdr",
           COUNT(*) FILTER (WHERE p.status = 'success' AND p.needs_finance_review = false)::int AS "cleanCount",
           COUNT(*) FILTER (WHERE p.status = 'pending')::int AS "pendingCount",
           COUNT(*) FILTER (WHERE p.needs_finance_review = true)::int AS "reviewCount",
           COALESCE(SUM(p.gross_amount_idr) FILTER (WHERE p.needs_finance_review = true), 0)::text AS "reviewAmountIdr"
         ${where}`,
        values,
      ),
      this.db.query(
        `SELECT p.id,p.order_id AS "orderId",p.gross_amount_idr AS "grossAmountIdr",p.status,
          p.provider_status AS "providerStatus",p.needs_finance_review AS "needsFinanceReview",p.review_note AS "reviewNote",
          p.created_at AS "createdAt",p.updated_at AS "updatedAt",
          p.booking_id AS "bookingId",p.package_purchase_id AS "packagePurchaseId",p.event_registration_id AS "eventRegistrationId",
          CASE WHEN p.booking_id IS NOT NULL THEN 'class' WHEN p.event_registration_id IS NOT NULL THEN 'event' ELSE 'package' END AS kind,
          u.id AS "customerId",
          COALESCE(u.full_name, er.guest_name, 'Pelanggan') AS "customerName",
          COALESCE(u.email::text, er.guest_email::text, '-') AS "customerEmail",
          COALESCE(t.title,ea.title) AS "classTitle",COALESCE(s.local_date,ea.local_date)::text AS "localDate",pp.amount_idr AS "packageAmountIdr",
          COALESCE(pp.duration_months,po.duration_months) AS "durationMonths" ${where}
          ORDER BY p.created_at DESC,p.id DESC LIMIT $7 OFFSET $8`,
        [...values, limit, (page - 1) * limit],
      ),
    ]);
    const agg = total.rows[0];
    return {
      items: rows.rows,
      page,
      limit,
      total: agg.count,
      summary: {
        cleanRevenueIdr: Number(agg.cleanRevenueIdr || 0),
        cleanCount: Number(agg.cleanCount || 0),
        pendingCount: Number(agg.pendingCount || 0),
        reviewCount: Number(agg.reviewCount || 0),
        reviewAmountIdr: Number(agg.reviewAmountIdr || 0),
      },
    };
  }

  async exportPaymentsCsv(filter: PaymentFilter): Promise<PaymentsCsvExportResult> {
    const values = this.paymentFilterValues(filter);
    const where = this.paymentsWhereClause();
    const [tzRow, rows] = await Promise.all([
      this.db.query<{ timezone: string }>("SELECT coalesce(timezone, 'Asia/Makassar') AS timezone FROM studio WHERE id=1"),
      this.db.query<PaymentExportRow>(
        `SELECT p.order_id AS "orderId", p.gross_amount_idr AS "grossAmountIdr", p.status,
                p.provider_status AS "providerStatus",
                p.needs_finance_review AS "needsFinanceReview",
                p.review_note AS "reviewNote",
                p.created_at AS "createdAt",
                CASE WHEN p.booking_id IS NOT NULL THEN 'Kelas' WHEN p.event_registration_id IS NOT NULL THEN 'Event' ELSE 'Paket Membership' END AS kind,
                COALESCE(u.full_name, er.guest_name, 'Pelanggan') AS "customerName",
                COALESCE(u.email::text, er.guest_email::text, '-') AS "customerEmail",
                COALESCE(t.title, ea.title, 'Membership ' || COALESCE(pp.duration_months::text, po.duration_months::text, '-') || ' Bulan') AS "itemName"
         ${where}
         ORDER BY p.created_at DESC, p.id DESC LIMIT $7`,
        [...values, MAX_PAYMENT_EXPORT_ROWS + 1],
      ),
    ]);
    const timezone = tzRow.rows[0]?.timezone || 'Asia/Makassar';
    const truncated = rows.rows.length > MAX_PAYMENT_EXPORT_ROWS;
    const exportRows = truncated ? rows.rows.slice(0, MAX_PAYMENT_EXPORT_ROWS) : rows.rows;
    return {
      csv: buildPaymentsCsv(exportRows, timezone),
      truncated,
      rowCount: exportRows.length,
      limit: MAX_PAYMENT_EXPORT_ROWS,
      timezone,
    };
  }

  async syncPaymentOrder(orderId: string, actorId: string, req?: AuthRequest) {
    const trimmed = orderId.trim();
    if (!ORDER_ID_PATTERN.test(trimmed)) {
      throw new BadRequestException('Format Order ID tidak valid');
    }
    const existing = await this.db.query<{
      id: string;
      status: string;
      providerStatus: string | null;
      needsFinanceReview: boolean;
      customerId: string | null;
    }>(
      `SELECT p.id, p.status, p.provider_status AS "providerStatus",
              p.needs_finance_review AS "needsFinanceReview",
              COALESCE(b.customer_id, pp.customer_id, er.customer_id) AS "customerId"
       FROM payment_transactions p
       LEFT JOIN bookings b ON b.id = p.booking_id
       LEFT JOIN package_purchases pp ON pp.id = p.package_purchase_id
       LEFT JOIN event_registrations er ON er.id = p.event_registration_id
       WHERE p.order_id = $1`,
      [trimmed],
    );
    const found = existing.rows[0];
    if (!found) {
      throw new NotFoundException('Order pembayaran tidak ditemukan');
    }
    if (!this.payments) {
      throw new ServiceUnavailableException('Layanan sinkronisasi pembayaran belum tersedia');
    }
    const result = await this.payments.refreshByOrder(trimmed);
    await this.audit?.record({
      actorId,
      targetUserId: found.customerId,
      action: 'admin_payment_sync',
      reason: 'Sinkronisasi manual status transaksi Midtrans oleh staf',
      resourceType: 'payment_transaction',
      resourceId: found.id,
      metadata: {
        orderId: trimmed,
        previousStatus: found.status,
        previousProviderStatus: found.providerStatus,
        previousNeedsFinanceReview: found.needsFinanceReview,
        result,
      },
      req,
    });
    return { orderId: trimmed, ...result };
  }

  walletsWhereClause(): string {
    return `FROM wallet_accounts w JOIN app_users u ON u.id=w.customer_id
      WHERE ($1::text IS NULL OR u.full_name ILIKE '%'||$1||'%' ESCAPE '\\' OR u.email::text ILIKE '%'||$1||'%' ESCAPE '\\')`;
  }

  async listWallets(filter: SearchPageFilter) {
    const { page, limit } = pageOf(filter);
    const q = filter.q?.trim() ? escapeLike(filter.q.trim()) : null;
    const where = this.walletsWhereClause();
    const [total, rows] = await Promise.all([
      this.db.query<{
        count: number;
        totalBalanceIdr?: string;
        positiveWalletsCount?: number;
      }>(
        `SELECT
           count(*)::int AS count,
           COALESCE(SUM(w.balance_idr), 0)::text AS "totalBalanceIdr",
           COUNT(*) FILTER (WHERE w.balance_idr > 0)::int AS "positiveWalletsCount"
         ${where}`,
        [q],
      ),
      this.db.query<{ customerId: string; customerName: string; customerEmail: string; balanceIdr: string; updatedAt: Date }>(
        `SELECT w.customer_id AS "customerId",u.full_name AS "customerName",u.email AS "customerEmail",
          w.balance_idr AS "balanceIdr",w.updated_at AS "updatedAt" ${where}
          ORDER BY w.balance_idr DESC,u.full_name,w.customer_id LIMIT $2 OFFSET $3`,
        [q, limit, (page - 1) * limit],
      ),
    ]);
    const agg = total.rows[0];
    return {
      items: rows.rows.map((row) => ({ ...row, balanceIdr: Number(row.balanceIdr) })),
      page,
      limit,
      total: agg.count,
      summary: {
        totalBalanceIdr: Number(agg.totalBalanceIdr || 0),
        positiveWalletsCount: Number(agg.positiveWalletsCount ?? 0),
      },
    };
  }

  async listWalletEntries(customerId: string, filter: LedgerFilter) {
    const { page, limit } = pageOf(filter);
    const [from, to] = validateDateRange(filter);
    const account = await this.db.query<{ customerId: string; customerName: string; customerEmail: string; balanceIdr: string }>(
      `SELECT w.customer_id AS "customerId",u.full_name AS "customerName",u.email AS "customerEmail",w.balance_idr AS "balanceIdr"
       FROM wallet_accounts w JOIN app_users u ON u.id=w.customer_id WHERE w.customer_id=$1`,
      [customerId],
    );
    if (!account.rows[0]) throw new NotFoundException('Akun saldo pelanggan tidak ditemukan');
    const values = [customerId, filter.kind ?? null, from, to];
    const where = `FROM wallet_entries e CROSS JOIN studio st WHERE st.id=1 AND e.customer_id=$1
      AND ($2::text IS NULL OR e.kind=$2)
      AND ($3::date IS NULL OR (e.created_at AT TIME ZONE st.timezone)::date >= $3::date)
      AND ($4::date IS NULL OR (e.created_at AT TIME ZONE st.timezone)::date <= $4::date)`;
    const [total, rows] = await Promise.all([
      this.db.query<{ count: number }>(`SELECT count(*)::int AS count ${where}`, values),
      this.db.query<{ id: string; bookingId: string | null; amountIdr: string; balanceAfterIdr: string; kind: string; reference: string; createdAt: Date }>(
        `SELECT e.id,e.booking_id AS "bookingId",e.amount_idr AS "amountIdr",e.balance_after_idr AS "balanceAfterIdr",
          e.kind,e.reference,e.created_at AS "createdAt" ${where} ORDER BY e.id DESC LIMIT $5 OFFSET $6`,
        [...values, limit, (page - 1) * limit],
      ),
    ]);
    return {
      customer: { ...account.rows[0], balanceIdr: Number(account.rows[0].balanceIdr) },
      items: rows.rows.map((row) => ({
        ...row,
        amountIdr: Number(row.amountIdr),
        balanceAfterIdr: Number(row.balanceAfterIdr),
      })),
      page,
      limit,
      total: total.rows[0].count,
    };
  }
}
