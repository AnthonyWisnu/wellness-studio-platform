import { Db } from '../src/shared/db';
import { PaymentSettings } from '../src/payments/payment-settings';
import { isMidtransKeyValidForEnv, resolveMidtransEnvironment } from '../src/payments/midtrans';

async function main() {
  const environment = resolveMidtransEnvironment();
  const merchantId = process.env.MIDTRANS_MERCHANT_ID?.trim();
  const clientKey = process.env.MIDTRANS_CLIENT_KEY?.trim();
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  const signatureKey = process.env.MIDTRANS_SIGNATURE_KEY?.trim() || undefined;
  if (!merchantId || !clientKey || !serverKey) {
    throw new Error('Kredensial Midtrans belum lengkap pada environment');
  }
  if (
    !isMidtransKeyValidForEnv('client', clientKey, environment) ||
    !isMidtransKeyValidForEnv('server', serverKey, environment) ||
    (signatureKey && !isMidtransKeyValidForEnv('signature', signatureKey, environment))
  ) {
    throw new Error(`Format kunci Midtrans tidak sesuai dengan MIDTRANS_ENV=${environment}`);
  }
  const db = new Db();
  try {
    await new PaymentSettings(db).save({ merchantId, clientKey, serverKey, signatureKey });
    process.stdout.write(`Pengaturan Midtrans (${environment}) tersimpan terenkripsi di PostgreSQL.\n`);
  } finally {
    await db.onModuleDestroy();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Impor pengaturan gagal');
  process.exitCode = 1;
});
