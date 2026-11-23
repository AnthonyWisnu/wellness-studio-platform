import { isAbsolute } from 'node:path';
import { resolveMidtransEnvironment, type MidtransEnvironment } from '../payments/midtrans';
import {
  assertDisjointKeyDomains,
  hasSufficientSecretEntropy,
  isHardenedRuntimeEnv,
  isPlaceholderSecret,
  parseAes256KeyRing,
  parseStrictAes256Key,
} from '../shared/utils/crypto-key-policy';

export type NodeEnv = 'development' | 'test' | 'staging' | 'production';
export type TrustProxyValue = boolean | number | string;

export type AppConfig = {
  nodeEnv: NodeEnv;
  isProduction: boolean;
  isHardenedEnv: boolean;
  port: number;
  host: string;
  databaseUrl: string;
  sessionSecret: string;
  frontendOrigins: string[];
  publicAppUrl: string;
  trustProxy: TrustProxyValue;
  enableSwagger: boolean;
  midtransEnv: MidtransEnvironment;
  healthSnapshotRetentionDays: number;
};

export const DEFAULT_HEALTH_SNAPSHOT_RETENTION_DAYS = 90;
export const DEFAULT_MIN_WITHDRAWAL_IDR = 10_000;

/** Membaca masa retensi snapshot catatan kesehatan (hari setelah kelas selesai), default 90 hari. */
export function getHealthSnapshotRetentionDays(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.HEALTH_SNAPSHOT_RETENTION_DAYS?.trim();
  if (!raw) return DEFAULT_HEALTH_SNAPSHOT_RETENTION_DAYS;
  if (!/^\d+$/.test(raw)) {
    throw new Error('HEALTH_SNAPSHOT_RETENTION_DAYS harus berupa bilangan bulat hari (1 sampai 3650)');
  }
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new Error('HEALTH_SNAPSHOT_RETENTION_DAYS harus berada di antara 1 dan 3650 hari');
  }
  return days;
}

function parseNodeEnv(raw: string | undefined): NodeEnv {
  const value = (raw ?? 'development').trim().toLowerCase();
  if (value === 'development' || value === 'test' || value === 'staging' || value === 'production') {
    return value;
  }
  throw new Error("NODE_ENV tidak valid; gunakan 'development', 'test', 'staging', atau 'production'");
}

function parsePort(raw: string | undefined): number {
  const port = Number(raw ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT harus bilangan bulat antara 1 dan 65535');
  }
  return port;
}

function parseDatabaseUrl(raw: string | undefined): string {
  const value = raw?.trim() ?? '';
  if (!value) throw new Error('DATABASE_URL wajib diatur');
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Format DATABASE_URL tidak valid');
  }
  if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) {
    throw new Error('DATABASE_URL harus memakai skema postgresql:// atau postgres://');
  }
  return value;
}

function parseFrontendOrigins(raw: string | undefined, isProduction: boolean): string[] {
  const entries = (raw ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (entries.some((item) => item === '*')) {
    throw new Error('FRONTEND_ORIGIN tidak boleh menggunakan wildcard (*)');
  }

  const normalized: string[] = [];
  for (const entry of entries) {
    let url: URL;
    try {
      url = new URL(entry);
    } catch {
      throw new Error(`Origin CORS tidak valid pada FRONTEND_ORIGIN: ${entry}`);
    }
    if (!['http:', 'https:'].includes(url.protocol)) {
      throw new Error(`Protokol origin CORS tidak didukung: ${entry}`);
    }
    if (isProduction && url.protocol !== 'https:') {
      throw new Error('Seluruh FRONTEND_ORIGIN wajib menggunakan HTTPS pada lingkungan produksi');
    }
    normalized.push(url.origin);
  }

  if (isProduction && normalized.length === 0) {
    throw new Error('FRONTEND_ORIGIN wajib diisi minimal satu origin HTTPS pada produksi');
  }

  return [...new Set(normalized)];
}

function parsePublicAppUrl(raw: string | undefined, frontendOrigins: string[], isProduction: boolean): string {
  const candidate = raw?.trim() || frontendOrigins[0] || (isProduction ? '' : 'http://127.0.0.1:5173');
  if (!candidate) {
    throw new Error('PUBLIC_APP_URL wajib diisi pada lingkungan produksi');
  }
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error('Format PUBLIC_APP_URL tidak valid');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('PUBLIC_APP_URL harus menggunakan HTTP atau HTTPS');
  }
  if (isProduction && url.protocol !== 'https:') {
    throw new Error('PUBLIC_APP_URL wajib menggunakan HTTPS pada lingkungan produksi');
  }
  return url.origin;
}

export function parseTrustProxy(raw: string | undefined, isHardenedEnv: boolean): TrustProxyValue {
  const value = raw?.trim();
  if (!value) {
    if (isHardenedEnv) {
      throw new Error(
        "TRUST_PROXY wajib diisi secara eksplisit pada produksi/staging (misal '1' atau CIDR subnet proxy, bukan kosong atau 'true')",
      );
    }
    return false;
  }
  if (value.toLowerCase() === 'false') return false;
  if (value.toLowerCase() === 'true') {
    throw new Error("TRUST_PROXY='true' terlalu permisif; gunakan angka hop (misal 1), 'loopback', atau subnet proxy");
  }
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    if (hops < 0 || hops > 5) throw new Error('TRUST_PROXY angka hop harus antara 0 dan 5');
    return hops;
  }
  return value;
}

function validateEncryptionKeys(env: NodeJS.ProcessEnv, isHardenedEnv: boolean): void {
  const midtransKeyId = env.MIDTRANS_SETTINGS_KEY_ID?.trim() ?? '';
  const midtransKeysRaw = env.MIDTRANS_SETTINGS_KEYS?.trim() ?? '';
  const midtransKeyRaw = env.MIDTRANS_SETTINGS_KEY?.trim() ?? '';
  const midtransKeys: Buffer[] = [];

  if (midtransKeyId || midtransKeysRaw) {
    const ring = parseAes256KeyRing(
      midtransKeysRaw,
      midtransKeyId,
      'MIDTRANS_SETTINGS_KEY_ID',
      'MIDTRANS_SETTINGS_KEYS',
    );
    midtransKeys.push(...ring.allKeys);
    if (midtransKeyRaw) {
      midtransKeys.push(parseStrictAes256Key(midtransKeyRaw, 'MIDTRANS_SETTINGS_KEY'));
    }
  } else if (isHardenedEnv || midtransKeyRaw) {
    midtransKeys.push(parseStrictAes256Key(midtransKeyRaw, 'MIDTRANS_SETTINGS_KEY'));
  }

  const healthKeyId = env.HEALTH_DATA_KEY_ID?.trim() ?? '';
  const healthKeysRaw = env.HEALTH_DATA_KEYS?.trim() ?? '';
  const healthKeys: Buffer[] = [];
  if (isHardenedEnv || healthKeyId || healthKeysRaw) {
    const ring = parseAes256KeyRing(healthKeysRaw, healthKeyId, 'HEALTH_DATA_KEY_ID', 'HEALTH_DATA_KEYS');
    healthKeys.push(...ring.allKeys);
  }

  const payoutKeyId = env.PAYOUT_DATA_KEY_ID?.trim() ?? '';
  const payoutKeysRaw = env.PAYOUT_DATA_KEYS?.trim() ?? '';
  const payoutKeys: Buffer[] = [];
  if (isHardenedEnv || payoutKeyId || payoutKeysRaw) {
    const ring = parseAes256KeyRing(payoutKeysRaw, payoutKeyId, 'PAYOUT_DATA_KEY_ID', 'PAYOUT_DATA_KEYS');
    payoutKeys.push(...ring.allKeys);
  }

  assertDisjointKeyDomains([
    { name: 'MIDTRANS_SETTINGS_KEY', keys: midtransKeys },
    { name: 'HEALTH_DATA_KEYS', keys: healthKeys },
    { name: 'PAYOUT_DATA_KEYS', keys: payoutKeys },
  ]);

  if (isHardenedEnv) {
    const mediaDir = env.MEDIA_STORAGE_DIR?.trim() ?? '';
    if (!mediaDir || !isAbsolute(mediaDir)) {
      throw new Error('MEDIA_STORAGE_DIR wajib berupa path absolut di luar direktori aplikasi pada produksi');
    }
  }
}

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = parseNodeEnv(env.NODE_ENV);
  const isProduction = nodeEnv === 'production';
  const isHardenedEnv = isHardenedRuntimeEnv(nodeEnv);

  const sessionSecret = env.SESSION_SECRET ?? '';
  if (sessionSecret.length < 32 || (isHardenedEnv && isPlaceholderSecret(sessionSecret))) {
    throw new Error('SESSION_SECRET minimal 32 karakter acak dan bukan nilai placeholder');
  }
  if (isHardenedEnv && !hasSufficientSecretEntropy(sessionSecret)) {
    throw new Error('SESSION_SECRET terlalu lemah (entropi rendah); gunakan minimal 12 karakter unik acak');
  }

  const databaseUrl = parseDatabaseUrl(env.DATABASE_URL);
  const frontendOrigins = parseFrontendOrigins(env.FRONTEND_ORIGIN, isHardenedEnv);
  const publicAppUrl = parsePublicAppUrl(env.PUBLIC_APP_URL, frontendOrigins, isHardenedEnv);
  const trustProxy = parseTrustProxy(env.TRUST_PROXY, isHardenedEnv);
  const port = parsePort(env.PORT);
  const host = env.HOST?.trim() || '127.0.0.1';

  // Swagger /api/docs selalu dinonaktifkan pada lingkungan produksi dan staging.
  const enableSwagger = !isHardenedEnv && env.ENABLE_SWAGGER !== 'false';

  // Validasi MIDTRANS_ENV konsisten dengan resolveMidtransEnvironment().
  const prevMidtransEnv = process.env.MIDTRANS_ENV;
  const prevNodeEnv = process.env.NODE_ENV;
  let midtransEnv: MidtransEnvironment;
  try {
    if (env !== process.env) {
      process.env.MIDTRANS_ENV = env.MIDTRANS_ENV;
      process.env.NODE_ENV = env.NODE_ENV;
    }
    midtransEnv = resolveMidtransEnvironment();
  } finally {
    if (env !== process.env) {
      if (prevMidtransEnv === undefined) delete process.env.MIDTRANS_ENV;
      else process.env.MIDTRANS_ENV = prevMidtransEnv;
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = prevNodeEnv;
    }
  }

  validateEncryptionKeys(env, isHardenedEnv);
  const healthSnapshotRetentionDays = getHealthSnapshotRetentionDays(env);

  return {
    nodeEnv,
    isProduction,
    isHardenedEnv,
    port,
    host,
    databaseUrl,
    sessionSecret,
    frontendOrigins,
    publicAppUrl,
    trustProxy,
    enableSwagger,
    midtransEnv,
    healthSnapshotRetentionDays,
  };
}
