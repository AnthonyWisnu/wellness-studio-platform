import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ExecutiveMetricsService } from '../src/catalog/services/executive-metrics.service';
import type { Db } from '../src/shared/db';

test('ExecutiveMetricsService membatasi metrik okupansi, kategori, omzet, dan pencairan bulan berjalan hingga awal bulan berikutnya', async () => {
  const capturedSql: string[] = [];
  const mockDb = {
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
              cleanRevenue: '500000',
              monthlyTxCount: 2,
              totalTxCount: 4,
              disputedTxCount: 0,
              disputedAmount: '0',
            },
          ],
        };
      }
      if (sql.includes('avgOccupancyPct')) {
        return { rows: [{ avgOccupancyPct: 1 }] };
      }
      if (sql.includes('WITH days AS')) {
        return { rows: [] };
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
              pendingCount: 0,
              pendingAmount: '0',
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
        return { rows: [{ category: 'Pilates', sessionCount: 80 }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    },
  } as unknown as Db;

  const result = await new ExecutiveMetricsService(mockDb).compute();
  assert.equal(result.avgOccupancyPct, 1);
  assert.deepEqual(result.categories, [{ name: 'Pilates', sessionCount: 80, pct: 100, color: '#3d5a45' }]);

  const occupancySql = capturedSql.find((q) => q.includes('avgOccupancyPct')) ?? '';
  const categorySql = capturedSql.find((q) => q.includes('GROUP BY t.category')) ?? '';
  const revenueSql = capturedSql.find((q) => q.includes('FROM payment_transactions')) ?? '';
  const payoutSql = capturedSql.find((q) => q.includes('FROM wallet_withdrawals')) ?? '';

  for (const sql of [occupancySql, categorySql, revenueSql, payoutSql]) {
    assert.match(sql, /interval '1 month'/i);
    assert.match(sql, /bounds\.start_at/);
    assert.match(sql, /<\s*bounds\.end_at/);
  }
});
