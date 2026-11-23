import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PolicyDto } from '../src/catalog/admin.dto';
import { PublicController } from '../src/catalog/public';
import { CatalogAdminService } from '../src/catalog/services/catalog-admin.service';
import { CreateWithdrawalDto } from '../src/finance/dto/withdrawal.dto';
import { WithdrawalService } from '../src/finance/services/withdrawal.service';
import { AdminLegalController } from '../src/legal/legal.controller';
import { PublishLegalDocumentDto, UpdateLegalSettingsDto } from '../src/legal/legal.dto';
import { LegalService, readActiveConsentVersions, resolveLegalPlaceholders } from '../src/legal/legal.service';
import { AuditService } from '../src/shared/audit.service';
import type { Db } from '../src/shared/db';
import type { Actor, AuthRequest } from '../src/shared/security';
import { StudioSettingsService } from '../src/shared/studio-settings.service';

function makeAuthReq(actor: Partial<Actor> & { role: Actor['role'] }): AuthRequest {
  return {
    ip: '127.0.0.1',
    headers: {},
    actor: {
      id: actor.id ?? 'user-1',
      email: actor.email ?? 'user@studio.id',
      full_name: actor.full_name ?? 'Pengguna Uji',
      role: actor.role,
      password_change_required: false,
      avatar_media_id: null,
      permissions: actor.permissions ?? [],
    },
  } as unknown as AuthRequest;
}

test('Fase 1: PublicController.studio mengekspos seluruh kebijakan operasional real-time', async () => {
  const db = {
    query: async (sql: string) => {
      if (sql.includes('FROM studio s')) {
        return {
          rows: [
            {
              name: 'Serenity Studio',
              slug: 'serenity-studio',
              description: 'Ruang gerak',
              address: 'Canggu, Bali',
              timezone: 'Asia/Makassar',
              heroTitle: 'Serenity',
              heroSubtitle: 'Bali',
              logoMediaId: null,
              heroMediaId: null,
              guestScheduleDays: 10,
              memberScheduleDays: 45,
              bookingCutoffMinutes: 45,
              cancellationCutoffMinutes: 120,
              seatHoldMinutes: 20,
              monthlyClassQuota: 12,
              lockerEnabled: true,
              healthRetentionDays: 60,
              minWithdrawalIdr: 25000,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Db;

  const studio = await new PublicController(db).studio();
  assert.ok(studio);
  assert.equal(studio.bookingCutoffMinutes, 45);
  assert.equal(studio.cancellationCutoffMinutes, 120);
  assert.equal(studio.seatHoldMinutes, 20);
  assert.equal(studio.monthlyClassQuota, 12);
  assert.equal(studio.lockerEnabled, true);
  assert.equal(studio.healthRetentionDays, 60);
  assert.equal(studio.minWithdrawalIdr, 25000);
  assert.equal(studio.eventBookingCutoffMinutes, 15);
});

test('Fase 1: PolicyDto dan CatalogAdminService memvalidasi dan menyimpan healthRetentionDays serta minWithdrawalIdr', async () => {
  const badRetention = plainToInstance(PolicyDto, {
    guestScheduleDays: 7,
    memberScheduleDays: 30,
    bookingCutoffMinutes: 30,
    cancellationCutoffMinutes: 60,
    seatHoldMinutes: 15,
    monthlyClassQuota: 8,
    lockerEnabled: true,
    healthRetentionDays: 0,
    minWithdrawalIdr: 10000,
  });
  assert.equal((await validate(badRetention)).length > 0, true);

  const badMinWithdraw = plainToInstance(PolicyDto, {
    guestScheduleDays: 7,
    memberScheduleDays: 30,
    bookingCutoffMinutes: 30,
    cancellationCutoffMinutes: 60,
    seatHoldMinutes: 15,
    monthlyClassQuota: 8,
    lockerEnabled: true,
    healthRetentionDays: 90,
    minWithdrawalIdr: 500,
  });
  assert.equal((await validate(badMinWithdraw)).length > 0, true);

  const okDto = plainToInstance(PolicyDto, {
    guestScheduleDays: 7,
    memberScheduleDays: 30,
    bookingCutoffMinutes: 45,
    cancellationCutoffMinutes: 120,
    seatHoldMinutes: 20,
    monthlyClassQuota: 10,
    lockerEnabled: false,
    healthRetentionDays: 180,
    minWithdrawalIdr: 50000,
  });
  assert.equal((await validate(okDto)).length, 0);

  let savedRetention = 90;
  let savedMinWithdraw = 10000;
  const queryFn = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('UPDATE studio_policy')) {
      savedRetention = (params[7] as number | null) ?? savedRetention;
      savedMinWithdraw = (params[8] as number | null) ?? savedMinWithdraw;
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('SELECT COALESCE(booking_code_prefix')) {
      return { rows: [{ prefix: 'WEL' }], rowCount: 1 };
    }
    if (sql.includes('FROM studio_policy WHERE studio_id = 1')) {
      return {
        rows: [
          {
            guestScheduleDays: 7,
            memberScheduleDays: 30,
            bookingCutoffMinutes: 45,
            cancellationCutoffMinutes: 120,
            seatHoldMinutes: 20,
            monthlyClassQuota: 10,
            lockerEnabled: false,
            healthRetentionDays: savedRetention,
            minWithdrawalIdr: savedMinWithdraw,
          },
        ],
        rowCount: 1,
      };
    }
    return { rows: [], rowCount: 1 };
  };
  const db = {
    query: queryFn,
    transaction: async <T>(run: (c: { query: typeof queryFn }) => Promise<T>) => run({ query: queryFn }),
  } as unknown as Db;

  const service = new CatalogAdminService(db, new AuditService(db), new StudioSettingsService(db));
  const updated = await service.setPolicies('super-1', okDto, { ip: '127.0.0.1', headers: {} } as AuthRequest);
  assert.equal(updated.healthRetentionDays, 180);
  assert.equal(updated.minWithdrawalIdr, 50000);
});

test('Fase 1: WithdrawalService menegakkan batas minimum penarikan dinamis dari studio_policy', async () => {
  const validSmallDto = plainToInstance(CreateWithdrawalDto, {
    amountIdr: 5000,
    destinationType: 'bank',
    providerCode: 'BCA',
    accountNumber: '1234567890',
    accountName: 'Ayu Sari',
  });
  assert.equal((await validate(validSmallDto)).length, 0);

  const prevId = process.env.PAYOUT_DATA_KEY_ID;
  const prevKeys = process.env.PAYOUT_DATA_KEYS;
  process.env.PAYOUT_DATA_KEY_ID = 'p-1';
  process.env.PAYOUT_DATA_KEYS = JSON.stringify({ 'p-1': randomBytes(32).toString('base64') });

  try {
    const dbWithMin25k = {
      query: async () => ({ rows: [], rowCount: 0 }),
      transaction: async <T>(run: (c: { query: (sql: string) => Promise<unknown> }) => Promise<T>) =>
        run({
          query: async (sql: string) => {
            if (sql.includes('SELECT min_withdrawal_idr FROM studio_policy')) {
              return { rows: [{ min_withdrawal_idr: 25000 }], rowCount: 1 };
            }
            return { rows: [], rowCount: 0 };
          },
        }),
    } as unknown as Db;

    await assert.rejects(
      () =>
        new WithdrawalService(dbWithMin25k, new AuditService(dbWithMin25k)).requestWithdrawal(
          {
            id: 'cust-1',
            email: 'ayu@example.id',
            full_name: 'Ayu Sari',
            role: 'customer',
            password_change_required: false,
            avatar_media_id: null,
            permissions: [],
          },
          {
            amountIdr: 20000,
            destinationType: 'bank',
            providerCode: 'BCA',
            accountNumber: '1234567890',
            accountName: 'Ayu Sari',
          },
          'idem-min-withdraw-01',
          { ip: '127.0.0.1', headers: {} } as AuthRequest,
        ),
      (err: unknown) => err instanceof BadRequestException && /25\.000/.test(err.message),
    );
  } finally {
    if (prevId === undefined) delete process.env.PAYOUT_DATA_KEY_ID;
    else process.env.PAYOUT_DATA_KEY_ID = prevId;
    if (prevKeys === undefined) delete process.env.PAYOUT_DATA_KEYS;
    else process.env.PAYOUT_DATA_KEYS = prevKeys;
  }
});

test('Fase 2: Migrasi 040 dan apply-app-grants.sql mendefinisikan skema legal, seed 4 dokumen, dan pembatasan hak wellness_app', () => {
  const sql040 = readFileSync(
    join(process.cwd(), 'migrations', '040_policy_sync_and_legal_documents.sql'),
    'utf8',
  );
  assert.match(sql040, /ADD COLUMN IF NOT EXISTS health_snapshot_retention_days integer NOT NULL DEFAULT 90/);
  assert.match(sql040, /ADD COLUMN IF NOT EXISTS min_withdrawal_idr integer NOT NULL DEFAULT 10000/);
  assert.match(sql040, /CREATE TABLE IF NOT EXISTS studio_legal_settings/);
  assert.match(sql040, /CREATE TABLE IF NOT EXISTS legal_documents/);
  assert.match(sql040, /CREATE TABLE IF NOT EXISTS legal_document_revisions/);
  assert.match(sql040, /'privacy'/);
  assert.match(sql040, /'terms'/);
  assert.match(sql040, /'cookies'/);
  assert.match(sql040, /'health'/);
  assert.match(sql040, /\{\{cookieSessionName\}\}/);
  assert.match(sql040, /\{\{healthRetentionDays\}\}/);
  assert.match(sql040, /\{\{cancellationCutoffText\}\}/);
  assert.match(sql040, /\{\{minWithdrawalIdr\}\}/);

  const grantsSql = readFileSync(join(process.cwd(), '..', 'deploy', 'db', 'apply-app-grants.sql'), 'utf8');
  assert.match(grantsSql, /REVOKE DELETE, TRUNCATE ON TABLE studio_legal_settings FROM wellness_app/);
  assert.match(grantsSql, /REVOKE DELETE, TRUNCATE ON TABLE legal_documents FROM wellness_app/);
  assert.match(grantsSql, /REVOKE UPDATE, DELETE, TRUNCATE ON TABLE legal_document_revisions FROM wellness_app/);
});

test('Fase 3: resolveLegalPlaceholders mengganti variabel sistem dengan aman dan LegalService menyembunyikan riskReviewNote saat status approved', async () => {
  const rendered = resolveLegalPlaceholders(
    'Batal gratis {{cancellationCutoffText}}, tahan kursi {{seatHoldMinutes}} menit, minimal {{minWithdrawalIdr}}, cookie {{cookieSessionName}}, tidak dikenal {{unknownTag}}',
    {
      cancellationCutoffText: '2 jam',
      seatHoldMinutes: '20',
      minWithdrawalIdr: 'Rp25.000',
      cookieSessionName: 'wellness.sid',
    },
  );
  assert.equal(
    rendered,
    'Batal gratis 2 jam, tahan kursi 20 menit, minimal Rp25.000, cookie wellness.sid, tidak dikenal {{unknownTag}}',
  );

  const makeService = (legalStatus: 'draft' | 'approved') => {
    const db = {
      query: async (sql: string) => {
        if (sql.includes('FROM studio s')) {
          return {
            rows: [
              {
                name: 'Bali Serenity Studio',
                address: 'Jl. Seminyak 10',
                timezone: 'Asia/Makassar',
                guestScheduleDays: 7,
                memberScheduleDays: 30,
                bookingCutoffMinutes: 45,
                cancellationCutoffMinutes: 120,
                seatHoldMinutes: 20,
                monthlyClassQuota: 8,
                healthRetentionDays: 60,
                minWithdrawalIdr: 25000,
                contactEmail: 'halo@baliserenity.id',
              },
            ],
            rowCount: 1,
          };
        }
        if (sql.includes('FROM studio_legal_settings')) {
          return {
            rows: [
              {
                legalStatus,
                legalStatusBanner: legalStatus === 'approved' ? 'Dokumen Resmi Disahkan' : 'DRAF Tinjauan',
                legalEntityName: 'PT Bali Serenity Resmi',
                nib: '9120001234567',
                npwp: '01.111.222.3-905.000',
                businessLicenseNumber: 'OSS-123',
                pseRegistrationNumber: 'PSE-456',
                jurisdiction: 'Kota Denpasar, Provinsi Bali',
                taxStatus: 'PKP Terdaftar',
                pdpPicName: 'Made Widi',
                pdpPicRole: 'DPO / PIC PDP',
                pdpPicEmail: 'privasi@baliserenity.id',
                pdpPicPhone: '+628111111111',
                analyticsCookiesEnabled: false,
                updatedAt: new Date('2026-11-23T10:00:00Z'),
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      },
    } as unknown as Db;
    return new LegalService(db, new AuditService(db));
  };

  const draftDoc = await makeService('draft').getPublicDocument('terms');
  assert.equal(draftDoc.settings.legalStatus, 'draft');
  assert.match(draftDoc.document.title, /Bali Serenity Studio/);
  assert.match(draftDoc.document.clauses[2].body, /2 jam/);
  assert.ok(draftDoc.document.clauses[2].riskReviewNote, 'Status draft tetap menyertakan riskReviewNote');

  const approvedDoc = await makeService('approved').getPublicDocument('terms');
  assert.equal(approvedDoc.settings.legalStatus, 'approved');
  assert.equal(approvedDoc.document.clauses[2].riskReviewNote, undefined, 'Status approved tidak mengekspos riskReviewNote');

  await assert.rejects(() => makeService('approved').getPublicDocument('invalid-kind'), NotFoundException);
});

test('Fase 3: publishDocument menaikkan revision_seq, menyimpan riwayat append-only, dan readActiveConsentVersions membaca versi aktif DB', async () => {
  const revisions: Array<{ version: string; changeNote: string }> = [];
  const audits: Array<{ action: string; version?: unknown }> = [];
  let seq = 1;
  let activeVersion = '2026-11-v1';

  const queryFn = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('SELECT timezone FROM studio')) return { rows: [{ timezone: 'Asia/Makassar' }], rowCount: 1 };
    if (sql.includes('SELECT revision_seq, active_version FROM legal_documents')) {
      return { rows: [{ revision_seq: seq, active_version: activeVersion }], rowCount: 1 };
    }
    if (sql.includes('INSERT INTO legal_documents')) {
      activeVersion = params[2] as string;
      seq = params[3] as number;
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('INSERT INTO legal_document_revisions')) {
      revisions.push({ version: params[1] as string, changeNote: params[7] as string });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('INSERT INTO audit_logs')) {
      const meta = typeof params[9] === 'string' ? (JSON.parse(params[9]) as { version?: unknown }) : {};
      audits.push({ action: params[2] as string, version: meta.version });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('SELECT consent_doc_type, active_version FROM legal_documents')) {
      return {
        rows: [
          { consent_doc_type: 'terms', active_version: activeVersion },
          { consent_doc_type: 'privacy', active_version: '2026-11-v3' },
          { consent_doc_type: 'health_data', active_version: '2026-11-v4' },
        ],
        rowCount: 3,
      };
    }
    return { rows: [], rowCount: 0 };
  };

  const db = {
    query: queryFn,
    transaction: async <T>(run: (c: { query: typeof queryFn }) => Promise<T>) => run({ query: queryFn }),
  } as unknown as Db;

  const service = new LegalService(db, new AuditService(db));
  await service.publishDocument(
    'terms',
    'super-1',
    {
      title: 'Syarat Baru {{brandName}}',
      intro: 'Pengantar Syarat Baru untuk pelanggan {{legalEntityName}}.',
      clauses: [{ title: 'Pasal 1', body: 'Isi pasal minimal lima karakter untuk {{brandName}}.' }],
      legalBasis: ['KUHPerdata Pasal 1320'],
      changeNote: 'Penyesuaian klausul pembatalan',
    },
    makeAuthReq({ role: 'superadmin', id: 'super-1' }),
  );

  assert.equal(seq, 2);
  assert.match(activeVersion, /^\d{4}-\d{2}-v2$/);
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].version, activeVersion);
  assert.equal(revisions[0].changeNote, 'Penyesuaian klausul pembatalan');
  assert.equal(audits[0].action, 'publish_legal_document');
  assert.equal(audits[0].version, activeVersion);

  const consentVersions = await readActiveConsentVersions(db);
  assert.equal(consentVersions.terms, activeVersion);
  assert.equal(consentVersions.privacy, '2026-11-v3');
  assert.equal(consentVersions.health_data, '2026-11-v4');
});

test('Fase 3: AdminLegalController hanya mengizinkan superadmin dan DTO menolak input tidak sah', async () => {
  const controller = new AdminLegalController({} as LegalService);

  for (const role of ['admin', 'finance', 'coach', 'customer'] as const) {
    assert.throws(
      () =>
        controller.overview(
          makeAuthReq({
            role,
            permissions: ['studio_policy', 'studio_content', 'finance_reports'],
          }),
        ),
      ForbiddenException,
    );
    assert.throws(
      () =>
        controller.updateSettings(
          makeAuthReq({ role, permissions: ['studio_policy', 'studio_content'] }),
          {} as UpdateLegalSettingsDto,
        ),
      ForbiddenException,
    );
    assert.throws(
      () =>
        controller.publishDocument(
          makeAuthReq({ role, permissions: ['studio_content'] }),
          'privacy',
          {} as PublishLegalDocumentDto,
        ),
      ForbiddenException,
    );
    assert.throws(
      () => controller.resetDocument(makeAuthReq({ role, permissions: ['studio_content'] }), 'privacy'),
      ForbiddenException,
    );
  }

  const badSettings = plainToInstance(UpdateLegalSettingsDto, {
    legalStatus: 'unofficial',
    legalStatusBanner: 'Ok',
    legalEntityName: 'A',
    nib: '123',
    npwp: '123',
    businessLicenseNumber: '123',
    pseRegistrationNumber: '123',
    jurisdiction: 'Bali',
    taxStatus: 'PKP',
    pdpPicName: 'Sari',
    pdpPicRole: 'PIC',
    pdpPicEmail: 'bukan-email',
    pdpPicPhone: '+62811',
    analyticsCookiesEnabled: false,
  });
  assert.equal((await validate(badSettings, { whitelist: true, forbidNonWhitelisted: true })).length > 0, true);

  const emptyClausesDoc = plainToInstance(PublishLegalDocumentDto, {
    title: 'Kebijakan Privasi',
    intro: 'Pengantar dokumen sah minimal lima huruf.',
    clauses: [],
    legalBasis: ['UU No. 27 Tahun 2022'],
  });
  assert.equal((await validate(emptyClausesDoc, { whitelist: true, forbidNonWhitelisted: true })).length > 0, true);
});
