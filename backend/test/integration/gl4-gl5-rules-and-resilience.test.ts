import test from 'node:test';
import assert from 'node:assert/strict';
import { ServiceUnavailableException } from '@nestjs/common';
import request from 'supertest';
import { createIntegrationHarness, loginAs, seedClassSession, seedUser } from './harness';
import { PaymentsService } from '../../src/payments/payments';

test('GL-4 & GL-5: updateRule menyinkronkan hari & jam sesi belum dipesan, ketahanan Snap gagal saat booking, batal paket pending, dan indeks 032', async () => {
  const h = await createIntegrationHarness();
  try {
    // 1. Verifikasi 5 indeks performa dari migrasi 032 terpasang di PostgreSQL 16
    const idxRes = await h.db.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes
       WHERE schemaname = 'public'
         AND indexname IN (
           'bookings_pending_hold_expires_idx',
           'bookings_created_desc_idx',
           'payment_transactions_status_created_idx',
           'class_sessions_local_date_starts_idx',
           'app_users_active_role_idx'
         )`,
    );
    assert.equal(idxRes.rowCount, 5);

    // 2. Verifikasi /public/studio mengembalikan seatHoldMinutes dinamis
    const studioRes = await request(h.server).get('/api/v1/public/studio').expect(200);
    assert.equal(typeof studioRes.body.seatHoldMinutes, 'number');
    assert.ok(studioRes.body.seatHoldMinutes > 0);

    // 3. Siapkan pengguna: superadmin, 2 coach (1 aktif, 1 nonaktif), dan 1 pelanggan
    const owner = await seedUser(h.db, {
      email: 'owner.gl5@studio.test',
      fullName: 'Owner GL5',
      password: 'OwnerGl5Password123!',
      role: 'superadmin',
    });
    const coachA = await seedUser(h.db, {
      email: 'coacha.gl5@studio.test',
      fullName: 'Coach Aktif A',
      password: 'CoachGl5Password123!',
      role: 'coach',
    });
    const coachDisabled = await seedUser(h.db, {
      email: 'coachoff.gl5@studio.test',
      fullName: 'Coach Nonaktif',
      password: 'CoachGl5Password123!',
      role: 'coach',
    });
    await h.db.query('UPDATE app_users SET disabled_at = now() WHERE id = $1', [coachDisabled.id]);

    const customer = await seedUser(h.db, {
      email: 'member.gl5@studio.test',
      fullName: 'Komang Dewi',
      password: 'MemberGl5Password123!',
      role: 'customer',
      balanceIdr: 50000,
    });

    const ownerSession = await loginAs(h.server, owner.email, owner.password);
    const custSession = await loginAs(h.server, customer.email, customer.password);

    // 4. QA-01: Buat schedule_rule hari Senin (isoWeekday=1) jam 08:00 pada rentang 3 minggu mendatang
    const ctRes = await ownerSession.agent
      .post('/api/v1/admin/class-types')
      .set('x-csrf-token', ownerSession.csrf)
      .send({
        title: 'Reformer Alignment',
        category: 'Pilates',
        level: 'beginner',
        description: 'Kelas uji sinkronisasi aturan jadwal',
        durationMinutes: 60,
        defaultCapacity: 10,
        defaultPriceIdr: 100000,
      })
      .expect(201);

    // Hitung Senin 2 minggu dari sekarang sampai 4 minggu dari sekarang (3 sesi Senin)
    const now = new Date();
    const daysUntilNextMonday = ((8 - now.getUTCDay()) % 7) || 7;
    const firstMonday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysUntilNextMonday + 7));
    const endRange = new Date(firstMonday.getTime() + 20 * 86_400_000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    const ruleRes = await ownerSession.agent
      .post('/api/v1/admin/schedule-rules')
      .set('x-csrf-token', ownerSession.csrf)
      .send({
        classTypeId: ctRes.body.id,
        coachId: coachA.id,
        isoWeekday: 1,
        localStartTime: '08:00',
        startsOn: fmt(firstMonday),
        endsOn: fmt(endRange),
        capacity: 10,
        priceIdr: 100000,
      })
      .expect(201);
    assert.equal(ruleRes.body.sessionsCreated, 3);

    const initialSessions = await h.db.query<{ id: string; local_date: string }>(
      'SELECT id, local_date::text FROM class_sessions WHERE schedule_rule_id = $1 ORDER BY local_date ASC',
      [ruleRes.body.id],
    );
    assert.equal(initialSessions.rowCount, 3);
    const bookedSessionId = initialSessions.rows[0].id;
    const bookedOrigDate = initialSessions.rows[0].local_date;
    const unbookedOrigDate2 = initialSessions.rows[1].local_date;
    const unbookedOrigDate3 = initialSessions.rows[2].local_date;

    // Pasang 1 booking aktif pada sesi pertama
    await h.db.query(
      `INSERT INTO bookings (session_id, customer_id, status, source, price_idr, wallet_reserved_idr, gateway_due_idr, idempotency_key, confirmed_at)
       VALUES ($1, $2, 'confirmed', 'free', 0, 0, 0, 'idem-gl5-booked-1', now())`,
      [bookedSessionId, customer.id],
    );

    // Tolak updateRule bila memakai coach nonaktif
    await ownerSession.agent
      .patch(`/api/v1/admin/schedule-rules/${ruleRes.body.id}`)
      .set('x-csrf-token', ownerSession.csrf)
      .send({ coachId: coachDisabled.id })
      .expect(400);

    // Ubah aturan dari Senin 08:00 menjadi Rabu (isoWeekday=3) jam 10:30 harga 125000
    await ownerSession.agent
      .patch(`/api/v1/admin/schedule-rules/${ruleRes.body.id}`)
      .set('x-csrf-token', ownerSession.csrf)
      .send({ isoWeekday: 3, localStartTime: '10:30', priceIdr: 125000 })
      .expect(200);

    const afterSessions = await h.db.query<{
      id: string;
      local_date: string;
      local_time: string;
      duration_min: number;
      price_idr: number;
    }>(
      `SELECT s.id, s.local_date::text,
              to_char(s.starts_at AT TIME ZONE st.timezone, 'HH24:MI') AS local_time,
              EXTRACT(EPOCH FROM (s.ends_at - s.starts_at))::int / 60 AS duration_min,
              s.price_idr
       FROM class_sessions s CROSS JOIN studio st
       WHERE st.id = 1 AND s.schedule_rule_id = $1
       ORDER BY s.local_date ASC`,
      [ruleRes.body.id],
    );

    const byId = new Map(afterSessions.rows.map((r) => [r.id, r]));
    // Sesi 1 (sudah dipesan) wajib TETAP pada Senin 08:00 harga 100000
    assert.equal(byId.get(bookedSessionId)?.local_date, bookedOrigDate);
    assert.equal(byId.get(bookedSessionId)?.local_time, '08:00');
    assert.equal(byId.get(bookedSessionId)?.price_idr, 100000);

    // Sesi 2 & 3 (belum dipesan) wajib bergeser +2 hari (Rabu), jam 10:30 WITA, durasi 60m, harga 125000
    const addDays = (iso: string, n: number) => {
      const d = new Date(`${iso}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const s2 = byId.get(initialSessions.rows[1].id);
    const s3 = byId.get(initialSessions.rows[2].id);
    assert.equal(s2?.local_date, addDays(unbookedOrigDate2, 2));
    assert.equal(s2?.local_time, '10:30');
    assert.equal(s2?.duration_min, 60);
    assert.equal(s2?.price_idr, 125000);
    assert.equal(s3?.local_date, addDays(unbookedOrigDate3, 2));
    assert.equal(s3?.local_time, '10:30');
    assert.equal(s3?.price_idr, 125000);

    // 5. REL-01: Booking dengan saldo wallet tetap mengembalikan detail hold & bisa dibatalkan saat Midtrans down
    const paidSession = await seedClassSession(h.db, {
      coachId: coachA.id,
      title: 'Evening Yin',
      capacity: 10,
      priceIdr: 150000,
    });
    const paymentsSvc = h.app.get(PaymentsService);
    const origPrepare = paymentsSvc.prepareSnap.bind(paymentsSvc);
    const origRefresh = paymentsSvc.refreshByOrder.bind(paymentsSvc);
    const origCancelBestEffort = paymentsSvc.cancelPendingOrderBestEffort.bind(paymentsSvc);

    paymentsSvc.prepareSnap = async () => {
      throw new ServiceUnavailableException('Midtrans gangguan sementara');
    };
    paymentsSvc.cancelPendingOrderBestEffort = async () => undefined;

    try {
      const bkRes = await custSession.agent
        .post('/api/v1/bookings')
        .set('x-csrf-token', custSession.csrf)
        .set('Idempotency-Key', 'idem-gl4-snap-down-01')
        .send({ sessionId: paidSession.sessionId, paymentChoice: 'single', useBalance: true })
        .expect(201);

      assert.equal(bkRes.body.status, 'pending_payment');
      assert.equal(bkRes.body.walletReservedIdr, 50000);
      assert.equal(bkRes.body.gatewayDueIdr, 100000);
      assert.equal(bkRes.body.paymentGatewayUnavailable, true);
      assert.match(bkRes.body.paymentNotice, /Midtrans sedang sibuk/i);

      // Pelanggan membatalkan hold dan saldo 50000 langsung kembali utuh
      await custSession.agent
        .post(`/api/v1/bookings/${bkRes.body.id}/cancel`)
        .set('x-csrf-token', custSession.csrf)
        .expect(201);

      const walletAfter = await custSession.agent.get('/api/v1/me/wallet').expect(200);
      assert.equal(walletAfter.body.balanceIdr, 50000);

      // 6. UX-02 & PERF-05: Batalkan pembelian paket pending (not_started) lalu beli paket lain
      const pkgOpt = await h.db.query<{ id: string }>(
        'INSERT INTO package_options (duration_months, price_idr, active) VALUES (6, 2100000, true) RETURNING id',
      );
      paymentsSvc.prepareSnap = async (orderId: string) => ({
        orderId,
        snapToken: 'tok-pkg-1',
        redirectUrl: 'https://app.midtrans.com/snap/v2/vtweb/tok-pkg-1',
      });
      paymentsSvc.refreshByOrder = async () => ({
        paymentStatus: 'pending',
        providerStatus: 'not_started',
      });

      const createdPkg = await custSession.agent
        .post('/api/v1/me/membership-purchases')
        .set('x-csrf-token', custSession.csrf)
        .set('Idempotency-Key', 'idem-gl6-pkg-cancel-01')
        .send({ packageOptionId: pkgOpt.rows[0].id })
        .expect(201);
      assert.equal(createdPkg.body.status, 'pending_payment');

      const listRes = await custSession.agent.get('/api/v1/me/membership-purchases').expect(200);
      assert.equal(listRes.body.length, 1);
      assert.equal(listRes.body[0].id, createdPkg.body.id);

      const cancelPkg = await custSession.agent
        .post(`/api/v1/me/membership-purchases/${createdPkg.body.id}/cancel-pending`)
        .set('x-csrf-token', custSession.csrf)
        .expect(201);
      assert.equal(cancelPkg.body.purchaseStatus, 'expired');

      const auditPkg = await h.db.query(
        "SELECT 1 FROM audit_logs WHERE action = 'cancel_pending_package' AND resource_id = $1",
        [createdPkg.body.id],
      );
      assert.equal(auditPkg.rowCount, 1);
    } finally {
      paymentsSvc.prepareSnap = origPrepare;
      paymentsSvc.refreshByOrder = origRefresh;
      paymentsSvc.cancelPendingOrderBestEffort = origCancelBestEffort;
    }
  } finally {
    await h.close();
  }
});
