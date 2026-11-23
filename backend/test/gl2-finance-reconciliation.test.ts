import test from 'node:test';
import assert from 'node:assert/strict';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import {
  buildPaymentsCsv,
  formatDateTagInTimezone,
  formatTimestampInTimezone,
  MAX_PAYMENT_EXPORT_ROWS,
} from '../src/finance/utils/csv';
import { AdminFinanceService } from '../src/finance/services/admin-finance.service';
import { AdminFinanceController } from '../src/finance/controllers/admin-finance.controller';
import { ExecutiveMetricsService } from '../src/catalog/services/executive-metrics.service';
import type { Db } from '../src/shared/db';
import type { AuthRequest } from '../src/shared/security';
import type { PaymentsService } from '../src/payments/payments';
import type { AuditEntry, AuditService } from '../src/shared/audit.service';

test('FIN-01: buildPaymentsCsv memakai WITA (17:30 UTC -> hari berikutnya 01:30 WITA) dan tidak memotong fee 2% fiktif', () => {
  const csv = buildPaymentsCsv(
    [
      {
        orderId: 'CLS-wita-001',
        grossAmountIdr: 250000,
        status: 'success',
        providerStatus: 'settlement',
        needsFinanceReview: false,
        reviewNote: null,
        createdAt: new Date('2026-06-01T17:30:00.000Z'),
        kind: 'Kelas',
        customerName: 'Putu Sari',
        customerEmail: 'putu@studio.test',
        itemName: 'Morning Pilates',
      },
    ],
    'Asia/Makassar',
  );

  const lines = csv.replace(/^\ufeff/, '').split('\r\n');
  assert.equal(lines.length, 2);
  assert.match(lines[0], /Waktu Transaksi \(WITA\)/);
  assert.match(lines[0], /Nominal Kotor \(IDR\)/);
  assert.match(lines[0], /Status Midtrans/);
  assert.match(lines[0], /Perlu Tinjauan Keuangan/);
  assert.match(lines[0], /Catatan Tinjauan/);
  assert.doesNotMatch(lines[0], /Estimasi Biaya Gateway|Nominal Bersih/i);

  // Bukti timestamp bergeser ke tanggal berikutnya 01:30:00 WITA, bukan 17:30:00 UTC
  assert.ok(lines[1].includes('"2026-06-02 01:30:00 WITA"'));
  assert.ok(!lines[1].includes('2026-06-01 17:30:00'));

  // Bukti nominal kotor 250000 utuh, tidak ada potongan 2% fiktif (5000 / 245000)
  assert.ok(lines[1].includes(',250000,'));
  assert.ok(!lines[1].includes(',5000,'));
  assert.ok(!lines[1].includes(',245000,'));
  assert.ok(lines[1].includes('"settlement","Tidak",""'));

  assert.equal(formatTimestampInTimezone('2026-06-01T17:30:00.000Z', 'Asia/Makassar'), '2026-06-02 01:30:00 WITA');
  assert.equal(formatDateTagInTimezone('2026-06-01T17:30:00.000Z', 'Asia/Makassar'), '2026-06-02');
});

test('FIN-01: buildPaymentsCsv menyertakan tanda dispute dan mencegah injeksi formula CSV pada reviewNote', () => {
  const csv = buildPaymentsCsv(
    [
      {
        orderId: 'CLS-dispute-002',
        grossAmountIdr: 175000,
        status: 'success',
        providerStatus: 'chargeback',
        needsFinanceReview: true,
        reviewNote: '=HYPERLINK("https://evil.example","klik")',
        createdAt: new Date('2026-06-02T04:15:00.000Z'),
        kind: 'Kelas',
        customerName: '+Malicious Name',
        customerEmail: 'guest@studio.test',
        itemName: 'Reformer Core',
      },
    ],
    'Asia/Makassar',
  );

  const dataRow = csv.replace(/^\ufeff/, '').split('\r\n')[1];
  assert.ok(dataRow.includes('"2026-06-02 12:15:00 WITA"'));
  assert.ok(dataRow.includes('"chargeback","Ya"'));
  assert.ok(dataRow.includes('"\'+Malicious Name"'));
  assert.ok(dataRow.includes('"\'=HYPERLINK(""https://evil.example"",""klik"")"'));
});

test('FIN-01: exportPayments menetapkan header X-Export-Truncated=true saat data melebihi batas 5000 baris', async () => {
  const fakeRows = Array.from({ length: MAX_PAYMENT_EXPORT_ROWS + 1 }, (_, i) => ({
    orderId: `CLS-row-${i}`,
    grossAmountIdr: 100000,
    status: 'success',
    providerStatus: 'settlement',
    needsFinanceReview: false,
    reviewNote: null,
    createdAt: new Date('2026-06-02T01:00:00.000Z'),
    kind: 'Kelas',
    customerName: 'Anggota Uji',
    customerEmail: 'uji@studio.test',
    itemName: 'Yoga',
  }));
  const db = {
    query: async (sql: string) => {
      if (sql.includes('FROM studio WHERE id=1')) {
        return { rows: [{ timezone: 'Asia/Makassar' }], rowCount: 1 };
      }
      return { rows: fakeRows, rowCount: fakeRows.length };
    },
  } as unknown as Db;

  const controller = new AdminFinanceController(db, new AdminFinanceService(db));
  const headers: Record<string, string> = {};
  let sentBody = '';
  const res = {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    send(body: string) {
      sentBody = body;
    },
  } as unknown as Response;

  const req = {
    actor: { id: 'fin-1', email: 'fin@studio.test', full_name: 'Fin', role: 'finance', password_change_required: false, permissions: [] },
  } as unknown as AuthRequest;

  await controller.exportPayments(req, {}, res);

  assert.equal(headers['X-Export-Truncated'], 'true');
  assert.equal(headers['X-Export-Row-Count'], String(MAX_PAYMENT_EXPORT_ROWS));
  assert.equal(headers['X-Export-Max-Rows'], String(MAX_PAYMENT_EXPORT_ROWS));
  assert.match(headers['Content-Disposition'], /^attachment; filename="laporan-keuangan-\d{4}-\d{2}-\d{2}\.csv"$/);
  const lineCount = sentBody.replace(/^\ufeff/, '').split('\r\n').length;
  assert.equal(lineCount, MAX_PAYMENT_EXPORT_ROWS + 1); // header + 5000 baris
});

test('FIN-03: syncPayment menegakkan izin finance_reports/front_desk, validasi orderId, dan mencatat audit_logs', async () => {
  const auditRecords: AuditEntry[] = [];
  const refreshedOrders: string[] = [];
  const db = {
    query: async (_sql: string, params?: unknown[]) => {
      const orderId = params?.[0];
      if (orderId === 'CLS-existing-order-01') {
        return {
          rows: [
            {
              id: 'pay-uuid-1',
              status: 'pending',
              providerStatus: 'pending',
              needsFinanceReview: false,
              customerId: 'cust-uuid-1',
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Db;

  const payments = {
    refreshByOrder: async (orderId: string) => {
      refreshedOrders.push(orderId);
      return { paymentStatus: 'success', bookingStatus: 'confirmed' };
    },
  } as unknown as PaymentsService;

  const audit = {
    record: async (entry: AuditEntry) => {
      auditRecords.push(entry);
    },
  } as unknown as AuditService;

  const service = new AdminFinanceService(db, payments, audit);
  const controller = new AdminFinanceController(db, service);

  const customerReq = {
    actor: { id: 'c1', email: 'c@studio.test', full_name: 'C', role: 'customer', password_change_required: false, permissions: [] },
  } as unknown as AuthRequest;
  await assert.rejects(() => controller.syncPayment(customerReq, 'CLS-existing-order-01'), ForbiddenException);

  const cmsAdminReq = {
    actor: { id: 'a1', email: 'cms@studio.test', full_name: 'CMS', role: 'admin', password_change_required: false, permissions: ['content_cms'] },
  } as unknown as AuthRequest;
  await assert.rejects(() => controller.syncPayment(cmsAdminReq, 'CLS-existing-order-01'), ForbiddenException);

  const frontDeskReq = {
    actor: { id: 'fd1', email: 'fd@studio.test', full_name: 'FD', role: 'admin', password_change_required: false, permissions: ['front_desk'] },
  } as unknown as AuthRequest;
  await assert.rejects(() => controller.syncPayment(frontDeskReq, 'bad!'), BadRequestException);
  await assert.rejects(() => controller.syncPayment(frontDeskReq, 'CLS-missing-order-99'), NotFoundException);

  const result = await controller.syncPayment(frontDeskReq, 'CLS-existing-order-01');
  assert.deepEqual(result, {
    orderId: 'CLS-existing-order-01',
    paymentStatus: 'success',
    bookingStatus: 'confirmed',
  });
  assert.deepEqual(refreshedOrders, ['CLS-existing-order-01']);
  assert.equal(auditRecords.length, 1);
  assert.equal(auditRecords[0].action, 'admin_payment_sync');
  assert.equal(auditRecords[0].actorId, 'fd1');
  assert.equal(auditRecords[0].targetUserId, 'cust-uuid-1');
  assert.equal(auditRecords[0].resourceId, 'pay-uuid-1');
});

test('FIN-04: ExecutiveMetricsService memisahkan pendapatan bersih, transaksi dispute, dan pencairan selesai', async () => {
  const queries: string[] = [];
  const db = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes('FROM studio WHERE id=1')) return { rows: [{ timezone: 'Asia/Makassar' }] };
      if (sql.includes('FROM payment_transactions')) {
        return {
          rows: [
            {
              totalRevenue: '500000',
              monthlyRevenue: '500000',
              cleanRevenue: '350000',
              monthlyTxCount: 3,
              totalTxCount: 3,
              disputedTxCount: 1,
              disputedAmount: '150000',
            },
          ],
        };
      }
      if (sql.includes('FROM wallet_withdrawals')) {
        return {
          rows: [
            {
              pendingCount: 1,
              pendingAmount: '40000',
              completedCount: 2,
              completedAmount: '120000',
              monthlyCompletedAmount: '120000',
            },
          ],
        };
      }
      if (sql.includes('FROM wallet_accounts')) return { rows: [{ totalBalance: '80000' }] };
      if (sql.includes('activeCoaches')) return { rows: [{ activeCoaches: 2 }] };
      if (sql.includes('FROM event_registrations')) return { rows: [{ totalRegistrations: 4, nonMemberLeads: 2 }] };
      if (sql.includes('avgOccupancyPct')) return { rows: [{ avgOccupancyPct: 75 }] };
      return { rows: [] };
    },
  } as unknown as Db;

  const metrics = await new ExecutiveMetricsService(db).compute();
  assert.equal(metrics.totalRevenueIdr, 500000);
  assert.equal(metrics.cleanRevenueIdr, 350000);
  assert.equal(metrics.disputedTransactionsCount, 1);
  assert.equal(metrics.disputedAmountIdr, 150000);
  assert.equal(metrics.completedPayoutCount, 2);
  assert.equal(metrics.completedPayoutAmountIdr, 120000);
  assert.equal(metrics.monthlyCompletedPayoutAmountIdr, 120000);
  assert.equal(metrics.pendingPayoutCount, 1);
  assert.equal(metrics.pendingPayoutAmountIdr, 40000);
  assert.ok(queries.some((sql) => sql.includes('needs_finance_review = true')));
  assert.ok(queries.some((sql) => sql.includes("status = 'completed'")));
});
