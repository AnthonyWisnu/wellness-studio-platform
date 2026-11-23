import { Injectable } from '@nestjs/common';
import { Db } from '../../shared/db';

const METRICS_CACHE_TTL_MS = 30_000;
const INDONESIAN_DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const CATEGORY_COLORS = ['#3d5a45', '#688b72', '#d9a779', '#8a7968', '#4a6b5d'];

export type AttentionSessionAlert = {
  id: string;
  title: string;
  localDate: string;
  startsAt: string;
  capacity: number;
  booked: number;
  occupancyPct: number;
  kind: 'empty' | 'almost_full';
};

export type ExecutiveMetricsResult = {
  generatedAt: string;
  totalRevenueIdr: number;
  monthlyRevenueIdr: number;
  cleanRevenueIdr: number;
  monthlyCleanRevenueIdr: number;
  monthlyTransactionsCount: number;
  monthlyCleanTransactionsCount: number;
  totalTransactionsCount: number;
  disputedTransactionsCount: number;
  disputedAmountIdr: number;
  avgOccupancyPct: number;
  weeklyAvgOccupancyPct: number;
  weeklyOccupancy: Array<{
    date: string;
    label: string;
    pct: number;
    capacity: number;
    booked: number;
  }>;
  eventLeadsCount: number;
  totalEventRegistrations: number;
  activeCoaches: number;
  pendingPayoutCount: number;
  pendingPayoutAmountIdr: number;
  completedPayoutCount: number;
  completedPayoutAmountIdr: number;
  monthlyCompletedPayoutAmountIdr: number;
  totalWalletLiabilityIdr: number;
  categoryBasis: 'bookings' | 'sessions';
  categories: Array<{
    name: string;
    sessionCount: number;
    bookingCount: number;
    pct: number;
    color: string;
  }>;
  actionAlerts: {
    attentionSessions: AttentionSessionAlert[];
    hasUnpublishedCmsDraft: boolean;
    midtransConfigured: boolean;
  };
};

/** Layanan metrik analitik eksekutif khusus superadmin dengan cache singkat 30 detik. */
@Injectable()
export class ExecutiveMetricsService {
  private cached: { expiresAt: number; data: ExecutiveMetricsResult } | null = null;

  constructor(private readonly db: Db) {}

  clearCache() {
    this.cached = null;
  }

  async compute(opts?: { fresh?: boolean }): Promise<ExecutiveMetricsResult> {
    const now = Date.now();
    if (!opts?.fresh && this.cached && this.cached.expiresAt > now) {
      return this.cached.data;
    }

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
      attentionSessionsRes,
      systemStateRes,
    ] = await Promise.all([
      this.db.query<{
        totalRevenue: string;
        monthlyRevenue: string;
        cleanRevenue: string;
        monthlyCleanRevenue?: string;
        monthlyTxCount: number;
        monthlyCleanTxCount?: number;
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
           COALESCE(SUM(gross_amount_idr) FILTER (WHERE needs_finance_review = false AND created_at >= bounds.start_at AND created_at < bounds.end_at), 0)::text AS "monthlyCleanRevenue",
           COUNT(*) FILTER (WHERE status = 'success' AND created_at >= bounds.start_at AND created_at < bounds.end_at)::int AS "monthlyTxCount",
           COUNT(*) FILTER (WHERE status = 'success' AND needs_finance_review = false AND created_at >= bounds.start_at AND created_at < bounds.end_at)::int AS "monthlyCleanTxCount",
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
         ),
         month_sessions AS (
           SELECT s.id, s.capacity
           FROM class_sessions s
           CROSS JOIN bounds
           WHERE s.status != 'cancelled'
             AND s.starts_at >= bounds.start_at
             AND s.starts_at < bounds.end_at
         ),
         booked_counts AS (
           SELECT b.session_id, COUNT(*)::int AS booked
           FROM bookings b
           JOIN month_sessions ms ON ms.id = b.session_id
           WHERE b.status = 'confirmed'
           GROUP BY b.session_id
         )
         SELECT COALESCE(ROUND((COALESCE(SUM(bc.booked), 0)::numeric / NULLIF(SUM(ms.capacity), 0)::numeric) * 100), 0)::int AS "avgOccupancyPct"
         FROM month_sessions ms
         LEFT JOIN booked_counts bc ON bc.session_id = ms.id`,
        [tz],
      ),
      this.db.query<{ dayDate: string; totalCapacity: number; totalBooked: number; occupancyPct: number }>(
        `WITH days AS (
           SELECT (date_trunc('week', now() AT TIME ZONE $1) + (n || ' days')::interval)::date AS d
           FROM generate_series(0, 6) AS n
         ),
         week_sessions AS (
           SELECT s.id, s.local_date, s.capacity
           FROM class_sessions s
           JOIN days d ON d.d = s.local_date
           WHERE s.status != 'cancelled'
         ),
         booked_counts AS (
           SELECT b.session_id, COUNT(*)::int AS booked
           FROM bookings b
           JOIN week_sessions ws ON ws.id = b.session_id
           WHERE b.status = 'confirmed'
           GROUP BY b.session_id
         )
         SELECT
           d.d::text AS "dayDate",
           COALESCE(SUM(ws.capacity), 0)::int AS "totalCapacity",
           COALESCE(SUM(bc.booked), 0)::int AS "totalBooked",
           COALESCE(ROUND((COALESCE(SUM(bc.booked), 0)::numeric / NULLIF(SUM(ws.capacity), 0)::numeric) * 100), 0)::int AS "occupancyPct"
         FROM days d
         LEFT JOIN week_sessions ws ON ws.local_date = d.d
         LEFT JOIN booked_counts bc ON bc.session_id = ws.id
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
      this.db.query<{ category: string; sessionCount: number; bookingCount?: number }>(
        `WITH bounds AS (
           SELECT
             (date_trunc('month', now() AT TIME ZONE $1) AT TIME ZONE $1) AS start_at,
             ((date_trunc('month', now() AT TIME ZONE $1) + interval '1 month') AT TIME ZONE $1) AS end_at
         ),
         month_sessions AS (
           SELECT s.id, s.class_type_id
           FROM class_sessions s
           CROSS JOIN bounds
           WHERE s.starts_at >= bounds.start_at
             AND s.starts_at < bounds.end_at
             AND s.status != 'cancelled'
         ),
         booked_counts AS (
           SELECT b.session_id, COUNT(*)::int AS booked
           FROM bookings b
           JOIN month_sessions ms ON ms.id = b.session_id
           WHERE b.status = 'confirmed'
           GROUP BY b.session_id
         )
         SELECT
           t.category,
           COUNT(ms.id)::int AS "sessionCount",
           COALESCE(SUM(bc.booked), 0)::int AS "bookingCount"
         FROM month_sessions ms
         JOIN class_types t ON t.id = ms.class_type_id
         LEFT JOIN booked_counts bc ON bc.session_id = ms.id
         GROUP BY t.category
         ORDER BY "bookingCount" DESC, "sessionCount" DESC`,
        [tz],
      ),
      this.db.query<{
        id: string;
        title: string;
        localDate: string;
        startsAt: string | Date;
        capacity: number;
        booked: number;
      }>(
        `WITH upcoming AS (
           SELECT s.id, s.local_date, s.starts_at, s.capacity, t.title
           FROM class_sessions s
           JOIN class_types t ON t.id = s.class_type_id
           WHERE s.status = 'scheduled'
             AND s.starts_at >= now()
             AND s.starts_at <= now() + interval '48 hours'
         ),
         booked_counts AS (
           SELECT b.session_id, COUNT(*)::int AS booked
           FROM bookings b
           JOIN upcoming u ON u.id = b.session_id
           WHERE b.status = 'confirmed'
           GROUP BY b.session_id
         )
         SELECT
           u.id,
           u.title,
           u.local_date::text AS "localDate",
           u.starts_at AS "startsAt",
           u.capacity,
           COALESCE(bc.booked, 0)::int AS booked
         FROM upcoming u
         LEFT JOIN booked_counts bc ON bc.session_id = u.id
         WHERE COALESCE(bc.booked, 0) = 0
            OR (u.capacity > 0 AND (COALESCE(bc.booked, 0)::numeric / u.capacity::numeric) >= 0.85)
         ORDER BY u.starts_at ASC
         LIMIT 6`,
      ),
      this.db.query<{ hasUnpublishedCmsDraft?: boolean; midtransConfigured?: boolean }>(
        `SELECT
           EXISTS(SELECT 1 FROM site_content WHERE studio_id = 1 AND draft_version > published_version) AS "hasUnpublishedCmsDraft",
           EXISTS(SELECT 1 FROM payment_settings WHERE studio_id = 1) AS "midtransConfigured"`,
      ),
    ]);

    const rev = revenueRes.rows[0];
    const occ = occupancyRes.rows[0];
    const leads = leadsRes.rows[0];
    const coach = coachRes.rows[0];
    const payout = payoutRes.rows[0];
    const wallet = walletRes.rows[0];
    const sysState = systemStateRes.rows[0];

    const weekly = weeklyOccupancyRes.rows
      .filter((row) => typeof row.dayDate === 'string' && row.dayDate.length > 0)
      .map((row, idx) => ({
        date: row.dayDate,
        label: INDONESIAN_DAYS[idx] || row.dayDate,
        pct: Number(row.occupancyPct || 0),
        capacity: Number(row.totalCapacity || 0),
        booked: Number(row.totalBooked || 0),
      }));

    const totalWeekCapacity = weekly.reduce((acc, row) => acc + row.capacity, 0);
    const totalWeekBooked = weekly.reduce((acc, row) => acc + row.booked, 0);
    const weeklyAvgOccupancyPct =
      totalWeekCapacity > 0 ? Math.round((totalWeekBooked / totalWeekCapacity) * 100) : 0;

    const validCategories = categoryRes.rows.filter((c) => typeof c.category === 'string' && c.category.length > 0);
    const totalBookings = validCategories.reduce((acc, curr) => acc + Number(curr.bookingCount || 0), 0);
    const totalSessions = validCategories.reduce((acc, curr) => acc + Number(curr.sessionCount || 0), 0);
    const categoryBasis: 'bookings' | 'sessions' = totalBookings > 0 ? 'bookings' : 'sessions';
    const categories = validCategories.map((c, i) => {
      const sessionCount = Number(c.sessionCount || 0);
      const bookingCount = Number(c.bookingCount || 0);
      const pct =
        categoryBasis === 'bookings'
          ? Math.round((bookingCount / totalBookings) * 100)
          : totalSessions > 0
            ? Math.round((sessionCount / totalSessions) * 100)
            : 0;
      return {
        name: c.category,
        sessionCount,
        bookingCount,
        pct,
        color: CATEGORY_COLORS[i % CATEGORY_COLORS.length],
      };
    });

    const attentionSessions: AttentionSessionAlert[] = attentionSessionsRes.rows
      .filter((row) => typeof row.title === 'string' && row.title.length > 0 && row.startsAt != null)
      .map((row) => {
        const capacity = Number(row.capacity || 0);
        const booked = Number(row.booked || 0);
        const occupancyPct = capacity > 0 ? Math.round((booked / capacity) * 100) : 0;
        return {
          id: String(row.id),
          title: row.title,
          localDate: String(row.localDate || ''),
          startsAt: row.startsAt instanceof Date ? row.startsAt.toISOString() : String(row.startsAt),
          capacity,
          booked,
          occupancyPct,
          kind: booked === 0 ? 'empty' : 'almost_full',
        };
      });

    const result: ExecutiveMetricsResult = {
      generatedAt: new Date(now).toISOString(),
      totalRevenueIdr: Number(rev?.totalRevenue || 0),
      monthlyRevenueIdr: Number(rev?.monthlyRevenue || 0),
      cleanRevenueIdr: Number(rev?.cleanRevenue || 0),
      monthlyCleanRevenueIdr: Number(rev?.monthlyCleanRevenue ?? rev?.monthlyRevenue ?? 0),
      monthlyTransactionsCount: Number(rev?.monthlyTxCount || 0),
      monthlyCleanTransactionsCount: Number(rev?.monthlyCleanTxCount ?? rev?.monthlyTxCount ?? 0),
      totalTransactionsCount: Number(rev?.totalTxCount || 0),
      disputedTransactionsCount: Number(rev?.disputedTxCount || 0),
      disputedAmountIdr: Number(rev?.disputedAmount || 0),
      avgOccupancyPct: Number(occ?.avgOccupancyPct || 0),
      weeklyAvgOccupancyPct,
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
      categoryBasis,
      categories,
      actionAlerts: {
        attentionSessions,
        hasUnpublishedCmsDraft: Boolean(sysState?.hasUnpublishedCmsDraft),
        midtransConfigured: sysState?.midtransConfigured === undefined ? true : Boolean(sysState.midtransConfigured),
      },
    };

    this.cached = { expiresAt: now + METRICS_CACHE_TTL_MS, data: result };
    return result;
  }
}
