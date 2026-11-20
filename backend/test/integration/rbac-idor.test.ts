import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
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

test('matriks RBAC: customer dan admin terbatas tidak dapat menjangkau endpoint terlarang dan tidak membocorkan nama izin', async () => {
  const customer = await seedUser(h.db, {
    email: 'cust@example.id',
    fullName: 'Pelanggan Satu',
    password: 'PasswordKuat12345!',
    role: 'customer',
  });
  const reportsAdmin = await seedUser(h.db, {
    email: 'reports@studio.id',
    fullName: 'Admin Laporan',
    password: 'PasswordKuat12345!',
    role: 'admin',
    permissions: ['finance_reports'],
  });

  const custSession = await loginAs(h.server, customer.email, customer.password);
  for (const path of ['/api/v1/admin/payment-settings', '/api/v1/admin/accounts', '/api/v1/admin/bookings']) {
    const res = await custSession.agent.get(path).expect(403);
    assert.equal((res.body as { message: string }).message, 'Akses ditolak');
  }

  // Admin finance_reports tidak bisa mengakses pengaturan Midtrans (superadmin-only) atau akun staf
  const adminSession = await loginAs(h.server, reportsAdmin.email, reportsAdmin.password);
  const midtransRes = await adminSession.agent.get('/api/v1/admin/payment-settings').expect(403);
  assert.equal((midtransRes.body as { message: string }).message, 'Akses ditolak');

  const accountsRes = await adminSession.agent.get('/api/v1/admin/accounts').expect(403);
  assert.equal((accountsRes.body as { message: string }).message, 'Akses ditolak');
});

test('anti-IDOR: pelanggan tidak bisa membaca/membatalkan booking atau mengakses avatar pelanggan lain, dan avatar terisolasi dari public/media', async () => {
  const coach = await seedUser(h.db, {
    email: 'coach@studio.id',
    fullName: 'Coach Dewa',
    password: 'PasswordKuat12345!',
    role: 'coach',
  });
  const custA = await seedUser(h.db, {
    email: 'a@example.id',
    fullName: 'Pelanggan A',
    password: 'PasswordKuat12345!',
    role: 'customer',
    balanceIdr: 200_000,
  });
  const custB = await seedUser(h.db, {
    email: 'b@example.id',
    fullName: 'Pelanggan B',
    password: 'PasswordKuat12345!',
    role: 'customer',
  });

  const { sessionId } = await seedClassSession(h.db, {
    coachId: coach.id,
    capacity: 10,
    priceIdr: 0,
  });

  const sessionA = await loginAs(h.server, custA.email, custA.password);
  const sessionB = await loginAs(h.server, custB.email, custB.password);

  // Customer A membuat booking gratis dan mengunggah avatar PNG
  const bookingRes = await sessionA.agent
    .post('/api/v1/bookings')
    .set('x-csrf-token', sessionA.csrf)
    .set('idempotency-key', 'idor-booking-key-0001')
    .send({ sessionId, paymentChoice: 'single' })
    .expect(201);
  const bookingId = (bookingRes.body as { id: string }).id;

  const avatarRes = await sessionA.agent
    .post('/api/v1/me/avatar')
    .set('x-csrf-token', sessionA.csrf)
    .attach('file', makeValidPngBuffer(), { filename: 'avatar.png', contentType: 'image/png' })
    .expect(201);
  const { avatarMediaId, avatarUrl } = avatarRes.body as { avatarMediaId: string; avatarUrl: string };
  assert.equal(avatarUrl, `/api/v1/media/avatars/${avatarMediaId}`);

  // Customer B mencoba membaca dan membatalkan booking Customer A -> 404
  await sessionB.agent.get(`/api/v1/bookings/${bookingId}`).expect(404);
  await sessionB.agent
    .post(`/api/v1/bookings/${bookingId}/cancel`)
    .set('x-csrf-token', sessionB.csrf)
    .expect(404);

  // Avatar A TIDAK bisa dibuka tanpa login maupun lewat /public/media/:id
  await request(h.server).get(`/api/v1/public/media/${avatarMediaId}`).expect(404);
  await request(h.server).get(avatarUrl).expect(401);

  // Customer B (bukan pemilik / bukan front_desk / bukan coach terkait) ditolak 403
  await sessionB.agent.get(avatarUrl).expect(403);

  // Pemilik sendiri (Customer A) dapat mengakses avatarnya (200)
  await sessionA.agent.get(avatarUrl).expect(200);
});
