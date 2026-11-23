import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { ForbiddenException } from '@nestjs/common';
import type { Response } from 'express';
import { buildWorkbookXlsx } from '../src/finance/utils/xlsx';
import { AdminFinanceController } from '../src/finance/controllers/admin-finance.controller';
import { AdminWithdrawalController } from '../src/finance/controllers/admin-withdrawal.controller';
import { AdminFinanceService } from '../src/finance/services/admin-finance.service';
import type { Db } from '../src/shared/db';
import type { AuthRequest } from '../src/shared/security';

function unzipEntries(zip: Buffer): Record<string, string> {
  const result: Record<string, string> = {};
  let offset = 0;
  while (offset + 30 <= zip.length && zip.readUInt32LE(offset) === 0x04034b50) {
    const compSize = zip.readUInt32LE(offset + 18);
    const nameLen = zip.readUInt16LE(offset + 26);
    const extraLen = zip.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = zip.subarray(nameStart, nameStart + nameLen).toString('utf8');
    const compressed = zip.subarray(dataStart, dataStart + compSize);
    result[name] = inflateRawSync(compressed).toString('utf8');
    offset = dataStart + compSize;
  }
  return result;
}

test('XLSX: buildWorkbookXlsx menghasilkan arsip OOXML valid berisi angka numerik, sanitasi formula, dan multi-sheet', () => {
  const buffer = buildWorkbookXlsx([
    {
      name: 'Ringkasan',
      headers: ['Indikator', 'Nilai', 'Catatan'],
      rows: [
        ['Total Bersih', 250000, 'Aman'],
        ['Saldo Negatif', -50000, '=HYPERLINK("https://evil.test","klik")'],
      ],
    },
    {
      name: 'Pembayaran / Detail*',
      headers: ['Order ID', 'Nominal'],
      rows: [['ORD-001', 150000]],
    },
  ]);

  assert.equal(buffer.readUInt32LE(0), 0x04034b50);
  const files = unzipEntries(buffer);
  assert.ok(files['[Content_Types].xml']);
  assert.ok(files['xl/workbook.xml']);
  assert.ok(files['xl/styles.xml']);
  assert.ok(files['xl/worksheets/sheet1.xml']);
  assert.ok(files['xl/worksheets/sheet2.xml']);

  assert.match(files['xl/workbook.xml'], /name="Ringkasan"/);
  assert.match(files['xl/workbook.xml'], /name="Pembayaran {3}Detail"/);
  assert.match(files['xl/worksheets/sheet1.xml'], /<c r="B2" t="n" s="2"><v>250000<\/v><\/c>/);
  assert.match(files['xl/worksheets/sheet1.xml'], /<c r="B3" t="n" s="2"><v>-50000<\/v><\/c>/);
  assert.match(files['xl/worksheets/sheet1.xml'], /&apos;=HYPERLINK\(/);
  assert.match(files['xl/worksheets/sheet2.xml'], /ORD-001/);
});

test('Finance Export Endpoints: mendukung XLSX/CSV untuk semua modul, guest event LEFT JOIN, dan RBAC ketat', async () => {
  const capturedSql: string[] = [];
  const fakeDb = {
    query: async (sql: string) => {
      capturedSql.push(sql);
      if (sql.includes('FROM studio WHERE id=1') && !sql.includes('FROM payment_transactions') && !sql.includes('FROM wallet_withdrawals')) {
        return { rows: [{ timezone: 'Asia/Makassar' }] };
      }
      if (sql.includes('FROM payment_transactions')) {
        return {
          rows: [
            {
              orderId: 'EVT-GUEST-01',
              grossAmountIdr: 120000,
              status: 'success',
              providerStatus: 'settlement',
              needsFinanceReview: false,
              reviewNote: null,
              createdAt: new Date('2026-11-23T02:00:00.000Z'),
              kind: 'Event',
              customerName: 'Tamu Festival',
              customerEmail: 'tamu@example.id',
              itemName: 'Sunset Sound Bath',
            },
          ],
        };
      }
      if (sql.includes('FROM bookings')) {
        return {
          rows: [
            {
              id: 'book-1',
              localDate: '2026-11-23',
              startsAt: new Date('2026-11-23T01:00:00.000Z'),
              createdAt: new Date('2026-11-22T10:00:00.000Z'),
              title: 'Morning Pilates',
              customerName: 'Ayu Lestari',
              customerEmail: 'ayu@studio.id',
              source: 'single',
              status: 'confirmed',
              priceIdr: 150000,
              walletReservedIdr: 0,
              gatewayDueIdr: 150000,
              paymentStatus: 'success',
              orderId: 'CLS-001',
              cancellationOrigin: null,
            },
          ],
        };
      }
      if (sql.includes('FROM wallet_accounts')) {
        return {
          rows: [
            {
              customerId: 'cust-1',
              customerName: 'Ayu Lestari',
              customerEmail: 'ayu@studio.id',
              balanceIdr: 200000,
              updatedAt: new Date('2026-11-23T02:00:00.000Z'),
            },
          ],
        };
      }
      if (sql.includes('FROM wallet_withdrawals')) {
        return {
          rows: [
            {
              id: 'wd-1',
              createdAt: new Date('2026-11-23T02:00:00.000Z'),
              reviewedAt: null,
              customerName: 'Ayu Lestari',
              customerEmail: 'ayu@studio.id',
              destinationType: 'bank',
              providerCode: 'BCA',
              accountNumber: 'payout:v1:encrypted',
              accountNumberLast4: '8899',
              accountName: 'Ayu Lestari',
              amountIdr: 100000,
              status: 'pending',
              transferRefNote: null,
              rejectedReason: null,
            },
          ],
        };
      }
      return { rows: [] };
    },
  } as unknown as Db;

  const financeCtrl = new AdminFinanceController(fakeDb, new AdminFinanceService(fakeDb));
  const withdrawalCtrl = new AdminWithdrawalController(fakeDb);

  const captureResponse = () => {
    const headers: Record<string, string> = {};
    let body: string | Buffer = '';
    const res = {
      setHeader(k: string, v: string) {
        headers[k] = v;
      },
      send(payload: string | Buffer) {
        body = payload;
      },
    } as unknown as Response;
    return { res, getResult: () => ({ headers, body }) };
  };

  const financeAdminReq = {
    actor: {
      id: 'fin-1',
      email: 'fin@studio.id',
      full_name: 'Staf Keuangan',
      role: 'admin',
      password_change_required: false,
      permissions: ['finance_reports', 'finance_payouts'],
    },
  } as unknown as AuthRequest;

  const payoutOnlyReq = {
    actor: {
      id: 'pay-only',
      email: 'payout@studio.id',
      full_name: 'Staf Pencairan',
      role: 'admin',
      password_change_required: false,
      permissions: ['finance_payouts'],
    },
  } as unknown as AuthRequest;

  // Staf hanya dengan izin finance_payouts ditolak saat mencoba mengekspor pembayaran/booking
  const deniedPay = captureResponse();
  await assert.rejects(
    () => financeCtrl.exportPayments(payoutOnlyReq, { format: 'xlsx' }, deniedPay.res),
    ForbiddenException,
  );
  await assert.rejects(
    () => financeCtrl.exportBookings(payoutOnlyReq, { format: 'xlsx' }, deniedPay.res),
    ForbiddenException,
  );

  // Payments XLSX harus membiarkan event guest lewat LEFT JOIN app_users
  const payRes = captureResponse();
  await financeCtrl.exportPayments(financeAdminReq, { format: 'xlsx' }, payRes.res);
  const payOut = payRes.getResult();
  assert.equal(
    payOut.headers['Content-Type'],
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  assert.equal(payOut.headers['X-Export-Row-Count'], '1');
  assert.ok(Buffer.isBuffer(payOut.body));
  const payXml = unzipEntries(payOut.body)['xl/worksheets/sheet1.xml'];
  assert.match(payXml, /EVT-GUEST-01/);
  assert.match(payXml, /Tamu Festival/);
  assert.ok(capturedSql.some((s) => s.includes('LEFT JOIN app_users u')));

  // Workbook multi-sheet gabungan berisi 5 sheet: Ringkasan, Pembayaran, Booking Kelas, Saldo Pelanggan, Penarikan Dana
  const wbRes = captureResponse();
  await financeCtrl.exportWorkbook(financeAdminReq, { from: '2026-11-01', to: '2026-11-30' }, wbRes.res);
  const wbOut = wbRes.getResult();
  assert.ok(Buffer.isBuffer(wbOut.body));
  assert.match(wbOut.headers['Content-Disposition'], /^attachment; filename="laporan-keuangan-lengkap-.*\.xlsx"$/);
  const wbFiles = unzipEntries(wbOut.body);
  assert.match(wbFiles['xl/workbook.xml'], /Ringkasan/);
  assert.match(wbFiles['xl/workbook.xml'], /Pembayaran/);
  assert.match(wbFiles['xl/workbook.xml'], /Booking Kelas/);
  assert.match(wbFiles['xl/workbook.xml'], /Saldo Pelanggan/);
  assert.match(wbFiles['xl/workbook.xml'], /Penarikan Dana/);
  // Rekening di spreadsheet ekspor penarikan harus selalu tersamar (******8899)
  assert.match(wbFiles['xl/worksheets/sheet5.xml'], /\*\*\*\*\*\*8899/);

  // Export withdrawals CSV & XLSX harus berhasil untuk pemegang izin finance_payouts
  const wdRes = captureResponse();
  await withdrawalCtrl.exportWithdrawals(payoutOnlyReq, { status: 'pending', format: 'csv' }, wdRes.res);
  const wdOut = wdRes.getResult();
  assert.equal(wdOut.headers['Content-Type'], 'text/csv; charset=utf-8');
  assert.match(String(wdOut.body), /Ayu Lestari/);
  assert.match(String(wdOut.body), /\*\*\*\*\*\*8899/);
});
