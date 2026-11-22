import assert from 'node:assert/strict';
import test from 'node:test';
import request from 'supertest';
import {
  createIntegrationHarness,
  getCsrfToken,
  loginAs,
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

test('healthz aktif, Swagger mati, dan header keamanan + correlationId terpasang', async () => {
  const health = await request(h.server).get('/api/v1/healthz').expect(200);
  assert.deepEqual(health.body, { status: 'ok' });
  assert.equal(health.headers['x-content-type-options'], 'nosniff');
  assert.equal(health.headers['x-frame-options'], 'DENY');
  assert.ok(health.headers['x-request-id']);

  await request(h.server).get('/api/docs').expect(404);
});

test('register mewajibkan CSRF dan persetujuan UU PDP, menetapkan cookie HttpOnly, dan logout mencabut sesi', async () => {
  const agent = request.agent(h.server);

  // Tanpa CSRF -> 403 CSRF_INVALID
  const noCsrf = await agent
    .post('/api/v1/auth/register')
    .send({
      email: 'nina@example.id',
      fullName: 'Nina Dewi',
      password: 'PasswordKuatBanget123!',
      acceptedTerms: true,
      acceptedPrivacy: true,
    })
    .expect(403);
  assert.equal((noCsrf.body as { errorCode?: string }).errorCode, 'CSRF_INVALID');

  const csrf = await getCsrfToken(agent);

  // Tanpa consent -> 400
  await agent
    .post('/api/v1/auth/register')
    .set('x-csrf-token', csrf)
    .send({
      email: 'nina@example.id',
      fullName: 'Nina Dewi',
      password: 'PasswordKuatBanget123!',
      acceptedTerms: false,
      acceptedPrivacy: true,
    })
    .expect(400);

  // Registrasi valid -> 201 + cookie HttpOnly + user_consents tercatat
  const ok = await agent
    .post('/api/v1/auth/register')
    .set('x-csrf-token', csrf)
    .send({
      email: 'nina@example.id',
      fullName: 'Nina Dewi',
      password: 'PasswordKuatBanget123!',
      acceptedTerms: true,
      acceptedPrivacy: true,
    })
    .expect(201);
  const rawCookie = ok.headers['set-cookie'] as unknown;
  const cookies = Array.isArray(rawCookie) ? rawCookie.map(String) : rawCookie ? [String(rawCookie)] : [];
  assert.ok(cookies.some((c) => c.includes('wellness.sid=') && /httponly/i.test(c) && /samesite=lax/i.test(c)));

  const registeredId = (ok.body as { id: string }).id;
  const consents = await h.db.query<{ document_type: string; guest_email: string | null }>(
    'SELECT document_type, guest_email FROM user_consents WHERE user_id = $1 ORDER BY document_type',
    [registeredId],
  );
  assert.deepEqual(
    consents.rows.map((r) => r.document_type),
    ['privacy', 'terms'],
  );
  assert.equal(
    consents.rows.every((r) => r.guest_email === null),
    true,
  );

  // Sesi aktif dapat membaca /me
  const me = await agent.get('/api/v1/me').expect(200);
  assert.equal((me.body as { email: string }).email, 'nina@example.id');

  // Logout mencabut sesi (HTTP 204)
  const logoutCsrf = await getCsrfToken(agent);
  await agent.post('/api/v1/auth/logout').set('x-csrf-token', logoutCsrf).expect(204);
  await agent.get('/api/v1/me').expect(401);
});

test('akun demo yang dicabut ditolak dan 5 kegagalan login mengunci akun (429)', async () => {
  await seedUser(h.db, {
    email: 'owner@wellness.example.test',
    fullName: 'Revoked Demo',
    password: 'ignored',
    role: 'superadmin',
    rawPasswordHash: 'disabled$revoked-demo-account',
  });
  await seedUser(h.db, {
    email: 'target@example.id',
    fullName: 'Target Pelanggan',
    password: 'PasswordAsliKuat123!',
    role: 'customer',
  });

  const agent = request.agent(h.server);
  const csrf = await getCsrfToken(agent);

  // Akun demo dicabut wajib ditolak 403 (ForbiddenException)
  await agent
    .post('/api/v1/auth/login')
    .set('x-csrf-token', csrf)
    .send({ email: 'owner@wellness.example.test', password: 'PasswordAsliKuat123!' })
    .expect(403);

  // 5 kali salah sandi -> semua 403, percobaan ke-5 mengaktifkan kunci 15 menit
  for (let i = 0; i < 5; i++) {
    await agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', csrf)
      .send({ email: 'target@example.id', password: 'SalahPassword123!' })
      .expect(403);
  }

  // Percobaan ke-6 walau sandi benar tetap terkunci 429
  await agent
    .post('/api/v1/auth/login')
    .set('x-csrf-token', csrf)
    .send({ email: 'target@example.id', password: 'PasswordAsliKuat123!' })
    .expect(429);

  const lockAudit = await h.db.query(
    "SELECT 1 FROM audit_logs WHERE action = 'login_locked'",
  );
  assert.equal((lockAudit.rowCount ?? 0) > 0, true);
});

test('hak subjek data UU PDP: ekspor data JSON dan penghapusan/anonimisasi akun bekerja end-to-end', async () => {
  const user = await seedUser(h.db, {
    email: 'subjek@example.id',
    fullName: 'Putu Sari',
    password: 'SandiSubjekKuat123!',
    role: 'customer',
    balanceIdr: 0,
  });

  const { agent, csrf } = await loginAs(h.server, user.email, user.password);

  // Simpan catatan kesehatan
  await agent
    .put('/api/v1/me/health')
    .set('x-csrf-token', csrf)
    .send({ note: 'Pernah cedera pergelangan tangan kiri', consent: true })
    .expect(200);

  // Ekspor data pribadi
  const exported = await agent.get('/api/v1/me/privacy/export').expect(200);
  const body = exported.body as {
    profile: { email: string };
    healthProfile: { note: string };
    retentionPolicy: { healthSnapshotRetentionDays: number };
  };
  assert.equal(body.profile.email, 'subjek@example.id');
  assert.equal(body.healthProfile.note, 'Pernah cedera pergelangan tangan kiri');
  assert.equal(body.retentionPolicy.healthSnapshotRetentionDays, 90);

  // Hapus & anonimisasi akun
  await agent
    .post('/api/v1/me/privacy/delete-account')
    .set('x-csrf-token', csrf)
    .send({ password: user.password, confirmText: 'HAPUS AKUN' })
    .expect(200);

  // Sesi langsung mati dan data kesehatan + PII sudah terhapus/teranonimisasi
  await agent.get('/api/v1/me').expect(401);
  const dbUser = await h.db.query<{ email: string; full_name: string; anonymized_at: Date | null }>(
    'SELECT email, full_name, anonymized_at FROM app_users WHERE id = $1',
    [user.id],
  );
  assert.equal(dbUser.rows[0].full_name, 'Akun Dihapus');
  assert.match(dbUser.rows[0].email, /^deleted-.*@anonymized\.local$/);
  assert.ok(dbUser.rows[0].anonymized_at);

  const healthLeft = await h.db.query('SELECT 1 FROM health_profiles WHERE customer_id = $1', [user.id]);
  assert.equal(healthLeft.rowCount, 0);
});
