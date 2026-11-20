import { Controller, Get, Optional, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Db } from '../../shared/db';
import { AuthRequest, assertAnyPermission, assertPermission, SessionGuard } from '../../shared/security';
import { BookingFilter, FinancePageFilter, LedgerFilter, PaymentFilter } from '../dto/finance-filter.dto';
import { AdminFinanceService } from '../services/admin-finance.service';
import { formatDateTagInTimezone } from '../utils/csv';

@ApiTags('admin finance')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin')
export class AdminFinanceController {
  private readonly service: AdminFinanceService;

  constructor(db: Db, @Optional() financeService?: AdminFinanceService) {
    this.service = financeService ?? new AdminFinanceService(db);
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
  async exportPayments(@Req() req: AuthRequest, @Query() filter: PaymentFilter, @Res() res: Response) {
    assertPermission(req, 'finance_reports');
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
}
