import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createIntegrationHarness, getCsrfToken, loginAs, seedClassSession, seedUser } from './harness';
import { MailService } from '../../src/mail/mail.service';
import type { EmailMessage } from '../../src/mail/mail.types';
import { FORGOT_PASSWORD_GENERIC_MESSAGE, hashResetToken } from '../../src/auth/services/password-reset.service';

test('GL-8: lupa sandi anti-enumerasi, token sekali pakai & kedaluwarsa, pencabutan sesi, serta email konfirmasi/batal non-blocking', async () => {
  const h = await createIntegrationHarness();
  try {
    const sent: EmailMessage[] = [];
    const mail = h.app.get(MailService);
    mail.setAdapter({
      provider: 'console',
      send: async (message: EmailMessage) => {
        sent.push(message);
        return { delivered: true, provider: 'console', messageId: `test-${sent.length}` };
      },
    });

    const owner = await seedUser(h.db, {
      email: 'owner.gl8@studio.test',
      fullName: 'Owner GL8',
      password: 'OwnerGl8Password123!',
      role: 'superadmin',
    });
    const coach = await seedUser(h.db, {
      email: 'coach.gl8@studio.test',
      fullName: 'Coach GL8',
      password: 'CoachGl8Password123!',
      role: 'coach',
    });
    const customer = await seedUser(h.db, {
      email: 'member.gl8@studio.test',
      fullName: 'Ni Luh Sari',
      password: 'InitialMemberPassword123!',
      role: 'customer',
      balanceIdr: 200000,
    });
    const disabledUser = await seedUser(h.db, {
      email: 'disabled.gl8@studio.test',
      fullName: 'Akun Nonaktif',
      password: 'DisabledUserPassword123!',
      role: 'customer',
    });
    await h.db.query('UPDATE app_users SET disabled_at = now() WHERE id = $1', [disabledUser.id]);

    // 1. Login dulu agar ada sesi aktif yang harus dicabut setelah reset sandi berhasil
    const oldSession = await loginAs(h.server, customer.email, customer.password);
    await oldSession.agent.get('/api/v1/me').expect(200);

    // 2. Uji anti-enumerasi: email tidak terdaftar, akun nonaktif, dan akun aktif mengembalikan 200 & pesan identik
    const anonAgent = request.agent(h.server);
    const anonCsrf = await getCsrfToken(anonAgent);

    const resUnknown = await anonAgent
      .post('/api/v1/auth/forgot-password')
      .set('x-csrf-token', anonCsrf)
      .send({ email: 'tidak.ada@studio.test' })
      .expect(200);
    const resDisabled = await anonAgent
      .post('/api/v1/auth/forgot-password')
      .set('x-csrf-token', anonCsrf)
      .send({ email: disabledUser.email })
      .expect(200);
    const resActive = await anonAgent
      .post('/api/v1/auth/forgot-password')
      .set('x-csrf-token', anonCsrf)
      .send({ email: customer.email })
      .expect(200);

    assert.equal(resUnknown.body.message, FORGOT_PASSWORD_GENERIC_MESSAGE);
    assert.equal(resDisabled.body.message, FORGOT_PASSWORD_GENERIC_MESSAGE);
    assert.equal(resActive.body.message, FORGOT_PASSWORD_GENERIC_MESSAGE);

    // Hanya akun aktif yang menerima email reset
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, customer.email);
    assert.equal(sent[0].tag, 'password_reset');

    const tokenMatch = sent[0].text.match(/\/reset-sandi\?token=([A-Za-z0-9_-]+)/);
    assert.ok(tokenMatch?.[1], 'Email reset wajib memuat tautan token');
    const rawToken = decodeURIComponent(tokenMatch[1]);

    // Token disimpan hanya sebagai hash SHA-256 di DB (bukan plaintext)
    const tokenRow = await h.db.query<{ token_hash: string; used_at: Date | null }>(
      'SELECT token_hash, used_at FROM password_reset_tokens WHERE user_id = $1',
      [customer.id],
    );
    assert.equal(tokenRow.rowCount, 1);
    assert.equal(tokenRow.rows[0].token_hash, hashResetToken(rawToken));
    assert.notEqual(tokenRow.rows[0].token_hash, rawToken);
    assert.equal(tokenRow.rows[0].used_at, null);

    // 3. Uji token kedaluwarsa ditolak 400
    await h.db.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() - interval '5 minutes')`,
      [customer.id, hashResetToken('expired-token-value-12345678901234567890')],
    );
    await anonAgent
      .post('/api/v1/auth/reset-password')
      .set('x-csrf-token', anonCsrf)
      .send({
        token: 'expired-token-value-12345678901234567890',
        newPassword: 'NewStrongPassword2026!',
      })
      .expect(400);

    // 4. Selesaikan reset dengan token sah -> sukses 200, sesi lama dicabut, token tidak bisa dipakai ulang
    const newPassword = 'NewStrongPassword2026!';
    await anonAgent
      .post('/api/v1/auth/reset-password')
      .set('x-csrf-token', anonCsrf)
      .send({ token: rawToken, newPassword })
      .expect(200);

    // Sesi lama wajib sudah tercabut (401)
    await oldSession.agent.get('/api/v1/me').expect(401);

    // Token sekali pakai: percobaan kedua wajib ditolak 400
    await anonAgent
      .post('/api/v1/auth/reset-password')
      .set('x-csrf-token', anonCsrf)
      .send({ token: rawToken, newPassword: 'AnotherStrongPassword2026!' })
      .expect(400);

    // Login dengan sandi baru berhasil
    const freshCust = await loginAs(h.server, customer.email, newPassword);

    // 5. Email konfirmasi booking terkirim saat booking terkonfirmasi (bayar penuh via saldo wallet)
    const session1 = await seedClassSession(h.db, {
      coachId: coach.id,
      title: 'Sunrise Flow',
      capacity: 10,
      priceIdr: 100000,
    });
    const bkRes = await freshCust.agent
      .post('/api/v1/bookings')
      .set('x-csrf-token', freshCust.csrf)
      .set('Idempotency-Key', 'idem-gl8-email-confirm-1')
      .send({ sessionId: session1.sessionId, paymentChoice: 'single', useBalance: true })
      .expect(201);
    assert.equal(bkRes.body.status, 'confirmed');

    const confirmEmail = sent.find((m) => m.tag === 'booking_confirmed');
    assert.ok(confirmEmail);
    assert.equal(confirmEmail.to, customer.email);
    assert.ok(confirmEmail.text.includes(bkRes.body.bookingCode));

    // 6. Email pembatalan kelas oleh studio terkirim ke peserta terdampak
    const ownerSession = await loginAs(h.server, owner.email, owner.password);
    await ownerSession.agent
      .post(`/api/v1/admin/sessions/${session1.sessionId}/cancel`)
      .set('x-csrf-token', ownerSession.csrf)
      .expect(201);

    const cancelEmail = sent.find((m) => m.tag === 'session_cancelled_by_studio');
    assert.ok(cancelEmail);
    assert.equal(cancelEmail.to, customer.email);
    assert.ok(cancelEmail.text.includes('Rp 100.000'));

    // 7. Ketahanan transaksi saat adapter email error: booking & batal sesi tetap berhasil
    mail.setAdapter({
      provider: 'smtp',
      send: async () => {
        throw new Error('SMTP connection refused');
      },
    });
    const session2 = await seedClassSession(h.db, {
      coachId: coach.id,
      title: 'Evening Stretch',
      capacity: 10,
      priceIdr: 0,
    });
    const bk2 = await freshCust.agent
      .post('/api/v1/bookings')
      .set('x-csrf-token', freshCust.csrf)
      .set('Idempotency-Key', 'idem-gl8-mail-down-2')
      .send({ sessionId: session2.sessionId, paymentChoice: 'single', useBalance: false })
      .expect(201);
    assert.equal(bk2.body.status, 'confirmed');

    const cancelRes2 = await ownerSession.agent
      .post(`/api/v1/admin/sessions/${session2.sessionId}/cancel`)
      .set('x-csrf-token', ownerSession.csrf)
      .expect(201);
    assert.equal(cancelRes2.body.status, 'cancelled');
    assert.equal(cancelRes2.body.bookingsCancelled, 1);
  } finally {
    await h.close();
  }
});
