import { Controller, Get, Optional, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Db } from '../../shared/db';
import { AuthRequest, assertAnyPermission, assertPermission, SessionGuard } from '../../shared/security';
import {
  BookingExportFilter,
  BookingFilter,
  FinancePageFilter,
  LedgerExportFilter,
  LedgerFilter,
  PaymentExportFilter,
  PaymentFilter,
  WalletExportFilter,
  WorkbookExportFilter,
} from '../dto/finance-filter.dto';
import { AdminFinanceService } from '../services/admin-finance.service';
import { FinanceExportService } from '../services/finance-export.service';
import { formatDateTagInTimezone } from '../utils/csv';
import { sendExportFile } from '../utils/export-response';

@ApiTags('admin finance')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin')
export class AdminFinanceController {
  private readonly service: AdminFinanceService;
  private readonly exports: FinanceExportService;

  constructor(
    db: Db,
    @Optional() financeService?: AdminFinanceService,
    @Optional() exportService?: FinanceExportService,
  ) {
    this.service = financeService ?? new AdminFinanceService(db);
    this.exports = exportService ?? new FinanceExportService(db, this.service);
  }

  @Get('bookings')
  @ApiOkResponse({
    description: 'Daftar booking terfilter dan dipaginasi tanpa data kesehatan.',
    schema: { example: { items: [{ id: 'booking-uuid', customerName: 'Ayu', title: 'Gentle Flow', status: 'confirmed', priceIdr: 75000 }], page: 1, limit: 20, total: 1 } },
  })
  bookings(@Req() req: AuthRequest, @Query() filter: BookingFilter) {
    assertAnyPermission(req, 'finance_reports', 'classes_schedule', 'front_desk');
    return this.service.listBookings(filter);
  }

  @Get('bookings/export')
  async exportBookings(@Req() req: AuthRequest, @Query() filter: BookingExportFilter, @Res() res: Response) {
    const actor = assertPermission(req, 'finance_reports');
    const exported = await this.exports.exportBookings(filter, actor.id, req);
    sendExportFile(res, exported);
  }

  @Get('payments')
  @ApiOkResponse({ description: 'Pembayaran kelas, paket, dan event tanpa token Snap atau kredensial gateway.' })
  payments(@Req() req: AuthRequest, @Query() filter: PaymentFilter) {
    assertPermission(req, 'finance_reports');
    return this.service.listPayments(filter);
  }

  @Post('payments/:orderId/sync')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOkResponse({ description: 'Sinkronisasi manual status transaksi Midtrans oleh staf keuangan atau resepsionis.' })
  async syncPayment(@Req() req: AuthRequest, @Param('orderId') orderId: string) {
    const actor = assertAnyPermission(req, 'finance_reports', 'front_desk');
    return this.service.syncPaymentOrder(orderId, actor.id, req);
  }

  @Get('payments/export')
  async exportPayments(@Req() req: AuthRequest, @Query() filter: PaymentExportFilter, @Res() res: Response) {
    const actor = assertPermission(req, 'finance_reports');
    if (filter.format === 'xlsx') {
      const exported = await this.exports.exportPayments(filter, actor.id, req);
      sendExportFile(res, exported);
      return;
    }
    const exported = await this.service.exportPaymentsCsv(filter);
    const dateTag = formatDateTagInTimezone(new Date(), exported.timezone);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="laporan-keuangan-${dateTag}.csv"`);
    res.setHeader('X-Export-Truncated', exported.truncated ? 'true' : 'false');
    res.setHeader('X-Export-Row-Count', String(exported.rowCount));
    res.setHeader('X-Export-Max-Rows', String(exported.limit));
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Disposition, X-Export-Truncated, X-Export-Row-Count, X-Export-Max-Rows',
    );
    res.send(exported.csv);
  }

  @Get('wallets')
  @ApiOkResponse({ description: 'Saldo kelas per pelanggan; nominal IDR dikirim sebagai angka.' })
  wallets(@Req() req: AuthRequest, @Query() filter: FinancePageFilter) {
    assertPermission(req, 'finance_reports');
    return this.service.listWallets(filter);
  }

  @Get('wallets/export')
  async exportWallets(@Req() req: AuthRequest, @Query() filter: WalletExportFilter, @Res() res: Response) {
    const actor = assertPermission(req, 'finance_reports');
    const exported = await this.exports.exportWallets(filter, actor.id, req);
    sendExportFile(res, exported);
  }

  @Get('wallets/:customerId/entries')
  @ApiOkResponse({ description: 'Buku saldo satu pelanggan, termasuk referensi dan saldo sesudah transaksi.' })
  walletEntries(
    @Req() req: AuthRequest,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Query() filter: LedgerFilter,
  ) {
    assertPermission(req, 'finance_reports');
    return this.service.listWalletEntries(customerId, filter);
  }

  @Get('wallets/:customerId/entries/export')
  async exportWalletEntries(
    @Req() req: AuthRequest,
    @Param('customerId', ParseUUIDPipe) customerId: string,
    @Query() filter: LedgerExportFilter,
    @Res() res: Response,
  ) {
    const actor = assertPermission(req, 'finance_reports');
    const exported = await this.exports.exportWalletLedger(customerId, filter, actor.id, req);
    sendExportFile(res, exported);
  }

  @Get('finance/export-workbook')
  async exportWorkbook(@Req() req: AuthRequest, @Query() filter: WorkbookExportFilter, @Res() res: Response) {
    const actor = assertAnyPermission(req, 'finance_reports', 'finance_payouts');
    const exported = await this.exports.exportFullWorkbook(actor, filter, req);
    sendExportFile(res, exported);
  }
}
