import { randomInt } from 'node:crypto';
import type { PoolClient } from 'pg';

const NON_AMBIGUOUS_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function randomBookingSuffix(length = 4): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += NON_AMBIGUOUS_CHARS[randomInt(0, NON_AMBIGUOUS_CHARS.length)];
  }
  return out;
}

export async function generateBookingCode(
  client: PoolClient,
  localDateStr: string,
  prefix: string,
): Promise<string> {
  const cleanDate = (localDateStr || '').replace(/-/g, '').slice(2);
  for (let attempt = 0; attempt < 5; attempt++) {
    const candidate = `${prefix}-${cleanDate}-${randomBookingSuffix(4)}`;
    const exists = await client.query('SELECT 1 FROM bookings WHERE booking_code=$1', [candidate]);
    if (!exists.rowCount) return candidate;
  }
  return `${prefix}-${cleanDate}-${randomBookingSuffix(6)}`;
}
