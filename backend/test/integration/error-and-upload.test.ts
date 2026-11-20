import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import {
  createIntegrationHarness,
  loginAs,
  makeValidPngBuffer,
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

test('sanitasi error 400/404, anti mass-assignment, dan validasi ketat upload file (tolak SVG & ekstensi palsu)', async () => {
  const admin = await seedUser(h.db, {
    email: 'content-admin@studio.id',
    fullName: 'Admin Konten',
    password: 'PasswordKuat12345!',
    role: 'admin',
    permissions: ['studio_content'],
  });
  const cust = await seedUser(h.db, {
    email: 'upload-cust@example.id',
    fullName: 'Pelanggan Upload',
    password: 'PasswordKuat12345!',
    role: 'customer',
  });

  const custSession = await loginAs(h.server, cust.email, cust.password);
  const adminSession = await loginAs(h.server, admin.email, admin.password);

  // 1. Parameter UUID tidak valid -> 400 bersih dengan correlationId, tanpa bocoran SQL/stack
  const badUuid = await custSession.agent.get('/api/v1/bookings/bukan-uuid-valid').expect(400);
  const badUuidBody = badUuid.body as { errorCode?: string; correlationId?: string; message?: string };
  assert.ok(badUuidBody.correlationId);
  assert.equal(JSON.stringify(badUuidBody).includes('SELECT'), false);
  assert.equal(JSON.stringify(badUuidBody).includes('stack'), false);

  // 2. Rute tidak ditemukan -> 404 bersih dengan correlationId
  const notFound = await request(h.server).get('/api/v1/rute-tidak-ada').expect(404);
  assert.ok((notFound.body as { correlationId?: string }).correlationId);

  // 3. Mass assignment field role pada PATCH /me ditolak 400 oleh forbidNonWhitelisted
  await custSession.agent
    .patch('/api/v1/me')
    .set('x-csrf-token', custSession.csrf)
    .send({ fullName: 'Nama Baru', role: 'superadmin' })
    .expect(400);

  // 4. Upload SVG ke pustaka media admin -> 400 ditolak sepenuhnya
  const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
  await adminSession.agent
    .post('/api/v1/admin/media')
    .set('x-csrf-token', adminSession.csrf)
    .attach('file', svgBytes, { filename: 'logo.svg', contentType: 'image/svg+xml' })
    .expect(400);

  // 5. Upload HTML menyamar sebagai JPG -> 400 ditolak magic bytes
  const fakeJpg = Buffer.from('<html><script>alert(1)</script></html>');
  await adminSession.agent
    .post('/api/v1/admin/media')
    .set('x-csrf-token', adminSession.csrf)
    .attach('file', fakeJpg, { filename: 'evil.jpg', contentType: 'image/jpeg' })
    .expect(400);

  await custSession.agent
    .post('/api/v1/me/avatar')
    .set('x-csrf-token', custSession.csrf)
    .attach('file', fakeJpg, { filename: 'evil.jpg', contentType: 'image/jpeg' })
    .expect(400);

  // 6. Upload PNG sah -> 201 dan disajikan lewat /public/media/:id dengan X-Content-Type-Options: nosniff
  const okUpload = await adminSession.agent
    .post('/api/v1/admin/media')
    .set('x-csrf-token', adminSession.csrf)
    .attach('file', makeValidPngBuffer(), { filename: 'studio-logo.png', contentType: 'image/png' })
    .expect(201);
  const mediaUrl = (okUpload.body as { url: string }).url;

  const served = await request(h.server).get(mediaUrl).expect(200);
  assert.equal(served.headers['x-content-type-options'], 'nosniff');
  assert.equal(served.headers['content-type'], 'image/png');
});
