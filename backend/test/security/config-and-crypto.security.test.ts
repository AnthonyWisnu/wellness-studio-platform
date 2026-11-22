import 'reflect-metadata';
import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadAppConfig, parseTrustProxy } from '../../src/config/app-config';
import {
  createScryptLimiter,
  hashPassword,
  MAX_CONCURRENT_SCRYPT,
  MAX_SCRYPT_QUEUE,
  verifyPassword,
} from '../../src/shared/security';
import { decryptHealth, encryptHealth } from '../../src/health/health-crypto';
import { decryptPayoutAccount, encryptPayoutAccount } from '../../src/finance/payout-crypto';
import { detectRasterImage, resolveSafeMediaPath } from '../../src/shared/media-storage';
import { isCompromisedDemoHash } from '../../src/auth/utils/demo-credentials';
import { redactString } from '../../src/shared/logging/app-logger';

function buildValidProdEnv(): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'production',
    PORT: '3000',
    HOST: '0.0.0.0',
    DATABASE_URL: 'postgresql://wellness_app:StrongTestOnlyPassword12345@db:5432/wellness',
    SESSION_SECRET: randomBytes(32).toString('hex'),
    FRONTEND_ORIGIN: 'https://studio.example.id',
    PUBLIC_APP_URL: 'https://studio.example.id',
    TRUST_PROXY: '1',
    MIDTRANS_ENV: 'production',
    MIDTRANS_SETTINGS_KEY: randomBytes(32).toString('base64'),
    HEALTH_DATA_KEY_ID: 'health-v1',
    HEALTH_DATA_KEYS: JSON.stringify({ 'health-v1': randomBytes(32).toString('base64') }),
    PAYOUT_DATA_KEY_ID: 'payout-v1',
    PAYOUT_DATA_KEYS: JSON.stringify({ 'payout-v1': randomBytes(32).toString('base64') }),
    MEDIA_STORAGE_DIR: resolve('tmp-prod-media-root'),
  };
}

test('PRD 7.1: scrypt menggunakan parameter N=32768, r=8, p=1 dan pembatas konkurensi menolak luapan antrean', async () => {
  const hash = await hashPassword('SandiAmanStudio2026!');
  assert.match(hash, /^scrypt\$32768\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.equal(await verifyPassword('SandiAmanStudio2026!', hash), true);
  assert.equal(await verifyPassword('SandiSalahStudio2026!', hash), false);
  assert.equal(MAX_CONCURRENT_SCRYPT, 4);
  assert.equal(MAX_SCRYPT_QUEUE, 16);

  const limiter = createScryptLimiter(1, 1);
  let releaseFirst!: () => void;
  const first = limiter(
    () =>
      new Promise<string>((done) => {
        releaseFirst = () => done('ok-1');
      }),
  );
  const queued = limiter(async () => 'ok-2');
  await assert.rejects(() => limiter(async () => 'overflow'), /sedang sibuk/);
  releaseFirst();
  assert.deepEqual(await Promise.all([first, queued]), ['ok-1', 'ok-2']);
});

test('PRD 7.1: loadAppConfig menolak TRUST_PROXY=true, wildcard CORS, origin HTTP di produksi, dan kunci enkripsi identik', () => {
  const valid = loadAppConfig(buildValidProdEnv());
  assert.equal(valid.isProduction, true);
  assert.equal(valid.enableSwagger, false);
  assert.equal(valid.trustProxy, 1);

  assert.throws(() => parseTrustProxy('true', true), /permisif/);

  const wildcardEnv = buildValidProdEnv();
  wildcardEnv.FRONTEND_ORIGIN = '*';
  assert.throws(() => loadAppConfig(wildcardEnv), /wildcard/);

  const httpOriginEnv = buildValidProdEnv();
  httpOriginEnv.FRONTEND_ORIGIN = 'http://studio.example.id';
  assert.throws(() => loadAppConfig(httpOriginEnv), /HTTPS/);

  const dupHealth = buildValidProdEnv();
  dupHealth.HEALTH_DATA_KEYS = JSON.stringify({ 'health-v1': dupHealth.MIDTRANS_SETTINGS_KEY });
  assert.throws(() => loadAppConfig(dupHealth), /berbeda/);

  const dupPayout = buildValidProdEnv();
  dupPayout.PAYOUT_DATA_KEYS = JSON.stringify({ 'payout-v1': dupPayout.MIDTRANS_SETTINGS_KEY });
  assert.throws(() => loadAppConfig(dupPayout), /berbeda/);

  const dupHealthPayout = buildValidProdEnv();
  const sharedKey = randomBytes(32).toString('base64');
  dupHealthPayout.HEALTH_DATA_KEYS = JSON.stringify({ 'health-v1': sharedKey });
  dupHealthPayout.PAYOUT_DATA_KEYS = JSON.stringify({ 'payout-v1': sharedKey });
  assert.throws(() => loadAppConfig(dupHealthPayout), /berbeda/);
});

test('PRD 5.10 & 5.5: enkripsi AES-256-GCM data kesehatan dan pencairan mengikat AAD customerId', () => {
  const prev = {
    MIDTRANS_SETTINGS_KEY: process.env.MIDTRANS_SETTINGS_KEY,
    HEALTH_DATA_KEY_ID: process.env.HEALTH_DATA_KEY_ID,
    HEALTH_DATA_KEYS: process.env.HEALTH_DATA_KEYS,
    PAYOUT_DATA_KEY_ID: process.env.PAYOUT_DATA_KEY_ID,
    PAYOUT_DATA_KEYS: process.env.PAYOUT_DATA_KEYS,
  };
  try {
    process.env.MIDTRANS_SETTINGS_KEY = randomBytes(32).toString('base64');
    process.env.HEALTH_DATA_KEY_ID = 'sec-h1';
    process.env.HEALTH_DATA_KEYS = JSON.stringify({ 'sec-h1': randomBytes(32).toString('base64') });
    process.env.PAYOUT_DATA_KEY_ID = 'sec-p1';
    process.env.PAYOUT_DATA_KEYS = JSON.stringify({ 'sec-p1': randomBytes(32).toString('base64') });

    const ownerId = '11111111-1111-4111-8111-111111111111';
    const otherId = '22222222-2222-4222-8222-222222222222';

    const healthEnv = encryptHealth('Riwayat cedera lutut ringan', ownerId);
    assert.equal(decryptHealth(healthEnv, ownerId), 'Riwayat cedera lutut ringan');
    assert.throws(() => decryptHealth(healthEnv, otherId));

    const payoutEnv = encryptPayoutAccount('1234567890', ownerId);
    assert.equal(decryptPayoutAccount(payoutEnv, ownerId), '1234567890');
    assert.throws(() => decryptPayoutAccount(payoutEnv, otherId));
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('PRD 7.1: validasi magic bytes memblokir SVG/HTML palsu dan resolveSafeMediaPath memblokir path traversal', () => {
  const svgBytes = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'utf8');
  assert.equal(
    detectRasterImage({ originalname: 'logo.svg', mimetype: 'image/svg+xml', size: svgBytes.length, buffer: svgBytes }),
    null,
  );
  assert.equal(
    detectRasterImage({ originalname: 'fake.png', mimetype: 'image/png', size: svgBytes.length, buffer: svgBytes }),
    null,
  );

  const base = resolve('tmp-security-media');
  assert.throws(() => resolveSafeMediaPath('../etc/passwd', base), /tidak valid/);
  assert.throws(() => resolveSafeMediaPath('11111111-1111-4111-8111-111111111111.svg', base), /tidak valid/);
});

test('PRD 7.1 & Fase 0: hash demo dinonaktifkan diblokir dan logger menyensor rahasia inline', () => {
  assert.equal(isCompromisedDemoHash('disabled$00000000-0000-4000-8000-000000000000'), true);
  assert.equal(isCompromisedDemoHash(''), true);

  const sample = 'Bearer secret-token-123 health:v1:k1:abc:def:ghi SB-Mid-server-ExampleKey123';
  const redacted = redactString(sample);
  assert.equal(redacted.includes('secret-token-123'), false);
  assert.equal(redacted.includes('health:v1:'), false);
  assert.equal(redacted.includes('SB-Mid-server-ExampleKey123'), false);
});

test('SEC-F0-01 regresi: loadAppConfig menolak placeholder GANTI_DENGAN dan SESSION_SECRET berentropi rendah', () => {
  const placeholderEnv = buildValidProdEnv();
  placeholderEnv.SESSION_SECRET = 'GANTI_DENGAN_SECRET_SESI_ACAK_MINIMAL_48_KARAKTER';
  assert.throws(() => loadAppConfig(placeholderEnv), /placeholder|acak/i);

  const lowEntropyEnv = buildValidProdEnv();
  lowEntropyEnv.SESSION_SECRET = 'a'.repeat(48);
  assert.throws(() => loadAppConfig(lowEntropyEnv), /entropi|acak|karakter unik/i);
});

test('SEC-F0-01 regresi: loadAppConfig menolak kunci AES berentropi lemah, format non-ketat, dan duplikasi kunci rotasi non-aktif', () => {
  const allZeroKey = Buffer.alloc(32, 0).toString('base64');
  const repeatedByteKey = Buffer.alloc(32, 0x41).toString('base64');

  const weakMidtrans = buildValidProdEnv();
  weakMidtrans.MIDTRANS_SETTINGS_KEY = allZeroKey;
  assert.throws(() => loadAppConfig(weakMidtrans), /lemah|entropi|acak/i);

  const weakHealth = buildValidProdEnv();
  weakHealth.HEALTH_DATA_KEYS = JSON.stringify({ 'health-v1': repeatedByteKey });
  assert.throws(() => loadAppConfig(weakHealth), /lemah|entropi|acak/i);

  // Node Buffer.from(..., 'base64') mengabaikan karakter tidak sah seperti '_', sehingga string placeholder harus ditolak ketat
  const nonStrictMidtrans = buildValidProdEnv();
  nonStrictMidtrans.MIDTRANS_SETTINGS_KEY = `____${randomBytes(32).toString('base64')}`;
  assert.throws(() => loadAppConfig(nonStrictMidtrans), /base64|32 byte/i);

  // Kunci non-aktif (lama) yang lemah atau beririsan lintas domain pada rotasi multi-kunci wajib ditolak
  const badInactiveKey = buildValidProdEnv();
  badInactiveKey.HEALTH_DATA_KEYS = JSON.stringify({
    'health-v1': randomBytes(32).toString('base64'),
    'health-legacy': allZeroKey,
  });
  assert.throws(() => loadAppConfig(badInactiveKey), /lemah|entropi|acak/i);

  const sharedRotatedKey = randomBytes(32).toString('base64');
  const crossDomainInactive = buildValidProdEnv();
  delete crossDomainInactive.MIDTRANS_SETTINGS_KEY;
  crossDomainInactive.MIDTRANS_SETTINGS_KEY_ID = 'mt-v2';
  crossDomainInactive.MIDTRANS_SETTINGS_KEYS = JSON.stringify({
    'mt-v1': sharedRotatedKey,
    'mt-v2': randomBytes(32).toString('base64'),
  });
  crossDomainInactive.HEALTH_DATA_KEYS = JSON.stringify({
    'health-v1': randomBytes(32).toString('base64'),
    'health-old': sharedRotatedKey,
  });
  assert.throws(() => loadAppConfig(crossDomainInactive), /berbeda/i);
});

test('SEC-F0-01 regresi: runtime health-crypto dan payout-crypto menolak kunci yang sama dengan MIDTRANS_SETTINGS_KEYS atau berentropi lemah', () => {
  const keys = [
    'MIDTRANS_SETTINGS_KEY',
    'MIDTRANS_SETTINGS_KEY_ID',
    'MIDTRANS_SETTINGS_KEYS',
    'HEALTH_DATA_KEY_ID',
    'HEALTH_DATA_KEYS',
    'PAYOUT_DATA_KEY_ID',
    'PAYOUT_DATA_KEYS',
  ] as const;
  const saved = new Map<string, string | undefined>(keys.map((k) => [k, process.env[k]]));

  try {
    const sharedWithMidtransMap = randomBytes(32).toString('base64');
    const otherMidtransKey = randomBytes(32).toString('base64');
    const allZeroKey = Buffer.alloc(32, 0).toString('base64');

    delete process.env.MIDTRANS_SETTINGS_KEY;
    process.env.MIDTRANS_SETTINGS_KEY_ID = 'mt-v2';
    process.env.MIDTRANS_SETTINGS_KEYS = JSON.stringify({
      'mt-v1': sharedWithMidtransMap,
      'mt-v2': otherMidtransKey,
    });
    process.env.HEALTH_DATA_KEY_ID = 'h1';
    process.env.HEALTH_DATA_KEYS = JSON.stringify({ h1: sharedWithMidtransMap });
    process.env.PAYOUT_DATA_KEY_ID = 'p1';
    process.env.PAYOUT_DATA_KEYS = JSON.stringify({ p1: sharedWithMidtransMap });

    assert.throws(() => encryptHealth('Catatan uji', 'cust-1'));
    assert.throws(() => encryptPayoutAccount('1234567890', 'cust-1'));

    process.env.HEALTH_DATA_KEYS = JSON.stringify({ h1: allZeroKey });
    process.env.PAYOUT_DATA_KEYS = JSON.stringify({ p1: allZeroKey });
    assert.throws(() => encryptHealth('Catatan uji', 'cust-1'));
    assert.throws(() => encryptPayoutAccount('1234567890', 'cust-1'));
  } finally {
    for (const [k, v] of saved.entries()) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('SEC-F0-01 regresi: NODE_ENV=staging menerapkan kebijakan keamanan ketat (HTTPS, Swagger nonaktif, dan kunci wajib)', () => {
  const stagingOk = buildValidProdEnv();
  stagingOk.NODE_ENV = 'staging';
  stagingOk.MIDTRANS_ENV = 'sandbox';
  const cfg = loadAppConfig(stagingOk);
  assert.equal(cfg.nodeEnv, 'staging');
  assert.equal(cfg.isProduction, false);
  assert.equal(cfg.enableSwagger, false);

  const stagingHttp = buildValidProdEnv();
  stagingHttp.NODE_ENV = 'staging';
  stagingHttp.MIDTRANS_ENV = 'sandbox';
  stagingHttp.FRONTEND_ORIGIN = 'http://staging.example.id';
  assert.throws(() => loadAppConfig(stagingHttp), /HTTPS/i);

  const stagingNoKeys = buildValidProdEnv();
  stagingNoKeys.NODE_ENV = 'staging';
  stagingNoKeys.MIDTRANS_ENV = 'sandbox';
  delete stagingNoKeys.HEALTH_DATA_KEY_ID;
  delete stagingNoKeys.HEALTH_DATA_KEYS;
  assert.throws(() => loadAppConfig(stagingNoKeys), /HEALTH_DATA_KEY_ID/i);
});

test('SEC-F0-04 regresi: apply-app-grants.sql melindungi 5 tabel append-only dan init-roles.sql membuat wellness_app dengan NOLOGIN tanpa password default', () => {
  const repoRoot = resolve(__dirname, '../../../..');
  const grantsSql = readFileSync(resolve(repoRoot, 'deploy/db/apply-app-grants.sql'), 'utf8');
  for (const table of [
    'audit_logs',
    'payment_webhook_logs',
    'user_consents',
    'wallet_entries',
    'attendance_corrections',
  ]) {
    assert.match(
      grantsSql,
      new RegExp(`REVOKE\\s+UPDATE,\\s*DELETE,\\s*TRUNCATE\\s+ON\\s+TABLE\\s+${table}\\s+FROM\\s+wellness_app`, 'i'),
      `Tabel append-only ${table} wajib dicabut hak UPDATE/DELETE/TRUNCATE dari wellness_app`,
    );
  }

  const initSql = readFileSync(resolve(repoRoot, 'deploy/db/init-roles.sql'), 'utf8');
  assert.match(initSql, /CREATE\s+ROLE\s+wellness_app\s+NOLOGIN/i);
  assert.equal(/PASSWORD\s+'GANTI_SEGERA_SETELAH_INIT'/i.test(initSql), false);
});

test('SEC-F2-06 regresi: TRUST_PROXY wajib eksplisit pada produksi/staging dan Nginx meneruskan X-Forwarded-For $remote_addr', () => {
  assert.equal(parseTrustProxy(undefined, false), false);
  assert.throws(() => parseTrustProxy(undefined, true), /TRUST_PROXY/i);
  assert.throws(() => parseTrustProxy('   ', true), /TRUST_PROXY/i);

  const prodMissingProxy = buildValidProdEnv();
  delete prodMissingProxy.TRUST_PROXY;
  assert.throws(() => loadAppConfig(prodMissingProxy), /TRUST_PROXY/i);

  const stagingMissingProxy = buildValidProdEnv();
  stagingMissingProxy.NODE_ENV = 'staging';
  stagingMissingProxy.MIDTRANS_ENV = 'sandbox';
  delete stagingMissingProxy.TRUST_PROXY;
  assert.throws(() => loadAppConfig(stagingMissingProxy), /TRUST_PROXY/i);

  const repoRoot = resolve(__dirname, '../../../..');
  const nginxConf = readFileSync(resolve(repoRoot, 'deploy/nginx/wellness.conf'), 'utf8');
  assert.equal(nginxConf.includes('$proxy_add_x_forwarded_for'), false);
  assert.match(nginxConf, /proxy_set_header\s+X-Forwarded-For\s+\$remote_addr;/);
  assert.match(nginxConf, /https:\/\/app\.sandbox\.midtrans\.com/);
});

test('SEC-F0-02 regresi: migrasi SQL 037 membersihkan akun demo tidak terpakai secara aman tanpa mengganggu data transaksi/audit', () => {
  const migrationPath = resolve(__dirname, '../../../migrations/037_cleanup_unused_demo_accounts.sql');
  assert.equal(existsSync(migrationPath), true, 'Migrasi 037_cleanup_unused_demo_accounts.sql wajib ada');
  const sql = readFileSync(migrationPath, 'utf8');
  assert.match(sql, /@wellness\.example\.test/i);
  assert.match(sql, /disabled_at\s+IS\s+NOT\s+NULL/i);
  assert.match(sql, /NOT\s+EXISTS[\s\S]*wallet_entries/i);
  assert.match(sql, /NOT\s+EXISTS[\s\S]*audit_logs/i);
  assert.match(sql, /foreign_key_violation/i);
});
