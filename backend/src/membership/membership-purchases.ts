import { BadRequestException, ConflictException, Controller, Get, Headers, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Body, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiHeader, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsUUID } from 'class-validator';
import { PoolClient } from 'pg';
import { Db } from '../shared/db';
import { membershipEndDate } from './membership-dates';
import { PACKAGE_CHECKOUT_MINUTES } from './package-policy';
import { PaymentsService } from '../payments/payments';
import { PaymentSettings } from '../payments/payment-settings';
import { MidtransClient } from '../payments/midtrans';
import { AuthRequest, assertRole, SessionGuard } from '../shared/security';

class PurchaseDto { @ApiProperty({ format: 'uuid', description: 'ID dari GET /api/v1/public/packages' }) @IsUUID() packageOptionId!: string; }

type Purchase = { id: string; customer_id: string; package_option_id: string; amount_idr: number; duration_months: number; status: string; expires_at: Date | null };

export async function membershipStart(client: PoolClient, customerId: string, settledPayment = false): Promise<string> {
  const now = await client.query<{ today: string }>("SELECT (now() AT TIME ZONE timezone)::date::text AS today FROM studio WHERE id=1");
  const today = now.rows[0].today;
  const last = await client.query<{ starts_on: string; ends_on: string }>('SELECT starts_on::text,ends_on::text FROM memberships WHERE customer_id=$1 ORDER BY ends_on DESC LIMIT 1', [customerId]);
  const range = last.rows[0];
  if (!range || range.ends_on < today) return today;
  if (!settledPayment && range.starts_on > today) throw new ConflictException('Satu paket berikutnya sudah terjadwal');
  const allowed = await client.query<{ allowed: boolean }>('SELECT $1::date <= $2::date + 30 AS allowed', [range.ends_on, today]);
  if (!settledPayment && !allowed.rows[0].allowed) throw new ConflictException('Perpanjangan tersedia mulai 30 hari sebelum paket berakhir');
  const next = new Date(`${range.ends_on}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

export async function activatePurchase(client: PoolClient, purchase: Pick<Purchase,'id' | 'customer_id' | 'duration_months'>) {
  // Settled payments activate sequentially after any queued package; window limits apply at create().
  const start = await membershipStart(client, purchase.customer_id, true);
  const end = membershipEndDate(start, purchase.duration_months);
  await client.query('INSERT INTO memberships (customer_id,purchase_id,starts_on,ends_on) VALUES ($1,$2,$3,$4)', [purchase.customer_id,purchase.id,start,end]);
  await client.query("UPDATE package_purchases SET status='paid',paid_at=now() WHERE id=$1", [purchase.id]);
  return { startsOn: start, endsOn: end };
}

@Injectable()
export class MembershipPurchasesService {
  constructor(private readonly db: Db, private readonly payments: PaymentsService, private readonly settings: PaymentSettings) {}

  async create(customerId: string, optionId: string, key: string) {
    if (!key || key.length < 8 || key.length > 128) throw new BadRequestException('Header Idempotency-Key wajib 8-128 karakter');
    await this.payments.expirePendingPackages(customerId);
    const created = await this.db.transaction(async (client) => {
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR NO KEY UPDATE', [customerId]);
      const prior = await client.query<Purchase>(`SELECT * FROM package_purchases WHERE customer_id=$1 AND idempotency_key=$2`, [customerId,key]);
      if (prior.rows[0]) {
        if (prior.rows[0].package_option_id !== optionId) throw new ConflictException('Idempotency-Key sudah dipakai untuk pilihan paket lain');
        return this.details(client, prior.rows[0]);
      }
      const pending = await client.query('SELECT 1 FROM package_purchases WHERE customer_id=$1 AND status=$2', [customerId,'pending_payment']);
      if (pending.rowCount) throw new ConflictException('Selesaikan atau periksa pembayaran paket yang masih menunggu');
      await membershipStart(client, customerId);
      const option = await client.query<{ id: string; duration_months: number; price_idr: number }>('SELECT id,duration_months,price_idr FROM package_options WHERE id=$1 AND active=true', [optionId]);
      if (!option.rows[0]) throw new BadRequestException('Pilihan paket tidak tersedia');
      const o = option.rows[0];
      const purchase = await client.query<Purchase>(`INSERT INTO package_purchases (customer_id,package_option_id,amount_idr,duration_months,status,idempotency_key,expires_at) VALUES ($1,$2,$3,$4,$5,$6,CASE WHEN $5='pending_payment' THEN now()+($7::int * interval '1 minute') ELSE NULL END) RETURNING *`, [customerId,o.id,o.price_idr,o.duration_months,o.price_idr === 0 ? 'paid' : 'pending_payment',key,PACKAGE_CHECKOUT_MINUTES]);
      const p = purchase.rows[0];
      if (o.price_idr === 0) await activatePurchase(client,p);
      else await this.payments.createPackageIntent(client, p.id, o.price_idr);
      return this.details(client, p);
    });
    if (created.status === 'pending_payment' && created.payment) {
      await this.payments.prepareSnap(created.payment.orderId);
      return this.one(customerId, created.id);
    }
    return created;
  }

  async list(customerId: string) {
    const found = await this.db.query<{
      id: string;
      package_option_id: string;
      duration_months: number;
      amount_idr: number;
      status: string;
      expires_at: Date | null;
      starts_on: string | null;
      ends_on: string | null;
      order_id: string | null;
      redirect_url: string | null;
      payment_status: string | null;
    }>(
      `SELECT pp.id, pp.package_option_id, pp.duration_months, pp.amount_idr, pp.status, pp.expires_at,
              m.starts_on::text AS starts_on, m.ends_on::text AS ends_on,
              pt.order_id, pt.redirect_url, pt.status AS payment_status
       FROM package_purchases pp
       LEFT JOIN memberships m ON m.purchase_id = pp.id
       LEFT JOIN payment_transactions pt ON pt.package_purchase_id = pp.id
       WHERE pp.customer_id = $1
       ORDER BY pp.created_at DESC
       LIMIT 100`,
      [customerId],
    );
    return found.rows.map((row) => ({
      id: row.id,
      packageOptionId: row.package_option_id,
      durationMonths: row.duration_months,
      amountIdr: row.amount_idr,
      status: row.starts_on ? 'paid' : row.status,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      expiresAt: row.expires_at,
      payment: row.order_id
        ? { orderId: row.order_id, redirectUrl: row.redirect_url, status: row.payment_status }
        : null,
    }));
  }

  async one(customerId: string, id: string) {
    const found = await this.db.query<Purchase>('SELECT * FROM package_purchases WHERE id=$1 AND customer_id=$2', [id,customerId]);
    if (!found.rows[0]) throw new BadRequestException('Pembelian paket tidak ditemukan');
    return this.details(this.db.pool,found.rows[0]);
  }

  async cancelPending(customerId: string, id: string) {
    const found = await this.db.query<{ status: string; order_id: string }>(`SELECT b.status,p.order_id FROM package_purchases b JOIN payment_transactions p ON p.package_purchase_id=b.id WHERE b.id=$1 AND b.customer_id=$2`, [id,customerId]);
    if (!found.rows[0]) throw new NotFoundException('Pembelian paket tidak ditemukan');
    if (found.rows[0].status !== 'pending_payment') throw new ConflictException('Hanya pembayaran paket yang masih pending dapat dibatalkan');
    const orderId = found.rows[0].order_id;
    const checked = await this.payments.refreshByOrder(orderId);
    const providerStatus = 'providerStatus' in checked ? checked.providerStatus : undefined;
    if (providerStatus === 'not_started') {
      return this.db.transaction(async (client) => {
        await client.query('SELECT id FROM app_users WHERE id=$1 FOR NO KEY UPDATE', [customerId]);
        const locked = await client.query<{ status: string }>(
          'SELECT status FROM package_purchases WHERE id=$1 AND customer_id=$2 FOR UPDATE',
          [id, customerId],
        );
        if (!locked.rows[0] || locked.rows[0].status !== 'pending_payment') {
          throw new ConflictException('Transaksi tidak lagi pending; status terbaru sudah diperiksa');
        }
        await client.query("UPDATE package_purchases SET status='expired' WHERE id=$1", [id]);
        await client.query(
          "UPDATE payment_transactions SET status='expired', provider_status='customer_cancelled', updated_at=now() WHERE order_id=$1",
          [orderId],
        );
        await client.query(
          `INSERT INTO audit_logs (actor_id, action, reason, resource_type, resource_id)
           VALUES ($1, 'cancel_pending_package', $2, 'package_purchase', $3)`,
          [customerId, 'Pembatalan checkout paket sebelum pembayaran dimulai di Midtrans', id],
        );
        return { paymentStatus: 'expired', purchaseStatus: 'expired', providerStatus: 'customer_cancelled' };
      });
    }
    if (checked.paymentStatus !== 'pending' || providerStatus !== 'pending') throw new ConflictException('Transaksi tidak lagi pending; status terbaru sudah diperiksa');
    const midtrans = new MidtransClient((await this.settings.credentials()).serverKey);
    await midtrans.cancelPendingTransaction(orderId);
    const result = await this.payments.refreshByOrder(orderId);
    if (result.paymentStatus === 'pending') throw new ConflictException('Pembatalan Midtrans belum terkonfirmasi; periksa status lagi');
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, reason, resource_type, resource_id)
       VALUES ($1, 'cancel_pending_package', $2, 'package_purchase', $3)`,
      [customerId, 'Pembatalan checkout paket pending di Midtrans', id],
    );
    return result;
  }

  private async details(client: Pick<PoolClient,'query'>, purchase: Purchase) {
    const payment = await client.query<{ order_id: string; redirect_url: string; status: string }>('SELECT order_id,redirect_url,status FROM payment_transactions WHERE package_purchase_id=$1', [purchase.id]);
    const membership = await client.query<{ starts_on: string; ends_on: string }>('SELECT starts_on::text,ends_on::text FROM memberships WHERE purchase_id=$1', [purchase.id]);
    return { id: purchase.id, packageOptionId: purchase.package_option_id, durationMonths: purchase.duration_months, amountIdr: purchase.amount_idr, status: membership.rows[0] ? 'paid' : purchase.status, startsOn: membership.rows[0]?.starts_on ?? null, endsOn: membership.rows[0]?.ends_on ?? null, expiresAt: purchase.expires_at, payment: payment.rows[0] ? { orderId: payment.rows[0].order_id, redirectUrl: payment.rows[0].redirect_url, status: payment.rows[0].status } : null };
  }
}

@ApiTags('membership-purchases') @ApiCookieAuth('wellness.sid') @UseGuards(SessionGuard)
@Controller('me/membership-purchases')
export class MembershipPurchasesController {
  constructor(private readonly service: MembershipPurchasesService, private readonly payments: PaymentsService) {}
  @Post()
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiCreatedResponse({ description: 'Paket gratis langsung aktif; paket berbayar menunggu Midtrans selama 15 menit.', schema: { example: { id: '2f4db4a9-7554-4c8e-a659-e24c49554a8f', durationMonths: 1, amountIdr: 450000, status: 'pending_payment', startsOn: null, endsOn: null, expiresAt: '2026-09-25T05:15:00.000Z', payment: { orderId: 'PKG-2f4db4a9-7554-4c8e-a659-e24c49554a8f', redirectUrl: 'https://app.midtrans.com/snap/v2/vtweb/token' } } } })
  async create(@Req() req: AuthRequest, @Body() body: PurchaseDto, @Headers('idempotency-key') key: string) {
    return this.service.create(assertRole(req,'customer').id,body.packageOptionId,key);
  }
  @Get()
  async list(@Req() req: AuthRequest) { return this.service.list(assertRole(req,'customer').id); }
  @Get(':id')
  async one(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.service.one(assertRole(req,'customer').id,id); }
  @Post(':id/refresh-payment')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async refresh(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.payments.refreshByPackage(id,assertRole(req,'customer').id); }
  @Post(':id/resume-payment')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async resume(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const actor = assertRole(req, 'customer');
    await this.payments.expirePendingPackages(actor.id);
    const purchase = await this.service.one(actor.id, id);
    if (purchase.status !== 'pending_payment' || !purchase.payment) {
      throw new ConflictException('Pesanan paket tidak lagi menunggu pembayaran');
    }
    return this.payments.prepareSnap(purchase.payment.orderId);
  }
  @Post(':id/cancel-pending')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  async cancelPending(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.service.cancelPending(assertRole(req,'customer').id,id); }
}
