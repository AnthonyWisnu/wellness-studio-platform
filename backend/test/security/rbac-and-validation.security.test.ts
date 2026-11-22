import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BadRequestException, ForbiddenException, ValidationPipe } from '@nestjs/common';
import { HEADERS_METADATA } from '@nestjs/common/constants';
import {
  assertAnyPermission,
  assertPermission,
  assertRole,
  hashPassword,
  type Actor,
  type AuthRequest,
} from '../../src/shared/security';
import { ALLOWED_STAFF_PERMISSIONS } from '../../src/auth/dto/staff-permissions.dto';
import { BookingDto } from '../../src/booking/dto/booking.dto';
import {
  AccountStatusDto,
  ChangePasswordDto,
  RegisterDto,
  ResetPasswordDto,
  UpdateAccountProfileDto,
} from '../../src/auth/dto/auth.dto';
import { AuthService } from '../../src/auth/services/auth.service';
import { AdminAccountService } from '../../src/auth/services/admin-account.service';
import { PasswordResetService } from '../../src/auth/services/password-reset.service';
import type { MailService } from '../../src/mail/mail.service';
import { CreateWithdrawalDto, RejectWithdrawalDto } from '../../src/finance/dto/withdrawal.dto';
import { PolicyDto } from '../../src/catalog/admin.dto';
import { CatalogAdminService } from '../../src/catalog/services/catalog-admin.service';
import { AdminContentController, ContentDto } from '../../src/content/controllers/admin-content.controller';
import type { SiteService } from '../../src/content/site.service';
import type { MediaService } from '../../src/content/services/media.service';
import type { Db } from '../../src/shared/db';
import type { AuditEntry, AuditService } from '../../src/shared/audit.service';
import { StudioSettingsService } from '../../src/shared/studio-settings.service';
import { PublicController } from '../../src/catalog/public';
import { PublicEventsController } from '../../src/events/events.controller';
import { EventsService } from '../../src/events/events.service';
import type { EventsAdminService } from '../../src/events/services/events-admin.service';
import { initialSiteDocument, parseSiteDocument } from '../../src/content/site-document';
import { redactString } from '../../src/shared/logging/app-logger';
import { escapeLike, isValidGoogleMapsUrl } from '../../src/shared/validators/input-helpers';
import { buildPaymentsCsv } from '../../src/finance/utils/csv';

function reqFor(role: Actor['role'], permissions: string[] = []): AuthRequest {
  return {
    actor: {
      id: '00000000-0000-4000-8000-000000000001',
      email: `${role}@studio.test`,
      full_name: 'Akun Uji',
      role,
      password_change_required: false,
      permissions,
    },
  } as unknown as AuthRequest;
}

test('PRD 3.2: endpoint khusus superadmin menolak peran admin (bahkan dengan seluruh 9 izin modular), coach, dan customer', () => {
  const fullAdminReq = reqFor('admin', [...ALLOWED_STAFF_PERMISSIONS]);
  assert.throws(() => assertRole(fullAdminReq, 'superadmin'), ForbiddenException);
  assert.throws(() => assertRole(reqFor('coach'), 'superadmin'), ForbiddenException);
  assert.throws(() => assertRole(reqFor('customer'), 'superadmin'), ForbiddenException);
  assert.equal(assertRole(reqFor('superadmin'), 'superadmin').role, 'superadmin');
});

test('PRD 3.2: setiap izin modular admin terisolasi satu sama lain (least privilege)', () => {
  for (const granted of ALLOWED_STAFF_PERMISSIONS) {
    const req = reqFor('admin', [granted]);
    assert.equal(assertPermission(req, granted).role, 'admin');
    for (const other of ALLOWED_STAFF_PERMISSIONS) {
      if (other === granted) continue;
      assert.throws(() => assertPermission(req, other), ForbiddenException);
    }
  }
  assert.throws(() => assertAnyPermission(reqFor('admin', []), ...ALLOWED_STAFF_PERMISSIONS), ForbiddenException);
  assert.throws(() => assertAnyPermission(reqFor('customer'), 'front_desk'), ForbiddenException);
  assert.throws(() => assertAnyPermission(reqFor('coach'), 'classes_schedule'), ForbiddenException);
});

test('PRD 7.1: ValidationPipe global menolak field tambahan (anti mass-assignment) pada DTO sensitif', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

  await assert.rejects(
    () =>
      pipe.transform(
        {
          email: 'uji@example.com',
          fullName: 'Ayu Uji',
          password: 'SandiPanjangMinimal12!',
          acceptedTerms: true,
          acceptedPrivacy: true,
          role: 'superadmin',
        },
        { type: 'body', metatype: RegisterDto },
      ),
  );

  await assert.rejects(
    () =>
      pipe.transform(
        {
          sessionId: '11111111-1111-4111-8111-111111111111',
          paymentChoice: 'single',
          priceIdr: 0,
          customerId: '22222222-2222-4222-8222-222222222222',
        },
        { type: 'body', metatype: BookingDto },
      ),
  );

  await assert.rejects(
    () =>
      pipe.transform(
        {
          amountIdr: 50000,
          destinationType: 'bank',
          providerCode: 'BCA',
          accountNumber: '1234567890',
          accountName: 'Ayu Uji',
          status: 'completed',
        },
        { type: 'body', metatype: CreateWithdrawalDto },
      ),
  );
});

test('PRD 5.5 & 8: CreateWithdrawalDto menolak nominal di luar Rp10.000 s.d. Rp100.000.000, negatif, nol, dan desimal', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  for (const invalidAmount of [-10000, 0, 9999, 10000.5, 100_000_001]) {
    await assert.rejects(() =>
      pipe.transform(
        {
          amountIdr: invalidAmount,
          destinationType: 'bank',
          providerCode: 'BCA',
          accountNumber: '1234567890',
          accountName: 'Ayu Uji',
        },
        { type: 'body', metatype: CreateWithdrawalDto },
      ),
    );
  }
});

test('PRD 5.1 & 5.9: validator URL Google Maps menolak host internal/metadata, dan escapeLike + CSV formula dasar berfungsi', () => {
  assert.equal(isValidGoogleMapsUrl('https://www.google.com/maps/embed?pb=test'), true);
  assert.equal(isValidGoogleMapsUrl('http://169.254.169.254/latest/meta-data/'), false);
  assert.equal(isValidGoogleMapsUrl('https://127.0.0.1/maps'), false);
  assert.equal(isValidGoogleMapsUrl('https://maps.google.com.evil.test/maps'), false);
  assert.equal(isValidGoogleMapsUrl('https://evil.test/maps?q=google.com/maps'), false);
  assert.equal(isValidGoogleMapsUrl('javascript:alert(1)'), false);

  assert.equal(escapeLike("100%_admin\\test"), "100\\%\\_admin\\\\test");

  const csv = buildPaymentsCsv([
    {
      orderId: 'CLS-1',
      grossAmountIdr: 75000,
      status: 'success',
      createdAt: '2026-11-22T02:00:00Z',
      kind: 'Kelas',
      customerName: '=HYPERLINK("https://example.test")',
      customerEmail: '+admin@example.test',
      itemName: '@SUM(A1:A2)',
      reviewNote: ' -1+1',
    },
  ]);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"'\+admin@example\.test"/);
  assert.match(csv, /"'@SUM\(A1:A2\)"/);
  assert.match(csv, /"' -1\+1"/);
});

test('SEC-F2-01 regresi: PUT /admin/content memblokir perubahan bookingCodePrefix tanpa studio_policy dan mengaudit perubahan sah', async () => {
  let currentPrefix = 'WEL';
  const prefixUpdates: string[] = [];
  const auditInserts: Array<{ action: unknown; metadata: Record<string, unknown> }> = [];

  const fakeDb = {
    query: async (sql: string, params: unknown[] = []) => {
      if (sql.includes('INSERT INTO audit_logs')) {
        const rawMeta = typeof params[9] === 'string' ? (JSON.parse(params[9]) as Record<string, unknown>) : {};
        auditInserts.push({ action: params[2], metadata: rawMeta });
        return { rows: [] };
      }
      if (sql.includes('FROM studio WHERE id = 1')) {
        return {
          rows: [
            {
              name: 'Studio Uji',
              description: 'Deskripsi',
              address: 'Denpasar',
              heroTitle: 'Hero',
              heroSubtitle: 'Sub',
              logoMediaId: null,
              heroMediaId: null,
            },
          ],
        };
      }
      if (sql.includes('FROM studio_gallery')) {
        return { rows: [] };
      }
      return { rows: [] };
    },
  } as unknown as Db;

  const fakeSite = {
    draft: async () => ({
      draftVersion: 1,
      document: {
        profile: { name: 'Studio Uji', description: '', address: '', logoMediaId: null, heroMediaId: null, galleryMediaIds: [] },
        pages: { home: [{ type: 'hero', title: '', body: '' }] },
      },
    }),
    save: async () => ({ draftVersion: 2 }),
    publish: async () => undefined,
  } as unknown as SiteService;

  const fakeMedia = {} as unknown as MediaService;
  const fakeStudioSettings = {
    getBookingCodePrefix: async () => currentPrefix,
    updateBookingCodePrefix: async (raw: string) => {
      const clean = raw.trim().toUpperCase();
      prefixUpdates.push(clean);
      currentPrefix = clean;
      return clean;
    },
  } as unknown as StudioSettingsService;

  const controller = new AdminContentController(fakeDb, fakeSite, fakeMedia, fakeStudioSettings);
  const baseBody: ContentDto = {
    name: 'Studio Uji',
    description: 'Deskripsi',
    address: 'Denpasar',
    heroTitle: 'Hero',
    heroSubtitle: 'Sub',
    logoMediaId: null,
    heroMediaId: null,
    galleryMediaIds: [],
  };

  // Staf hanya memiliki studio_content: mencoba ubah prefix wajib ditolak 403
  await assert.rejects(
    () => controller.update(reqFor('admin', ['studio_content']), { ...baseBody, bookingCodePrefix: 'HACK' }),
    ForbiddenException,
  );
  assert.equal(prefixUpdates.length, 0);

  // Staf hanya memiliki studio_content: mengirim prefix yang tidak berubah (echo GET) tidak memutasi prefix
  await controller.update(reqFor('admin', ['studio_content']), { ...baseBody, bookingCodePrefix: 'WEL' });
  assert.equal(prefixUpdates.length, 0);

  // Staf dengan studio_content + studio_policy: boleh ubah prefix dan wajib tercatat di audit_logs
  await controller.update(reqFor('admin', ['studio_content', 'studio_policy']), {
    ...baseBody,
    bookingCodePrefix: 'SRA',
  });
  assert.deepEqual(prefixUpdates, ['SRA']);
  assert.equal(auditInserts.some((entry) => entry.metadata?.bookingCodePrefix === 'SRA'), true);
});

test('SEC-F2-01 regresi: PolicyDto dan ContentDto menolak bookingCodePrefix non-alfanumerik dengan 400', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
  for (const invalidPrefix of ['!!!', 'W-1', '   ', 'A', 'ABCDEFG']) {
    await assert.rejects(() =>
      pipe.transform(
        {
          guestScheduleDays: 7,
          memberScheduleDays: 30,
          bookingCutoffMinutes: 30,
          cancellationCutoffMinutes: 60,
          seatHoldMinutes: 15,
          monthlyClassQuota: 8,
          lockerEnabled: true,
          bookingCodePrefix: invalidPrefix,
        },
        { type: 'body', metatype: PolicyDto },
      ),
    );

    await assert.rejects(() =>
      pipe.transform(
        {
          name: 'Studio Uji',
          description: 'Deskripsi',
          address: 'Denpasar',
          heroTitle: 'Hero',
          heroSubtitle: 'Sub',
          logoMediaId: null,
          heroMediaId: null,
          galleryMediaIds: [],
          bookingCodePrefix: invalidPrefix,
        },
        { type: 'body', metatype: ContentDto },
      ),
    );
  }
});

test('SEC-F2-01 regresi: CatalogAdminService.setPolicies menolak prefix tidak valid dan mencatat bookingCodePrefix di audit_logs', async () => {
  const auditEntries: AuditEntry[] = [];
  let savedPrefix = 'WEL';

  const queryHandler = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('UPDATE studio SET booking_code_prefix')) {
      savedPrefix = String(params[0]);
      return { rows: [] };
    }
    if (sql.includes('SELECT COALESCE(booking_code_prefix')) {
      return { rows: [{ prefix: savedPrefix }] };
    }
    if (sql.includes('FROM studio_policy WHERE studio_id = 1')) {
      return {
        rows: [
          {
            guestScheduleDays: 7,
            memberScheduleDays: 30,
            bookingCutoffMinutes: 30,
            cancellationCutoffMinutes: 60,
            seatHoldMinutes: 15,
            monthlyClassQuota: 8,
            lockerEnabled: true,
          },
        ],
      };
    }
    return { rows: [] };
  };

  const fakeDb = {
    query: queryHandler,
    transaction: async <T>(fn: (client: { query: typeof queryHandler }) => Promise<T>) => fn({ query: queryHandler }),
  } as unknown as Db;

  const fakeAudit = {
    record: async (entry: AuditEntry) => {
      auditEntries.push(entry);
    },
  } as unknown as AuditService;

  const service = new CatalogAdminService(fakeDb, fakeAudit, new StudioSettingsService(fakeDb));
  const validPolicy = {
    guestScheduleDays: 7,
    memberScheduleDays: 30,
    bookingCutoffMinutes: 30,
    cancellationCutoffMinutes: 60,
    seatHoldMinutes: 15,
    monthlyClassQuota: 8,
    lockerEnabled: true,
  };

  await assert.rejects(
    () => service.setPolicies('admin-1', { ...validPolicy, bookingCodePrefix: '!!!' }, reqFor('superadmin')),
    BadRequestException,
  );

  const result = await service.setPolicies(
    'admin-1',
    { ...validPolicy, bookingCodePrefix: 'sra' },
    reqFor('superadmin'),
  );
  assert.equal(result.bookingCodePrefix, 'SRA');
  assert.equal(auditEntries.length, 1);
  assert.equal(auditEntries[0].metadata?.bookingCodePrefix, 'SRA');
});

test('SEC-F2-02 regresi: AuthService.changePassword mencabut seluruh password_reset_tokens aktif milik pengguna', async () => {
  const currentPassword = 'SandiLamaKuat123!';
  const currentHash = await hashPassword(currentPassword);
  const executedSql: string[] = [];

  const queryHandler = async (sql: string) => {
    executedSql.push(sql);
    if (sql.includes('SELECT password_hash FROM app_users')) {
      return { rows: [{ password_hash: currentHash }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  };
  const fakeDb = {
    query: queryHandler,
    transaction: async <T>(fn: (client: { query: typeof queryHandler }) => Promise<T>) => fn({ query: queryHandler }),
  } as unknown as Db;
  const fakeAudit = { record: async () => undefined } as unknown as AuditService;

  const req = {
    ...reqFor('customer'),
    sessionID: 'sid-baru-1',
    session: {
      userId: '00000000-0000-4000-8000-000000000001',
      regenerate: (cb: (err?: unknown) => void) => cb(),
    },
  } as unknown as AuthRequest;

  await new AuthService(fakeDb, fakeAudit).changePassword(req, {
    currentPassword,
    newPassword: 'SandiBaruLebihKuat456!',
  });

  assert.equal(
    executedSql.some((sql) => /UPDATE password_reset_tokens SET used_at\s*=\s*now\(\)/i.test(sql)),
    true,
    'changePassword wajib mencabut seluruh password_reset_tokens aktif',
  );
});

test('SEC-F2-02 regresi: AdminAccountService mencabut token reset, sesi, dan lockout pada resetPassword, ubah email, dan disable akun', async () => {
  const resetQueries: string[] = [];
  const resetQuery = async (sql: string) => {
    resetQueries.push(sql);
    if (sql.startsWith('SELECT role')) {
      return { rows: [{ role: 'customer', email: 'terkunci@example.id' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  };
  const resetDb = {
    query: resetQuery,
    transaction: async <T>(fn: (client: { query: typeof resetQuery }) => Promise<T>) => fn({ query: resetQuery }),
  } as unknown as Db;
  const fakeAudit = { record: async () => undefined } as unknown as AuditService;
  const superReq = reqFor('superadmin');

  await new AdminAccountService(resetDb, fakeAudit).resetPassword(
    superReq.actor!,
    '00000000-0000-4000-8000-000000000099',
    { verificationNote: 'Verifikasi identitas via KTP di meja depan' },
    superReq,
  );
  assert.equal(
    resetQueries.some((sql) => /UPDATE password_reset_tokens SET used_at\s*=\s*now\(\)/i.test(sql)),
    true,
    'resetPassword wajib mencabut token reset aktif',
  );
  assert.equal(
    resetQueries.some((sql) => /DELETE FROM auth_login_attempts WHERE email\s*=\s*\$1/i.test(sql)),
    true,
    'resetPassword wajib membersihkan lockout auth_login_attempts',
  );

  // updateAccountProfile saat email berubah: cabut token reset + sesi + lockout lama
  const profileQueries: string[] = [];
  const profileQuery = async (sql: string) => {
    profileQueries.push(sql);
    if (sql.includes('SELECT id, full_name, email, role')) {
      return {
        rows: [{ id: 'target-u1', full_name: 'Nama Lama', email: 'lama@example.id', role: 'coach' }],
        rowCount: 1,
      };
    }
    if (sql.includes('UPDATE app_users SET full_name')) {
      return {
        rows: [{ id: 'target-u1', fullName: 'Nama Baru', email: 'baru@example.id', role: 'coach' }],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 1 };
  };
  const profileDb = {
    query: profileQuery,
    transaction: async <T>(fn: (client: { query: typeof profileQuery }) => Promise<T>) => fn({ query: profileQuery }),
  } as unknown as Db;

  await new AdminAccountService(profileDb, fakeAudit).updateAccountProfile(
    superReq.actor!.id,
    'target-u1',
    { fullName: 'Nama Baru', email: 'baru@example.id' },
    superReq,
  );
  assert.equal(
    profileQueries.some((sql) => /UPDATE password_reset_tokens SET used_at\s*=\s*now\(\)/i.test(sql)),
    true,
    'updateAccountProfile saat email berubah wajib mencabut token reset aktif',
  );
  assert.equal(
    profileQueries.some((sql) => /DELETE FROM "session"/i.test(sql)),
    true,
    'updateAccountProfile saat email berubah wajib mencabut sesi aktif',
  );

  // updateAccountStatus saat disabled=true: cabut token reset aktif juga
  const statusQueries: string[] = [];
  const statusQuery = async (sql: string) => {
    statusQueries.push(sql);
    if (sql.includes('SELECT id, role FROM app_users')) {
      return { rows: [{ id: 'target-u2', role: 'admin' }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  };
  const statusDb = {
    query: statusQuery,
    transaction: async <T>(fn: (client: { query: typeof statusQuery }) => Promise<T>) => fn({ query: statusQuery }),
  } as unknown as Db;

  await new AdminAccountService(statusDb, fakeAudit).updateAccountStatus(
    superReq.actor!.id,
    'target-u2',
    { disabled: true, reason: 'Resign' },
    superReq,
  );
  assert.equal(
    statusQueries.some((sql) => /UPDATE password_reset_tokens SET used_at\s*=\s*now\(\)/i.test(sql)),
    true,
    'updateAccountStatus(disabled=true) wajib mencabut token reset aktif',
  );
});

test('SEC-F2-03 regresi: PasswordResetService.requestReset non-blocking saat adapter email lambat (anti-timing oracle)', async () => {
  const queryHandler = async (sql: string) => {
    if (sql.includes('SELECT id, full_name, password_hash, disabled_at FROM app_users')) {
      return {
        rows: [{ id: 'cust-reset-1', full_name: 'Peserta Reset', password_hash: 'scrypt$valid', disabled_at: null }],
        rowCount: 1,
      };
    }
    if (sql.includes('SELECT 1 FROM password_reset_tokens')) return { rows: [], rowCount: 0 };
    if (sql.includes('FROM studio WHERE id = 1')) return { rows: [{ name: 'Wellness Studio' }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  };
  const fakeDb = {
    query: queryHandler,
    transaction: async <T>(fn: (client: { query: typeof queryHandler }) => Promise<T>) => fn({ query: queryHandler }),
  } as unknown as Db;
  const fakeAudit = { record: async () => undefined } as unknown as AuditService;

  let mailInvoked = false;
  let mailResolved = false;
  let pendingMailDone: Promise<void> = Promise.resolve();
  let pendingTimer: NodeJS.Timeout | undefined;
  const slowMail = {
    sendPasswordReset: () => {
      mailInvoked = true;
      pendingMailDone = new Promise<void>((resolve) => {
        pendingTimer = setTimeout(() => {
          mailResolved = true;
          resolve();
        }, 450);
      });
      return pendingMailDone;
    },
  } as unknown as MailService;

  const service = new PasswordResetService(fakeDb, fakeAudit, slowMail);
  try {
    const startedAt = Date.now();
    await service.requestReset('terdaftar@example.id', { ip: '127.0.0.1', headers: {} } as AuthRequest);
    const elapsedMs = Date.now() - startedAt;

    assert.equal(mailInvoked, true, 'Adapter email tetap harus dipicu di latar belakang');
    assert.equal(
      elapsedMs < 250,
      true,
      `requestReset tidak boleh memblokir menunggu adapter email lambat (durasi: ${elapsedMs} ms)`,
    );
    assert.equal(mailResolved, false, 'Respons HTTP wajib kembali sebelum pengiriman SMTP/API lambat selesai');
  } finally {
    if (pendingTimer) clearTimeout(pendingTimer);
  }
});

test('SEC-F2-05 regresi: superadmin tidak dapat mereset sandi, menonaktifkan, atau mengubah profil superadmin lain via API', async () => {
  const otherSuperId = '00000000-0000-4000-8000-000000000002';
  const mutationAttempted: string[] = [];

  const queryHandler = async (sql: string) => {
    if (/^(UPDATE|DELETE)/i.test(sql.trim())) mutationAttempted.push(sql);
    if (sql.startsWith('SELECT role')) {
      return { rows: [{ role: 'superadmin', email: 'owner2@studio.id' }], rowCount: 1 };
    }
    if (sql.includes('SELECT id, role FROM app_users')) {
      return { rows: [{ id: otherSuperId, role: 'superadmin' }], rowCount: 1 };
    }
    if (sql.includes('SELECT id, full_name, email, role')) {
      return {
        rows: [{ id: otherSuperId, full_name: 'Owner Kedua', email: 'owner2@studio.id', role: 'superadmin' }],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 1 };
  };
  const fakeDb = {
    query: queryHandler,
    transaction: async <T>(fn: (client: { query: typeof queryHandler }) => Promise<T>) => fn({ query: queryHandler }),
  } as unknown as Db;
  const fakeAudit = { record: async () => undefined } as unknown as AuditService;

  const service = new AdminAccountService(fakeDb, fakeAudit);
  const superReq = reqFor('superadmin');

  await assert.rejects(
    () =>
      service.resetPassword(
        superReq.actor!,
        otherSuperId,
        { verificationNote: 'Mencoba reset superadmin lain lewat API' },
        superReq,
      ),
    ForbiddenException,
  );
  await assert.rejects(
    () => service.updateAccountStatus(superReq.actor!.id, otherSuperId, { disabled: true, reason: 'Uji' }, superReq),
    ForbiddenException,
  );
  await assert.rejects(
    () =>
      service.updateAccountProfile(
        superReq.actor!.id,
        otherSuperId,
        { fullName: 'Dibajak', email: 'dibajak@example.id' },
        superReq,
      ),
    ForbiddenException,
  );
  assert.equal(mutationAttempted.length, 0, 'Tidak boleh ada mutasi DB ketika target adalah superadmin lain');
});

test('SEC-F2-04 regresi: DTO sensitif menolak input whitespace-only pada verificationNote, nama, sandi, dan pencairan dana', async () => {
  const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });

  await assert.rejects(() =>
    pipe.transform({ verificationNote: '        ' }, { type: 'body', metatype: ResetPasswordDto }),
  );
  await assert.rejects(() =>
    pipe.transform({ disabled: true, reason: '   ' }, { type: 'body', metatype: AccountStatusDto }),
  );
  await assert.rejects(() =>
    pipe.transform(
      { fullName: '   ', email: 'valid@example.id' },
      { type: 'body', metatype: UpdateAccountProfileDto },
    ),
  );
  await assert.rejects(() =>
    pipe.transform(
      {
        email: 'baru@example.id',
        fullName: '   ',
        password: '            ',
        acceptedTerms: true,
        acceptedPrivacy: true,
      },
      { type: 'body', metatype: RegisterDto },
    ),
  );
  await assert.rejects(() =>
    pipe.transform(
      { currentPassword: 'OldPassword123!', newPassword: '            ' },
      { type: 'body', metatype: ChangePasswordDto },
    ),
  );
  await assert.rejects(() =>
    pipe.transform(
      {
        amountIdr: 50000,
        destinationType: 'bank',
        providerCode: '  ',
        accountNumber: '    ',
        accountName: '  ',
      },
      { type: 'body', metatype: CreateWithdrawalDto },
    ),
  );
  await assert.rejects(() =>
    pipe.transform({ reason: '   ' }, { type: 'body', metatype: RejectWithdrawalDto }),
  );
});

test('SEC-BL-04 regresi: buildPaymentsCsv menetralkan payload formula berawalan invisible Unicode, karakter kontrol, dan pipe', () => {
  const csv = buildPaymentsCsv([
    {
      orderId: 'CLS-csv-hardening',
      grossAmountIdr: 120000,
      status: 'success',
      createdAt: '2026-11-22T02:00:00Z',
      kind: 'Kelas',
      customerName: '\u200B=1+1',
      customerEmail: '\u0001=CMD|\' /C calc\'!A0',
      itemName: '|calc',
      reviewNote: '\u2060+SUM(A1:A5)',
    },
  ]);

  assert.match(csv, /"'\u200B=1\+1"/);
  assert.match(csv, /"'=CMD\|/);
  assert.equal(csv.includes('\u0001'), false, 'Karakter kontrol ASCII berbahaya harus dibersihkan dari CSV');
  assert.match(csv, /"'\|calc"/);
  assert.match(csv, /"'\u2060\+SUM\(A1:A5\)"/);
});

test('SEC-F2-07 regresi: PublicController memvalidasi sesi & memasang Vary: Cookie, dan PublicEventsController hanya menempelkan customer aktif', async () => {
  const executedParams: unknown[][] = [];

  // Sesi milik akun nonaktif (disabled_at != null): wajib jatuh ke guest_schedule_days (7), bukan member (30)
  const disabledSessionDb = {
    query: async (sql: string, params: unknown[] = []) => {
      executedParams.push(params);
      if (sql.includes('FROM studio_policy')) {
        return { rows: [{ guest_schedule_days: 7, member_schedule_days: 30 }], rowCount: 1 };
      }
      if (sql.includes('FROM app_users WHERE id = $1')) {
        return {
          rows: [
            {
              id: 'u-disabled',
              email: 'nonaktif@example.id',
              full_name: 'Akun Nonaktif',
              role: 'customer',
              password_hash: 'scrypt$valid',
              password_change_required: false,
              disabled_at: new Date(),
              temporary_password_expires_at: null,
              avatar_media_id: null,
              permissions: [],
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM memberships')) {
        return { rows: [{ '?column?': 1 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Db;

  const publicCtrl = new PublicController(disabledSessionDb);
  await publicCtrl.sessions(
    {
      session: {
        userId: 'u-disabled',
        createdAt: Date.now(),
        destroy: (cb: () => void) => cb(),
      },
    } as unknown as AuthRequest,
    {},
  );

  const sessionHeaders =
    (Reflect.getMetadata(HEADERS_METADATA, PublicController.prototype.sessions) as
      | Array<{ name: string; value: string }>
      | undefined) ?? [];
  assert.equal(
    sessionHeaders.some((h) => h.name.toLowerCase() === 'vary' && h.value.includes('Cookie')),
    true,
    'GET /public/sessions wajib menyertakan header Vary: Cookie',
  );
  assert.equal(
    sessionHeaders.some((h) => h.name.toLowerCase() === 'cache-control' && h.value.includes('private')),
    true,
    'GET /public/sessions wajib menyertakan header Cache-Control: private, no-store',
  );
  const sessionsQueryParams = executedParams.find((p) => p.length === 6);
  assert.ok(sessionsQueryParams, 'Query daftar sesi wajib dijalankan');
  assert.equal(
    sessionsQueryParams[1],
    7,
    'Akun nonaktif wajib dibatasi ke jendela tamu (7 hari), bukan member (30 hari)',
  );

  // PublicEventsController: sesi milik peran admin tidak boleh ditempel sebagai customer_id
  let insertedCustomerId: unknown = 'sentinel';
  const adminEventQuery = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM app_users WHERE id = $1')) {
      return {
        rows: [
          {
            id: 'admin-1',
            email: 'admin@studio.id',
            full_name: 'Admin',
            role: 'admin',
            password_hash: 'scrypt$valid',
            password_change_required: false,
            disabled_at: null,
            temporary_password_expires_at: null,
            avatar_media_id: null,
            permissions: [],
          },
        ],
        rowCount: 1,
      };
    }
    if (sql.includes('FROM community_events e')) return { rows: [{ id: 'evt-1', status: 'published', ended: false }], rowCount: 1 };
    if (sql.includes('FROM event_activities a')) {
      return { rows: [{ id: 'act-1', capacity: 20, title: 'Yoga', price_idr: 0, open: true }], rowCount: 1 };
    }
    if (sql.includes('SELECT count(*)::int AS count FROM event_registrations')) return { rows: [{ count: 0 }], rowCount: 1 };
    if (sql.includes('SELECT 1 FROM event_registrations')) return { rows: [], rowCount: 0 };
    if (sql.includes('INSERT INTO event_registrations')) {
      insertedCustomerId = params[2];
      return { rows: [{ id: 'reg-1', access_token: 'a'.repeat(64) }], rowCount: 1 };
    }
    return { rows: [], rowCount: 1 };
  };
  const adminEventDb = {
    query: adminEventQuery,
    transaction: async <T>(fn: (client: { query: typeof adminEventQuery }) => Promise<T>) =>
      fn({ query: adminEventQuery }),
  } as unknown as Db;

  const eventsService = new EventsService(
    adminEventDb,
    {} as unknown as EventsAdminService,
    { getBookingCodePrefix: async () => 'WEL' } as unknown as StudioSettingsService,
  );
  const eventsCtrl = new PublicEventsController(eventsService);
  await eventsCtrl.register(
    'yoga-pantai',
    {
      activityId: 'act-1',
      guestName: 'Admin Uji',
      guestEmail: 'admin@studio.id',
      acceptedTerms: true,
      acceptedPrivacy: true,
    },
    {
      ip: '127.0.0.1',
      headers: {},
      session: { userId: 'admin-1', createdAt: Date.now(), destroy: (cb: () => void) => cb() },
    } as unknown as AuthRequest,
  );
  assert.equal(
    insertedCustomerId,
    null,
    'Sesi non-customer (admin/coach/superadmin) tidak boleh terikat sebagai customer_id event publik',
  );
});

test('SEC-F2-08 regresi: URL Maps ketat (tolak port/userinfo/mapsfoo), iframe SiteContactForm bersandbox, dan logger meredaksi payout/Resend/token', () => {
  assert.equal(isValidGoogleMapsUrl('https://www.google.com/mapsfoo'), false);
  assert.equal(isValidGoogleMapsUrl('https://www.google.com:8443/maps/place/Sanur'), false);
  assert.equal(isValidGoogleMapsUrl('https://user:pass@www.google.com/maps/place/Sanur'), false);
  assert.equal(isValidGoogleMapsUrl('https://www.google.com/maps'), true);
  assert.equal(isValidGoogleMapsUrl('https://www.google.com/maps/place/Sanur'), true);

  const doc = initialSiteDocument({
    name: 'Studio Uji',
    description: 'Deskripsi',
    address: 'Denpasar',
    logoMediaId: null,
    heroMediaId: null,
    galleryMediaIds: [],
  });
  doc.contact.mapEmbedUrl = 'https://www.google.com:8443/maps/embed?pb=test';
  assert.throws(() => parseSiteDocument(doc), /Gunakan URL sematan/);
  doc.contact.mapEmbedUrl = 'https://user:pass@www.google.com/maps/embed?pb=test';
  assert.throws(() => parseSiteDocument(doc), /URL peta|Gunakan URL sematan/);

  const siteContactPath = resolve(__dirname, '../../../../frontend/src/features/admin/site/SiteContactForm.tsx');
  const siteContactSrc = readFileSync(siteContactPath, 'utf8');
  assert.match(siteContactSrc, /sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"/);
  assert.match(siteContactSrc, /referrerPolicy="strict-origin-when-cross-origin"/);

  const rawLog =
    'payout=payout:v1:k1:aabbcc:ddeeff:112233 key=re_TestApiKey1234567890 url=https://studio.id/reset-sandi?token=AbCdEfGhIjKlMnOpQrStUvWxYz123456&next=/';
  const redacted = redactString(rawLog);
  assert.equal(redacted.includes('payout:v1:'), false, 'Ciphertext payout wajib disensor di log');
  assert.equal(redacted.includes('re_TestApiKey1234567890'), false, 'Kunci API Resend wajib disensor di log');
  assert.equal(redacted.includes('AbCdEfGhIjKlMnOpQrStUvWxYz123456'), false, 'Query token reset wajib disensor di log');
});
