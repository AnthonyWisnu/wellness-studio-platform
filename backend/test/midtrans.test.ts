import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  isMidtransKeyValidForEnv,
  MidtransClient,
  parseMidtransNotification,
} from '../src/payments/midtrans';

test('Server Key Sandbox berawalan SB-Mid-server diterima pada mode sandbox dan ditolak pada mode produksi', () => {
  assert.doesNotThrow(() => new MidtransClient('SB-Mid-server-fixture-only', 'sandbox'));
  assert.throws(
    () => new MidtransClient('SB-Mid-server-fixture-only', 'production'),
    /Produksi tidak valid/,
  );
  assert.equal(isMidtransKeyValidForEnv('client', 'SB-Mid-client-fixture', 'production'), false);
  assert.equal(isMidtransKeyValidForEnv('client', 'Mid-client-fixture', 'production'), true);
  assert.equal(isMidtransKeyValidForEnv('server', 'Mid-server-fixture', 'production'), true);
});

test('mode production mengarahkan Snap dan Status API ke host produksi dan mewajibkan HTTPS', async () => {
  const originalFetch = globalThis.fetch;
  const originalPublicUrl = process.env.PUBLIC_APP_URL;
  const calledUrls: string[] = [];
  process.env.PUBLIC_APP_URL = 'https://studio.example.id';
  globalThis.fetch = async (input) => {
    const url = String(input);
    calledUrls.push(url);
    if (url.includes('/snap/v1/transactions')) {
      return new Response(
        JSON.stringify({ token: 'prod-token', redirect_url: 'https://app.midtrans.com/snap/v2/vtweb/prod-token' }),
        { status: 201 },
      );
    }
    return new Response(JSON.stringify({ status_code: '200', transaction_status: 'settlement' }), { status: 200 });
  };
  try {
    const client = new MidtransClient('Mid-server-prod-fixture', 'production');
    const snap = await client.createSnapTransaction('CLS-prod-1', 150000, 15);
    assert.equal(new URL(snap.redirect_url).hostname, 'app.midtrans.com');
    await client.getTransactionStatus('CLS-prod-1');
    assert.equal(calledUrls[0], 'https://app.midtrans.com/snap/v1/transactions');
    assert.equal(calledUrls[1], 'https://api.midtrans.com/v2/CLS-prod-1/status');

    process.env.PUBLIC_APP_URL = 'http://studio.example.id';
    await assert.rejects(() => client.createSnapTransaction('CLS-prod-2', 150000, 15), /HTTPS/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalPublicUrl === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = originalPublicUrl;
  }
});

test('parseMidtransNotification memvalidasi payload wajib dan mengizinkan field tambahan Midtrans', () => {
  const sig = 'a'.repeat(128);
  const valid = parseMidtransNotification({
    order_id: 'CLS-12345',
    status_code: '200',
    gross_amount: '75000.00',
    signature_key: sig,
    transaction_status: 'settlement',
    payment_type: 'qris',
    va_numbers: [{ bank: 'bca', va_number: '12345' }],
  });
  assert.ok(valid);
  assert.equal(valid.order_id, 'CLS-12345');

  assert.equal(parseMidtransNotification(null), null);
  assert.equal(parseMidtransNotification({ order_id: 'CLS-1', status_code: '200' }), null);
  assert.equal(
    parseMidtransNotification({
      order_id: 'invalid id with space',
      status_code: '200',
      gross_amount: '75000.00',
      signature_key: sig,
    }),
    null,
  );
  assert.equal(
    parseMidtransNotification({
      order_id: 'CLS-1',
      status_code: '200',
      gross_amount: '75000.00',
      signature_key: 'short-sig',
    }),
    null,
  );
});

test('signature notifikasi Midtrans memakai SHA512 dan Server Key', () => {
  const key = 'Mid-server-test-only';
  const midtrans = new MidtransClient(key);
  const message = { order_id: 'WELLNESS-1', status_code: '200', gross_amount: '75000.00' };
  const signature_key = createHash('sha512').update(`${message.order_id}${message.status_code}${message.gross_amount}${key}`).digest('hex');
  assert.equal(midtrans.verifyNotificationSignature({ ...message, signature_key }), true);
  assert.equal(midtrans.verifyNotificationSignature({ ...message, gross_amount: '75001.00', signature_key }), false);
});

test('order ID dan rupiah harus valid sebelum memanggil provider', async () => {
  const midtrans = new MidtransClient('Mid-server-test-only');
  await assert.rejects(() => midtrans.createSnapTransaction('invalid id', 10000), /order_id/);
  await assert.rejects(() => midtrans.createSnapTransaction('valid-id', 0), /Nominal/);
});

test('Snap menerima email pelanggan dan rincian yang sama dengan tagihan gateway', async () => {
  const originalFetch = globalThis.fetch;
  const requests: Record<string, unknown>[] = [];
  globalThis.fetch = async (_input, init) => {
    requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return new Response(JSON.stringify({ token: 'sandbox-token', redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/sandbox-token' }), { status: 201 });
  };
  try {
    const client = new MidtransClient('Mid-server-test-only');
    await client.createSnapTransaction('CLS-booking', 25000, 15, { email: 'pelanggan@example.test', name: 'Ayu Lestari', itemName: 'Pembayaran kelas Pilates' });
    await client.createSnapTransaction('PKG-package', 450000, 15, { email: 'member@example.test', name: 'Dimas Saputra', itemName: 'Membership 1 bulan' });
    for (const request of requests) {
      const total = request.transaction_details as { gross_amount: number };
      const items = request.item_details as { price: number; quantity: number }[];
      assert.equal(items.reduce((sum, item) => sum + item.price * item.quantity, 0), total.gross_amount);
      assert.match((request.customer_details as { email: string }).email, /@example\.test$/);
      assert.equal((request.expiry as { duration: number }).duration, 15);
    }
    assert.equal((requests[0].customer_details as { email: string }).email, 'pelanggan@example.test');
    assert.equal((requests[1].customer_details as { email: string }).email, 'member@example.test');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('status 404 sebelum metode pembayaran dipilih tetap dapat dibaca', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 404 });
  try {
    const status = await new MidtransClient('Mid-server-test-only').getTransactionStatus('valid-id');
    assert.equal(status.status_code, '404');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('pembatalan provider hanya memakai endpoint Sandbox dan menolak respons gagal', async () => {
  const originalFetch = globalThis.fetch;
  let requested = '';
  globalThis.fetch = async (input, init) => {
    requested = String(input);
    assert.equal(init?.method, 'POST');
    return new Response(JSON.stringify({ transaction_status: 'cancel', status_code: '200' }), { status: 200 });
  };
  try {
    const midtrans = new MidtransClient('Mid-server-test-only');
    assert.equal((await midtrans.cancelPendingTransaction('PKG-valid')).transaction_status, 'cancel');
    assert.equal(requested, 'https://api.sandbox.midtrans.com/v2/PKG-valid/cancel');
    globalThis.fetch = async () => new Response(null, { status: 409 });
    await assert.rejects(() => midtrans.cancelPendingTransaction('PKG-valid'), /HTTP 409/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SyncOrderDto menerima format order_id yang valid', async () => {
  const { SyncOrderDto } = await import('../src/payments/payments-controller');
  const { plainToInstance } = await import('class-transformer');
  const { validate } = await import('class-validator');
  const dto = plainToInstance(SyncOrderDto, { orderId: 'CLS-cc6135a4-9915-4af8-8231-33cfbbf97d55' });
  const errors = await validate(dto);
  assert.equal(errors.length, 0);
});

test('SyncOrderDto menolak order_id kosong atau terlalu pendek', async () => {
  const { SyncOrderDto } = await import('../src/payments/payments-controller');
  const { plainToInstance } = await import('class-transformer');
  const { validate } = await import('class-validator');
  const dto = plainToInstance(SyncOrderDto, { orderId: 'ABC' });
  const errors = await validate(dto);
  assert.equal(errors.length > 0, true);
});

test('assertPermission mengizinkan peran finance untuk izin operasional finance_payouts', async () => {
  const { assertPermission } = await import('../src/shared/security');
  type AuthReq = Parameters<typeof assertPermission>[0];
  const req = {
    actor: {
      id: 'finance-uuid-1',
      email: 'finance@wellness.example.test',
      full_name: 'Finance Studio',
      role: 'finance' as const,
      password_change_required: false,
    },
  } as unknown as AuthReq;
  const actor = assertPermission(req, 'finance_payouts');
  assert.equal(actor.role, 'finance');
});

test('Server Key Sandbox berkarakter ~ diterima pada sandbox, ditolak di produksi, dan mendukung Signature Secret Key terpisah', () => {
  const apiKeyWithTilde = 'SB-Mid-server-fixture-tilde-key~2j';
  const signatureSecret = 'Mid-server-fixture-signature-secret';

  assert.equal(isMidtransKeyValidForEnv('server', apiKeyWithTilde, 'sandbox'), true);
  assert.equal(isMidtransKeyValidForEnv('server', apiKeyWithTilde, 'production'), false);
  assert.equal(isMidtransKeyValidForEnv('signature', signatureSecret, 'sandbox'), true);

  const client = new MidtransClient(apiKeyWithTilde, 'sandbox', signatureSecret);
  const message = { order_id: 'CLS-TILDE-1', status_code: '200', gross_amount: '90000.00' };
  const validSig = createHash('sha512')
    .update(`${message.order_id}${message.status_code}${message.gross_amount}${signatureSecret}`)
    .digest('hex');
  const wrongSigSignedWithApiKey = createHash('sha512')
    .update(`${message.order_id}${message.status_code}${message.gross_amount}${apiKeyWithTilde}`)
    .digest('hex');

  assert.equal(client.verifyNotificationSignature({ ...message, signature_key: validSig }), true);
  assert.equal(client.verifyNotificationSignature({ ...message, signature_key: wrongSigSignedWithApiKey }), false);
});
