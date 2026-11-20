import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createIntegrationHarness,
  loginAs,
  seedClassSession,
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

test('konkurensi kursi terakhir: dua pelanggan memesan serentak pada kapasitas 1 hanya menghasilkan tepat 1 booking confirmed', async () => {
  const coach = await seedUser(h.db, {
    email: 'coach@studio.id',
    fullName: 'Coach',
    password: 'PasswordKuat12345!',
    role: 'coach',
  });
  const custA = await seedUser(h.db, {
    email: 'race-a@example.id',
    fullName: 'Race A',
    password: 'PasswordKuat12345!',
    role: 'customer',
    balanceIdr: 100_000,
  });
  const custB = await seedUser(h.db, {
    email: 'race-b@example.id',
    fullName: 'Race B',
    password: 'PasswordKuat12345!',
    role: 'customer',
    balanceIdr: 100_000,
  });
  const { sessionId } = await seedClassSession(h.db, {
    coachId: coach.id,
    capacity: 1,
    priceIdr: 50_000,
  });

  const sA = await loginAs(h.server, custA.email, custA.password);
  const sB = await loginAs(h.server, custB.email, custB.password);

  const [resA, resB] = await Promise.all([
    sA.agent
      .post('/api/v1/bookings')
      .set('x-csrf-token', sA.csrf)
      .set('idempotency-key', 'race-seat-key-alpha')
      .send({ sessionId, paymentChoice: 'single', useBalance: true }),
    sB.agent
      .post('/api/v1/bookings')
      .set('x-csrf-token', sB.csrf)
      .set('idempotency-key', 'race-seat-key-beta')
      .send({ sessionId, paymentChoice: 'single', useBalance: true }),
  ]);

  const statuses = [resA.status, resB.status].sort((a, b) => a - b);
  assert.deepEqual(statuses, [201, 409]);

  const confirmedCount = await h.db.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM bookings WHERE session_id = $1 AND status = 'confirmed'",
    [sessionId],
  );
  assert.equal(confirmedCount.rows[0].count, 1);

  // Retry dengan Idempotency-Key pemenang harus idempoten (tidak memotong saldo dua kali)
  const winnerSession = resA.status === 201 ? sA : sB;
  const winnerKey = resA.status === 201 ? 'race-seat-key-alpha' : 'race-seat-key-beta';
  const winnerId = (resA.status === 201 ? resA.body : resB.body).id as string;
  const winnerUserId = resA.status === 201 ? custA.id : custB.id;

  const retry = await winnerSession.agent
    .post('/api/v1/bookings')
    .set('x-csrf-token', winnerSession.csrf)
    .set('idempotency-key', winnerKey)
    .send({ sessionId, paymentChoice: 'single', useBalance: true })
    .expect(201);
  assert.equal((retry.body as { id: string }).id, winnerId);

  const walletAfter = await h.db.query<{ balance_idr: string }>(
    'SELECT balance_idr FROM wallet_accounts WHERE customer_id = $1',
    [winnerUserId],
  );
  assert.equal(Number(walletAfter.rows[0].balance_idr), 50_000);
});
