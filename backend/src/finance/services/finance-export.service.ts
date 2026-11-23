import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import type { Actor, AuthRequest } from '../../shared/security';
import { escapeLike } from '../../shared/validators/input-helpers';
import { maskAccountNumber } from '../payout-crypto';
import type {
  BookingExportFilter,
  ExportFormat,
  LedgerExportFilter,
  PaymentExportFilter,
  WalletExportFilter,
  WithdrawalExportFilter,
  WorkbookExportFilter,
} from '../dto/finance-filter.dto';
import {
  bookingSheetModel,
  buildBookingsCsv,
  buildPaymentsCsv,
  buildWalletLedgerCsv,
  buildWalletsCsv,
  buildWithdrawalsCsv,
  formatTimestampInTimezone,
  MAX_PAYMENT_EXPORT_ROWS,
  paymentSheetModel,
  resolveTimezoneLabel,
  walletLedgerSheetModel,
  walletSheetModel,
  withdrawalSheetModel,
  type BookingExportRow,
  type PaymentExportRow,
  type WalletExportRow,
  type WalletLedgerExportRow,
  type WithdrawalExportRow,
} from '../utils/csv';
import { buildWorkbookXlsx, type ExcelSheet } from '../utils/xlsx';
import { AdminFinanceService, validateDateRange, type FinanceExportResult } from './admin-finance.service';

const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const CSV_CONTENT_TYPE = 'text/csv; charset=utf-8';

@Injectable()
export class FinanceExportService {
  private readonly adminFinance: AdminFinanceService;

  constructor(
    private readonly db: Db,
    @Optional() adminFinance?: AdminFinanceService,
    @Optional() private readonly audit?: AuditService,
  ) {
    this.adminFinance = adminFinance ?? new AdminFinanceService(db);
  }

  private async studioTimezone(): Promise<string> {
    const row = await this.db.query<{ timezone: string }>(
      "SELECT coalesce(timezone, 'Asia/Makassar') AS timezone FROM studio WHERE id=1",
    );
    return row.rows[0]?.timezone || 'Asia/Makassar';
  }

  private async recordExportAudit(
    actorId: string,
    exportKind: string,
    format: string,
    rowCount: number,
    req?: AuthRequest,
  ) {
    await this.audit?.record({
      actorId,
      action: 'admin_finance_export',
      reason: `Ekspor laporan keuangan (${exportKind}, format ${format})`,
      resourceType: 'finance_export',
      metadata: { exportKind, format, rowCount },
      req,
    });
  }

  private packResult<T>(
    rows: T[],
    format: ExportFormat,
    filenamePrefix: string,
    timezone: string,
    toCsv: (sliced: T[], tz: string) => string,
    toSheet: (sliced: T[], tz: string) => ExcelSheet,
  ): FinanceExportResult {
    const truncated = rows.length > MAX_PAYMENT_EXPORT_ROWS;
    const sliced = truncated ? rows.slice(0, MAX_PAYMENT_EXPORT_ROWS) : rows;
    if (format === 'xlsx') {
      return {
        body: buildWorkbookXlsx([toSheet(sliced, timezone)]),
        contentType: XLSX_CONTENT_TYPE,
        extension: 'xlsx',
        filenamePrefix,
        truncated,
        rowCount: sliced.length,
        limit: MAX_PAYMENT_EXPORT_ROWS,
        timezone,
      };
    }
    return {
      body: toCsv(sliced, timezone),
      contentType: CSV_CONTENT_TYPE,
      extension: 'csv',
      filenamePrefix,
      truncated,
      rowCount: sliced.length,
      limit: MAX_PAYMENT_EXPORT_ROWS,
      timezone,
    };
  }

  private mapWithdrawalRows(
    rows: Array<
      Omit<WithdrawalExportRow, 'accountNumber'> & {
        accountNumber: string;
        accountNumberLast4: string | null;
      }
    >,
  ): WithdrawalExportRow[] {
    return rows.map(({ accountNumber, accountNumberLast4, ...rest }) => ({
      ...rest,
      accountNumber:
        accountNumber === 'ANONYMIZED'
          ? 'Dianonimkan'
          : accountNumberLast4
            ? maskAccountNumber(accountNumberLast4)
            : 'Tersamar',
    }));
  }

  async exportPayments(filter: PaymentExportFilter, actorId: string, req?: AuthRequest): Promise<FinanceExportResult> {
    const format: ExportFormat = filter.format === 'xlsx' ? 'xlsx' : 'csv';
    const values = this.adminFinance.paymentFilterValues(filter);
    const where = this.adminFinance.paymentsWhereClause();
    const [timezone, rows] = await Promise.all([
      this.studioTimezone(),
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
    const packed = this.packResult(
      rows.rows,
      format,
      'laporan-keuangan',
      timezone,
      buildPaymentsCsv,
      paymentSheetModel,
    );
    await this.recordExportAudit(actorId, 'payments', format, packed.rowCount, req);
    return packed;
  }

  async exportBookings(filter: BookingExportFilter, actorId: string, req?: AuthRequest): Promise<FinanceExportResult> {
    const format: ExportFormat = filter.format === 'xlsx' ? 'xlsx' : 'csv';
    const values = this.adminFinance.bookingFilterValues(filter);
    const where = this.adminFinance.bookingsWhereClause();
    const [timezone, rows] = await Promise.all([
      this.studioTimezone(),
      this.db.query<BookingExportRow>(
        `SELECT b.id, s.local_date::text AS "localDate", s.starts_at AS "startsAt", b.created_at AS "createdAt",
                t.title, u.full_name AS "customerName", u.email AS "customerEmail",
                b.source, b.status, b.price_idr AS "priceIdr", b.wallet_reserved_idr AS "walletReservedIdr",
                b.gateway_due_idr AS "gatewayDueIdr", p.status AS "paymentStatus",
                p.order_id AS "orderId", b.cancellation_origin AS "cancellationOrigin"
         ${where}
         ORDER BY b.created_at DESC, b.id DESC LIMIT $5`,
        [...values, MAX_PAYMENT_EXPORT_ROWS + 1],
      ),
    ]);
    const packed = this.packResult(
      rows.rows,
      format,
      'laporan-booking-kelas',
      timezone,
      buildBookingsCsv,
      bookingSheetModel,
    );
    await this.recordExportAudit(actorId, 'bookings', format, packed.rowCount, req);
    return packed;
  }

  async exportWallets(filter: WalletExportFilter, actorId: string, req?: AuthRequest): Promise<FinanceExportResult> {
    const format: ExportFormat = filter.format === 'xlsx' ? 'xlsx' : 'csv';
    const q = filter.q?.trim() ? escapeLike(filter.q.trim()) : null;
    const where = this.adminFinance.walletsWhereClause();
    const [timezone, rows] = await Promise.all([
      this.studioTimezone(),
      this.db.query<WalletExportRow>(
        `SELECT w.customer_id AS "customerId", u.full_name AS "customerName", u.email AS "customerEmail",
                w.balance_idr::int AS "balanceIdr", w.updated_at AS "updatedAt"
         ${where}
         ORDER BY w.balance_idr DESC, u.full_name ASC, w.customer_id ASC LIMIT $2`,
        [q, MAX_PAYMENT_EXPORT_ROWS + 1],
      ),
    ]);
    const packed = this.packResult(
      rows.rows,
      format,
      'laporan-saldo-pelanggan',
      timezone,
      buildWalletsCsv,
      walletSheetModel,
    );
    await this.recordExportAudit(actorId, 'wallets', format, packed.rowCount, req);
    return packed;
  }

  async exportWalletLedger(
    customerId: string,
    filter: LedgerExportFilter,
    actorId: string,
    req?: AuthRequest,
  ): Promise<FinanceExportResult> {
    const format: ExportFormat = filter.format === 'xlsx' ? 'xlsx' : 'csv';
    const [from, to] = validateDateRange(filter);
    const [timezone, account] = await Promise.all([
      this.studioTimezone(),
      this.db.query<{ customerName: string; customerEmail: string; balanceIdr: string }>(
        `SELECT u.full_name AS "customerName", u.email AS "customerEmail", w.balance_idr AS "balanceIdr"
         FROM wallet_accounts w JOIN app_users u ON u.id=w.customer_id WHERE w.customer_id=$1`,
        [customerId],
      ),
    ]);
    if (!account.rows[0]) throw new NotFoundException('Akun saldo pelanggan tidak ditemukan');
    const customer = { ...account.rows[0], balanceIdr: Number(account.rows[0].balanceIdr) };
    const rows = await this.db.query<WalletLedgerExportRow>(
      `SELECT e.id::text AS id, e.created_at AS "createdAt", e.kind,
              e.amount_idr::int AS "amountIdr", e.balance_after_idr::int AS "balanceAfterIdr", e.reference
       FROM wallet_entries e CROSS JOIN studio st
       WHERE st.id=1 AND e.customer_id=$1
         AND ($2::text IS NULL OR e.kind=$2)
         AND ($3::date IS NULL OR (e.created_at AT TIME ZONE st.timezone)::date >= $3::date)
         AND ($4::date IS NULL OR (e.created_at AT TIME ZONE st.timezone)::date <= $4::date)
       ORDER BY e.id DESC LIMIT $5`,
      [customerId, filter.kind ?? null, from, to, MAX_PAYMENT_EXPORT_ROWS + 1],
    );
    const packed = this.packResult(
      rows.rows,
      format,
      'buku-saldo-pelanggan',
      timezone,
      (sliced, tz) => buildWalletLedgerCsv(customer, sliced, tz),
      (sliced, tz) => walletLedgerSheetModel(customer, sliced, tz),
    );
    await this.recordExportAudit(actorId, 'wallet_ledger', format, packed.rowCount, req);
    return packed;
  }

  async exportWithdrawals(
    filter: WithdrawalExportFilter,
    actorId: string,
    req?: AuthRequest,
  ): Promise<FinanceExportResult> {
    const format: ExportFormat = filter.format === 'xlsx' ? 'xlsx' : 'csv';
    const [from, to] = validateDateRange(filter);
    const q = filter.q?.trim() ? escapeLike(filter.q.trim()) : null;
    const [timezone, rows] = await Promise.all([
      this.studioTimezone(),
      this.db.query<{
        id: string;
        createdAt: Date;
        reviewedAt: Date | null;
        customerName: string;
        customerEmail: string;
        destinationType: string;
        providerCode: string;
        accountNumber: string;
        accountNumberLast4: string | null;
        accountName: string;
        amountIdr: number;
        status: string;
        transferRefNote: string | null;
        rejectedReason: string | null;
      }>(
        `SELECT w.id, w.created_at AS "createdAt", w.reviewed_at AS "reviewedAt",
                u.full_name AS "customerName", u.email AS "customerEmail",
                w.destination_type AS "destinationType", w.provider_code AS "providerCode",
                w.account_number AS "accountNumber", w.account_number_last4 AS "accountNumberLast4",
                w.account_name AS "accountName", w.amount_idr AS "amountIdr", w.status,
                w.transfer_ref_note AS "transferRefNote", w.rejected_reason AS "rejectedReason"
         FROM wallet_withdrawals w
         JOIN app_users u ON u.id = w.customer_id
         CROSS JOIN studio st
         WHERE st.id = 1
           AND ($1::text IS NULL OR w.status = $1)
           AND ($2::text IS NULL
             OR u.full_name ILIKE '%'||$2||'%' ESCAPE '\\'
             OR u.email::text ILIKE '%'||$2||'%' ESCAPE '\\'
             OR COALESCE(w.transfer_ref_note,'') ILIKE '%'||$2||'%' ESCAPE '\\')
           AND ($3::date IS NULL OR (w.created_at AT TIME ZONE st.timezone)::date >= $3::date)
           AND ($4::date IS NULL OR (w.created_at AT TIME ZONE st.timezone)::date <= $4::date)
         ORDER BY w.created_at DESC, w.id DESC
         LIMIT $5`,
        [filter.status ?? null, q, from, to, MAX_PAYMENT_EXPORT_ROWS + 1],
      ),
    ]);

    const mapped = this.mapWithdrawalRows(rows.rows);

    const packed = this.packResult(
      mapped,
      format,
      'laporan-penarikan-dana',
      timezone,
      buildWithdrawalsCsv,
      withdrawalSheetModel,
    );
    await this.recordExportAudit(actorId, 'withdrawals', format, packed.rowCount, req);
    return packed;
  }

  async exportFullWorkbook(
    actor: Actor,
    filter: WorkbookExportFilter,
    req?: AuthRequest,
  ): Promise<FinanceExportResult> {
    const [from, to] = validateDateRange(filter);
    const perms = actor.permissions ?? [];
    const canReports =
      actor.role === 'superadmin' || actor.role === 'finance' || perms.includes('finance_reports');
    const canPayouts =
      actor.role === 'superadmin' || actor.role === 'finance' || perms.includes('finance_payouts');

    const timezone = await this.studioTimezone();
    const sheets: ExcelSheet[] = [];
    const summaryRows: Array<[string, string | number, string]> = [
      ['Studio Timezone', `${resolveTimezoneLabel(timezone)} (${timezone})`, 'Waktu lokal pelaporan'],
      ['Rentang Tanggal', from || to ? `${from || 'Awal'} s.d. ${to || 'Sekarang'}` : 'Semua Tanggal', 'Filter periode aktif'],
      ['Waktu Ekspor', formatTimestampInTimezone(new Date(), timezone), `Diekspor oleh ${actor.full_name}`],
    ];

    let maxTruncated = false;
    let totalRows = 0;

    if (canReports) {
      const [payExp, bookExp, walletExp] = await Promise.all([
        this.db.query<PaymentExportRow>(
          `SELECT p.order_id AS "orderId", p.gross_amount_idr AS "grossAmountIdr", p.status,
                  p.provider_status AS "providerStatus", p.needs_finance_review AS "needsFinanceReview",
                  p.review_note AS "reviewNote", p.created_at AS "createdAt",
                  CASE WHEN p.booking_id IS NOT NULL THEN 'Kelas' WHEN p.event_registration_id IS NOT NULL THEN 'Event' ELSE 'Paket Membership' END AS kind,
                  COALESCE(u.full_name, er.guest_name, 'Pelanggan') AS "customerName",
                  COALESCE(u.email::text, er.guest_email::text, '-') AS "customerEmail",
                  COALESCE(t.title, ea.title, 'Membership ' || COALESCE(pp.duration_months::text, po.duration_months::text, '-') || ' Bulan') AS "itemName"
           ${this.adminFinance.paymentsWhereClause()}
           ORDER BY p.created_at DESC, p.id DESC LIMIT $7`,
          [null, null, null, from, to, null, MAX_PAYMENT_EXPORT_ROWS + 1],
        ),
        this.db.query<BookingExportRow>(
          `SELECT b.id, s.local_date::text AS "localDate", s.starts_at AS "startsAt", b.created_at AS "createdAt",
                  t.title, u.full_name AS "customerName", u.email AS "customerEmail",
                  b.source, b.status, b.price_idr AS "priceIdr", b.wallet_reserved_idr AS "walletReservedIdr",
                  b.gateway_due_idr AS "gatewayDueIdr", p.status AS "paymentStatus",
                  p.order_id AS "orderId", b.cancellation_origin AS "cancellationOrigin"
           ${this.adminFinance.bookingsWhereClause()}
           ORDER BY b.created_at DESC, b.id DESC LIMIT $5`,
          [null, null, from, to, MAX_PAYMENT_EXPORT_ROWS + 1],
        ),
        this.db.query<WalletExportRow>(
          `SELECT w.customer_id AS "customerId", u.full_name AS "customerName", u.email AS "customerEmail",
                  w.balance_idr::int AS "balanceIdr", w.updated_at AS "updatedAt"
           ${this.adminFinance.walletsWhereClause()}
           ORDER BY w.balance_idr DESC, u.full_name ASC, w.customer_id ASC LIMIT $2`,
          [null, MAX_PAYMENT_EXPORT_ROWS + 1],
        ),
      ]);

      const payRows = payExp.rows.slice(0, MAX_PAYMENT_EXPORT_ROWS);
      const bookRows = bookExp.rows.slice(0, MAX_PAYMENT_EXPORT_ROWS);
      const walletRows = walletExp.rows.slice(0, MAX_PAYMENT_EXPORT_ROWS);
      if (
        payExp.rows.length > MAX_PAYMENT_EXPORT_ROWS ||
        bookExp.rows.length > MAX_PAYMENT_EXPORT_ROWS ||
        walletExp.rows.length > MAX_PAYMENT_EXPORT_ROWS
      ) {
        maxTruncated = true;
      }
      totalRows += payRows.length + bookRows.length + walletRows.length;

      const cleanRevenue = payRows
        .filter((r) => r.status === 'success' && !r.needsFinanceReview)
        .reduce((s, r) => s + (Number(r.grossAmountIdr) || 0), 0);
      const reviewCount = payRows.filter((r) => r.needsFinanceReview).length;
      const confirmedBookingsValue = bookRows
        .filter((r) => r.status === 'confirmed')
        .reduce((s, r) => s + (Number(r.priceIdr) || 0), 0);
      const totalWalletLiability = walletRows.reduce((s, r) => s + (Number(r.balanceIdr) || 0), 0);

      summaryRows.push(
        ['Total Pembayaran Bersih (IDR)', cleanRevenue, `${payRows.length} baris transaksi terekspor (${reviewCount} perlu tinjauan)`],
        ['Nilai Booking Terkonfirmasi (IDR)', confirmedBookingsValue, `${bookRows.length} catatan booking terekspor`],
        ['Total Saldo Kredit Member (IDR)', totalWalletLiability, `${walletRows.length} akun dompet terekspor`],
      );

      sheets.push(
        paymentSheetModel(payRows, timezone),
        bookingSheetModel(bookRows, timezone),
        walletSheetModel(walletRows, timezone),
      );
    }

    if (canPayouts || canReports) {
      const wExp = await this.db.query<{
        id: string;
        createdAt: Date;
        reviewedAt: Date | null;
        customerName: string;
        customerEmail: string;
        destinationType: string;
        providerCode: string;
        accountNumber: string;
        accountNumberLast4: string | null;
        accountName: string;
        amountIdr: number;
        status: string;
        transferRefNote: string | null;
        rejectedReason: string | null;
      }>(
        `SELECT w.id, w.created_at AS "createdAt", w.reviewed_at AS "reviewedAt",
                u.full_name AS "customerName", u.email AS "customerEmail",
                w.destination_type AS "destinationType", w.provider_code AS "providerCode",
                w.account_number AS "accountNumber", w.account_number_last4 AS "accountNumberLast4",
                w.account_name AS "accountName", w.amount_idr AS "amountIdr", w.status,
                w.transfer_ref_note AS "transferRefNote", w.rejected_reason AS "rejectedReason"
         FROM wallet_withdrawals w
         JOIN app_users u ON u.id = w.customer_id
         CROSS JOIN studio st
         WHERE st.id = 1
           AND ($1::date IS NULL OR (w.created_at AT TIME ZONE st.timezone)::date >= $1::date)
           AND ($2::date IS NULL OR (w.created_at AT TIME ZONE st.timezone)::date <= $2::date)
         ORDER BY w.created_at DESC, w.id DESC
         LIMIT $3`,
        [from, to, MAX_PAYMENT_EXPORT_ROWS + 1],
      );
      if (wExp.rows.length > MAX_PAYMENT_EXPORT_ROWS) maxTruncated = true;
      const wRows = this.mapWithdrawalRows(wExp.rows.slice(0, MAX_PAYMENT_EXPORT_ROWS));
      totalRows += wRows.length;
      const completedPayout = wRows
        .filter((r) => r.status === 'completed')
        .reduce((s, r) => s + (Number(r.amountIdr) || 0), 0);
      const pendingPayout = wRows
        .filter((r) => r.status === 'pending')
        .reduce((s, r) => s + (Number(r.amountIdr) || 0), 0);

      summaryRows.push(
        ['Total Penarikan Selesai (IDR)', completedPayout, `${wRows.filter((r) => r.status === 'completed').length} pengajuan selesai`],
        ['Antrean Penarikan Menunggu (IDR)', pendingPayout, `${wRows.filter((r) => r.status === 'pending').length} menunggu transfer`],
      );
      sheets.push(withdrawalSheetModel(wRows, timezone));
    }

    const summarySheet: ExcelSheet = {
      name: 'Ringkasan',
      headers: ['Indikator Laporan', 'Nilai', 'Keterangan'],
      rows: summaryRows,
    };

    const buffer = buildWorkbookXlsx([summarySheet, ...sheets]);
    await this.recordExportAudit(actor.id, 'full_workbook', 'xlsx', totalRows, req);

    return {
      body: buffer,
      contentType: XLSX_CONTENT_TYPE,
      extension: 'xlsx',
      filenamePrefix: 'laporan-keuangan-lengkap',
      truncated: maxTruncated,
      rowCount: totalRows,
      limit: MAX_PAYMENT_EXPORT_ROWS,
      timezone,
    };
  }
}
