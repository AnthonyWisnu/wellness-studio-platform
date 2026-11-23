import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { decryptServerKey, encryptServerKey } from '../src/payments/payment-settings';
import { PaymentsService } from '../src/payments/payments';
import { LedgerFilter } from '../src/finance/admin-finance';
import { randomBookingSuffix } from '../src/booking/bookings';
import { AdminLockersController, LockersService } from '../src/lockers/lockers';
import { CustomerWithdrawalController } from '../src/finance/withdrawals';
import { HealthCheckController } from '../src/shared/health-check.controller';
import type { Db } from '../src/shared/db';
import type { AuditService } from '../src/shared/audit.service';
import type { AuthRequest } from '../src/shared/security';
import type { PaymentSettings } from '../src/payments/payment-settings';

function withMidtransKeyEnv<T>(overrides: Record<string, string | undefined>, fn: () => T): T {
  const keys = ['MIDTRANS_SETTINGS_KEY', 'MIDTRANS_SETTINGS_KEY_ID', 'MIDTRANS_SETTINGS_KEYS'];
  const saved = new Map<string, string | undefined>();
  for (const k of keys) {
    saved.set(k, process.env[k]);
    if (k in overrides) {
      if (overrides[k] === undefined) delete process.env[k];
      else process.env[k] = overrides[k];
    }
  }
  try {
    return fn();
  } finally {
    for (const [k, v] of saved.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

test('payment-settings mendukung rotasi multi-kunci via key_id sambil kompatibel dengan kunci default lama', () => {
  const oldKey = randomBytes(32).toString('base64');
  const newKey = randomBytes(32).toString('base64');

  // Enkripsi memakai kunci lama (single MIDTRANS_SETTINGS_KEY, key_id = 'default')
  const legacyEncrypted = withMidtransKeyEnv(
    {
      MIDTRANS_SETTINGS_KEY: oldKey,
      MIDTRANS_SETTINGS_KEY_ID: undefined,
      MIDTRANS_SETTINGS_KEYS: undefined,
    },
    () => encryptServerKey('Mid-server-legacy-secret'),
  );
  assert.equal(legacyEncrypted.keyId, 'default');

  // Setelah rotasi ke k2, baris lama (default) tetap bisa didekripsi dan baris baru memakai k2
  withMidtransKeyEnv(
    {
      MIDTRANS_SETTINGS_KEY: oldKey,
      MIDTRANS_SETTINGS_KEY_ID: 'k2',
      MIDTRANS_SETTINGS_KEYS: JSON.stringify({ default: oldKey, k2: newKey }),
    },
    () => {
      assert.equal(
        decryptServerKey({
          key_id: legacyEncrypted.keyId,
          server_key_nonce: legacyEncrypted.nonce,
          server_key_ciphertext: legacyEncrypted.ciphertext,
          server_key_tag: legacyEncrypted.tag,
        }),
        'Mid-server-legacy-secret',
      );

      const rotated = encryptServerKey('Mid-server-rotated-secret');
      assert.equal(rotated.keyId, 'k2');
      assert.equal(
        decryptServerKey({
          key_id: rotated.keyId,
          server_key_nonce: rotated.nonce,
          server_key_ciphertext: rotated.ciphertext,
          server_key_tag: rotated.tag,
        }),
        'Mid-server-rotated-secret',
      );
    },
  );
});

test('PaymentsService.applyTrustedStatus menandai chargeback/refund pasca-settlement untuk tinjauan keuangan dan mencatat audit', async () => {
  const queries: string[] = [];
  const fakeClient = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('FROM payment_transactions p JOIN bookings b')) {
        return {
          rows: [
            {
              payment_id: 'pay-1',
              order_id: 'CLS-1',
              amount_idr: 75000,
              payment_status: 'success',
              booking_id: 'book-1',
              customer_id: 'cust-1',
              session_id: 'sess-1',
              booking_status: 'confirmed',
              hold_expires_at: null,
              wallet_reserved_idr: 0,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 1 };
    },
  };
  const fakeDb = {
    transaction: async <T>(fn: (c: typeof fakeClient) => Promise<T>) => fn(fakeClient),
  } as unknown as Db;
  const service = new PaymentsService(fakeDb, {} as PaymentSettings);

  const res = await service.applyTrustedStatus('CLS-1', {
    order_id: 'CLS-1',
    status_code: '200',
    transaction_status: 'chargeback',
  });

  assert.equal(res.paymentStatus, 'success');
  assert.equal((res as { needsFinanceReview?: boolean }).needsFinanceReview, true);
  assert.equal(queries.some((q) => q.includes('needs_finance_review = true')), true);
  assert.equal(queries.some((q) => q.includes('midtrans_post_settlement_dispute')), true);
});

test('AdminLockersController.createBatch memakai ON CONFLICT DO NOTHING untuk melewati duplikat tanpa membatalkan transaksi', async () => {
  const existing = new Set(['A-02']);
  const fakeClient = {
    query: async (sql: string, params?: unknown[]) => {
      assert.equal(sql.includes('ON CONFLICT (upper(code)) WHERE deleted_at IS NULL DO NOTHING'), true);
      const code = String(params?.[0] ?? '');
      if (existing.has(code)) return { rows: [], rowCount: 0 };
      existing.add(code);
      return { rows: [{ code }], rowCount: 1 };
    },
  };
  const fakeDb = {
    transaction: async <T>(fn: (c: typeof fakeClient) => Promise<T>) => fn(fakeClient),
  } as unknown as Db;

  const ctrl = new AdminLockersController(fakeDb, new LockersService(fakeDb));
  const req = {
    actor: {
      id: 'admin-1',
      email: 'admin@studio.id',
      full_name: 'Admin',
      role: 'superadmin',
      password_change_required: false,
    },
  } as unknown as AuthRequest;

  const res = await ctrl.createBatch(req, { prefix: 'A-', startNum: 1, endNum: 3 });
  assert.equal(res.totalRequested, 3);
  assert.equal(res.createdCount, 2);
  assert.deepEqual(res.createdCodes, ['A-01', 'A-03']);
  assert.deepEqual(res.skippedCodes, ['A-02']);
});

test('LedgerFilter menerima payout_withdrawal dan payout_refund serta randomBookingSuffix memakai karakter sah', async () => {
  for (const kind of ['payout_withdrawal', 'payout_refund', 'class_refund']) {
    const f = plainToInstance(LedgerFilter, { kind });
    assert.equal((await validate(f)).length, 0);
  }
  const bad = plainToInstance(LedgerFilter, { kind: 'invalid_kind' });
  assert.equal((await validate(bad)).length > 0, true);

  const suffix = randomBookingSuffix(6);
  assert.match(suffix, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
});

test('CustomerWithdrawalController.request mewajibkan Idempotency-Key 8-128 karakter', async () => {
  const ctrl = new CustomerWithdrawalController({} as Db, {} as AuditService);
  const req = {
    actor: {
      id: 'cust-1',
      email: 'ayu@example.id',
      full_name: 'Ayu',
      role: 'customer',
      password_change_required: false,
    },
  } as unknown as AuthRequest;

  await assert.rejects(
    () =>
      ctrl.request(
        req,
        {
          amountIdr: 50000,
          destinationType: 'bank',
          providerCode: 'BCA',
          accountNumber: '1234567890',
          accountName: 'Ayu',
        },
        'short',
      ),
    /Idempotency-Key/,
  );
});

test('HealthCheckController mengembalikan ok saat DB sehat dan 503 generik saat DB gagal', async () => {
  const okDb = { query: async () => ({ rows: [{ '?column?': 1 }] }) } as unknown as Db;
  assert.deepEqual(await new HealthCheckController(okDb).check(), { status: 'ok' });

  const failingDb = {
    query: async () => {
      throw new Error('ECONNREFUSED 10.0.0.5:5432 password=secret');
    },
  } as unknown as Db;
  await assert.rejects(
    () => new HealthCheckController(failingDb).check(),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.message.includes('10.0.0.5'), false);
      assert.equal(err.message.includes('secret'), false);
      return true;
    },
  );
});
