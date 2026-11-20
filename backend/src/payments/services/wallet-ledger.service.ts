import { ForbiddenException, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';

/** Layanan buku mutasi saldo wallet pelanggan. */
@Injectable()
export class WalletLedgerService {
  async recordEntry(
    client: PoolClient,
    customerId: string,
    bookingId: string | null,
    amount: number,
    kind: string,
    reference: string,
  ): Promise<void> {
    if (amount === 0) return;
    const changed = await client.query<{ balance_idr: string }>(
      `UPDATE wallet_accounts
       SET balance_idr = balance_idr + $2, updated_at = now()
       WHERE customer_id = $1 AND balance_idr + $2 >= 0
       RETURNING balance_idr`,
      [customerId, amount],
    );
    if (!changed.rows[0]) throw new ForbiddenException('Saldo tidak cukup');
    await client.query(
      `INSERT INTO wallet_entries (customer_id, booking_id, amount_idr, balance_after_idr, kind, reference)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [customerId, bookingId, amount, changed.rows[0].balance_idr, kind, reference],
    );
  }
}
