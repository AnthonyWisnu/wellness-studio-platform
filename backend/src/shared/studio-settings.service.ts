import { BadRequestException, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Db } from './db';

export function normalizeBookingCodePrefix(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{2,6}$/.test(clean)) {
    throw new BadRequestException('Prefix kode pesanan hanya boleh 2-6 karakter huruf kapital atau angka');
  }
  return clean;
}

/** Helper terpusat untuk membaca dan memperbarui konfigurasi prefix kode pesanan studio. */
@Injectable()
export class StudioSettingsService {
  constructor(private readonly db: Db) {}

  async getBookingCodePrefix(client?: PoolClient): Promise<string> {
    const sql = "SELECT COALESCE(booking_code_prefix, 'WEL') AS prefix FROM studio WHERE id = 1";
    const row = client
      ? await client.query<{ prefix: string }>(sql)
      : await this.db.query<{ prefix: string }>(sql);
    return row.rows[0]?.prefix || 'WEL';
  }

  async updateBookingCodePrefix(rawPrefix: string, client?: PoolClient): Promise<string> {
    const clean = normalizeBookingCodePrefix(rawPrefix);
    const sql = 'UPDATE studio SET booking_code_prefix = $1 WHERE id = 1';
    if (client) {
      await client.query(sql, [clean]);
    } else {
      await this.db.query(sql, [clean]);
    }
    return clean;
  }
}
