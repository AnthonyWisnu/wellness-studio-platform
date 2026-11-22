import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import {
  decryptPayoutAccount,
  encryptPayoutAccount,
  extractLast4,
  isEncryptedPayoutAccount,
  isPayoutEncryptionConfigured,
  maskAccountNumber,
} from '../src/finance/payout-crypto';
import { AdminWithdrawalController, CustomerWithdrawalController } from '../src/finance/withdrawals';
import type { Db } from '../src/shared/db';
import type { AuditService } from '../src/shared/audit.service';
import type { AuthRequest } from '../src/shared/security';

function withPayoutEnv<T>(
  overrides: Record<string, string | undefined>,
  fn: () => Promise<T> | T,
): Promise<T> {
  const keys = ['PAYOUT_DATA_KEY_ID', 'PAYOUT_DATA_KEYS', 'HEALTH_DATA_KEYS', 'MIDTRANS_SETTINGS_KEY'];
  const saved = new Map<string, string | undefined>();
  for (const k of keys) {
    saved.set(k, process.env[k]);
    if (k in overrides) {
      if (overrides[k] === undefined) delete process.env[k];
      else process.env[k] = overrides[k];
    }
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [k, v] of saved.entries()) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    });
}

test('encryptPayoutAccount & decryptPayoutAccount menjaga integritas dan AAD per customerId', async () => {
  const payoutKey = randomBytes(32).toString('base64');
  const healthKey = randomBytes(32).toString('base64');
  const midtransKey = randomBytes(32).toString('base64');

  await withPayoutEnv(
    {
      PAYOUT_DATA_KEY_ID: 'payout-v1',
      PAYOUT_DATA_KEYS: JSON.stringify({ 'payout-v1': payoutKey }),
      HEALTH_DATA_KEYS: JSON.stringify({ 'health-v1': healthKey }),
      MIDTRANS_SETTINGS_KEY: midtransKey,
    },
    () => {
      const customerA = '11111111-1111-4111-8111-111111111111';
      const customerB = '22222222-2222-4222-8222-222222222222';
      const account = '1234567890';

      const cipher = encryptPayoutAccount(account, customerA);
      assert.equal(isEncryptedPayoutAccount(cipher), true);
      assert.equal(cipher.includes(account), false);
      assert.equal(decryptPayoutAccount(cipher, customerA), account);

      // AAD tidak cocok (pelanggan lain) wajib gagal
      assert.throws(() => decryptPayoutAccount(cipher, customerB), /belum tersedia/);

      // Tamper pada ciphertext wajib gagal
      const parts = cipher.split(':');
      parts[5] = Buffer.from('tampered').toString('base64url');
      assert.throws(() => decryptPayoutAccount(parts.join(':'), customerA), /belum tersedia/);

      // Data plaintext warisan sebelum migrasi CLI masih bisa dibaca apa adanya
      assert.equal(isEncryptedPayoutAccount('08123456789'), false);
      assert.equal(decryptPayoutAccount('08123456789', customerA), '08123456789');

      assert.equal(extractLast4('1234 5678 90'), '7890');
      assert.equal(maskAccountNumber('1234567890'), '******7890');
      assert.equal(maskAccountNumber('7890'), '******7890');
    },
  );
});

test('payout-crypto menolak pemakaian kunci yang sama dengan Midtrans atau Health dan aman saat HEALTH_DATA_KEYS kosong', async () => {
  const sharedKey = randomBytes(32).toString('base64');
  const uniquePayoutKey = randomBytes(32).toString('base64');

  await withPayoutEnv(
    {
      PAYOUT_DATA_KEY_ID: 'payout-v1',
      PAYOUT_DATA_KEYS: JSON.stringify({ 'payout-v1': sharedKey }),
      MIDTRANS_SETTINGS_KEY: sharedKey,
      HEALTH_DATA_KEYS: '',
    },
    () => {
      assert.equal(isPayoutEncryptionConfigured(), false);
      assert.throws(() => encryptPayoutAccount('1234567890', 'cust-1'), /belum tersedia/);
    },
  );

  await withPayoutEnv(
    {
      PAYOUT_DATA_KEY_ID: 'payout-v1',
      PAYOUT_DATA_KEYS: JSON.stringify({ 'payout-v1': sharedKey }),
      MIDTRANS_SETTINGS_KEY: randomBytes(32).toString('base64'),
      HEALTH_DATA_KEYS: JSON.stringify({ 'health-v1': sharedKey }),
    },
    () => {
      assert.equal(isPayoutEncryptionConfigured(), false);
      assert.throws(() => encryptPayoutAccount('1234567890', 'cust-1'), /belum tersedia/);
    },
  );

  await withPayoutEnv(
    {
      PAYOUT_DATA_KEY_ID: 'payout-v1',
      PAYOUT_DATA_KEYS: JSON.stringify({ 'payout-v1': uniquePayoutKey }),
      MIDTRANS_SETTINGS_KEY: '',
      HEALTH_DATA_KEYS: '',
    },
    () => {
      assert.equal(isPayoutEncryptionConfigured(), true);
      const enc = encryptPayoutAccount('9876543210', 'cust-2');
      assert.equal(decryptPayoutAccount(enc, 'cust-2'), '9876543210');
    },
  );
});

test('AdminWithdrawalController dan CustomerWithdrawalController melakukan masking rekening sesuai peran dan status', async () => {
  const payoutKey = randomBytes(32).toString('base64');
  const customerId = '33333333-3333-4333-8333-333333333333';

  await withPayoutEnv(
    {
      PAYOUT_DATA_KEY_ID: 'payout-v1',
      PAYOUT_DATA_KEYS: JSON.stringify({ 'payout-v1': payoutKey }),
      MIDTRANS_SETTINGS_KEY: '',
      HEALTH_DATA_KEYS: '',
    },
    async () => {
      const encrypted = encryptPayoutAccount('880011223344', customerId);
      const fakeDb = {
        query: async () => ({
          rows: [
            {
              id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
              customerId,
              customerName: 'Ayu',
              customerEmail: 'ayu@example.id',
              amountIdr: 100000,
              destinationType: 'bank',
              providerCode: 'BCA',
              accountNumber: encrypted,
              accountNumberLast4: '3344',
              accountName: 'Ayu',
              status: 'pending',
              transferRefNote: null,
              rejectedReason: null,
              createdAt: new Date(),
              reviewedAt: null,
              proofMediaId: null,
            },
            {
              id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
              customerId,
              customerName: 'Ayu',
              customerEmail: 'ayu@example.id',
              amountIdr: 50000,
              destinationType: 'bank',
              providerCode: 'BCA',
              accountNumber: encrypted,
              accountNumberLast4: '3344',
              accountName: 'Ayu',
              status: 'completed',
              transferRefNote: 'TRX-1',
              rejectedReason: null,
              createdAt: new Date(),
              reviewedAt: new Date(),
              proofMediaId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
            },
          ],
        }),
      } as unknown as Db;

      const auditStub = { record: async () => undefined } as unknown as AuditService;
      const adminCtrl = new AdminWithdrawalController(fakeDb, auditStub);

      // Admin yang hanya punya finance_reports tidak boleh melihat nomor rekening utuh maupun proofUrl
      const reportsOnlyReq = {
        actor: {
          id: 'admin-rep',
          email: 'rep@studio.id',
          full_name: 'Rep',
          role: 'admin',
          password_change_required: false,
          permissions: ['finance_reports'],
        },
      } as unknown as AuthRequest;
      const reportsRows = await adminCtrl.list(reportsOnlyReq, {});
      assert.equal(reportsRows[0].accountNumber, '******3344');
      assert.equal(reportsRows[1].accountNumber, '******3344');
      assert.equal(reportsRows[1].proofUrl, null);

      // Admin dengan finance_payouts hanya melihat rekening utuh untuk status pending; completed tetap termasking
      const payoutReq = {
        actor: {
          id: 'admin-pay',
          email: 'pay@studio.id',
          full_name: 'Pay',
          role: 'admin',
          password_change_required: false,
          permissions: ['finance_payouts'],
        },
      } as unknown as AuthRequest;
      const payoutRows = await adminCtrl.list(payoutReq, {});
      assert.equal(payoutRows[0].accountNumber, '880011223344');
      assert.equal(payoutRows[1].accountNumber, '******3344');
      assert.equal(
        payoutRows[1].proofUrl,
        '/api/v1/admin/finance/withdrawals/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/proof',
      );

      // Customer selalu melihat nomor rekening termasking
      const custCtrl = new CustomerWithdrawalController(fakeDb, auditStub);
      const custReq = {
        actor: {
          id: customerId,
          email: 'ayu@example.id',
          full_name: 'Ayu',
          role: 'customer',
          password_change_required: false,
        },
      } as unknown as AuthRequest;
      const custRows = await custCtrl.list(custReq);
      assert.equal(custRows[0].accountNumber, '******3344');
      assert.equal(custRows[1].accountNumber, '******3344');
    },
  );
});
