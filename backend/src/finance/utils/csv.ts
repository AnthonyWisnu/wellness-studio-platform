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

const TIMEZONE_LABELS: Record<string, string> = {
  'Asia/Makassar': 'WITA',
  'Asia/Jakarta': 'WIB',
  'Asia/Jayapura': 'WIT',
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
  const cleaned = stripUnsafeControlChars(String(value ?? ''));
  const safe = typeof value === 'string' && FORMULA_PREFIX_RE.test(cleaned) ? `'${cleaned}` : cleaned;
  return `"${safe.replace(/"/g, '""')}"`;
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
