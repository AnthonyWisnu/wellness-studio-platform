import type { ExcelSheet } from './xlsx';

export const MAX_PAYMENT_EXPORT_ROWS = 5000;

export type PaymentExportRow = {
  orderId: string;
  grossAmountIdr: number;
  status: string;
  providerStatus?: string | null;
  needsFinanceReview?: boolean;
  reviewNote?: string | null;
  createdAt: Date | string;
  kind: string;
  customerName: string;
  customerEmail: string;
  itemName: string;
};

export type BookingExportRow = {
  id: string;
  localDate: string;
  startsAt: Date | string;
  createdAt: Date | string;
  title: string;
  customerName: string;
  customerEmail: string;
  source: string;
  status: string;
  priceIdr: number;
  walletReservedIdr: number;
  gatewayDueIdr: number;
  paymentStatus?: string | null;
  orderId?: string | null;
  cancellationOrigin?: string | null;
};

export type WalletExportRow = {
  customerId: string;
  customerName: string;
  customerEmail: string;
  balanceIdr: number;
  updatedAt: Date | string;
};

export type WalletLedgerExportRow = {
  id: string;
  createdAt: Date | string;
  kind: string;
  amountIdr: number;
  balanceAfterIdr: number;
  reference: string;
};

export type WithdrawalExportRow = {
  id: string;
  createdAt: Date | string;
  reviewedAt?: Date | string | null;
  customerName: string;
  customerEmail: string;
  destinationType: string;
  providerCode: string;
  accountNumber: string;
  accountName: string;
  amountIdr: number;
  status: string;
  transferRefNote?: string | null;
  rejectedReason?: string | null;
};

const TIMEZONE_LABELS: Record<string, string> = {
  'Asia/Makassar': 'WITA',
  'Asia/Jakarta': 'WIB',
  'Asia/Jayapura': 'WIT',
};

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  success: 'Berhasil',
  pending: 'Menunggu',
  failed: 'Gagal',
  expired: 'Kedaluwarsa',
};

const BOOKING_STATUS_LABEL: Record<string, string> = {
  confirmed: 'Terkonfirmasi',
  pending_payment: 'Menunggu Pembayaran',
  cancelled: 'Dibatalkan',
  expired: 'Kedaluwarsa',
};

const BOOKING_SOURCE_LABEL: Record<string, string> = {
  quota: 'Jatah Member',
  single: 'Satuan',
  free: 'Gratis',
};

const WITHDRAWAL_STATUS_LABEL: Record<string, string> = {
  pending: 'Menunggu Transfer',
  completed: 'Selesai',
  rejected: 'Ditolak',
};

const WALLET_ENTRY_LABEL: Record<string, string> = {
  class_refund: 'Pengembalian biaya kelas',
  late_payment: 'Kredit pembayaran terlambat',
  class_purchase: 'Pembelian kelas dengan saldo',
  reservation_release: 'Pelepasan saldo tertahan',
  correction: 'Penyesuaian saldo studio',
  payout_withdrawal: 'Penarikan dana saldo',
  payout_refund: 'Pengembalian penarikan ditolak',
};

export function resolveTimezoneLabel(timeZone = 'Asia/Makassar'): string {
  return TIMEZONE_LABELS[timeZone] ?? timeZone;
}

function getDateParts(value: Date | string, timeZone: string): Record<string, string> {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(value));
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return map;
}

export function formatTimestampInTimezone(value: Date | string, timeZone = 'Asia/Makassar'): string {
  const p = getDateParts(value, timeZone);
  const label = resolveTimezoneLabel(timeZone);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second} ${label}`;
}

export function formatDateTagInTimezone(value: Date | string, timeZone = 'Asia/Makassar'): string {
  const p = getDateParts(value, timeZone);
  return `${p.year}-${p.month}-${p.day}`;
}

const FORMULA_PREFIX_RE = /^(?:[\s\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF])*[=+\-@|\t\r]/;

function stripUnsafeControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if ((code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) || code === 0x7f) {
      continue;
    }
    out += value[i];
  }
  return out;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const cleaned = stripUnsafeControlChars(String(value ?? ''));
  const safe = typeof value === 'string' && FORMULA_PREFIX_RE.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsvDocument(headers: string[], rows: Array<Array<string | number>>): string {
  const headerLine = headers.map((h) => escapeCsvCell(h)).join(',');
  const lines = rows.map((row) =>
    row.map((cell) => (typeof cell === 'number' && Number.isFinite(cell) ? String(cell) : escapeCsvCell(cell))).join(','),
  );
  return '\ufeff' + [headerLine, ...lines].join('\r\n');
}

export function paymentSheetModel(rows: PaymentExportRow[], timeZone = 'Asia/Makassar'): ExcelSheet {
  const zoneLabel = resolveTimezoneLabel(timeZone);
  return {
    name: 'Pembayaran',
    headers: [
      'Order ID',
      `Waktu Transaksi (${zoneLabel})`,
      'Kategori',
      'Nama Item / Kelas',
      'Nama Pelanggan',
      'Email Pelanggan',
      'Nominal Kotor (IDR)',
      'Status Pembayaran',
      'Status Midtrans',
      'Perlu Tinjauan Keuangan',
      'Catatan Tinjauan',
    ],
    rows: rows.map((r) => [
      r.orderId,
      formatTimestampInTimezone(r.createdAt, timeZone),
      r.kind,
      r.itemName,
      r.customerName,
      r.customerEmail,
      Number(r.grossAmountIdr) || 0,
      PAYMENT_STATUS_LABEL[r.status] ?? r.status,
      r.providerStatus ?? '',
      r.needsFinanceReview ? 'Ya' : 'Tidak',
      r.reviewNote ?? '',
    ]),
  };
}

export function buildPaymentsCsv(rows: PaymentExportRow[], timeZone = 'Asia/Makassar'): string {
  const zoneLabel = resolveTimezoneLabel(timeZone);
  const header = [
    'Order ID',
    `Waktu Transaksi (${zoneLabel})`,
    'Kategori',
    'Nama Item / Kelas',
    'Nama Pelanggan',
    'Email Pelanggan',
    'Nominal Kotor (IDR)',
    'Status Pembayaran',
    'Status Midtrans',
    'Perlu Tinjauan Keuangan',
    'Catatan Tinjauan',
  ].join(',');

  const lines = rows.map((r) => {
    const gross = Number(r.grossAmountIdr) || 0;
    const timeStr = formatTimestampInTimezone(r.createdAt, timeZone);
    return [
      escapeCsvCell(r.orderId),
      escapeCsvCell(timeStr),
      escapeCsvCell(r.kind),
      escapeCsvCell(r.itemName),
      escapeCsvCell(r.customerName),
      escapeCsvCell(r.customerEmail),
      gross,
      escapeCsvCell(r.status),
      escapeCsvCell(r.providerStatus ?? ''),
      escapeCsvCell(r.needsFinanceReview ? 'Ya' : 'Tidak'),
      escapeCsvCell(r.reviewNote ?? ''),
    ].join(',');
  });

  return '\ufeff' + [header, ...lines].join('\r\n');
}

export function bookingSheetModel(rows: BookingExportRow[], timeZone = 'Asia/Makassar'): ExcelSheet {
  const zoneLabel = resolveTimezoneLabel(timeZone);
  return {
    name: 'Booking Kelas',
    headers: [
      'ID Booking',
      'Tanggal Kelas',
      `Waktu Mulai (${zoneLabel})`,
      `Waktu Dibuat (${zoneLabel})`,
      'Nama Kelas',
      'Nama Pelanggan',
      'Email Pelanggan',
      'Sumber Pembayaran',
      'Status Booking',
      'Harga Kelas (IDR)',
      'Saldo Ditahan (IDR)',
      'Tagihan Gateway (IDR)',
      'Status Pembayaran',
      'Order ID',
      'Asal Pembatalan',
    ],
    rows: rows.map((r) => [
      r.id,
      r.localDate,
      formatTimestampInTimezone(r.startsAt, timeZone),
      formatTimestampInTimezone(r.createdAt, timeZone),
      r.title,
      r.customerName,
      r.customerEmail,
      BOOKING_SOURCE_LABEL[r.source] ?? r.source,
      BOOKING_STATUS_LABEL[r.status] ?? r.status,
      Number(r.priceIdr) || 0,
      Number(r.walletReservedIdr) || 0,
      Number(r.gatewayDueIdr) || 0,
      r.paymentStatus ? (PAYMENT_STATUS_LABEL[r.paymentStatus] ?? r.paymentStatus) : '-',
      r.orderId ?? '',
      r.cancellationOrigin === 'studio' ? 'Studio' : r.cancellationOrigin === 'customer' ? 'Pelanggan' : '',
    ]),
  };
}

export function buildBookingsCsv(rows: BookingExportRow[], timeZone = 'Asia/Makassar'): string {
  const sheet = bookingSheetModel(rows, timeZone);
  return toCsvDocument(
    sheet.headers,
    sheet.rows.map((row) => row.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? '')))),
  );
}

export function walletSheetModel(rows: WalletExportRow[], timeZone = 'Asia/Makassar'): ExcelSheet {
  const zoneLabel = resolveTimezoneLabel(timeZone);
  return {
    name: 'Saldo Pelanggan',
    headers: [
      'ID Pelanggan',
      'Nama Pelanggan',
      'Email Pelanggan',
      'Saldo Kredit Aktif (IDR)',
      `Terakhir Diperbarui (${zoneLabel})`,
    ],
    rows: rows.map((r) => [
      r.customerId,
      r.customerName,
      r.customerEmail,
      Number(r.balanceIdr) || 0,
      formatTimestampInTimezone(r.updatedAt, timeZone),
    ]),
  };
}

export function buildWalletsCsv(rows: WalletExportRow[], timeZone = 'Asia/Makassar'): string {
  const sheet = walletSheetModel(rows, timeZone);
  return toCsvDocument(
    sheet.headers,
    sheet.rows.map((row) => row.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? '')))),
  );
}

export function walletLedgerSheetModel(
  customer: { customerName: string; customerEmail: string; balanceIdr: number },
  rows: WalletLedgerExportRow[],
  timeZone = 'Asia/Makassar',
): ExcelSheet {
  const zoneLabel = resolveTimezoneLabel(timeZone);
  return {
    name: 'Buku Saldo Pelanggan',
    headers: [
      'ID Mutasi',
      'Nama Pelanggan',
      'Email Pelanggan',
      `Waktu Mutasi (${zoneLabel})`,
      'Jenis Mutasi',
      'Nominal Masuk/Keluar (IDR)',
      'Saldo Sesudah (IDR)',
      'Referensi',
    ],
    rows: rows.map((r) => [
      r.id,
      customer.customerName,
      customer.customerEmail,
      formatTimestampInTimezone(r.createdAt, timeZone),
      WALLET_ENTRY_LABEL[r.kind] ?? r.kind,
      Number(r.amountIdr) || 0,
      Number(r.balanceAfterIdr) || 0,
      r.reference,
    ]),
  };
}

export function buildWalletLedgerCsv(
  customer: { customerName: string; customerEmail: string; balanceIdr: number },
  rows: WalletLedgerExportRow[],
  timeZone = 'Asia/Makassar',
): string {
  const sheet = walletLedgerSheetModel(customer, rows, timeZone);
  return toCsvDocument(
    sheet.headers,
    sheet.rows.map((row) => row.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? '')))),
  );
}

export function withdrawalSheetModel(rows: WithdrawalExportRow[], timeZone = 'Asia/Makassar'): ExcelSheet {
  const zoneLabel = resolveTimezoneLabel(timeZone);
  return {
    name: 'Penarikan Dana',
    headers: [
      'ID Penarikan',
      `Waktu Pengajuan (${zoneLabel})`,
      'Nama Pelanggan',
      'Email Pelanggan',
      'Jenis Tujuan',
      'Bank / Penyedia',
      'Rekening (Tersamar)',
      'Atas Nama Rekening',
      'Nominal Penarikan (IDR)',
      'Status Penarikan',
      'No. Referensi Transfer',
      'Alasan Penolakan',
      `Waktu Diproses (${zoneLabel})`,
    ],
    rows: rows.map((r) => [
      r.id,
      formatTimestampInTimezone(r.createdAt, timeZone),
      r.customerName,
      r.customerEmail,
      r.destinationType === 'ewallet' ? 'E-Wallet' : 'Bank',
      r.providerCode,
      r.accountNumber,
      r.accountName,
      Number(r.amountIdr) || 0,
      WITHDRAWAL_STATUS_LABEL[r.status] ?? r.status,
      r.transferRefNote ?? '',
      r.rejectedReason ?? '',
      r.reviewedAt ? formatTimestampInTimezone(r.reviewedAt, timeZone) : '-',
    ]),
  };
}

export function buildWithdrawalsCsv(rows: WithdrawalExportRow[], timeZone = 'Asia/Makassar'): string {
  const sheet = withdrawalSheetModel(rows, timeZone);
  return toCsvDocument(
    sheet.headers,
    sheet.rows.map((row) => row.map((cell) => (typeof cell === 'number' ? cell : String(cell ?? '')))),
  );
}
