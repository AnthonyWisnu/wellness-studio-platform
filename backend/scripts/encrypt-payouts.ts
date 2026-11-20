import { Db } from '../src/shared/db';
import {
  encryptPayoutAccount,
  extractLast4,
  isEncryptedPayoutAccount,
} from '../src/finance/payout-crypto';

/**
 * CLI operator untuk mengenkripsi nomor rekening/e-wallet lama yang masih tersimpan plaintext
 * pada tabel wallet_withdrawals. Aman dijalankan ulang (idempoten).
 */
async function main() {
  const db = new Db();
  try {
    let migrated = 0;
    await db.transaction(async (client) => {
      const rows = await client.query<{
        id: string;
        customer_id: string;
        account_number: string;
        account_number_last4: string | null;
      }>('SELECT id, customer_id, account_number, account_number_last4 FROM wallet_withdrawals FOR UPDATE');

      for (const row of rows.rows) {
        if (isEncryptedPayoutAccount(row.account_number)) continue;
        const clean = row.account_number.trim();
        const encrypted = encryptPayoutAccount(clean, row.customer_id);
        const last4 = row.account_number_last4 || extractLast4(clean);
        await client.query(
          'UPDATE wallet_withdrawals SET account_number = $1, account_number_last4 = $2, updated_at = now() WHERE id = $3',
          [encrypted, last4, row.id],
        );
        migrated++;
      }
    });
    process.stdout.write(`Migrasi enkripsi data rekening selesai (${migrated} baris diperbarui).\n`);
  } finally {
    await db.onModuleDestroy();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(
    `Migrasi enkripsi data rekening gagal: ${error instanceof Error ? error.message : 'Galat tidak diketahui'}\n`,
  );
  process.exitCode = 1;
});
