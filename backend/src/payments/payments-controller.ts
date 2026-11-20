import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, Length } from 'class-validator';
import { Db } from '../shared/db';
import { PageFilter } from '../shared/dto/pagination.dto';
import { PaymentsService } from './payments';
import { AuthRequest, assertRole, SessionGuard } from '../shared/security';

export class SyncOrderDto {
  @ApiProperty({ example: 'CLS-cc6135a4-9915-4af8-8231-33cfbbf97d55' })
  @IsString()
  @Length(6, 80)
  orderId!: string;
}

@ApiTags('payments')
@Controller()
export class PaymentsController {
  constructor(private readonly db: Db, private readonly payments: PaymentsService) {}

  @Post('webhooks/midtrans')
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  async webhook(@Req() req: AuthRequest, @Body() notification: Record<string, unknown>) {
    await this.payments.processNotification(notification, req.correlationId);
    return { received: true };
  }

  @Post('bookings/:id/refresh-payment')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiCookieAuth('wellness.sid')
  async refresh(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const actor = assertRole(req, 'customer');
    return this.payments.refreshByBooking(id, actor.id);
  }

  @Post('me/payments/sync-order')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiCookieAuth('wellness.sid')
  async syncOrder(@Req() req: AuthRequest, @Body() body: SyncOrderDto) {
    const actor = assertRole(req, 'customer');
    const order = await this.db.query<{ id: string }>(
      `SELECT p.id FROM payment_transactions p
       LEFT JOIN bookings b ON b.id = p.booking_id
       LEFT JOIN package_purchases pp ON pp.id = p.package_purchase_id
       LEFT JOIN event_registrations er ON er.id = p.event_registration_id
       WHERE p.order_id = $1 AND COALESCE(b.customer_id, pp.customer_id, er.customer_id) = $2`,
      [body.orderId, actor.id],
    );
    if (!order.rows[0]) throw new NotFoundException('Pesanan pembayaran tidak ditemukan atau bukan milik akun Anda');
    return this.payments.refreshByOrder(body.orderId);
  }

  @Get('me/wallet') @UseGuards(SessionGuard) @ApiCookieAuth('wellness.sid')
  async wallet(@Req() req: AuthRequest) {
    const actor = assertRole(req, 'customer');
    const found = await this.db.query<{ balance_idr: string }>('SELECT balance_idr FROM wallet_accounts WHERE customer_id=$1', [actor.id]);
    return { balanceIdr: Number(found.rows[0]?.balance_idr ?? 0) };
  }

  @Get('me/wallet/entries') @UseGuards(SessionGuard) @ApiCookieAuth('wellness.sid')
  async walletEntries(@Req() req: AuthRequest, @Query() filter: PageFilter) {
    const actor = assertRole(req, 'customer');
    return (await this.db.query(`SELECT id,booking_id AS "bookingId",amount_idr AS "amountIdr",balance_after_idr AS "balanceAfterIdr",kind,reference,created_at AS "createdAt" FROM wallet_entries WHERE customer_id=$1 ORDER BY id DESC LIMIT $2 OFFSET $3`, [actor.id,filter.limit ?? 20,((filter.page ?? 1)-1)*(filter.limit ?? 20)])).rows;
  }

  @Get('me/payments') @UseGuards(SessionGuard) @ApiCookieAuth('wellness.sid')
  async history(@Req() req: AuthRequest, @Query() filter: PageFilter) {
    const actor = assertRole(req, 'customer');
    return (await this.db.query(`SELECT p.id,p.order_id AS "orderId",p.gross_amount_idr AS "grossAmountIdr",p.status,p.provider_status AS "providerStatus",p.created_at AS "createdAt",p.updated_at AS "updatedAt",p.booking_id AS "bookingId",p.package_purchase_id AS "packagePurchaseId",p.event_registration_id AS "eventRegistrationId",e.slug AS "eventSlug",CASE WHEN p.status='pending' THEN p.redirect_url ELSE NULL END AS "redirectUrl" FROM payment_transactions p LEFT JOIN bookings b ON b.id=p.booking_id LEFT JOIN package_purchases pp ON pp.id=p.package_purchase_id LEFT JOIN event_registrations er ON er.id=p.event_registration_id LEFT JOIN community_events e ON e.id=er.event_id WHERE COALESCE(b.customer_id,pp.customer_id,er.customer_id)=$1 ORDER BY p.created_at DESC LIMIT $2 OFFSET $3`, [actor.id,filter.limit ?? 20,((filter.page ?? 1)-1)*(filter.limit ?? 20)])).rows;
  }
}
