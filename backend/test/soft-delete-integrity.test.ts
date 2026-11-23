import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ArchiveQueryDto } from '../src/shared/dto/archive-query.dto';
import { archiveFilterSql, notDeletedSql, parseArchiveFilter } from '../src/shared/utils/soft-delete';
import { AdminLockersController } from '../src/lockers/controllers/lockers.controller';
import { CatalogAdminService } from '../src/catalog/services/catalog-admin.service';
import { EventsAdminService } from '../src/events/services/events-admin.service';
import { AdminAccountService } from '../src/auth/services/admin-account.service';
import { AuditService } from '../src/shared/audit.service';
import { StudioSettingsService } from '../src/shared/studio-settings.service';
import type { EventCheckoutService } from '../src/events/event-checkout.service';
import type { Actor, AuthRequest } from '../src/shared/security';
import type { Db } from '../src/shared/db';

function makeReq(role: Actor['role'], permissions: string[] = []): AuthRequest {
  return { actor: { id: randomUUID(), role, permissions } } as AuthRequest;
}

test('soft-delete helper & ArchiveQueryDto: filter terpusat valid dan menolak nilai asing', async () => {
  assert.equal(parseArchiveFilter(undefined), 'active');
  assert.equal(parseArchiveFilter('archived'), 'archived');
  assert.equal(parseArchiveFilter('all'), 'all');
  assert.equal(notDeletedSql('l'), 'l.deleted_at IS NULL');
  assert.equal(archiveFilterSql('archived', 'e'), 'e.deleted_at IS NOT NULL');
  assert.equal(archiveFilterSql('all', 'e'), 'TRUE');

  const ok = plainToInstance(ArchiveQueryDto, { archived: 'archived' });
  assert.equal((await validate(ok)).length, 0);
  const bad = plainToInstance(ArchiveQueryDto, { archived: 'purge' });
  assert.equal((await validate(bad)).length > 0, true);
});

test('lockers: restore memulihkan loker arsip, mencatat audit, dan menolak konflik 23505', async () => {
  const runRestore = (opts: { deletedAt: Date | null; duplicate?: boolean }) => {
    const queries: string[] = [];
    const db = {
      transaction: async (run: (client: unknown) => unknown) =>
        run({
          query: async (sql: string, params: unknown[] = []) => {
            queries.push(sql);
            if (sql.includes('SELECT id, deleted_at FROM lockers')) {
              return { rows: [{ id: params[0], deleted_at: opts.deletedAt }], rowCount: 1 };
            }
            if (sql.includes('UPDATE lockers SET deleted_at = NULL')) {
              if (opts.duplicate) throw Object.assign(new Error('dup'), { code: '23505' });
              return { rows: [], rowCount: 1 };
            }
            return { rows: [], rowCount: 1 };
          },
        }),
    } as unknown as Db;
    return { controller: new AdminLockersController(db), queries };
  };

  const alreadyActive = runRestore({ deletedAt: null });
  await assert.rejects(
    alreadyActive.controller.restore(makeReq('admin', ['lockers']), randomUUID()),
    /sudah aktif/,
  );

  const dup = runRestore({ deletedAt: new Date(), duplicate: true });
  await assert.rejects(
    dup.controller.restore(makeReq('admin', ['lockers']), randomUUID()),
    /sudah digunakan/,
  );

  const ok = runRestore({ deletedAt: new Date() });
  const id = randomUUID();
  const res = await ok.controller.restore(makeReq('admin', ['lockers']), id);
  assert.deepEqual(res, { restored: true, id });
  assert.ok(ok.queries.some((sql) => sql.includes('INSERT INTO audit_logs')));
});

test('catalog: deleteRule hanya menghapus sesi kosong masa depan, melepas sesi ber-riwayat, dan mencatat audit', async () => {
  const queries: string[] = [];
  const db = {
    query: async () => ({ rows: [], rowCount: 0 }),
    transaction: async (run: (client: unknown) => unknown) =>
      run({
        query: async (sql: string, params: unknown[] = []) => {
          queries.push(sql);
          if (sql.includes('FROM schedule_rules WHERE id = $1')) return { rows: [{ id: params[0] }], rowCount: 1 };
          if (sql.includes("b.status IN ('confirmed', 'pending_payment')")) return { rows: [], rowCount: 0 };
          if (sql.includes('DELETE FROM class_sessions')) return { rows: [], rowCount: 2 };
          return { rows: [], rowCount: 1 };
        },
      }),
  } as unknown as Db;

  const service = new CatalogAdminService(db, new AuditService(db), new StudioSettingsService(db));
  const res = await service.deleteRule(randomUUID(), randomUUID());
  assert.deepEqual(res, { deleted: true, futureSessionsRemoved: 2 });
  const deleteSessionsSql = queries.find((sql) => sql.includes('DELETE FROM class_sessions')) ?? '';
  assert.match(deleteSessionsSql, /NOT EXISTS \(SELECT 1 FROM bookings/);
  assert.match(deleteSessionsSql, /NOT EXISTS \(SELECT 1 FROM attendance/);
  assert.ok(queries.some((sql) => sql.includes('UPDATE class_sessions SET schedule_rule_id = NULL')));
  assert.ok(queries.some((sql) => sql.includes('INSERT INTO audit_logs')));
});

test('events: deleteEvent mengarsipkan event selesai/tanpa peserta aktif dan menolak jika peserta aktif', async () => {
  const build = (opts: { activeWindow: boolean; activeReg: number; status?: string }) => {
    const queries: string[] = [];
    const db = {
      transaction: async (run: (client: unknown) => unknown) =>
        run({
          query: async (sql: string, params: unknown[] = []) => {
            queries.push(sql);
            if (sql.includes('FROM community_events e')) {
              return {
                rows: [
                  {
                    id: params[0],
                    title: 'Morning Yoga',
                    status: opts.status ?? 'published',
                    active_window: opts.activeWindow,
                  },
                ],
                rowCount: 1,
              };
            }
            if (sql.includes("status = 'pending_payment'")) return { rows: [], rowCount: 0 };
            if (sql.includes("status = 'registered'")) return { rows: [], rowCount: opts.activeReg };
            if (sql.includes('UPDATE community_events SET deleted_at = now()')) {
              return { rows: [{ id: params[0] }], rowCount: 1 };
            }
            return { rows: [], rowCount: 1 };
          },
        }),
    } as unknown as Db;
    return {
      service: new EventsAdminService(db, {} as EventCheckoutService, new AuditService(db)),
      queries,
    };
  };

  const blocked = build({ activeWindow: true, activeReg: 1 });
  await assert.rejects(blocked.service.deleteEvent(randomUUID(), randomUUID()), /peserta terdaftar/);

  const archivedPast = build({ activeWindow: false, activeReg: 5, status: 'completed' });
  const id = randomUUID();
  const res = await archivedPast.service.deleteEvent(id, randomUUID());
  assert.deepEqual(res, { ok: true, deleted: true, archived: true, id });
  assert.ok(archivedPast.queries.some((sql) => sql.includes('UPDATE community_events SET deleted_at = now()')));
  assert.ok(archivedPast.queries.some((sql) => sql.includes('INSERT INTO audit_logs')));
});

test('accounts: akun teranonimisasi tidak dapat diaktifkan ulang/direset, dan pelatih dengan sesi mendatang ditolak nonaktif', async () => {
  const anonDb = {
    query: async () => ({ rows: [{ id: 'u1', role: 'admin', anonymized_at: new Date() }], rowCount: 1 }),
    transaction: async (run: (client: unknown) => unknown) =>
      run({
        query: async () => ({
          rows: [{ id: 'u1', role: 'customer', email: 'deleted@anonymized.local', full_name: 'Akun Dihapus', anonymized_at: new Date() }],
          rowCount: 1,
        }),
      }),
  } as unknown as Db;

  const svc = new AdminAccountService(anonDb);
  const req = makeReq('superadmin');
  await assert.rejects(svc.updateAccountStatus(req.actor!.id, randomUUID(), { disabled: false }, req), /dianonimkan/);
  await assert.rejects(
    svc.resetPassword(req.actor!, randomUUID(), { verificationNote: 'test verifikasi' }, req),
    /dianonimkan/,
  );
  await assert.rejects(
    svc.updateAccountProfile(req.actor!.id, randomUUID(), { fullName: 'X', email: 'x@studio.id' }, req),
    /dianonimkan/,
  );

  const busyCoachDb = {
    transaction: async (run: (client: unknown) => unknown) =>
      run({
        query: async (sql: string) => {
          if (sql.includes('FROM app_users')) {
            return { rows: [{ id: 'c1', role: 'coach', anonymized_at: null }], rowCount: 1 };
          }
          if (sql.includes('FROM class_sessions')) return { rows: [{ '?column?': 1 }], rowCount: 1 };
          return { rows: [], rowCount: 0 };
        },
      }),
  } as unknown as Db;
  await assert.rejects(
    new AdminAccountService(busyCoachDb).updateAccountStatus(req.actor!.id, randomUUID(), { disabled: true }, req),
    /sesi kelas terjadwal/,
  );
});
