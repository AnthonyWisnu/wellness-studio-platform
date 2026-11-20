import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import {
  createScryptLimiter,
  hashPassword,
  needsPasswordRehash,
  verifyPassword,
} from '../src/shared/security';
import { isCompromisedDemoHash } from '../src/auth/utils/demo-credentials';
import { AuthController } from '../src/auth/auth';

function readMigrationHash(filename: string): string {
  const sql = readFileSync(resolve(process.cwd(), 'migrations', filename), 'utf8');
  const matched = sql.match(/scrypt\$131072\$8\$1\$[0-9a-f]+\$[0-9a-f]+/);
  assert.ok(matched, `Hash referensi pada ${filename} harus ditemukan`);
  return matched[0];
}

function legacyHash(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  return new Promise((resolvePromise, rejectPromise) => {
    scryptCallback(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
      (error, derived) => {
        if (error) rejectPromise(error);
        else resolvePromise(`scrypt$131072$8$1$${salt}$${derived.toString('hex')}`);
      },
    );
  });
}

test('isCompromisedDemoHash memblokir hash migrasi 014, 018, dan hash disabled', async () => {
  const hash014 = readMigrationHash('014_sync_demo_accounts.sql');
  const hash018 = readMigrationHash('018_revoke_published_demo_credentials.sql');
  const fresh = await hashPassword('SandiProduksiUnik2026!@#');

  assert.equal(isCompromisedDemoHash(hash014), true);
  assert.equal(isCompromisedDemoHash(hash018), true);
  assert.equal(isCompromisedDemoHash('disabled$00000000-0000-0000-0000-000000000000'), true);
  assert.equal(isCompromisedDemoHash(''), true);
  assert.equal(isCompromisedDemoHash(fresh), false);
});

test('hashPassword memakai N=32768 dan verifyPassword mendukung hash baru serta warisan N=131072', async () => {
  const secret = 'SandiPenggunaAman2026!@#';
  const current = await hashPassword(secret);
  const legacy = await legacyHash(secret);

  assert.ok(current.startsWith('scrypt$32768$8$1$'));
  assert.equal(needsPasswordRehash(current), false);
  assert.equal(needsPasswordRehash(legacy), true);

  assert.equal(await verifyPassword(secret, current), true);
  assert.equal(await verifyPassword('SandiSalah123456', current), false);
  assert.equal(await verifyPassword(secret, legacy), true);
  assert.equal(await verifyPassword('SandiSalah123456', legacy), false);
  assert.equal(await verifyPassword(secret, 'scrypt$16384$8$1$abc$def'), false);
  assert.equal(await verifyPassword(secret, 'disabled$revoked'), false);
});

test('createScryptLimiter membatasi konkurensi dan menolak antrean berlebih dengan 503', async () => {
  const limit = createScryptLimiter(2, 1);
  let active = 0;
  let peak = 0;
  const gates: Array<() => void> = [];

  const startTask = () =>
    limit(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise<void>((resolvePromise) => {
        gates.push(resolvePromise);
      });
      active--;
      return 'ok';
    });

  const t1 = startTask();
  const t2 = startTask();
  const t3 = startTask(); // masuk antrean (panjang antrean = 1)

  await assert.rejects(startTask(), (error: unknown) => {
    assert.ok(error instanceof ServiceUnavailableException);
    return true;
  });

  // Lepaskan tugas aktif secara berurutan
  while (gates.length < 2) await new Promise((r) => setTimeout(r, 5));
  gates.shift()!();
  gates.shift()!();
  while (gates.length < 1) await new Promise((r) => setTimeout(r, 5));
  gates.shift()!();

  assert.deepEqual(await Promise.all([t1, t2, t3]), ['ok', 'ok', 'ok']);
  assert.equal(peak, 2);
});

test('AuthController tidak lagi menyediakan endpoint demo-accounts', () => {
  assert.equal('getDemoAccounts' in AuthController.prototype, false);
});
