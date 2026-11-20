import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createIntegrationHarness,
  loginAs,
  makeValidPngBuffer,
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

test('alur refund pembatalan >24 jam, enkripsi rekening payout, idempotensi withdraw, dan masking sesuai izin finance', async () => {
  const coach = await seedUser(h.db, {
    email: 'coach@studio.id',
    fullName: 'Coach',
    password: 'PasswordKuat12345!',
    role: 'coach',
  });
  const cust = await seedUser(h.db, {
    email: 'refund-cust@example.id',
    fullName: 'Ayu Refund',
    password: 'PasswordKuat12345!',
    role: 'customer',
    balanceIdr: 100_000,
  });
  const reportsAdmin = await seedUser(h.db, {
    email: 'fin-reports@studio.id',
    fullName: 'Admin Reports',
    password: 'PasswordKuat12345!',
    role: 'admin',
    permissions: ['finance_reports'],
  });
  const payoutAdmin = await seedUser(h.db, {
    email: 'fin-payouts@studio.id',
    fullName: 'Admin Payouts',
    password: 'PasswordKuat12345!',
    role: 'admin',
    permissions: ['finance_payouts'],
  });

  // 1. Pesan kelas 48 jam mendatang dengan saldo penuh -> batalkan >24 jam -> refund penuh ke wallet
  const { sessionId } = await seedClassSession(h.db, {
    coachId: coach.id,
    capacity: 10,
    priceIdr: 75_000,
    hoursFromNow: 48,
  });
  const custSession = await loginAs(h.server, cust.email, cust.password);

  const booked = await custSession.agent
    .post('/api/v1/bookings')
    .set('x-csrf-token', custSession.csrf)
    .set('idempotency-key', 'refund-flow-book-001')
    .send({ sessionId, paymentChoice: 'single', useBalance: true })
    .expect(201);
  const bookingId = (booked.body as { id: string }).id;

  const cancelled = await custSession.agent
    .post(`/api/v1/bookings/${bookingId}/cancel`)
    .set('x-csrf-token', custSession.csrf)
    .expect(201);
  assert.equal((cancelled.body as { creditedBalanceIdr: number }).creditedBalanceIdr, 75_000);

  const walletRes = await custSession.agent.get('/api/v1/me/wallet').expect(200);
  assert.equal((walletRes.body as { balanceIdr: number }).balanceIdr, 100_000);

  // 2. Pengajuan pencairan dana tanpa Idempotency-Key ditolak 400
  await custSession.agent
    .post('/api/v1/me/wallet/withdraw')
    .set('x-csrf-token', custSession.csrf)
    .send({
      amountIdr: 60_000,
      destinationType: 'bank',
      providerCode: 'BCA',
      accountNumber: '881122337890',
      accountName: 'Ayu Refund',
    })
    .expect(400);

  // 3. Pengajuan sah dengan Idempotency-Key -> rekening terenkripsi di DB, termasking di respons, idempoten saat retry
  const withdrawRes = await custSession.agent
    .post('/api/v1/me/wallet/withdraw')
    .set('x-csrf-token', custSession.csrf)
    .set('idempotency-key', 'withdraw-idemp-key-001')
    .send({
      amountIdr: 60_000,
      destinationType: 'bank',
      providerCode: 'BCA',
      accountNumber: '881122337890',
      accountName: 'Ayu Refund',
    })
    .expect(201);
  const withdrawalId = (withdrawRes.body as { id: string }).id;
  assert.equal((withdrawRes.body as { accountNumber: string }).accountNumber, '******7890');

  // Retry dengan Idempotency-Key sama -> mengembalikan ID sama tanpa potong saldo ulang
  const retryWithdraw = await custSession.agent
    .post('/api/v1/me/wallet/withdraw')
    .set('x-csrf-token', custSession.csrf)
    .set('idempotency-key', 'withdraw-idemp-key-001')
    .send({
      amountIdr: 60_000,
      destinationType: 'bank',
      providerCode: 'BCA',
      accountNumber: '881122337890',
      accountName: 'Ayu Refund',
    })
    .expect(201);
  assert.equal((retryWithdraw.body as { id: string }).id, withdrawalId);

  const rawRow = await h.db.query<{ account_number: string; account_number_last4: string }>(
    'SELECT account_number, account_number_last4 FROM wallet_withdrawals WHERE id = $1',
    [withdrawalId],
  );
  assert.equal(rawRow.rows[0].account_number.startsWith('payout:v1:'), true);
  assert.equal(rawRow.rows[0].account_number.includes('881122337890'), false);
  assert.equal(rawRow.rows[0].account_number_last4, '7890');

  // 4. Admin finance_reports hanya melihat rekening termasking; admin finance_payouts melihat utuh saat pending
  const reportsSession = await loginAs(h.server, reportsAdmin.email, reportsAdmin.password);
  const reportsList = await reportsSession.agent.get('/api/v1/admin/finance/withdrawals').expect(200);
  assert.equal((reportsList.body as { accountNumber: string }[])[0].accountNumber, '******7890');

  const payoutSession = await loginAs(h.server, payoutAdmin.email, payoutAdmin.password);
  const payoutPendingList = await payoutSession.agent.get('/api/v1/admin/finance/withdrawals').expect(200);
  assert.equal((payoutPendingList.body as { accountNumber: string }[])[0].accountNumber, '881122337890');

  // 5. Selesaikan pencairan dengan bukti PNG valid -> rekening menjadi termasking lagi & proofUrl aktif
  await payoutSession.agent
    .post(`/api/v1/admin/finance/withdrawals/${withdrawalId}/complete`)
    .set('x-csrf-token', payoutSession.csrf)
    .field('transferRefNote', 'TRX-BCA-998877')
    .attach('proof', makeValidPngBuffer(), { filename: 'bukti.png', contentType: 'image/png' })
    .expect(201);

  const payoutDoneList = await payoutSession.agent.get('/api/v1/admin/finance/withdrawals').expect(200);
  const completedItem = (payoutDoneList.body as { accountNumber: string; proofUrl: string | null }[])[0];
  assert.equal(completedItem.accountNumber, '******7890');
  assert.ok(completedItem.proofUrl?.endsWith(`/withdrawals/${withdrawalId}/proof`));

  // Admin finance_reports tetap tidak boleh mengakses endpoint bukti transfer (403)
  await reportsSession.agent.get(`/api/v1/admin/finance/withdrawals/${withdrawalId}/proof`).expect(403);
  await payoutSession.agent.get(`/api/v1/admin/finance/withdrawals/${withdrawalId}/proof`).expect(200);
  await custSession.agent.get(`/api/v1/me/wallet/withdrawals/${withdrawalId}/proof`).expect(200);
});
