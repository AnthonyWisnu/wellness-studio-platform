import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegisterDto, StaffDto } from '../src/auth/auth';
import { RegisterEventDto } from '../src/events/events.dto';
import { DeleteAccountDto } from '../src/membership/privacy.controller';
import { getHealthSnapshotRetentionDays } from '../src/config/app-config';
import { HealthService } from '../src/health/health';
import type { Db } from '../src/shared/db';

test('RegisterDto dan RegisterEventDto mewajibkan persetujuan eksplisit Syarat & Ketentuan serta Kebijakan Privasi', async () => {
  const noConsent = plainToInstance(RegisterDto, {
    email: 'baru@example.id',
    fullName: 'Kadek Sari',
    password: 'KataSandiKuat123!',
    acceptedTerms: false,
    acceptedPrivacy: true,
  });
  assert.equal((await validate(noConsent)).length > 0, true);

  const okReg = plainToInstance(RegisterDto, {
    email: 'baru@example.id',
    fullName: 'Kadek Sari',
    password: 'KataSandiKuat123!',
    acceptedTerms: true,
    acceptedPrivacy: true,
  });
  assert.equal((await validate(okReg)).length, 0);

  // StaffDto tidak terpengaruh kewajiban checkbox pelanggan
  const okStaff = plainToInstance(StaffDto, {
    email: 'coach@studio.id',
    fullName: 'Coach Made',
    password: 'KataSandiStafKuat123!',
    role: 'coach',
  });
  assert.equal((await validate(okStaff)).length, 0);

  const badEventReg = plainToInstance(RegisterEventDto, {
    activityId: '123e4567-e89b-42d3-a456-426614174000',
    guestName: 'Tamu Event',
    guestEmail: 'tamu@example.id',
    acceptedTerms: true,
    acceptedPrivacy: false,
  });
  assert.equal((await validate(badEventReg)).length > 0, true);

  const okEventReg = plainToInstance(RegisterEventDto, {
    activityId: '123e4567-e89b-42d3-a456-426614174000',
    guestName: 'Tamu Event',
    guestEmail: 'tamu@example.id',
    acceptedTerms: true,
    acceptedPrivacy: true,
  });
  assert.equal((await validate(okEventReg)).length, 0);
});

test('DeleteAccountDto mewajibkan frasa konfirmasi tepat HAPUS AKUN', async () => {
  const bad = plainToInstance(DeleteAccountDto, { password: 'secret', confirmText: 'hapus akun' });
  assert.equal((await validate(bad)).length > 0, true);

  const ok = plainToInstance(DeleteAccountDto, { password: 'secret', confirmText: 'HAPUS AKUN' });
  assert.equal((await validate(ok)).length, 0);
});

test('getHealthSnapshotRetentionDays default 90 hari, dapat diatur lewat env, dan dipakai HealthService.cleanup', async () => {
  assert.equal(getHealthSnapshotRetentionDays({}), 90);
  assert.equal(getHealthSnapshotRetentionDays({ HEALTH_SNAPSHOT_RETENTION_DAYS: '60' }), 60);
  assert.throws(() => getHealthSnapshotRetentionDays({ HEALTH_SNAPSHOT_RETENTION_DAYS: '0' }), /1 dan 3650/);
  assert.throws(() => getHealthSnapshotRetentionDays({ HEALTH_SNAPSHOT_RETENTION_DAYS: 'abc' }), /bilangan bulat/);

  const original = process.env.HEALTH_SNAPSHOT_RETENTION_DAYS;
  process.env.HEALTH_SNAPSHOT_RETENTION_DAYS = '90';
  const calls: { sql: string; params?: unknown[] }[] = [];
  const fakeDb = {
    query: async (sql: string, params?: unknown[]) => {
      calls.push({ sql, params });
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Db;

  try {
    await new HealthService(fakeDb).cleanup();
    assert.equal(calls.length, 3);
    assert.equal(calls[0].sql.includes('health_snapshot_retention_days FROM studio_policy'), true);
    assert.equal(calls[1].sql.includes('DELETE FROM health_snapshots'), true);
    assert.equal(calls[2].sql.includes('DELETE FROM health_profile_revisions'), true);
    assert.deepEqual(calls[2].params, [90]);
    // Pastikan tidak menyentuh tabel keuangan
    for (const c of calls) {
      assert.equal(/payment_transactions|wallet_entries|wallet_withdrawals/i.test(c.sql), false);
    }

    // Jika studio_policy mengatur retensi dinamis (mis. 45 hari), cleanup memakai nilai studio_policy
    const policyCalls: { sql: string; params?: unknown[] }[] = [];
    const policyDb = {
      query: async (sql: string, params?: unknown[]) => {
        policyCalls.push({ sql, params });
        if (sql.includes('health_snapshot_retention_days FROM studio_policy')) {
          return { rows: [{ health_snapshot_retention_days: 45 }], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      },
    } as unknown as Db;
    await new HealthService(policyDb).cleanup();
    assert.deepEqual(policyCalls[2].params, [45]);
  } finally {
    if (original === undefined) delete process.env.HEALTH_SNAPSHOT_RETENTION_DAYS;
    else process.env.HEALTH_SNAPSHOT_RETENTION_DAYS = original;
  }
});
