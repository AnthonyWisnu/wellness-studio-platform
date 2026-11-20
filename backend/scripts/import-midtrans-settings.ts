import { Db } from '../src/shared/db';
import { PaymentSettings } from '../src/payments/payment-settings';
import { isMidtransKeyValidForEnv, resolveMidtransEnvironment } from '../src/payments/midtrans';

async function main() {
  const environment = resolveMidtransEnvironment();
  const merchantId = process.env.MIDTRANS_MERCHANT_ID;
  const clientKey = process.env.MIDTRANS_CLIENT_KEY;
  const serverKey = process.env.MIDTRANS_SERVER_KEY;
  if (!merchantId || !clientKey || !serverKey) {
    throw new Error('Kredensial Midtrans belum lengkap pada environment');
  }
  if (!isMidtransKeyValidForEnv('client', clientKey, environment) || !isMidtransKeyValidForEnv('server', serverKey, environment)) {
    throw new Error(`Format kunci Midtrans tidak sesuai dengan MIDTRANS_ENV=${environment}`);
  }
  const db = new Db();
  try {
    await new PaymentSettings(db).save({ merchantId, clientKey, serverKey });
    process.stdout.write(`Pengaturan Midtrans (${environment}) tersimpan terenkripsi di PostgreSQL.\n`);
  } finally {
    await db.onModuleDestroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Impor pengaturan gagal');
  process.exitCode = 1;
});
