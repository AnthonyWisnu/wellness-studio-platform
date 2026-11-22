import { Injectable } from '@nestjs/common';
import { Db } from '../../shared/db';

/** Layanan metrik analitik eksekutif khusus superadmin. */
@Injectable()
export class ExecutiveMetricsService {
  constructor(private readonly db: Db) {}

  async compute() {
    const timezoneRow = await this.db.query<{ timezone: string }>(
      "SELECT coalesce(timezone, 'Asia/Makassar') AS timezone FROM studio WHERE id=1",
    );
    const tz = timezoneRow.rows[0]?.timezone || 'Asia/Makassar';

    const [
      revenueRes,
      occupancyRes,
      weeklyOccupancyRes,
      leadsRes,
      coachRes,
      payoutRes,
      walletRes,
      categoryRes,
    ] = await Promise.all([
      this.db.query<{
        totalRevenue: string;
        monthlyRevenue: string;
        cleanRevenue: string;
        monthlyTxCount: number;
        totalTxCount: number;
        disputedTxCount: number;
        disputedAmount: string;
      }>(
        `WITH bounds AS (
           SELECT
             (date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1) AS start_at,
             ((date_trunc('month', now() AT TIME ZONE $1) + interval '1 month') AT TIME ZONE $1) AS end_at
         )
         SELECT
           COALESCE(SUM(gross_amount_idr), 0)::text AS "totalRevenue",
           COALESCE(SUM(gross_amount_idr) FILTER (WHERE created_at >= bounds.start_at AND created_at < bounds.end_at), 0)::text AS "monthlyRevenue",
           COALESCE(SUM(gross_amount_idr) FILTER (WHERE needs_finance_review = false), 0)::text AS "cleanRevenue",
           COUNT(*) FILTER (WHERE status = 'success' AND created_at >= bounds.start_at AND created_at < bounds.end_at)::int AS "monthlyTxCount",
           COUNT(*) FILTER (WHERE status = 'success')::int AS "totalTxCount",
           COUNT(*) FILTER (WHERE needs_finance_review = true)::int AS "disputedTxCount",
           COALESCE(SUM(gross_amount_idr) FILTER (WHERE needs_finance_review = true), 0)::text AS "disputedAmount"
         FROM payment_transactions
         CROSS JOIN bounds
         WHERE status = 'success'`,
        [tz],
      ),
      this.db.query<{ avgOccupancyPct: number }>(
        `WITH bounds AS (
           SELECT
             (date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1) AS start_at,
             ((date_trunc('month', now() AT TIME ZONE $1) + interval '1 month') AT TIME ZONE $1) AS end_at
         )
         SELECT COALESCE(ROUND((COALESCE(SUM(b.booked), 0)::numeric / NULLIF(SUM(s.capacity), 0)::numeric) * 100), 0)::int AS "avgOccupancyPct"
         FROM class_sessions s
         CROSS JOIN bounds
         LEFT JOIN (SELECT session_id, count(*)::int AS booked FROM bookings WHERE status = 'confirmed' GROUP BY session_id) b ON b.session_id = s.id
         WHERE s.status != 'cancelled'
           AND s.starts_at >= bounds.start_at
           AND s.starts_at < bounds.end_at`,
        [tz],
      ),
      this.db.query<{ dayDate: string; totalCapacity: number; totalBooked: number; occupancyPct: number }>(
        `WITH days AS (
           SELECT (date_trunc('week', now() AT TIME ZONE $1) + (n || ' days')::interval)::date AS d
           FROM generate_series(0, 6) AS n
         )
         SELECT
           d.d::text AS "dayDate",
           COALESCE(SUM(s.capacity), 0)::int AS "totalCapacity",
           COALESCE(SUM(b.booked), 0)::int AS "totalBooked",
           COALESCE(ROUND((COALESCE(SUM(b.booked), 0)::numeric / NULLIF(SUM(s.capacity), 0)::numeric) * 100), 0)::int AS "occupancyPct"
         FROM days d
         LEFT JOIN class_sessions s ON s.local_date = d.d AND s.status != 'cancelled'
         LEFT JOIN (SELECT session_id, count(*)::int AS booked FROM bookings WHERE status = 'confirmed' GROUP BY session_id) b ON b.session_id = s.id
         GROUP BY d.d
         ORDER BY d.d ASC`,
        [tz],
      ),
      this.db.query<{ totalRegistrations: number; nonMemberLeads: number }>(
        `SELECT
           COUNT(*) FILTER (WHERE status <> 'cancelled')::int AS "totalRegistrations",
           COUNT(*) FILTER (WHERE customer_id IS NULL AND status <> 'cancelled')::int AS "nonMemberLeads"
         FROM event_registrations`,
      ),
      this.db.query<{ activeCoaches: number }>(
        "SELECT COUNT(*)::int AS \"activeCoaches\" FROM app_users WHERE role = 'coach' AND disabled_at IS NULL",
      ),
      this.db.query<{
        pendingCount: number;
        pendingAmount: string;
        completedCount: number;
        completedAmount: string;
        monthlyCompletedAmount: string;
      }>(
        `WITH bounds AS (
           SELECT
             (date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1) AS start_at,
             ((date_trunc('month', now() AT TIME ZONE $1) + interval '1 month') AT TIME ZONE $1) AS end_at
         )
         SELECT
           COUNT(*) FILTER (WHERE status = 'pending')::int AS "pendingCount",
           COALESCE(SUM(amount_idr) FILTER (WHERE status = 'pending'), 0)::text AS "pendingAmount",
           COUNT(*) FILTER (WHERE status = 'completed')::int AS "completedCount",
           COALESCE(SUM(amount_idr) FILTER (WHERE status = 'completed'), 0)::text AS "completedAmount",
           COALESCE(SUM(amount_idr) FILTER (
             WHERE status = 'completed'
               AND COALESCE(reviewed_at, created_at) >= bounds.start_at
               AND COALESCE(reviewed_at, created_at) < bounds.end_at
           ), 0)::text AS "monthlyCompletedAmount"
         FROM wallet_withdrawals
         CROSS JOIN bounds`,
        [tz],
      ),
      this.db.query<{ totalBalance: string }>(
        'SELECT COALESCE(SUM(balance_idr), 0)::text AS "totalBalance" FROM wallet_accounts',
      ),
      this.db.query<{ category: string; sessionCount: number }>(
        `WITH bounds AS (
           SELECT
             (date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1) AS start_at,
             ((date_trunc('month', now() AT TIME ZONE $1) + interval '1 month') AT TIME ZONE $1) AS end_at
         )
         SELECT t.category, COUNT(s.id)::int AS "sessionCount"
         FROM class_sessions s
         CROSS JOIN bounds
         JOIN class_types t ON t.id = s.class_type_id
         WHERE s.starts_at >= bounds.start_at
           AND s.starts_at < bounds.end_at
           AND s.status != 'cancelled'
         GROUP BY t.category
         ORDER BY "sessionCount" DESC`,
        [tz],
      ),
    ]);

    const rev = revenueRes.rows[0];
    const occ = occupancyRes.rows[0];
    const leads = leadsRes.rows[0];
    const coach = coachRes.rows[0];
    const payout = payoutRes.rows[0];
    const wallet = walletRes.rows[0];

    const indonesianDays = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
    const weekly = weeklyOccupancyRes.rows.map((row, idx) => ({
      date: row.dayDate,
      label: indonesianDays[idx] || row.dayDate,
      pct: row.occupancyPct,
      capacity: row.totalCapacity,
      booked: row.totalBooked,
    }));

    const totalSessions = categoryRes.rows.reduce((acc, curr) => acc + curr.sessionCount, 0);
    const colors = ['#3d5a45', '#688b72', '#d9a779', '#8a7968', '#4a6b5d'];
    const categories = categoryRes.rows.map((c, i) => ({
      name: c.category,
      sessionCount: c.sessionCount,
      pct: totalSessions > 0 ? Math.round((c.sessionCount / totalSessions) * 100) : 0,
      color: colors[i % colors.length],
    }));

    return {
      totalRevenueIdr: Number(rev?.totalRevenue || 0),
      monthlyRevenueIdr: Number(rev?.monthlyRevenue || 0),
      cleanRevenueIdr: Number(rev?.cleanRevenue || 0),
      monthlyTransactionsCount: Number(rev?.monthlyTxCount || 0),
      totalTransactionsCount: Number(rev?.totalTxCount || 0),
      disputedTransactionsCount: Number(rev?.disputedTxCount || 0),
      disputedAmountIdr: Number(rev?.disputedAmount || 0),
      avgOccupancyPct: Number(occ?.avgOccupancyPct || 0),
      weeklyOccupancy: weekly,
      eventLeadsCount: Number(leads?.nonMemberLeads || 0),
      totalEventRegistrations: Number(leads?.totalRegistrations || 0),
      activeCoaches: Number(coach?.activeCoaches || 0),
      pendingPayoutCount: Number(payout?.pendingCount || 0),
      pendingPayoutAmountIdr: Number(payout?.pendingAmount || 0),
      completedPayoutCount: Number(payout?.completedCount || 0),
      completedPayoutAmountIdr: Number(payout?.completedAmount || 0),
      monthlyCompletedPayoutAmountIdr: Number(payout?.monthlyCompletedAmount || 0),
      totalWalletLiabilityIdr: Number(wallet?.totalBalance || 0),
      categories,
    };
  }
}
