import { Pool } from 'pg';
import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from '../src/shared/security';
import { encryptHealth } from '../src/health/health-crypto';

async function main() {
  if (process.env.NODE_ENV === 'production' || process.env.MIDTRANS_ENV !== 'sandbox') {
    throw new Error('Skrip skenario laporan hanya boleh dijalankan di lingkungan Sandbox nonproduksi');
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const demoPassword =
      process.env.DEMO_PASSWORD && process.env.DEMO_PASSWORD.length >= 12
        ? process.env.DEMO_PASSWORD
        : randomBytes(18).toString('base64url');
    const passwordHash = await hashPassword(demoPassword);

    // 1. Ensure Receptionist staff user exists with only front_desk and lockers
    const recepRes = await client.query(`
      INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
      VALUES ('reception@wellness.example.test', 'Staf Resepsionis Studio', 'admin', $1, false, ARRAY['front_desk', 'lockers'])
      ON CONFLICT (email) DO UPDATE SET permissions = ARRAY['front_desk', 'lockers'], role = 'admin'
      RETURNING id
    `, [passwordHash]);
    const receptionistId = recepRes.rows[0].id;

    // 2. Ensure Finance staff user has finance_reports and finance_payouts
    await client.query(`
      INSERT INTO app_users (email, full_name, role, password_hash, password_change_required, permissions)
      VALUES ('finance@wellness.example.test', 'Staf Keuangan Studio', 'admin', $1, false, ARRAY['finance_reports', 'finance_payouts'])
      ON CONFLICT (email) DO UPDATE SET permissions = ARRAY['finance_reports', 'finance_payouts'], role = 'admin'
    `, [passwordHash]);

    // 3. Find Dimas Saputra, Ayu Lestari, Lila Mahendra
    const dimasRes = await client.query(`SELECT id FROM app_users WHERE email = 'dimas.saputra@wellness.example.test'`);
    const ayuRes = await client.query(`SELECT id FROM app_users WHERE email = 'ayu.lestari@wellness.example.test'`);
    const lilaRes = await client.query(`SELECT id FROM app_users WHERE email = 'lila.mahendra@wellness.example.test'`);
    const nadiaRes = await client.query(`SELECT id FROM app_users WHERE email = 'nadia@wellness.example.test'`);

    const pkgRes = await client.query(`SELECT id, duration_months, price_idr FROM package_options ORDER BY duration_months DESC LIMIT 1`);
    const pkg = pkgRes.rows[0];

    async function ensureMembership(customerId: string): Promise<string> {
      const existing = await client.query(`
        SELECT id FROM memberships
        WHERE customer_id = $1 AND CURRENT_DATE BETWEEN starts_on AND ends_on
        LIMIT 1
      `, [customerId]);
      if (existing.rows.length > 0) {
        return existing.rows[0].id;
      }
      const purchaseId = randomUUID();
      await client.query(`
        INSERT INTO package_purchases (id, customer_id, package_option_id, amount_idr, status, duration_months, paid_at, idempotency_key)
        VALUES ($1, $2, $3, $4, 'paid', $5, NOW(), $6)
      `, [purchaseId, customerId, pkg.id, pkg.price_idr, pkg.duration_months, `demo-seed-${randomUUID()}`]);

      const memRes = await client.query(`
        INSERT INTO memberships (customer_id, purchase_id, starts_on, ends_on)
        VALUES ($1, $2, CURRENT_DATE - INTERVAL '10 days', CURRENT_DATE + INTERVAL '80 days')
        RETURNING id
      `, [customerId, purchaseId]);
      return memRes.rows[0].id;
    }

    if (dimasRes.rows.length > 0) {
      const dimasId = dimasRes.rows[0].id;
      const dimasMemId = await ensureMembership(dimasId);

      // Ensure Dimas wallet balance
      await client.query(`
        INSERT INTO wallet_accounts (customer_id, balance_idr)
        VALUES ($1, 250000)
        ON CONFLICT (customer_id) DO UPDATE SET balance_idr = 250000
      `, [dimasId]);

      // Assign Locker A-03 to Dimas
      const lockerA03 = await client.query(`SELECT id FROM lockers WHERE code = 'A-03'`);
      if (lockerA03.rows.length > 0) {
        await client.query(`UPDATE locker_assignments SET released_at = NOW() WHERE locker_id = $1 AND released_at IS NULL`, [lockerA03.rows[0].id]);
        await client.query(`
          INSERT INTO locker_assignments (locker_id, customer_id, membership_id, assigned_by, assigned_at)
          VALUES ($1, $2, $3, $4, NOW() - INTERVAL '2 hours')
        `, [lockerA03.rows[0].id, dimasId, dimasMemId, receptionistId]);
      }
    }

    if (lilaRes.rows.length > 0) {
      const lilaId = lilaRes.rows[0].id;
      const lilaMemId = await ensureMembership(lilaId);

      // Assign Locker A-01 to Lila
      const lockerA01 = await client.query(`SELECT id FROM lockers WHERE code = 'A-01'`);
      if (lockerA01.rows.length > 0) {
        await client.query(`UPDATE locker_assignments SET released_at = NOW() WHERE locker_id = $1 AND released_at IS NULL`, [lockerA01.rows[0].id]);
        await client.query(`
          INSERT INTO locker_assignments (locker_id, customer_id, membership_id, assigned_by, assigned_at)
          VALUES ($1, $2, $3, $4, NOW() - INTERVAL '1 hours')
        `, [lockerA01.rows[0].id, lilaId, lilaMemId, receptionistId]);
      }
    }

    // 4. Create pending withdrawal for Ayu Lestari
    if (ayuRes.rows.length > 0) {
      const ayuId = ayuRes.rows[0].id;
      await client.query(`
        INSERT INTO wallet_withdrawals (
          id, customer_id, amount_idr, destination_type, provider_code, account_number, account_name, status, created_at
        ) VALUES (
          $1, $2, 150000, 'bank', 'BCA', '8219028192', 'Ayu Lestari', 'pending', NOW() - INTERVAL '3 hours'
        ) ON CONFLICT DO NOTHING
      `, [randomUUID(), ayuId]);
    }

    // 5. Ensure Nadia has an active session today with checked-in participants and health note
    if (nadiaRes.rows.length > 0 && lilaRes.rows.length > 0) {
      const nadiaId = nadiaRes.rows[0].id;
      const lilaId = lilaRes.rows[0].id;
      const dimasId = dimasRes.rows[0]?.id;

      // Find or create session today for Nadia
      const sessionRes = await client.query(`
        SELECT id, starts_at, ends_at FROM class_sessions
        WHERE coach_id = $1 AND local_date = CURRENT_DATE
        ORDER BY starts_at ASC LIMIT 1
      `, [nadiaId]);

      if (sessionRes.rows.length > 0) {
        const session = sessionRes.rows[0];
        // Ensure Lila has a booking with health snapshot
        const bRes = await client.query(`SELECT id FROM bookings WHERE customer_id = $1 AND session_id = $2`, [lilaId, session.id]);
        let bookingId: string;
        if (bRes.rows.length === 0) {
          const newB = await client.query(`
            INSERT INTO bookings (customer_id, session_id, status, source, price_idr, idempotency_key, confirmed_at, created_at)
            VALUES ($1, $2, 'confirmed', 'free', 0, $3, NOW(), NOW()) RETURNING id
          `, [lilaId, session.id, `seed-${randomUUID()}`]);
          bookingId = newB.rows[0].id;
        } else {
          bookingId = bRes.rows[0].id;
        }

        const healthNote = encryptHealth(
          'Riwayat cedera ACL lutut kanan; memerlukan variasi gerakan dengan tumpuan ringan.',
          lilaId,
        );
        await client.query(`
          INSERT INTO health_profiles (customer_id, note, consented_at, updated_at)
          VALUES ($1, $2, NOW(), NOW())
          ON CONFLICT (customer_id) DO UPDATE SET note = $2, updated_at = NOW()
        `, [lilaId, healthNote]);

        await client.query(`
          INSERT INTO health_snapshots (booking_id, customer_id, note, captured_at, delete_after)
          VALUES ($1, $2, $3, NOW(), NOW() + INTERVAL '1 year')
          ON CONFLICT (booking_id) DO UPDATE SET note = $3
        `, [bookingId, lilaId, healthNote]);

        // Mark Lila as checked-in (coach mat attendance + lobby arrival)
        await client.query(`
          INSERT INTO attendance (session_id, customer_id, booking_id, present, recorded_by, recorded_at, source)
          VALUES ($1, $2, $3, true, $4, NOW(), 'coach')
          ON CONFLICT (booking_id) DO UPDATE SET present = true, recorded_at = NOW(), source = 'coach'
        `, [session.id, lilaId, bookingId, nadiaId]);

        // Add Dimas to this session as well
        if (dimasId) {
          const bDimas = await client.query(`SELECT id FROM bookings WHERE customer_id = $1 AND session_id = $2`, [dimasId, session.id]);
          if (bDimas.rows.length === 0) {
            await client.query(`
              INSERT INTO bookings (customer_id, session_id, status, source, price_idr, idempotency_key, confirmed_at, created_at)
              VALUES ($1, $2, 'confirmed', 'quota', 0, $3, NOW(), NOW())
            `, [dimasId, session.id, `seed-${randomUUID()}`]);
          }
        }
      }
    }

    await client.query('COMMIT');
    console.log('Skenario data laporan berhasil disemai ke PostgreSQL!');
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Gagal menyemai skenario:', err);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

main();
