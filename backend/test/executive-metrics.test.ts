import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ExecutiveMetricsService } from '../src/catalog/services/executive-metrics.service';
import { AdminFinanceService } from '../src/finance/services/admin-finance.service';
import type { Db } from '../src/shared/db';

function createExecutiveMockDb(capturedSql: string[]) {
  return {
    async query(sql: string) {
      capturedSql.push(sql);
      if (sql.includes('FROM studio')) {
        return { rows: [{ timezone: 'Asia/Makassar' }] };
      }
      if (sql.includes('FROM payment_transactions')) {
        return {
          rows: [
            {
              totalRevenue: '500000',
              monthlyRevenue: '200000',
              cleanRevenue: '450000',
              monthlyCleanRevenue: '150000',
              monthlyTxCount: 2,
              monthlyCleanTxCount: 1,
              totalTxCount: 4,
              disputedTxCount: 1,
              disputedAmount: '50000',
            },
          ],
        };
      }
      if (sql.includes('avgOccupancyPct')) {
        return { rows: [{ avgOccupancyPct: 40 }] };
      }
      if (sql.includes('WITH days AS')) {
        return {
          rows: [
            { dayDate: '2026-11-23', totalCapacity: 20, totalBooked: 10, occupancyPct: 50 },
            { dayDate: '2026-11-24', totalCapacity: 20, totalBooked: 20, occupancyPct: 100 },
          ],
        };
      }
      if (sql.includes('FROM event_registrations')) {
        return { rows: [{ totalRegistrations: 3, nonMemberLeads: 1 }] };
      }
      if (sql.includes('FROM app_users')) {
        return { rows: [{ activeCoaches: 2 }] };
      }
      if (sql.includes('FROM wallet_withdrawals')) {
        return {
          rows: [
            {
              pendingCount: 1,
              pendingAmount: '30000',
              completedCount: 1,
              completedAmount: '50000',
              monthlyCompletedAmount: '50000',
            },
          ],
        };
      }
      if (sql.includes('FROM wallet_accounts')) {
        return { rows: [{ totalBalance: '70000' }] };
      }
      if (sql.includes('GROUP BY t.category')) {
        return {
          rows: [
            { category: 'Pilates', sessionCount: 10, bookingCount: 30 },
            { category: 'Yoga', sessionCount: 10, bookingCount: 10 },
          ],
        };
      }
      if (sql.includes("interval '48 hours'")) {
        return {
          rows: [
            {
              id: 'sess-empty',
              title: 'Morning Flow',
              localDate: '2026-11-24',
              startsAt: '2026-11-24T01:00:00.000Z',
              capacity: 12,
              booked: 0,
            },
            {
              id: 'sess-full',
              title: 'Reformer Core',
              localDate: '2026-11-24',
              startsAt: '2026-11-24T03:00:00.000Z',
              capacity: 10,
              booked: 9,
            },
          ],
        };
      }
      if (sql.includes('FROM site_content')) {
        return { rows: [{ hasUnpublishedCmsDraft: true, midtransConfigured: false }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  } as unknown as Db;
}

test('ExecutiveMetricsService membatasi rentang bulan, memakai CTE tanpa full scan bookings, dan menghitung metrik secara akurat', async () => {
  const capturedSql: string[] = [];
  const service = new ExecutiveMetricsService(createExecutiveMockDb(capturedSql));

  const result = await service.compute();
  assert.equal(result.avgOccupancyPct, 40);
  assert.equal(result.weeklyAvgOccupancyPct, 75);
  assert.equal(result.cleanRevenueIdr, 450000);
  assert.equal(result.monthlyCleanRevenueIdr, 150000);
  assert.equal(result.categoryBasis, 'bookings');
  assert.deepEqual(result.categories, [
    { name: 'Pilates', sessionCount: 10, bookingCount: 30, pct: 75, color: '#3d5a45' },
    { name: 'Yoga', sessionCount: 10, bookingCount: 10, pct: 25, color: '#688b72' },
  ]);
  assert.equal(result.actionAlerts.hasUnpublishedCmsDraft, true);
  assert.equal(result.actionAlerts.midtransConfigured, false);
  assert.equal(result.actionAlerts.attentionSessions.length, 2);
  assert.equal(result.actionAlerts.attentionSessions[0].kind, 'empty');
  assert.equal(result.actionAlerts.attentionSessions[1].kind, 'almost_full');
  assert.equal(result.actionAlerts.attentionSessions[1].occupancyPct, 90);

  const occupancySql = capturedSql.find((q) => q.includes('avgOccupancyPct')) ?? '';
  const weeklySql = capturedSql.find((q) => q.includes('WITH days AS')) ?? '';
  const categorySql = capturedSql.find((q) => q.includes('GROUP BY t.category')) ?? '';
  const revenueSql = capturedSql.find((q) => q.includes('FROM payment_transactions')) ?? '';
  const payoutSql = capturedSql.find((q) => q.includes('FROM wallet_withdrawals')) ?? '';

  for (const sql of [occupancySql, categorySql, revenueSql, payoutSql]) {
    assert.match(sql, /interval '1 month'/i);
    assert.match(sql, /bounds\.start_at/);
    assert.match(sql, /<\s*bounds\.end_at/);
  }
  assert.match(occupancySql, /JOIN month_sessions ms ON ms\.id = b\.session_id/);
  assert.match(weeklySql, /JOIN week_sessions ws ON ws\.id = b\.session_id/);
});

test('ExecutiveMetricsService menggunakan cache 30 detik dan bisa dilewati dengan opsi fresh', async () => {
  const capturedSql: string[] = [];
  const service = new ExecutiveMetricsService(createExecutiveMockDb(capturedSql));

  const first = await service.compute();
  const countAfterFirst = capturedSql.length;
  assert.ok(countAfterFirst > 0);

  const second = await service.compute();
  assert.equal(capturedSql.length, countAfterFirst);
  assert.equal(second.generatedAt, first.generatedAt);

  await service.compute({ fresh: true });
  assert.equal(capturedSql.length, countAfterFirst * 2);
});

test('AdminFinanceService.listPayments mengembalikan ringkasan agregat penuh selaras dengan kokpit eksekutif', async () => {
  const mockDb = {
    async query(sql: string) {
      if (sql.includes('cleanRevenueIdr')) {
        return {
          rows: [
            {
              count: 25,
              cleanRevenueIdr: '1250000',
              cleanCount: 20,
              pendingCount: 3,
              reviewCount: 2,
              reviewAmountIdr: '150000',
            },
          ],
        };
      }
      return { rows: [] };
    },
  } as unknown as Db;

  const res = await new AdminFinanceService(mockDb).listPayments({ page: 1, limit: 20 });
  assert.equal(res.total, 25);
  assert.deepEqual(res.summary, {
    cleanRevenueIdr: 1250000,
    cleanCount: 20,
    pendingCount: 3,
    reviewCount: 2,
    reviewAmountIdr: 150000,
  });
});
