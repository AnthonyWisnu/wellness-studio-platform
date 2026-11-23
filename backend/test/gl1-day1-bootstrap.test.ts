import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ServiceUnavailableException } from '@nestjs/common';
import { parseStudioInitConfig, initProductionStudio } from '../scripts/init-production-studio';
import { provisionOwnerAccount } from '../scripts/provision-owner';
import { PublicController } from '../src/catalog/public';
import { ExecutiveMetricsService } from '../src/catalog/services/executive-metrics.service';
import { CatalogAdminService } from '../src/catalog/services/catalog-admin.service';
import type { Db } from '../src/shared/db';
import type { AuditService } from '../src/shared/audit.service';
import type { StudioSettingsService } from '../src/shared/studio-settings.service';
import type { AuthRequest } from '../src/shared/security';

test('parseStudioInitConfig menggunakan default aman produksi (cutoff booking 30 menit, batal 60 menit, WITA) dan menolak input tidak valid', () => {
  const defaults = parseStudioInitConfig({});
  assert.equal(defaults.timezone, 'Asia/Makassar');
  assert.equal(defaults.bookingCutoffMinutes, 30);
  assert.equal(defaults.cancellationCutoffMinutes, 60);
  assert.equal(defaults.bookingCodePrefix, 'WEL');

  const custom = parseStudioInitConfig({
    STUDIO_NAME: 'Serenity Bali Studio',
    STUDIO_SLUG: 'serenity-bali',
    STUDIO_ADDRESS: 'Ubud, Bali',
    STUDIO_TIMEZONE: 'Asia/Makassar',
    STUDIO_BOOKING_CUTOFF_MINUTES: '45',
    STUDIO_CANCELLATION_CUTOFF_MINUTES: '120',
    STUDIO_BOOKING_CODE_PREFIX: 'SRN',
  });
  assert.equal(custom.name, 'Serenity Bali Studio');
  assert.equal(custom.bookingCutoffMinutes, 45);
  assert.equal(custom.cancellationCutoffMinutes, 120);
  assert.equal(custom.bookingCodePrefix, 'SRN');

  assert.throws(() => parseStudioInitConfig({ STUDIO_TIMEZONE: 'Invalid/Zone' }), /STUDIO_TIMEZONE/);
  assert.throws(() => parseStudioInitConfig({ STUDIO_BOOKING_CUTOFF_MINUTES: '-5' }), /STUDIO_BOOKING_CUTOFF_MINUTES/);
  assert.throws(() => parseStudioInitConfig({ STUDIO_CANCELLATION_CUTOFF_MINUTES: '-1' }), /STUDIO_CANCELLATION_CUTOFF_MINUTES/);
  assert.throws(() => parseStudioInitConfig({ STUDIO_SLUG: 'Invalid Slug!' }), /STUDIO_SLUG/);
});

test('initProductionStudio menyisipkan studio, studio_policy, dan site_content secara idempoten tanpa akun demo', async () => {
  const executedSql: string[] = [];
  const fakeDb = {
    async transaction<T>(fn: (client: { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number }> }) => Promise<T>) {
      return fn({
        async query(sql: string) {
          executedSql.push(sql);
          if (sql.includes('SELECT name, description')) {
            return {
              rows: [
                {
                  name: 'Serenity Bali',
                  description: 'Studio wellness',
                  address: 'Bali',
                  hero_title: 'Serenity Bali',
                  hero_subtitle: 'Studio wellness',
                  logo_media_id: null,
                  hero_media_id: null,
                },
              ],
              rowCount: 1,
            };
          }
          return { rows: [{ id: 1, studio_id: 1 }], rowCount: 1 };
        },
      });
    },
  } as unknown as Pick<Db, 'transaction'>;

  const result = await initProductionStudio(fakeDb, parseStudioInitConfig({ STUDIO_NAME: 'Serenity Bali' }));
  assert.deepEqual(result, { studioCreated: true, policyCreated: true, siteCreated: true });
  assert.ok(executedSql.some((s) => s.includes('INSERT INTO studio') && s.includes('ON CONFLICT (id) DO NOTHING')));
  assert.ok(executedSql.some((s) => s.includes('INSERT INTO studio_policy') && s.includes('ON CONFLICT (studio_id) DO NOTHING')));
  assert.ok(executedSql.some((s) => s.includes('INSERT INTO site_content') && s.includes('ON CONFLICT (studio_id) DO NOTHING')));
  assert.ok(!executedSql.some((s) => s.includes('app_users')));
});

test('provisionOwnerAccount membuka akun nonaktif (disabled_at = NULL) dan menghapus lockout login', async () => {
  const executedSql: string[] = [];
  const fakeDb = {
    async transaction<T>(fn: (client: { query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[]; rowCount: number }> }) => Promise<T>) {
      return fn({
        async query(sql: string) {
          executedSql.push(sql);
          return { rows: [{ id: '11111111-1111-4111-8111-111111111111' }], rowCount: 1 };
        },
      });
    },
  } as unknown as Pick<Db, 'transaction'>;

  const res = await provisionOwnerAccount(fakeDb, {
    email: 'owner@studio-bali.id',
    confirm: 'owner@studio-bali.id',
    password: 'SandiSementaraSuperAman2026!',
  });
  assert.equal(res.userId, '11111111-1111-4111-8111-111111111111');
  assert.ok(executedSql.some((s) => s.includes('disabled_at = NULL')));
  assert.ok(executedSql.some((s) => s.includes('DELETE FROM auth_login_attempts WHERE email = $1')));
  assert.ok(executedSql.some((s) => s.includes('DELETE FROM "session"')));
  assert.ok(executedSql.some((s) => s.includes('operator_provision_owner')));
});

test('PublicController mengembalikan 503 terkendali bila studio_policy belum diinisialisasi', async () => {
  const emptyDb = {
    async query() {
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Db;

  const controller = new PublicController(emptyDb);
  await assert.rejects(() => controller.packages(), ServiceUnavailableException);
  await assert.rejects(
    () => controller.sessions({ session: {} } as AuthRequest, {}),
    ServiceUnavailableException,
  );
});

test('ExecutiveMetricsService dan CatalogAdminService memfilter coach aktif (disabled_at IS NULL)', async () => {
  const queries: string[] = [];
  const captureDb = {
    async query(sql: string) {
      queries.push(sql);
      if (sql.includes('timezone')) return { rows: [{ timezone: 'Asia/Makassar' }], rowCount: 1 };
      return { rows: [{ id: 'sess-1', days: 7 }], rowCount: 1 };
    },
  } as unknown as Db;

  const metrics = new ExecutiveMetricsService(captureDb);
  await metrics.compute();
  assert.ok(
    queries.some((q) => q.includes("role = 'coach'") && q.includes('disabled_at IS NULL')),
    'ExecutiveMetricsService harus mengecualikan coach yang dinonaktifkan',
  );

  queries.length = 0;
  const catalog = new CatalogAdminService(
    captureDb,
    {} as AuditService,
    {} as StudioSettingsService,
  );
  await catalog.createSession({
    classTypeId: '11111111-1111-4111-8111-111111111111',
    coachId: '22222222-2222-4222-8222-222222222222',
    localDate: '2026-12-01',
    localStartTime: '09:00',
    capacity: 10,
    priceIdr: 100000,
  });
  assert.ok(
    queries.some((q) => q.includes("u.role='coach'") && q.includes('u.disabled_at IS NULL')),
    'CatalogAdminService.createSession harus menolak coach yang dinonaktifkan',
  );
});

test('Migrasi 031 menonaktifkan akun demo warisan dan konfigurasi bootstrap HTTP Nginx tersedia', () => {
  const migrationPath = join(process.cwd(), 'migrations', '031_disable_legacy_demo_accounts.sql');
  const sql = readFileSync(migrationPath, 'utf8');
  assert.ok(sql.includes('disabled_at = COALESCE(disabled_at, now())'));
  assert.ok(sql.includes('@wellness.example.test'));
  assert.ok(sql.includes('@wellness.test'));

  const bootstrapNginx = readFileSync(
    join(process.cwd(), '..', 'deploy', 'nginx', 'wellness-bootstrap-http.conf'),
    'utf8',
  );
  assert.ok(bootstrapNginx.includes('listen 80;'));
  assert.ok(bootstrapNginx.includes('/.well-known/acme-challenge/'));
  assert.ok(!bootstrapNginx.includes('ssl_certificate'));
});
