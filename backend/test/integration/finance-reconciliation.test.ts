import test from 'node:test';
import assert from 'node:assert/strict';
import { createIntegrationHarness, loginAs, seedClassSession, seedUser } from './harness';
import { PaymentsService } from '../../src/payments/payments';

test('GL-2: ekspor CSV memakai WITA tanpa fee fiktif, filter dispute, metrik eksekutif terpisah, dan sinkronisasi Midtrans admin teraudit', async () => {
  const h = await createIntegrationHarness();
  try {
    const owner = await seedUser(h.db, {
      email: 'owner.fin@studio.test',
      fullName: 'Owner Keuangan',
      password: 'OwnerFinancePassword123!',
      role: 'superadmin',
    });
    const frontDesk = await seedUser(h.db, {
      email: 'frontdesk.fin@studio.test',
      fullName: 'Resepsionis Uji',
      password: 'FrontDeskPassword123!',
      role: 'admin',
      permissions: ['front_desk'],
    });
    const cmsAdmin = await seedUser(h.db, {
      email: 'cms.fin@studio.test',
      fullName: 'Admin CMS',
      password: 'CmsAdminPassword123!',
      role: 'admin',
      permissions: ['content_cms'],
    });
    const coach = await seedUser(h.db, {
      email: 'coach.fin@studio.test',
      fullName: 'Coach Finance',
      password: 'CoachFinancePassword123!',
      role: 'coach',
    });
    const customer = await seedUser(h.db, {
      email: 'member.fin@studio.test',
      fullName: 'Made Ayu',
      password: 'MemberFinancePassword123!',
      role: 'customer',
      balanceIdr: 200000,
    });

    const s1 = await seedClassSession(h.db, { coachId: coach.id, title: 'Morning Flow', capacity: 10, priceIdr: 250000 });
    const s2 = await seedClassSession(h.db, { coachId: coach.id, title: 'Evening Restore', capacity: 10, priceIdr: 150000 });
    const s3 = await seedClassSession(h.db, { coachId: coach.id, title: 'Sunset Stretch', capacity: 10, priceIdr: 100000 });

    const b1 = await h.db.query<{ id: string }>(
      `INSERT INTO bookings (session_id, customer_id, status, source, price_idr, wallet_reserved_idr, gateway_due_idr, idempotency_key, confirmed_at)
       VALUES ($1, $2, 'confirmed', 'single', 250000, 0, 250000, 'idem-gl2-wita-1', now()) RETURNING id`,
      [s1.sessionId, customer.id],
    );
    const b2 = await h.db.query<{ id: string }>(
      `INSERT INTO bookings (session_id, customer_id, status, source, price_idr, wallet_reserved_idr, gateway_due_idr, idempotency_key, confirmed_at)
       VALUES ($1, $2, 'confirmed', 'single', 150000, 0, 150000, 'idem-gl2-dispute-2', now()) RETURNING id`,
      [s2.sessionId, customer.id],
    );
    const b3 = await h.db.query<{ id: string }>(
      `INSERT INTO bookings (session_id, customer_id, status, source, price_idr, wallet_reserved_idr, gateway_due_idr, idempotency_key, hold_expires_at)
       VALUES ($1, $2, 'pending_payment', 'single', 100000, 0, 100000, 'idem-gl2-pending-3', now() + interval '15 minutes') RETURNING id`,
      [s3.sessionId, customer.id],
    );

    // Transaksi 1: 2026-06-01 17:30:00 UTC = 2026-06-02 01:30:00 WITA (Asia/Makassar)
    const orderWita = `CLS-${b1.rows[0].id}`;
    await h.db.query(
      `INSERT INTO payment_transactions (booking_id, order_id, gross_amount_idr, status, provider_status, needs_finance_review, created_at)
       VALUES ($1, $2, 250000, 'success', 'settlement', false, '2026-06-01T17:30:00.000Z')`,
      [b1.rows[0].id, orderWita],
    );

    // Transaksi 2: 2026-06-02 03:00:00 UTC = 2026-06-02 11:00:00 WITA, ditandai chargeback / dispute
    const orderDispute = `CLS-${b2.rows[0].id}`;
    await h.db.query(
      `INSERT INTO payment_transactions (booking_id, order_id, gross_amount_idr, status, provider_status, needs_finance_review, review_note, created_at)
       VALUES ($1, $2, 150000, 'success', 'chargeback', true, 'Status pasca-settlement Midtrans terdeteksi: chargeback', '2026-06-02T03:00:00.000Z')`,
      [b2.rows[0].id, orderDispute],
    );

    // Transaksi 3: pending untuk uji sinkronisasi manual admin
    const orderPending = `CLS-${b3.rows[0].id}`;
    const p3 = await h.db.query<{ id: string }>(
      `INSERT INTO payment_transactions (booking_id, order_id, gross_amount_idr, status, provider_status, needs_finance_review)
       VALUES ($1, $2, 100000, 'pending', 'pending', false) RETURNING id`,
      [b3.rows[0].id, orderPending],
    );

    // Penarikan selesai & pending untuk verifikasi ExecutiveMetricsService
    await h.db.query(
      `INSERT INTO wallet_withdrawals (customer_id, amount_idr, destination_type, provider_code, account_number, account_name, status, reviewed_by, reviewed_at)
       VALUES
         ($1, 75000, 'bank', 'BCA', 'enc:v1:dummy1', 'Made Ayu', 'completed', $2, now()),
         ($1, 50000, 'bank', 'BCA', 'enc:v1:dummy2', 'Made Ayu', 'pending', NULL, NULL)`,
      [customer.id, owner.id],
    );

    // 1. Uji ekspor CSV memakai filter tanggal WITA (2026-06-02)
    const ownerSession = await loginAs(h.server, owner.email, owner.password);
    const csvRes = await ownerSession.agent
      .get('/api/v1/admin/payments/export?from=2026-06-02&to=2026-06-02')
      .expect(200);

    assert.equal(csvRes.headers['x-export-truncated'], 'false');
    assert.equal(csvRes.headers['x-export-row-count'], '2');
    assert.equal(csvRes.headers['x-export-max-rows'], '5000');
    assert.match(csvRes.headers['content-disposition'], /laporan-keuangan-\d{4}-\d{2}-\d{2}\.csv/);

    const csvText = csvRes.text.replace(/^\ufeff/, '');
    const csvLines = csvText.split('\r\n');
    assert.equal(csvLines.length, 3); // header + 2 baris (17:30 UTC masuk 2026-06-02 WITA!)
    assert.match(csvLines[0], /Waktu Transaksi \(WITA\)/);
    assert.doesNotMatch(csvLines[0], /Estimasi Biaya Gateway|Nominal Bersih/i);

    assert.ok(csvText.includes('"2026-06-02 01:30:00 WITA"'));
    assert.ok(csvText.includes('"2026-06-02 11:00:00 WITA"'));
    assert.ok(!csvText.includes('2026-06-01 17:30:00'));

    // Bukti angka kotor tidak dipotong 2% fiktif (250000 tetap 250000, 150000 tetap 150000)
    assert.ok(csvText.includes(',250000,'));
    assert.ok(csvText.includes(',150000,'));
    assert.ok(!csvText.includes(',245000,'));
    assert.ok(!csvText.includes(',147000,'));
    assert.ok(csvText.includes('"chargeback","Ya","Status pasca-settlement Midtrans terdeteksi: chargeback"'));

    // 2. Uji filter needsReview=true pada GET /admin/payments
    const disputeList = await ownerSession.agent.get('/api/v1/admin/payments?needsReview=true').expect(200);
    assert.equal(disputeList.body.total, 1);
    assert.equal(disputeList.body.items[0].orderId, orderDispute);
    assert.equal(disputeList.body.items[0].needsFinanceReview, true);
    assert.equal(disputeList.body.items[0].providerStatus, 'chargeback');
    assert.match(disputeList.body.items[0].reviewNote, /chargeback/);

    // 3. Uji ExecutiveMetrics memisahkan pendapatan bersih, dispute, dan pencairan selesai
    const metricsRes = await ownerSession.agent.get('/api/v1/admin/executive-metrics').expect(200);
    assert.equal(metricsRes.body.totalRevenueIdr, 400000);
    assert.equal(metricsRes.body.cleanRevenueIdr, 250000);
    assert.equal(metricsRes.body.disputedTransactionsCount, 1);
    assert.equal(metricsRes.body.disputedAmountIdr, 150000);
    assert.equal(metricsRes.body.completedPayoutCount, 1);
    assert.equal(metricsRes.body.completedPayoutAmountIdr, 75000);
    assert.equal(metricsRes.body.pendingPayoutCount, 1);
    assert.equal(metricsRes.body.pendingPayoutAmountIdr, 50000);

    // 4. Uji POST /admin/payments/:orderId/sync (RBAC + validasi + audit_logs)
    const paymentsSvc = h.app.get(PaymentsService);
    const originalRefresh = paymentsSvc.refreshByOrder.bind(paymentsSvc);
    paymentsSvc.refreshByOrder = async (orderId: string) => {
      assert.equal(orderId, orderPending);
      await h.db.query(
        "UPDATE payment_transactions SET status = 'success', provider_status = 'settlement', updated_at = now() WHERE order_id = $1",
        [orderId],
      );
      await h.db.query("UPDATE bookings SET status = 'confirmed', confirmed_at = now() WHERE id = $1", [b3.rows[0].id]);
      return { paymentStatus: 'success', bookingStatus: 'confirmed', creditedBalanceIdr: 0 };
    };

    try {
      const custSession = await loginAs(h.server, customer.email, customer.password);
      await custSession.agent
        .post(`/api/v1/admin/payments/${orderPending}/sync`)
        .set('x-csrf-token', custSession.csrf)
        .expect(403);

      const cmsSession = await loginAs(h.server, cmsAdmin.email, cmsAdmin.password);
      await cmsSession.agent
        .post(`/api/v1/admin/payments/${orderPending}/sync`)
        .set('x-csrf-token', cmsSession.csrf)
        .expect(403);

      const fdSession = await loginAs(h.server, frontDesk.email, frontDesk.password);
      await fdSession.agent
        .post('/api/v1/admin/payments/bad/sync')
        .set('x-csrf-token', fdSession.csrf)
        .expect(400);

      await fdSession.agent
        .post('/api/v1/admin/payments/CLS-00000000-0000-0000-0000-000000000000/sync')
        .set('x-csrf-token', fdSession.csrf)
        .expect(404);

      const syncRes = await fdSession.agent
        .post(`/api/v1/admin/payments/${orderPending}/sync`)
        .set('x-csrf-token', fdSession.csrf)
        .expect(201);

      assert.equal(syncRes.body.orderId, orderPending);
      assert.equal(syncRes.body.paymentStatus, 'success');
      assert.equal(syncRes.body.bookingStatus, 'confirmed');

      const auditCheck = await h.db.query<{ actor_id: string; target_user_id: string; resource_id: string; action: string }>(
        "SELECT actor_id, target_user_id, resource_id, action FROM audit_logs WHERE action = 'admin_payment_sync'",
      );
      assert.equal(auditCheck.rowCount, 1);
      assert.equal(auditCheck.rows[0].actor_id, frontDesk.id);
      assert.equal(auditCheck.rows[0].target_user_id, customer.id);
      assert.equal(auditCheck.rows[0].resource_id, p3.rows[0].id);
    } finally {
      paymentsSvc.refreshByOrder = originalRefresh;
    }
  } finally {
    await h.close();
  }
});
