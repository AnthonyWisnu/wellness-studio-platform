import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ServiceUnavailableException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { Response } from 'express';
import { Db } from '../src/shared/db';
import { EventCheckoutService } from '../src/events/event-checkout.service';
import { BookingService } from '../src/booking/services/booking.service';
import { MembershipPurchasesService } from '../src/membership/membership-purchases';
import { PublicMediaController } from '../src/content/controllers/public-media.controller';
import { HealthCheckController } from '../src/shared/health-check.controller';
import { AuthController } from '../src/auth/controllers/auth.controller';
import type { PaymentsService } from '../src/payments/payments';
import type { PaymentSettings } from '../src/payments/payment-settings';
import type { StudioSettingsService } from '../src/shared/studio-settings.service';
import type { MediaService } from '../src/content/services/media.service';

test('REL-03: Db.transaction mempertahankan error asli saat ROLLBACK gagal dan membuang koneksi rusak', async () => {
  const releasedFlags: boolean[] = [];
  const originalError = new Error('Koneksi DB terputus di tengah transaksi');

  const fakeClient = {
    query: async (sql: string) => {
      if (sql === 'BEGIN') return { rows: [], rowCount: 0 };
      if (sql === 'ROLLBACK') throw new Error('Connection terminated unexpectedly');
      return { rows: [], rowCount: 0 };
    },
    release: (destroy?: boolean) => {
      releasedFlags.push(Boolean(destroy));
    },
  } as unknown as PoolClient;

  const db = Object.create(Db.prototype) as Db;
  (db as unknown as { pool: { connect: () => Promise<PoolClient> } }).pool = {
    connect: async () => fakeClient,
  };

  await assert.rejects(
    () =>
      db.transaction(async () => {
        throw originalError;
      }),
    (err: unknown) => err === originalError,
  );
  assert.deepEqual(releasedFlags, [true]);

  // Saat commit sukses, koneksi dikembalikan sehat (release(false))
  const ok = await db.transaction(async () => 'sukses');
  assert.equal(ok, 'sukses');
  assert.deepEqual(releasedFlags, [true, false]);
});

test('REL-04: EventCheckoutService.one dan latest tidak menjalankan mutasi expirePendingEvents', async () => {
  let expireCalls = 0;
  const db = {
    query: async (sql: string) => {
      if (sql.includes('SELECT r.id\n       FROM event_registrations')) {
        return { rows: [{ id: 'reg-1' }], rowCount: 1 };
      }
      return {
        rows: [
          {
            id: 'reg-1',
            status: 'pending_payment',
            priceIdr: 100000,
            holdExpiresAt: new Date(Date.now() + 60_000),
            ticketCode: null,
            guestName: 'Ayu',
            activityTitle: 'Sound Bath',
            eventTitle: 'Bali Retreat',
            localDate: '2026-12-01',
            startTime: '08:00',
            endTime: '09:00',
            timezone: 'Asia/Makassar',
            orderId: 'EVT-reg-1',
            paymentStatus: 'pending',
            redirectUrl: 'https://app.midtrans.com/snap/v2/vtweb/demo',
            snapToken: 'tok-1',
          },
        ],
        rowCount: 1,
      };
    },
  } as unknown as Db;

  const payments = {
    expirePendingEvents: async () => {
      expireCalls += 1;
    },
    prepareSnap: async () => ({ orderId: 'EVT-reg-1', snapToken: 'tok-1', redirectUrl: 'https://example.test' }),
    refreshByOrder: async () => ({ paymentStatus: 'pending', eventStatus: 'pending_payment' }),
  } as unknown as PaymentsService;

  const service = new EventCheckoutService(db, payments);
  await service.one('cust-1', 'reg-1');
  await service.latest('bali-retreat', 'act-1', 'cust-1');
  assert.equal(expireCalls, 0);

  await service.resume('cust-1', 'reg-1');
  await service.refresh('cust-1', 'reg-1');
  assert.equal(expireCalls, 2);
});

test('REL-01: BookingService.createBooking tetap mengembalikan detail hold & panduan jelas bila Midtrans Snap gagal', async () => {
  const db = {
    transaction: async () => ({
      id: 'bk-1',
      bookingCode: 'WEL-20261201-ABCD',
      status: 'pending_payment',
      source: 'single',
      priceIdr: 150000,
      walletReservedIdr: 50000,
      gatewayDueIdr: 100000,
      holdExpiresAt: new Date(Date.now() + 15 * 60_000),
      payment: { orderId: 'CLS-bk-1', snapToken: null, redirectUrl: null },
    }),
  } as unknown as Db;

  const payments = {
    expirePending: async () => undefined,
    prepareSnap: async () => {
      throw new ServiceUnavailableException('Midtrans sementara tidak tersedia');
    },
  } as unknown as PaymentsService;

  const studioSettings = {} as StudioSettingsService;
  const service = new BookingService(db, payments, studioSettings);

  const res = await service.createBooking(
    'cust-1',
    { sessionId: 'sess-1', paymentChoice: 'single', useBalance: true },
    'idem-key-rel01-1234',
  );

  assert.equal(res.status, 'pending_payment');
  assert.equal(res.walletReservedIdr, 50000);
  assert.equal((res as { paymentGatewayUnavailable?: boolean }).paymentGatewayUnavailable, true);
  assert.match((res as { paymentNotice?: string }).paymentNotice ?? '', /Midtrans sedang sibuk/i);
  assert.match((res as { paymentNotice?: string }).paymentNotice ?? '', /Batalkan/i);
});

test('PERF-05: MembershipPurchasesService.list hanya menjalankan 1 query LEFT JOIN (tanpa N+1)', async () => {
  let queryCount = 0;
  const db = {
    query: async (sql: string) => {
      queryCount += 1;
      assert.match(sql, /LEFT JOIN memberships/i);
      assert.match(sql, /LEFT JOIN payment_transactions/i);
      return {
        rows: [
          {
            id: 'p1',
            package_option_id: 'opt1',
            duration_months: 1,
            amount_idr: 450000,
            status: 'paid',
            expires_at: null,
            starts_on: '2026-06-01',
            ends_on: '2026-07-01',
            order_id: 'PKG-p1',
            redirect_url: null,
            payment_status: 'success',
          },
          {
            id: 'p2',
            package_option_id: 'opt2',
            duration_months: 3,
            amount_idr: 1200000,
            status: 'pending_payment',
            expires_at: new Date(),
            starts_on: null,
            ends_on: null,
            order_id: 'PKG-p2',
            redirect_url: 'https://app.midtrans.com/snap/v2/vtweb/p2',
            payment_status: 'pending',
          },
        ],
      };
    },
  } as unknown as Db;

  const service = new MembershipPurchasesService(
    db,
    {} as PaymentsService,
    {} as PaymentSettings,
  );
  const items = await service.list('cust-1');
  assert.equal(queryCount, 1);
  assert.equal(items.length, 2);
  assert.equal(items[0].status, 'paid');
  assert.equal(items[0].startsOn, '2026-06-01');
  assert.equal(items[1].payment?.orderId, 'PKG-p2');
});

test('PERF-02, PERF-06, & BALI-01: SkipThrottle media/healthz, cache immutable 86400, migrasi indeks 032, dan limit login ramah WiFi studio', async () => {
  // Cek Cache-Control immutable pada PublicMediaController
  const headers: Record<string, string> = {};
  const mediaSvc = {
    readPublicImage: async () => ({ mimeType: 'image/webp', bytes: Buffer.from('RIFF....WEBP') }),
  } as unknown as MediaService;
  const mediaCtrl = new PublicMediaController(mediaSvc);
  await mediaCtrl.image('11111111-1111-4111-8111-111111111111', {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    send() {
      return undefined;
    },
  } as unknown as Response);
  assert.equal(headers['Cache-Control'], 'public, max-age=86400, immutable');

  // Cek metadata @SkipThrottle pada PublicMediaController.image dan HealthCheckController.check
  const mediaSkip = Reflect.getMetadata('THROTTLER:SKIPdefault', PublicMediaController.prototype.image);
  const healthSkip = Reflect.getMetadata('THROTTLER:SKIPdefault', HealthCheckController.prototype.check);
  assert.equal(mediaSkip, true);
  assert.equal(healthSkip, true);

  // Cek BALI-01: login 30 req/15m dan register 15 req/15m per IP (lockout 5x per email tetap di AuthService)
  const loginLimit = Reflect.getMetadata('THROTTLER:LIMITdefault', AuthController.prototype.login);
  const registerLimit = Reflect.getMetadata('THROTTLER:LIMITdefault', AuthController.prototype.register);
  assert.equal(loginLimit, 30);
  assert.equal(registerLimit, 15);

  // Cek migrasi 032 memiliki seluruh 5 indeks performa idempoten
  const mig032 = readFileSync(join(process.cwd(), 'migrations', '032_performance_indexes.sql'), 'utf8');
  assert.match(mig032, /CREATE INDEX IF NOT EXISTS bookings_pending_hold_expires_idx/);
  assert.match(mig032, /CREATE INDEX IF NOT EXISTS bookings_created_desc_idx/);
  assert.match(mig032, /CREATE INDEX IF NOT EXISTS payment_transactions_status_created_idx/);
  assert.match(mig032, /CREATE INDEX IF NOT EXISTS class_sessions_local_date_starts_idx/);
  assert.match(mig032, /CREATE INDEX IF NOT EXISTS app_users_active_role_idx/);
});
