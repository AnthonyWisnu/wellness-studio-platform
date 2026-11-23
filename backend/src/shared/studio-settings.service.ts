import { BadRequestException, Injectable } from '@nestjs/common';
import type { PoolClient, QueryResultRow } from 'pg';
import {
  DEFAULT_MIN_WITHDRAWAL_IDR,
  getHealthSnapshotRetentionDays,
} from '../config/app-config';
import { Db } from './db';

type Queryable = {
  query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    values?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number | null }>;
};

/** Membaca masa retensi snapshot kesehatan aktif dari studio_policy, fallback ke env/default 90 hari. */
export async function readPolicyHealthRetentionDays(executor: Queryable): Promise<number> {
  const res = await executor.query<{ health_snapshot_retention_days?: number }>(
    'SELECT health_snapshot_retention_days FROM studio_policy WHERE studio_id = 1',
  );
  const raw = Number(res.rows[0]?.health_snapshot_retention_days);
  if (Number.isInteger(raw) && raw >= 1 && raw <= 3650) {
    return raw;
  }
  return getHealthSnapshotRetentionDays();
}

/** Membaca batas penarikan saldo minimum aktif dari studio_policy, fallback ke default Rp 10.000. */
export async function readPolicyMinWithdrawalIdr(executor: Queryable): Promise<number> {
  const res = await executor.query<{ min_withdrawal_idr?: number }>(
    'SELECT min_withdrawal_idr FROM studio_policy WHERE studio_id = 1',
  );
  const raw = Number(res.rows[0]?.min_withdrawal_idr);
  if (Number.isInteger(raw) && raw >= 1000 && raw <= 10_000_000) {
    return raw;
  }
  return DEFAULT_MIN_WITHDRAWAL_IDR;
}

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
