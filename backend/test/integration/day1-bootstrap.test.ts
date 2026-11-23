import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import request from 'supertest';
import { createIntegrationHarness, getCsrfToken, loginAs, seedUser } from './harness';
import { initProductionStudio, parseStudioInitConfig } from '../../scripts/init-production-studio';
import { provisionOwnerAccount } from '../../scripts/provision-owner';

test('GL-1: bootstrap produksi bersih dari DB tanpa studio, migrasi 031, pemulihan owner terkunci, dan penolakan coach nonaktif', async () => {
  const h = await createIntegrationHarness();
  try {
    // 0. Verifikasi migrasi 031 menonaktifkan akun demo warisan secara idempoten di PostgreSQL 16
    await h.db.query(
      `INSERT INTO app_users (email, full_name, role, password_hash, disabled_at)
       VALUES ('nadia@wellness.example.test', 'Nadia Demo', 'coach', 'disabled$legacy', NULL)`,
    );
    const mig031 = readFileSync(join(process.cwd(), 'migrations', '031_disable_legacy_demo_accounts.sql'), 'utf8');
    await h.db.query(mig031);
    const demoAfter = await h.db.query<{ disabled_at: Date | null }>(
      "SELECT disabled_at FROM app_users WHERE email = 'nadia@wellness.example.test'",
    );
    assert.ok(demoAfter.rows[0]?.disabled_at instanceof Date);

    // 1. Simulasikan DB produksi kosong sebelum init-production-studio dijalankan
    await h.db.query('DELETE FROM site_content');
    await h.db.query('DELETE FROM studio_policy');
    await h.db.query('DELETE FROM studio');

    const beforePackages = await request(h.server).get('/api/v1/public/packages');
    assert.equal(beforePackages.status, 503);

    // 2. Jalankan initProductionStudio (idempoten, tanpa data demo, cutoff default 15 menit)
    const first = await initProductionStudio(
      h.db,
      parseStudioInitConfig({ STUDIO_NAME: 'Studio Produksi Uji', STUDIO_SLUG: 'studio-produksi-uji' }),
    );
    assert.deepEqual(first, { studioCreated: true, policyCreated: true, siteCreated: true });

    const second = await initProductionStudio(
      h.db,
      parseStudioInitConfig({ STUDIO_NAME: 'Tidak Menimpa', STUDIO_SLUG: 'tidak-menimpa' }),
    );
    assert.deepEqual(second, { studioCreated: false, policyCreated: false, siteCreated: false });

    const studioRes = await request(h.server).get('/api/v1/public/studio').expect(200);
    assert.equal(studioRes.body.name, 'Studio Produksi Uji');
    assert.equal(studioRes.body.timezone, 'Asia/Makassar');

    await request(h.server).get('/api/v1/public/site').expect(200);
    await request(h.server).get('/api/v1/public/packages').expect(200);
    await request(h.server).get('/api/v1/public/sessions').expect(200);

    // 3. Verifikasi pemulihan owner yang dinonaktifkan dan terkunci lockout
    const ownerEmail = 'owner.recovery@studio.test';
    const owner = await seedUser(h.db, {
      email: ownerEmail,
      fullName: 'Owner Lama',
      password: 'PasswordLama123456!',
      role: 'superadmin',
    });
    await h.db.query('UPDATE app_users SET disabled_at = now() WHERE id = $1', [owner.id]);
    await h.db.query(
      `INSERT INTO auth_login_attempts (email, failed_count, first_failed_at, locked_until)
       VALUES ($1, 5, now(), now() + interval '15 minutes')`,
      [ownerEmail],
    );

    const newOwnerPassword = 'SandiPemulihanBaru2026!';
    await provisionOwnerAccount(h.db, {
      email: ownerEmail,
      confirm: ownerEmail,
      password: newOwnerPassword,
    });

    const lockCheck = await h.db.query('SELECT 1 FROM auth_login_attempts WHERE email = $1', [ownerEmail]);
    assert.equal(lockCheck.rowCount, 0);

    const agent = request.agent(h.server);
    const csrf1 = await getCsrfToken(agent);
    const loginRes = await agent
      .post('/api/v1/auth/login')
      .set('x-csrf-token', csrf1)
      .send({ email: ownerEmail, password: newOwnerPassword })
      .expect(200);
    assert.equal(loginRes.body.passwordChangeRequired, true);

    const csrf2 = await getCsrfToken(agent);
    await agent
      .post('/api/v1/auth/change-password')
      .set('x-csrf-token', csrf2)
      .send({ currentPassword: newOwnerPassword, newPassword: 'SandiFinalOwnerProduksi2026!' })
      .expect(201);

    // 4. Verifikasi coach nonaktif tidak dihitung di executive-metrics dan ditolak saat membuat sesi
    const activeCoach = await seedUser(h.db, {
      email: 'coach.aktif@studio.test',
      fullName: 'Coach Aktif',
      password: 'CoachPassword12345!',
      role: 'coach',
    });
    const disabledCoach = await seedUser(h.db, {
      email: 'coach.nonaktif@studio.test',
      fullName: 'Coach Nonaktif',
      password: 'CoachPassword12345!',
      role: 'coach',
    });
    await h.db.query('UPDATE app_users SET disabled_at = now() WHERE id = $1', [disabledCoach.id]);

    const adminLogin = await loginAs(h.server, ownerEmail, 'SandiFinalOwnerProduksi2026!');
    const metricsRes = await adminLogin.agent.get('/api/v1/admin/executive-metrics').expect(200);
    assert.equal(metricsRes.body.activeCoaches, 1);

    const ctRes = await adminLogin.agent
      .post('/api/v1/admin/class-types')
      .set('x-csrf-token', adminLogin.csrf)
      .send({
        title: 'Hatha Flow',
        category: 'Yoga',
        level: 'beginner',
        description: 'Kelas pemula',
        durationMinutes: 60,
        defaultCapacity: 10,
        defaultPriceIdr: 100000,
      })
      .expect(201);

    // Coach nonaktif wajib ditolak 400
    await adminLogin.agent
      .post('/api/v1/admin/sessions')
      .set('x-csrf-token', adminLogin.csrf)
      .send({
        classTypeId: ctRes.body.id,
        coachId: disabledCoach.id,
        localDate: '2026-12-10',
        localStartTime: '09:00',
        capacity: 10,
        priceIdr: 100000,
      })
      .expect(400);

    // Coach aktif diterima 201
    await adminLogin.agent
      .post('/api/v1/admin/sessions')
      .set('x-csrf-token', adminLogin.csrf)
      .send({
        classTypeId: ctRes.body.id,
        coachId: activeCoach.id,
        localDate: '2026-12-10',
        localStartTime: '09:00',
        capacity: 10,
        priceIdr: 100000,
      })
      .expect(201);
  } finally {
    await h.close();
  }
});
