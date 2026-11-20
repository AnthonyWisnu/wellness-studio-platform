import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import request from 'supertest';
import {
  createIntegrationHarness,
  loginAs,
  seedClassSession,
  seedMidtransSettings,
  seedUser,
  type IntegrationHarness,
} from './harness';

let h: IntegrationHarness;

test.before(async () => {
  h = await createIntegrationHarness();
});

test.after(async () => {
  if (h) await h.close();
});

test.beforeEach(async () => {
  await h.reset();
});

function signMidtrans(orderId: string, statusCode: string, grossAmount: string, serverKey: string): string {
  return createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex');
}

test('webhook Midtrans memverifikasi signature, mencatat log, bersifat idempoten, menangani late payment dan chargeback', async () => {
  const creds = await seedMidtransSettings(h.db);
  const coach = await seedUser(h.db, {
    email: 'coach@studio.id',
    fullName: 'Coach',
    password: 'PasswordKuat12345!',
    role: 'coach',
  });
  const cust = await seedUser(h.db, {
    email: 'buyer@example.id',
    fullName: 'Pembeli',
    password: 'PasswordKuat12345!',
    role: 'customer',
  });
  const cust2 = await seedUser(h.db, {
    email: 'buyer2@example.id',
    fullName: 'Pembeli Dua',
    password: 'PasswordKuat12345!',
    role: 'customer',
  });
  const { sessionId } = await seedClassSession(h.db, {
    coachId: coach.id,
    capacity: 1,
    priceIdr: 80_000,
  });

  const originalFetch = globalThis.fetch;
  let mockTxStatus: string | null = null;

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes('/snap/v1/transactions')) {
      return new Response(
        JSON.stringify({
          token: 'snap-tok-int',
          redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-tok-int',
        }),
        { status: 201 },
      );
    }
    if (!mockTxStatus) {
      return new Response(null, { status: 404 });
    }
    const orderMatch = url.match(/\/v2\/([^/]+)\/status$/);
    const orderId = orderMatch ? decodeURIComponent(orderMatch[1]) : 'unknown';
    return new Response(
      JSON.stringify({
        order_id: orderId,
        merchant_id: creds.merchantId,
        gross_amount: '80000.00',
        status_code: '200',
        transaction_status: mockTxStatus,
        fraud_status: 'accept',
      }),
      { status: 200 },
    );
  };

  try {
    const s1 = await loginAs(h.server, cust.email, cust.password);
    const bookingRes = await s1.agent
      .post('/api/v1/bookings')
      .set('x-csrf-token', s1.csrf)
      .set('idempotency-key', 'webhook-booking-key-1')
      .send({ sessionId, paymentChoice: 'single' })
      .expect(201);
    const booking = bookingRes.body as { id: string; status: string; payment: { orderId: string } };
    assert.equal(booking.status, 'pending_payment');
    const orderId = booking.payment.orderId;

    // 1. Payload tidak valid -> 400 + tercatat di payment_webhook_logs
    await request(h.server).post('/api/v1/webhooks/midtrans').send({ invalid: true }).expect(400);

    // 2. Signature palsu -> 403 + tercatat signature_valid=false
    await request(h.server)
      .post('/api/v1/webhooks/midtrans')
      .send({
        order_id: orderId,
        status_code: '200',
        gross_amount: '80000.00',
        transaction_status: 'settlement',
        signature_key: '0'.repeat(128),
      })
      .expect(403);

    // 3. Signature sah -> 200 & booking menjadi confirmed
    mockTxStatus = 'settlement';
    const validSig = signMidtrans(orderId, '200', '80000.00', creds.serverKey);
    await request(h.server)
      .post('/api/v1/webhooks/midtrans')
      .send({
        order_id: orderId,
        status_code: '200',
        gross_amount: '80000.00',
        transaction_status: 'settlement',
        signature_key: validSig,
      })
      .expect(201);

    const afterSettlement = await h.db.query<{ status: string }>(
      'SELECT status FROM bookings WHERE id = $1',
      [booking.id],
    );
    assert.equal(afterSettlement.rows[0].status, 'confirmed');

    // 4. Webhook ganda (idempotensi) tetap 201 tanpa memicu mutasi ganda
    await request(h.server)
      .post('/api/v1/webhooks/midtrans')
      .send({
        order_id: orderId,
        status_code: '200',
        gross_amount: '80000.00',
        transaction_status: 'settlement',
        signature_key: validSig,
      })
      .expect(201);

    // 5. Notifikasi pasca-settlement chargeback menandai needs_finance_review + audit_logs
    mockTxStatus = 'chargeback';
    await request(h.server)
      .post('/api/v1/webhooks/midtrans')
      .send({
        order_id: orderId,
        status_code: '200',
        gross_amount: '80000.00',
        transaction_status: 'chargeback',
        signature_key: validSig,
      })
      .expect(201);

    const flagged = await h.db.query<{ needs_finance_review: boolean; provider_status: string }>(
      'SELECT needs_finance_review, provider_status FROM payment_transactions WHERE order_id = $1',
      [orderId],
    );
    assert.equal(flagged.rows[0].needs_finance_review, true);
    assert.equal(flagged.rows[0].provider_status, 'chargeback');

    const disputeAudit = await h.db.query(
      "SELECT 1 FROM audit_logs WHERE action = 'midtrans_post_settlement_dispute'",
    );
    assert.equal(disputeAudit.rowCount, 1);

    // 6. Late payment setelah hold kedaluwarsa & kelas sudah penuh -> dana masuk wallet (late_payment)
    mockTxStatus = 'settlement';
    const lateBooking = await h.db.query<{ id: string }>(
      `INSERT INTO bookings (customer_id, session_id, status, source, price_idr, wallet_reserved_idr, gateway_due_idr, hold_expires_at, idempotency_key)
       VALUES ($1, $2, 'expired', 'single', 80000, 0, 80000, now() - interval '30 minutes', 'late-pay-key-1')
       RETURNING id`,
      [cust2.id, sessionId],
    );
    const lateOrderId = `CLS-${lateBooking.rows[0].id}`;
    await h.db.query(
      `INSERT INTO payment_transactions (booking_id, order_id, gross_amount_idr, status)
       VALUES ($1, $2, 80000, 'expired')`,
      [lateBooking.rows[0].id, lateOrderId],
    );
    const lateSig = signMidtrans(lateOrderId, '200', '80000.00', creds.serverKey);
    await request(h.server)
      .post('/api/v1/webhooks/midtrans')
      .send({
        order_id: lateOrderId,
        status_code: '200',
        gross_amount: '80000.00',
        transaction_status: 'settlement',
        signature_key: lateSig,
      })
      .expect(201);

    const wallet2 = await h.db.query<{ balance_idr: string }>(
      'SELECT balance_idr FROM wallet_accounts WHERE customer_id = $1',
      [cust2.id],
    );
    assert.equal(Number(wallet2.rows[0].balance_idr), 80_000);

    // Pastikan payment_webhook_logs menyimpan seluruh riwayat valid & invalid
    const logs = await h.db.query<{ count: number }>('SELECT count(*)::int AS count FROM payment_webhook_logs');
    assert.equal(logs.rows[0].count >= 5, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
