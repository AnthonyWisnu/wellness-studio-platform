import { randomBytes } from 'node:crypto';

/**
 * Utilitas CLI operator untuk membangkitkan secret acak baru saat provisioning
 * atau rotasi secret lingkungan staging/produksi. Jangan pernah commit outputnya.
 */
function main() {
  const dbPassword = randomBytes(24).toString('base64url');
  const sessionSecret = randomBytes(48).toString('base64url');
  const midtransSettingsKey = randomBytes(32).toString('base64');
  const healthKey = randomBytes(32).toString('base64');
  const payoutKey = randomBytes(32).toString('base64');
  const keyVersion = `prod-${new Date().toISOString().slice(0, 7)}`;

  process.stdout.write(
    [
      '# Salin nilai di bawah ini ke secret manager atau berkas .env server (chmod 600).',
      '# Jangan pernah commit atau bagikan output ini ke repositori maupun log.',
      `DB_PASSWORD=${dbPassword}`,
      `SESSION_SECRET=${sessionSecret}`,
      `MIDTRANS_SETTINGS_KEY=${midtransSettingsKey}`,
      `HEALTH_DATA_KEY_ID=${keyVersion}`,
      `HEALTH_DATA_KEYS='{"${keyVersion}":"${healthKey}"}'`,
      `PAYOUT_DATA_KEY_ID=${keyVersion}`,
      `PAYOUT_DATA_KEYS='{"${keyVersion}":"${payoutKey}"}'`,
      '',
    ].join('\n'),
  );
}

main();
