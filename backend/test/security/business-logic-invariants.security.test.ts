import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Response } from 'express';
import { monthlyQuota } from '../../src/membership/quota';
import { membershipEndDate } from '../../src/membership/membership-dates';
import { isCancellationTimely } from '../../src/booking/cancellations';
import { assertLobbyCheckInWindowOpen } from '../../src/attendance/lobby-check-in';
import { MediaService } from '../../src/content/services/media.service';
import { initialSiteDocument, parseSiteDocument } from '../../src/content/site-document';
import { BookingService } from '../../src/booking/services/booking.service';
import { MembershipPurchasesService } from '../../src/membership/membership-purchases';
import { EventCheckoutService } from '../../src/events/event-checkout.service';
import { WithdrawalService } from '../../src/finance/services/withdrawal.service';
import { ProfileService } from '../../src/membership/services/profile.service';
import { CatalogAdminService } from '../../src/catalog/services/catalog-admin.service';
import { CancellationsService } from '../../src/booking/cancellations';
import { saveEventActivities } from '../../src/events/event-activities';
import { prepareSnapIntent } from '../../src/payments/snap-intent';
import { encryptPayoutAccount } from '../../src/finance/payout-crypto';
import type { PoolClient } from 'pg';
import type { PaymentsService } from '../../src/payments/payments';
import type { PaymentSettings } from '../../src/payments/payment-settings';
import { PrivacyService } from '../../src/membership/services/privacy.service';
import { AuthService } from '../../src/auth/services/auth.service';
import { EventsService } from '../../src/events/events.service';
import type { EventsAdminService } from '../../src/events/services/events-admin.service';
import type { StudioSettingsService } from '../../src/shared/studio-settings.service';
import type { AuditService } from '../../src/shared/audit.service';
import type { Db } from '../../src/shared/db';
import {
  isMidtransKeyValidForEnv,
  MidtransClient,
  parseMidtransNotification,
} from '../../src/payments/midtrans';
import { amountIdr } from '../../src/payments/payment-guards';
import {
  type AuthRequest,
  CUSTOMER_ABSOLUTE_SESSION_MS,
  hashPassword,
  isSessionExpiredAbsolute,
  STAFF_ABSOLUTE_SESSION_MS,
} from '../../src/shared/security';

test('PRD 5.4: perhitungan kuota prorata bulanan tidak melebihi kuota normal dan kebal duplikasi rentang', () => {
  assert.equal(monthlyQuota(8, '2026-11', [{ starts_on: '2026-11-01', ends_on: '2026-11-30' }]), 8);
  assert.equal(
    monthlyQuota(8, '2026-11', [
      { starts_on: '2026-11-01', ends_on: '2026-11-30' },
      { starts_on: '2026-11-01', ends_on: '2026-11-30' },
    ]),
    8,
  );
  assert.equal(monthlyQuota(8, '2026-11', [{ starts_on: '2026-11-16', ends_on: '2026-11-30' }]), 4);
  assert.equal(monthlyQuota(8, '2026-11', [{ starts_on: '2026-12-01', ends_on: '2026-12-31' }]), 0);
  assert.equal(membershipEndDate('2026-01-31', 1), '2026-02-28');
});

test('PRD 5.5 & 5.7: batas cut-off pembatalan dan jendela check-in lobi 60 menit ditegakkan presisi', () => {
  const startsAt = Date.parse('2026-11-23T09:00:00+08:00');
  const endsAt = Date.parse('2026-11-23T10:00:00+08:00');

  assert.equal(isCancellationTimely(startsAt - 61 * 60_000, startsAt, 60), true);
  assert.equal(isCancellationTimely(startsAt - 60 * 60_000, startsAt, 60), false);

  assert.throws(
    () => assertLobbyCheckInWindowOpen(new Date(startsAt), new Date(endsAt), 'Asia/Makassar', new Date(startsAt - 61 * 60_000)),
    /Belum masuk waktu check-in/,
  );
  assert.doesNotThrow(() =>
    assertLobbyCheckInWindowOpen(new Date(startsAt), new Date(endsAt), 'Asia/Makassar', new Date(startsAt - 60 * 60_000)),
  );
  assert.throws(
    () => assertLobbyCheckInWindowOpen(new Date(startsAt), new Date(endsAt), 'Asia/Makassar', new Date(endsAt + 1000)),
    /sudah berakhir/,
  );
});

test('PRD 5.6: webhook Midtrans memverifikasi SHA-512 secara ketat, menolak manipulasi nominal/status, dan menolak kunci SB- di produksi', () => {
  const serverKey = 'Mid-server-TestProdKeyOnly123456';
  const client = new MidtransClient(serverKey, 'production');

  assert.equal(isMidtransKeyValidForEnv('server', 'SB-Mid-server-SandboxKey123', 'production'), false);
  assert.equal(isMidtransKeyValidForEnv('client', 'SB-Mid-client-SandboxKey123', 'production'), false);
  assert.equal(isMidtransKeyValidForEnv('signature', 'SB-Mid-server-SandboxSig123', 'production'), false);

  const validSig = createHash('sha512')
    .update(`CLS-order-120075000.00${serverKey}`)
    .digest('hex');

  const validPayload = parseMidtransNotification({
    order_id: 'CLS-order-1',
    status_code: '200',
    gross_amount: '75000.00',
    transaction_status: 'settlement',
    signature_key: validSig,
  });
  assert.ok(validPayload);
  assert.equal(client.verifyNotificationSignature(validPayload), true);

  // Manipulasi gross_amount atau status_code dengan signature lama wajib gagal
  assert.equal(
    client.verifyNotificationSignature({ ...validPayload, gross_amount: '1000.00' }),
    false,
  );
  assert.equal(
    client.verifyNotificationSignature({ ...validPayload, status_code: '201' }),
    false,
  );
  assert.equal(parseMidtransNotification({ order_id: 'CLS-1', signature_key: 'short' }), null);

  assert.equal(amountIdr('75000.00'), 75000);
  assert.equal(amountIdr('75000.50'), null);
  assert.equal(amountIdr('-75000.00'), null);
});

test('PRD 5.2: masa hidup sesi absolut 24 jam untuk seluruh staf dan 7 hari untuk pelanggan', () => {
  const now = Date.parse('2026-11-22T12:00:00Z');
  for (const staffRole of ['superadmin', 'admin', 'coach'] as const) {
    assert.equal(isSessionExpiredAbsolute(staffRole, now - STAFF_ABSOLUTE_SESSION_MS, now), false);
    assert.equal(isSessionExpiredAbsolute(staffRole, now - STAFF_ABSOLUTE_SESSION_MS - 1, now), true);
  }
  assert.equal(isSessionExpiredAbsolute('customer', now - STAFF_ABSOLUTE_SESSION_MS - 1, now), false);
  assert.equal(isSessionExpiredAbsolute('customer', now - CUSTOMER_ABSOLUTE_SESSION_MS - 1, now), true);
});

test('SEC-BL-01 regresi: MediaService melindungi banner community_events pada listPublicMedia dan menolak hapus permanen (409)', async () => {
  const mediaId = '11111111-1111-4111-8111-111111111111';
  const executedSql: string[] = [];
  let deleteAttempted = false;

  const queryHandler = async (sql: string) => {
    executedSql.push(sql);
    if (sql.includes('FROM media_assets a')) {
      return {
        rows: [
          {
            id: mediaId,
            filename: 'event-banner.webp',
            mimeType: 'image/webp',
            byteSize: 1024,
            createdAt: new Date(),
            used: /community_events[\s\S]*banner_media_id/i.test(sql),
          },
        ],
        rowCount: 1,
      };
    }
    if (sql.includes('SELECT storage_path FROM media_assets')) {
      return { rows: [{ storage_path: `${mediaId}.webp` }], rowCount: 1 };
    }
    if (sql.includes('FROM studio WHERE logo_media_id')) {
      const checksEvents = /community_events[\s\S]*banner_media_id/i.test(sql);
      return checksEvents ? { rows: [{ '?column?': 1 }], rowCount: 1 } : { rows: [], rowCount: 0 };
    }
    if (sql.includes('DELETE FROM media_assets')) {
      deleteAttempted = true;
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  const fakeDb = {
    query: queryHandler,
    transaction: async <T>(fn: (client: { query: typeof queryHandler }) => Promise<T>) => fn({ query: queryHandler }),
  } as unknown as Db;

  const service = new MediaService(fakeDb);
  const items = (await service.listPublicMedia()) as Array<{ used?: boolean }>;
  assert.equal(items[0].used, true);
  assert.match(executedSql[0], /community_events[\s\S]*banner_media_id/i);

  await assert.rejects(() => service.removePublicMedia(mediaId), ConflictException);
  assert.equal(deleteAttempted, false);
});

test('SEC-BL-01 regresi: migrasi SQL 036 mengubah FK community_events.banner_media_id menjadi ON DELETE RESTRICT', () => {
  const migrationPath = resolve(__dirname, '../../../migrations/036_restrict_event_banner_delete.sql');
  assert.equal(existsSync(migrationPath), true, 'Migrasi 036_restrict_event_banner_delete.sql wajib ada');
  const sql = readFileSync(migrationPath, 'utf8');
  assert.match(sql, /ALTER TABLE community_events/i);
  assert.match(sql, /FOREIGN KEY\s*\(\s*banner_media_id\s*\)/i);
  assert.match(sql, /REFERENCES media_assets\s*\(\s*id\s*\)/i);
  assert.match(sql, /ON DELETE RESTRICT/i);
});

test('SEC-BL-02 regresi: deleteCustomerAccount menolak paket pending_payment dan memeriksa kelas sedang berlangsung (ends_at > now())', async () => {
  const password = 'PasswordAmanUji123!';
  const passwordHash = await hashPassword(password);
  const executedSql: string[] = [];

  const queryHandler = async (sql: string) => {
    executedSql.push(sql);
    if (sql.includes('FROM app_users WHERE id = $1')) {
      return {
        rows: [{ id: 'cust-1', email: 'subjek@example.id', password_hash: passwordHash, avatar_media_id: null }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM package_purchases')) {
      return { rows: [{ '?column?': 1 }], rowCount: 1 };
    }
    if (sql.includes('FROM wallet_accounts')) {
      return { rows: [{ balance_idr: '0' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  const fakeDb = {
    query: queryHandler,
    transaction: async <T>(fn: (client: { query: typeof queryHandler }) => Promise<T>) => fn({ query: queryHandler }),
  } as unknown as Db;
  const fakeAudit = { record: async () => undefined } as unknown as AuditService;
  const fakeReq = {
    session: { destroy: (cb: () => void) => cb() },
    headers: {},
    ip: '127.0.0.1',
  } as unknown as AuthRequest;
  const fakeRes = { clearCookie: () => undefined } as unknown as Response;

  const privacy = new PrivacyService(fakeDb, fakeAudit);
  await assert.rejects(
    () =>
      privacy.deleteCustomerAccount(
        {
          id: 'cust-1',
          email: 'subjek@example.id',
          full_name: 'Subjek Uji',
          role: 'customer',
          password_change_required: false,
          avatar_media_id: null,
          permissions: [],
        },
        { password, confirmText: 'HAPUS AKUN' },
        fakeReq,
        fakeRes,
      ),
    ConflictException,
  );

  const bookingCheckSql = executedSql.find((sql) => sql.includes('FROM bookings b JOIN class_sessions s'));
  assert.ok(bookingCheckSql, 'Query pemeriksaan booking aktif wajib dijalankan');
  assert.match(bookingCheckSql, /s\.ends_at\s*>\s*now\(\)/i);
  assert.equal(
    executedSql.some((sql) => /FROM package_purchases[\s\S]*pending_payment/i.test(sql)),
    true,
    'Query pemeriksaan package_purchases pending_payment wajib dijalankan',
  );
});

test('SEC-BL-02 regresi: deleteCustomerAccount membersihkan account_number_last4, password_reset_tokens, dan auth_login_attempts tanpa mengubah user_consents', async () => {
  const password = 'PasswordAmanUji123!';
  const passwordHash = await hashPassword(password);
  const executed: Array<{ sql: string; params?: unknown[] }> = [];

  const queryHandler = async (sql: string, params?: unknown[]) => {
    executed.push({ sql, params });
    if (sql.includes('FROM app_users WHERE id = $1')) {
      return {
        rows: [{ id: 'cust-2', email: 'hapus@example.id', password_hash: passwordHash, avatar_media_id: null }],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM wallet_accounts')) {
      return { rows: [{ balance_idr: '0' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };

  const fakeDb = {
    query: queryHandler,
    transaction: async <T>(fn: (client: { query: typeof queryHandler }) => Promise<T>) => fn({ query: queryHandler }),
  } as unknown as Db;
  const fakeAudit = { record: async () => undefined } as unknown as AuditService;
  const fakeReq = {
    session: { destroy: (cb: () => void) => cb() },
    headers: {},
    ip: '127.0.0.1',
  } as unknown as AuthRequest;
  const fakeRes = { clearCookie: () => undefined } as unknown as Response;

  const result = await new PrivacyService(fakeDb, fakeAudit).deleteCustomerAccount(
    {
      id: 'cust-2',
      email: 'hapus@example.id',
      full_name: 'Subjek Hapus',
      role: 'customer',
      password_change_required: false,
      avatar_media_id: null,
      permissions: [],
    },
    { password, confirmText: 'HAPUS AKUN' },
    fakeReq,
    fakeRes,
  );
  assert.deepEqual(result, { deleted: true, anonymized: true });

  const withdrawalAnon = executed.find((q) => /UPDATE wallet_withdrawals/i.test(q.sql));
  assert.ok(withdrawalAnon, 'wallet_withdrawals wajib dianonimkan');
  assert.match(withdrawalAnon.sql, /account_number_last4\s*=\s*NULL/i);

  assert.equal(
    executed.some((q) => /DELETE FROM password_reset_tokens WHERE user_id\s*=\s*\$1/i.test(q.sql)),
    true,
    'password_reset_tokens wajib dibersihkan saat penghapusan akun',
  );
  assert.equal(
    executed.some((q) => /DELETE FROM auth_login_attempts WHERE email\s*=\s*\$1/i.test(q.sql)),
    true,
    'auth_login_attempts wajib dibersihkan saat penghapusan akun',
  );
  assert.equal(
    executed.some((q) => /(?:UPDATE|DELETE)[\s\S]*user_consents/i.test(q.sql)),
    false,
    'user_consents bersifat append-only untuk wellness_app dan tidak boleh di-UPDATE/DELETE',
  );
});

test('SEC-BL-02 regresi: AuthService.register dan EventsService.registerEvent (terautentikasi) tidak mengisi guest_email plaintext di user_consents, dan PRD 5.10 selaras', async () => {
  const consentInserts: Array<{ sql: string; params?: unknown[] }> = [];

  const authQueryHandler = async (sql: string, params?: unknown[]) => {
    if (sql.includes('INSERT INTO app_users')) return { rows: [{ id: 'new-user-1' }], rowCount: 1 };
    if (sql.includes('INSERT INTO user_consents')) consentInserts.push({ sql, params });
    return { rows: [], rowCount: 1 };
  };
  const authDb = {
    query: authQueryHandler,
    transaction: async <T>(fn: (client: { query: typeof authQueryHandler }) => Promise<T>) =>
      fn({ query: authQueryHandler }),
  } as unknown as Db;
  const authReq = {
    ip: '127.0.0.1',
    headers: { 'user-agent': 'SecurityTest/1.0' },
    session: { regenerate: (cb: (err?: unknown) => void) => cb() },
  } as unknown as AuthRequest;

  await new AuthService(authDb, { record: async () => undefined } as unknown as AuditService).register(
    {
      email: 'daftar@example.id',
      fullName: 'Peserta Baru',
      password: 'PasswordKuatBanget123!',
      acceptedTerms: true,
      acceptedPrivacy: true,
    },
    authReq,
  );
  assert.equal(consentInserts.length, 1);
  assert.equal(
    (consentInserts[0].params ?? []).includes('daftar@example.id'),
    false,
    'AuthService.register tidak boleh menyimpan email plaintext ke user_consents.guest_email',
  );

  // Uji EventsService.registerEvent: saat customerId ada -> guest_email NULL; saat tamu -> guest_email terisi
  const eventConsents: Array<{ label: string; params?: unknown[] }> = [];
  const runEventRegister = async (label: string, customerId?: string) => {
    const evQuery = async (sql: string, params?: unknown[]) => {
      if (sql.includes('FROM community_events e')) return { rows: [{ id: 'evt-1', status: 'published', ended: false }], rowCount: 1 };
      if (sql.includes('FROM event_activities a')) {
        return { rows: [{ id: 'act-1', capacity: 20, title: 'Yoga Pagi', price_idr: 0, open: true }], rowCount: 1 };
      }
      if (sql.includes('SELECT count(*)::int AS count FROM event_registrations')) return { rows: [{ count: 0 }], rowCount: 1 };
      if (sql.includes('SELECT 1 FROM event_registrations')) return { rows: [], rowCount: 0 };
      if (sql.includes('INSERT INTO event_registrations')) {
        return { rows: [{ id: 'reg-1', access_token: 'a'.repeat(64) }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO user_consents')) {
        eventConsents.push({ label, params });
      }
      return { rows: [], rowCount: 1 };
    };
    const evDb = {
      query: evQuery,
      transaction: async <T>(fn: (client: { query: typeof evQuery }) => Promise<T>) => fn({ query: evQuery }),
    } as unknown as Db;
    const eventsService = new EventsService(
      evDb,
      {} as unknown as EventsAdminService,
      { getBookingCodePrefix: async () => 'WEL' } as unknown as StudioSettingsService,
    );
    await eventsService.register(
      'yoga-pantai',
      {
        activityId: 'act-1',
        guestName: 'Peserta Event',
        guestEmail: 'event@example.id',
        acceptedTerms: true,
        acceptedPrivacy: true,
      },
      customerId,
      { ip: '127.0.0.1', headers: { 'user-agent': 'SecurityTest/1.0' }, session: {} } as unknown as AuthRequest,
    );
  };

  await runEventRegister('registered-user', 'cust-99');
  await runEventRegister('guest-user', undefined);

  const regUserConsent = eventConsents.find((e) => e.label === 'registered-user');
  const guestConsent = eventConsents.find((e) => e.label === 'guest-user');
  assert.ok(regUserConsent && guestConsent);
  assert.equal(regUserConsent.params?.[0], 'cust-99');
  assert.equal(regUserConsent.params?.[1], null);
  assert.equal(guestConsent.params?.[0], null);
  assert.equal(guestConsent.params?.[1], 'event@example.id');

  const prdPath = resolve(__dirname, '../../../../PRD.md');
  if (existsSync(prdPath)) {
    const prdContent = readFileSync(prdPath, 'utf8');
    assert.match(prdContent, /POST \/api\/v1\/me\/privacy\/delete-account/);
  }
});

test('SEC-F2-04 regresi: Idempotency-Key khusus spasi/berkarakter kontrol ditolak di seluruh modul dan ProfileService menolak nama kosong', async () => {
  const unusedDb = {
    query: async () => {
      throw new Error('Tidak boleh menyentuh DB jika Idempotency-Key atau nama tidak valid');
    },
    transaction: async () => {
      throw new Error('Tidak boleh memulai transaksi jika Idempotency-Key tidak valid');
    },
  } as unknown as Db;
  const unusedPayments = {
    expirePending: async () => undefined,
    expirePendingPackages: async () => undefined,
    expirePendingEvents: async () => undefined,
  } as unknown as PaymentsService;

  const bookingService = new BookingService(
    unusedDb,
    unusedPayments,
    {} as unknown as StudioSettingsService,
  );
  const purchaseService = new MembershipPurchasesService(
    unusedDb,
    unusedPayments,
    {} as unknown as PaymentSettings,
  );
  const eventCheckoutService = new EventCheckoutService(unusedDb, unusedPayments);
  const withdrawalService = new WithdrawalService(unusedDb, { record: async () => undefined } as unknown as AuditService);

  for (const badKey of ['        ', 'idem key spasi', 'idem\r\n12345678']) {
    await assert.rejects(
      () => bookingService.createBooking('cust-1', { sessionId: 'sess-1', paymentChoice: 'single' }, badKey),
      BadRequestException,
    );
    await assert.rejects(
      () => purchaseService.create('cust-1', 'opt-1', badKey),
      BadRequestException,
    );
    await assert.rejects(
      () => eventCheckoutService.create('slug-1', 'act-1', 'cust-1', badKey),
      BadRequestException,
    );
    await assert.rejects(
      () =>
        withdrawalService.requestWithdrawal(
          {
            id: 'cust-1',
            email: 'u@example.id',
            full_name: 'Uji',
            role: 'customer',
            password_change_required: false,
            avatar_media_id: null,
            permissions: [],
          },
          {
            amountIdr: 50000,
            destinationType: 'bank',
            providerCode: 'BCA',
            accountNumber: '1234567890',
            accountName: 'Uji',
          },
          badKey,
          { ip: '127.0.0.1', headers: {} } as AuthRequest,
        ),
      BadRequestException,
    );
  }

  await assert.rejects(() => new ProfileService(unusedDb).updateFullName('cust-1', '   '), BadRequestException);
});

test('SEC-BL-03 regresi: parseSiteDocument membatasi blok hero maksimal 8 slide sambil mempertahankan batas 20 item untuk blok lain', () => {
  const doc = initialSiteDocument({
    name: 'Studio Uji',
    description: 'Deskripsi',
    address: 'Denpasar',
    logoMediaId: null,
    heroMediaId: null,
    galleryMediaIds: [],
  });
  const hero = doc.pages.home.find((section) => section.type === 'hero')!;
  const makeSlides = (count: number) =>
    Array.from({ length: count }, (_, idx) => ({
      title: `Slide ${idx + 1}`,
      body: 'Subjudul slide',
      caption: '',
      mediaId: null,
      link: '/jadwal',
    }));

  hero.items = makeSlides(8);
  assert.equal(parseSiteDocument(doc).pages.home.find((section) => section.type === 'hero')!.items.length, 8);

  hero.items = makeSlides(9);
  assert.throws(() => parseSiteDocument(doc), /Slide hero maksimal 8 item/);
});

test('SEC-BL-05 regresi: deleteSession cek ends_at <= now(), changeSession cek t.active = true, dan saveEventActivities validasi coach aktif serta kunci harga', async () => {
  // 1. deleteSession menolak sesi yang sudah lewat ends_at meski status belum disapu ke finished
  const deleteSessionDb = {
    query: async () => ({ rows: [], rowCount: 0 }),
    transaction: async <T>(fn: (client: { query: (sql: string) => Promise<unknown> }) => Promise<T>) =>
      fn({
        query: async (sql: string) => {
          if (sql.includes('FROM class_sessions WHERE id=$1 FOR UPDATE')) {
            return {
              rows: [{ id: 'sess-ended', status: 'scheduled', ended: /ends_at\s*<=\s*now\(\)/i.test(sql) }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 0 };
        },
      }),
  } as unknown as Db;

  const catalog = new CatalogAdminService(
    deleteSessionDb,
    { record: async () => undefined } as unknown as AuditService,
    {} as unknown as StudioSettingsService,
  );
  await assert.rejects(() => catalog.deleteSession('sess-ended'), ConflictException);

  // 2. changeSession mewajibkan t.active = true pada class_types
  let changeUpdateSql = '';
  const changeSessionDb = {
    query: async () => ({ rows: [], rowCount: 0 }),
    transaction: async <T>(fn: (client: { query: (sql: string) => Promise<unknown> }) => Promise<T>) =>
      fn({
        query: async (sql: string) => {
          if (sql.includes('SELECT id,status FROM class_sessions')) {
            return { rows: [{ id: 'sess-1', status: 'scheduled' }], rowCount: 1 };
          }
          if (sql.includes('FROM bookings WHERE session_id')) return { rows: [], rowCount: 0 };
          if (sql.includes('UPDATE class_sessions s')) {
            changeUpdateSql = sql;
            return { rows: [{ id: 'sess-1' }], rowCount: 1 };
          }
          return { rows: [], rowCount: 0 };
        },
      }),
  } as unknown as Db;

  await new CatalogAdminService(
    changeSessionDb,
    { record: async () => undefined } as unknown as AuditService,
    {} as unknown as StudioSettingsService,
  ).changeSession('sess-1', {
    classTypeId: '11111111-1111-4111-8111-111111111111',
    coachId: '22222222-2222-4222-8222-222222222222',
    localDate: '2026-12-01',
    localStartTime: '08:00',
    capacity: 12,
    priceIdr: 80000,
  });
  assert.match(changeUpdateSql, /t\.active\s*=\s*true/i);

  // 3. saveEventActivities: tolak perubahan price_idr saat sudah ada peserta & tolak coachId tidak aktif/bukan coach
  const priceLockClient = {
    query: async (sql: string) => {
      if (sql.includes('FROM event_activities WHERE event_id')) {
        return {
          rows: [{ id: 'act-1', start_time: '08:00', end_time: '09:00', local_date: '2026-12-01', price_idr: 50000 }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM event_registrations')) {
        return { rows: [{ activity_id: 'act-1', total: 2, active: 2 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as PoolClient;

  await assert.rejects(
    () =>
      saveEventActivities(priceLockClient, 'evt-1', [
        {
          id: 'act-1',
          title: 'Yoga Pantai',
          startTime: '08:00',
          endTime: '09:00',
          localDate: '2026-12-01',
          capacity: 20,
          priceIdr: 90000,
        },
      ]),
    ConflictException,
  );

  const invalidCoachClient = {
    query: async (sql: string) => {
      if (sql.includes('FROM event_activities WHERE event_id')) return { rows: [], rowCount: 0 };
      if (sql.includes('FROM event_registrations')) return { rows: [], rowCount: 0 };
      if (sql.includes("FROM app_users WHERE id = ANY($1::uuid[]) AND role = 'coach'")) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 1 };
    },
  } as unknown as PoolClient;

  await assert.rejects(
    () =>
      saveEventActivities(invalidCoachClient, 'evt-1', [
        {
          title: 'Yoga Pantai',
          startTime: '08:00',
          endTime: '09:00',
          localDate: '2026-12-01',
          capacity: 20,
          priceIdr: 0,
          coachId: '33333333-3333-4333-8333-333333333333',
          isGuestCoach: false,
        },
      ]),
    BadRequestException,
  );
});

test('SEC-BL-05 regresi: prepareSnapIntent membaca seat_hold_minutes, cancelSession memakai AuditService, dan listAdminWithdrawals mengaudit dekripsi rekening', async () => {
  // 1. Verifikasi query prepareSnapIntent memuat studio_policy.seat_hold_minutes (bukan hardcode 15)
  const snapIntentSrc = readFileSync(resolve(__dirname, '../../../src/payments/snap-intent.ts'), 'utf8');
  assert.match(snapIntentSrc, /seat_hold_minutes/i);
  assert.equal(/,\s*15,\s*\{\s*email:\s*intent\.email/i.test(snapIntentSrc), false);
  assert.equal(typeof prepareSnapIntent, 'function');

  // 2. cancelSession mencatat audit via AuditService (lengkap dengan resource_type & metadata)
  const cancelAuditQueries: Array<{ sql: string; params: unknown[] }> = [];
  const cancelQuery = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('INSERT INTO audit_logs')) {
      cancelAuditQueries.push({ sql, params });
    }
    if (sql.includes('SELECT status FROM class_sessions')) {
      return { rows: [{ status: 'scheduled' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };
  const cancelDb = {
    query: cancelQuery,
    transaction: async <T>(fn: (client: { query: typeof cancelQuery }) => Promise<T>) => fn({ query: cancelQuery }),
  } as unknown as Db;

  const cancellations = new CancellationsService(cancelDb, {} as unknown as PaymentsService);
  await cancellations.cancelSession('sess-audit-1', 'admin-1');
  assert.equal(cancelAuditQueries.length, 1);
  assert.match(cancelAuditQueries[0].sql, /resource_type/i);
  assert.equal(cancelAuditQueries[0].params[7], 'class_session');
  assert.equal(cancelAuditQueries[0].params[8], 'sess-audit-1');

  // 3. listAdminWithdrawals mencatat audit saat mendekripsi nomor rekening pending
  const prevPayoutId = process.env.PAYOUT_DATA_KEY_ID;
  const prevPayoutKeys = process.env.PAYOUT_DATA_KEYS;
  const prevMidtrans = process.env.MIDTRANS_SETTINGS_KEY;
  try {
    process.env.MIDTRANS_SETTINGS_KEY = Buffer.from('1234567890abcdef1234567890abcdef').toString('base64');
    process.env.PAYOUT_DATA_KEY_ID = 'sec-wd-1';
    process.env.PAYOUT_DATA_KEYS = JSON.stringify({
      'sec-wd-1': Buffer.from('fedcba0987654321fedcba0987654321').toString('base64'),
    });
    const encryptedAcc = encryptPayoutAccount('1234567890', 'cust-wd-1');

    const payoutAudits: Array<Record<string, unknown>> = [];
    const wdDb = {
      query: async () => ({
        rows: [
          {
            id: 'wd-1',
            customerId: 'cust-wd-1',
            customerName: 'Ayu',
            customerEmail: 'ayu@example.id',
            amountIdr: 50000,
            destinationType: 'bank',
            providerCode: 'BCA',
            accountNumber: encryptedAcc,
            accountNumberLast4: '7890',
            accountName: 'Ayu',
            status: 'pending',
            transferRefNote: null,
            rejectedReason: null,
            createdAt: new Date(),
            reviewedAt: null,
            proofMediaId: null,
          },
        ],
        rowCount: 1,
      }),
    } as unknown as Db;
    const wdAudit = {
      record: async (entry: Record<string, unknown>) => {
        payoutAudits.push(entry);
      },
    } as unknown as AuditService;

    const rows = await new WithdrawalService(wdDb, wdAudit).listAdminWithdrawals(
      {
        id: 'fin-1',
        email: 'fin@studio.id',
        full_name: 'Staf Keuangan',
        role: 'admin',
        password_change_required: false,
        avatar_media_id: null,
        permissions: ['finance_payouts'],
      },
      {},
    );
    assert.equal(rows[0].accountNumber, '1234567890');
    assert.equal(payoutAudits.length, 1);
    assert.equal(payoutAudits[0].action, 'view_payout_accounts');
  } finally {
    if (prevPayoutId === undefined) delete process.env.PAYOUT_DATA_KEY_ID;
    else process.env.PAYOUT_DATA_KEY_ID = prevPayoutId;
    if (prevPayoutKeys === undefined) delete process.env.PAYOUT_DATA_KEYS;
    else process.env.PAYOUT_DATA_KEYS = prevPayoutKeys;
    if (prevMidtrans === undefined) delete process.env.MIDTRANS_SETTINGS_KEY;
    else process.env.MIDTRANS_SETTINGS_KEY = prevMidtrans;
  }
});
