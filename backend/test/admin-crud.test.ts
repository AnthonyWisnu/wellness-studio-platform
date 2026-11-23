import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { AdminLockersController } from '../src/lockers/controllers/lockers.controller';
import { CatalogAdminService } from '../src/catalog/services/catalog-admin.service';
import { AdminAccountController } from '../src/auth/controllers/admin-account.controller';
import { AuditService } from '../src/shared/audit.service';
import { StudioSettingsService } from '../src/shared/studio-settings.service';
import type { Actor, AuthRequest } from '../src/shared/security';
import type { Db } from '../src/shared/db';

function makeReq(role: Actor['role'], permissions: string[] = []): AuthRequest {
  return { actor: { id: randomUUID(), role, permissions } } as AuthRequest;
}

test('lockers: PATCH mengubah kode menjadi huruf kapital dan menolak format tidak valid', async () => {
  const queries: Array<{ sql: string; params: unknown[] }> = [];
  const db = {
    transaction: async (run: (client: unknown) => unknown) =>
      run({
        query: async (sql: string, params: unknown[] = []) => {
          queries.push({ sql, params });
          if (sql.includes('SELECT id FROM lockers')) return { rows: [{ id: params[0] }], rowCount: 1 };
          return { rows: [{ id: params[1], code: params[0], active: true }], rowCount: 1 };
        },
      }),
  } as unknown as Db;

  const controller = new AdminLockersController(db);
  const req = makeReq('admin', ['lockers']);
  const lockerId = randomUUID();

  await assert.rejects(
    controller.updateCode(req, lockerId, { code: 'A 01!' }),
    /hanya boleh huruf, angka, dan tanda hubung/,
  );

  const updated = await controller.updateCode(req, lockerId, { code: ' b-12 ' });
  assert.equal(updated.code, 'B-12');
  assert.ok(queries.some((q) => q.sql.includes('UPDATE lockers SET code=$1')));
});

test('lockers: PATCH mendeteksi kode duplikat (23505) dan menolak akun tanpa izin lockers', async () => {
  const db = {
    transaction: async (run: (client: unknown) => unknown) =>
      run({
        query: async (sql: string, params: unknown[] = []) => {
          if (sql.includes('SELECT id FROM lockers')) return { rows: [{ id: params[0] }], rowCount: 1 };
          throw Object.assign(new Error('duplicate'), { code: '23505' });
        },
      }),
  } as unknown as Db;

  const controller = new AdminLockersController(db);
  await assert.rejects(
    async () => controller.updateCode(makeReq('admin', ['front_desk']), randomUUID(), { code: 'A-01' }),
    /Akses ditolak/,
  );
  await assert.rejects(
    async () => controller.updateCode(makeReq('admin', ['lockers']), randomUUID(), { code: 'A-01' }),
    /sudah digunakan/,
  );
});

test('lockers: DELETE mengarsipkan loker bersih/ber-riwayat lepas, menolak jika terisi aktif, dan mencatat audit', async () => {
  const scenarios = [
    { active: 1, expectedError: /sedang digunakan member aktif/ },
    { active: 0, expectedError: null },
  ] as const;

  for (const scenario of scenarios) {
    let archived = false;
    let audited = false;
    const db = {
      transaction: async (run: (client: unknown) => unknown) =>
        run({
          query: async (sql: string, params: unknown[] = []) => {
            if (sql.includes('SELECT id, code FROM lockers')) return { rows: [{ id: params[0], code: 'A-01' }], rowCount: 1 };
            if (sql.includes('released_at IS NULL')) return { rows: [], rowCount: scenario.active };
            if (sql.includes('UPDATE lockers SET deleted_at = now()')) {
              archived = true;
              return { rows: [{ id: params[0] }], rowCount: 1 };
            }
            if (sql.includes('INSERT INTO audit_logs')) {
              audited = true;
              return { rows: [], rowCount: 1 };
            }
            return { rows: [], rowCount: 0 };
          },
        }),
    } as unknown as Db;

    const controller = new AdminLockersController(db);
    const id = randomUUID();
    if (scenario.expectedError) {
      await assert.rejects(controller.remove(makeReq('admin', ['lockers']), id), scenario.expectedError);
      assert.equal(archived, false);
    } else {
      const res = await controller.remove(makeReq('admin', ['lockers']), id);
      assert.deepEqual(res, { deleted: true, archived: true, id });
      assert.equal(archived, true);
      assert.equal(audited, true);
    }
  }
});

test('catalog: deleteClassType mengarsipkan jika bebas jadwal aktif & CMS, menolak jika masih aktif/featured', async () => {
  const buildService = (opts: { upcomingSessions?: number; activeRules?: number; featuredInCms?: number }) => {
    let archived = false;
    let audited = false;
    const db = {
      query: async () => ({ rows: [], rowCount: 0 }),
      transaction: async (run: (client: unknown) => unknown) =>
        run({
          query: async (sql: string, params: unknown[] = []) => {
            if (sql.includes('FROM class_types WHERE id=$1')) {
              return { rows: [{ id: params[0], title: 'Vinyasa Flow' }], rowCount: 1 };
            }
            if (sql.includes('FROM class_sessions')) return { rows: [], rowCount: opts.upcomingSessions ?? 0 };
            if (sql.includes('FROM schedule_rules')) return { rows: [], rowCount: opts.activeRules ?? 0 };
            if (sql.includes('FROM site_content')) return { rows: [], rowCount: opts.featuredInCms ?? 0 };
            if (sql.includes('UPDATE class_types SET deleted_at = now()')) {
              archived = true;
              return { rows: [{ id: params[0] }], rowCount: 1 };
            }
            if (sql.includes('INSERT INTO audit_logs')) {
              audited = true;
              return { rows: [], rowCount: 1 };
            }
            return { rows: [], rowCount: 0 };
          },
        }),
    } as unknown as Db;
    return {
      service: new CatalogAdminService(db, new AuditService(db), new StudioSettingsService(db)),
      wasArchived: () => archived,
      wasAudited: () => audited,
    };
  };

  const blockedBySession = buildService({ upcomingSessions: 1 });
  await assert.rejects(blockedBySession.service.deleteClassType(randomUUID()), /sesi mendatang atau jadwal berulang/);
  assert.equal(blockedBySession.wasArchived(), false);

  const blockedByCms = buildService({ featuredInCms: 1 });
  await assert.rejects(blockedByCms.service.deleteClassType(randomUUID()), /Konten Publik/);
  assert.equal(blockedByCms.wasArchived(), false);

  const clean = buildService({});
  const id = randomUUID();
  const res = await clean.service.deleteClassType(id, randomUUID());
  assert.deepEqual(res, { deleted: true, archived: true, id });
  assert.equal(clean.wasArchived(), true);
  assert.equal(clean.wasAudited(), true);
});

test('catalog: deletePackage (soft delete) dan deleteSession (hard delete A2) melindungi transaksi aktif', async () => {
  const makeCatalog = (opts: {
    pendingPurchaseCount?: number;
    featuredInCms?: number;
    sessionStatus?: string;
    bookingCount?: number;
    attendanceCount?: number;
  }) => {
    let mutatedSql = '';
    const db = {
      query: async () => ({ rows: [], rowCount: 0 }),
      transaction: async (run: (client: unknown) => unknown) =>
        run({
          query: async (sql: string, params: unknown[] = []) => {
            if (sql.startsWith('DELETE FROM') || sql.includes('SET deleted_at = now()')) {
              mutatedSql = sql;
              return { rows: [{ id: params[0] }], rowCount: 1 };
            }
            if (sql.includes('FROM package_options')) {
              return { rows: [{ id: params[0], duration_months: 3 }], rowCount: 1 };
            }
            if (sql.includes('FROM package_purchases')) {
              return { rows: [], rowCount: opts.pendingPurchaseCount ?? 0 };
            }
            if (sql.includes('FROM site_content')) {
              return { rows: [], rowCount: opts.featuredInCms ?? 0 };
            }
            if (sql.includes('FROM class_sessions WHERE id=$1 FOR UPDATE')) {
              return { rows: [{ id: params[0], status: opts.sessionStatus ?? 'scheduled' }], rowCount: 1 };
            }
            if (sql.includes('FROM bookings')) return { rows: [], rowCount: opts.bookingCount ?? 0 };
            if (sql.includes('FROM attendance')) return { rows: [], rowCount: opts.attendanceCount ?? 0 };
            if (sql.includes('INSERT INTO audit_logs')) return { rows: [], rowCount: 1 };
            return { rows: [], rowCount: 0 };
          },
        }),
    } as unknown as Db;
    return {
      service: new CatalogAdminService(db, new AuditService(db), new StudioSettingsService(db)),
      getMutatedSql: () => mutatedSql,
    };
  };

  const pendingPkg = makeCatalog({ pendingPurchaseCount: 1 });
  await assert.rejects(pendingPkg.service.deletePackage(randomUUID()), /menunggu pembayaran/);

  const cmsPkg = makeCatalog({ featuredInCms: 1 });
  await assert.rejects(cmsPkg.service.deletePackage(randomUUID()), /Konten Publik/);

  const freePkg = makeCatalog({});
  const pkgId = randomUUID();
  assert.deepEqual(await freePkg.service.deletePackage(pkgId, randomUUID()), {
    deleted: true,
    archived: true,
    id: pkgId,
  });
  assert.match(freePkg.getMutatedSql(), /UPDATE package_options SET deleted_at = now\(\)/);

  const finishedSession = makeCatalog({ sessionStatus: 'finished' });
  await assert.rejects(finishedSession.service.deleteSession(randomUUID()), /sudah selesai/);

  const bookedSession = makeCatalog({ sessionStatus: 'scheduled', bookingCount: 1 });
  await assert.rejects(bookedSession.service.deleteSession(randomUUID()), /riwayat booking/);

  const emptySession = makeCatalog({ sessionStatus: 'cancelled', bookingCount: 0, attendanceCount: 0 });
  const sessionId = randomUUID();
  assert.deepEqual(await emptySession.service.deleteSession(sessionId, randomUUID()), { deleted: true, id: sessionId });
  assert.match(emptySession.getMutatedSql(), /DELETE FROM class_sessions/);
});

test('accounts: PATCH profil akun hanya untuk superadmin, mencatat audit, dan menolak email duplikat', async () => {
  const queries: string[] = [];
  const db = {
    transaction: async (run: (client: unknown) => unknown) =>
      run({
        query: async (sql: string, params: unknown[] = []) => {
          queries.push(sql);
          if (sql.includes('SELECT id, full_name, email, role')) {
            return {
              rows: [{ id: params[0], full_name: 'Nama Lama', email: 'lama@studio.id', role: 'coach' }],
              rowCount: 1,
            };
          }
          if (sql.includes('UPDATE app_users SET full_name')) {
            if (params[1] === 'duplikat@studio.id') {
              throw Object.assign(new Error('duplicate'), { code: '23505' });
            }
            return {
              rows: [{ id: params[2], fullName: params[0], email: params[1], role: 'coach' }],
              rowCount: 1,
            };
          }
          return { rows: [], rowCount: 1 };
        },
      }),
  } as unknown as Db;

  const controller = new AdminAccountController(db);
  const targetId = randomUUID();

  await assert.rejects(
    controller.updateAccountProfile(makeReq('admin', ['staff_management']), targetId, {
      fullName: 'Nama Baru',
      email: 'baru@studio.id',
    }),
    /Akses ditolak/,
  );

  const updated = await controller.updateAccountProfile(makeReq('superadmin'), targetId, {
    fullName: 'Nama Baru',
    email: 'BARU@Studio.ID',
  });
  assert.equal(updated.fullName, 'Nama Baru');
  assert.equal(updated.email, 'baru@studio.id');
  assert.ok(queries.some((sql) => sql.includes('INSERT INTO audit_logs')));

  await assert.rejects(
    controller.updateAccountProfile(makeReq('superadmin'), targetId, {
      fullName: 'Nama Baru',
      email: 'duplikat@studio.id',
    }),
    /sudah digunakan/,
  );
});
