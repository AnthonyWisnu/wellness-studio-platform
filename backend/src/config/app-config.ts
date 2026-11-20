import { isAbsolute } from 'node:path';
import { resolveMidtransEnvironment, type MidtransEnvironment } from '../payments/midtrans';

export type NodeEnv = 'development' | 'test' | 'staging' | 'production';
export type TrustProxyValue = boolean | number | string;

export type AppConfig = {
  nodeEnv: NodeEnv;
  isProduction: boolean;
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

export function parseTrustProxy(raw: string | undefined, isProduction: boolean): TrustProxyValue {
  const value = raw?.trim();
  if (!value) return isProduction ? 'loopback' : false;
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

function validateEncryptionKeys(env: NodeJS.ProcessEnv, isProduction: boolean): void {
  const midtransKeyId = env.MIDTRANS_SETTINGS_KEY_ID?.trim() ?? '';
  const midtransKeysRaw = env.MIDTRANS_SETTINGS_KEYS?.trim() ?? '';
  const midtransKeyRaw = env.MIDTRANS_SETTINGS_KEY?.trim() ?? '';
  let midtransBuf: Buffer | null = null;
  if (midtransKeyId || midtransKeysRaw) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(midtransKeyId)) {
      throw new Error('MIDTRANS_SETTINGS_KEY_ID tidak valid');
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(midtransKeysRaw) as Record<string, unknown>;
    } catch {
      throw new Error('MIDTRANS_SETTINGS_KEYS harus berupa JSON valid');
    }
    const encoded = parsed[midtransKeyId];
    if (typeof encoded !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
      throw new Error('Kunci aktif pada MIDTRANS_SETTINGS_KEYS harus berupa base64 dari 32 byte acak');
    }
    const buf = Buffer.from(encoded, 'base64');
    if (buf.length !== 32) {
      throw new Error('Kunci aktif pada MIDTRANS_SETTINGS_KEYS harus tepat 32 byte');
    }
    midtransBuf = buf;
  } else if (isProduction || midtransKeyRaw) {
    const buf = Buffer.from(midtransKeyRaw, 'base64');
    if (buf.length !== 32 || /replace-with/i.test(midtransKeyRaw)) {
      throw new Error('MIDTRANS_SETTINGS_KEY harus berupa base64 dari 32 byte acak');
    }
    midtransBuf = buf;
  }

  let healthBuf: Buffer | null = null;
  const healthKeyId = env.HEALTH_DATA_KEY_ID?.trim() ?? '';
  const healthKeysRaw = env.HEALTH_DATA_KEYS?.trim() ?? '';
  if (isProduction || healthKeyId || healthKeysRaw) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(healthKeyId)) {
      throw new Error('HEALTH_DATA_KEY_ID tidak valid');
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(healthKeysRaw) as Record<string, unknown>;
    } catch {
      throw new Error('HEALTH_DATA_KEYS harus berupa JSON valid');
    }
    const encoded = parsed[healthKeyId];
    if (typeof encoded !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
      throw new Error('Kunci aktif pada HEALTH_DATA_KEYS harus berupa base64 dari 32 byte acak');
    }
    const keyBuf = Buffer.from(encoded, 'base64');
    if (keyBuf.length !== 32) {
      throw new Error('Kunci aktif pada HEALTH_DATA_KEYS harus tepat 32 byte');
    }
    if (midtransBuf && keyBuf.equals(midtransBuf)) {
      throw new Error('HEALTH_DATA_KEYS harus berbeda dari MIDTRANS_SETTINGS_KEY');
    }
    healthBuf = keyBuf;
  }

  const payoutKeyId = env.PAYOUT_DATA_KEY_ID?.trim() ?? '';
  const payoutKeysRaw = env.PAYOUT_DATA_KEYS?.trim() ?? '';
  if (isProduction || payoutKeyId || payoutKeysRaw) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(payoutKeyId)) {
      throw new Error('PAYOUT_DATA_KEY_ID tidak valid');
    }
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(payoutKeysRaw) as Record<string, unknown>;
    } catch {
      throw new Error('PAYOUT_DATA_KEYS harus berupa JSON valid');
    }
    const encoded = parsed[payoutKeyId];
    if (typeof encoded !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) {
      throw new Error('Kunci aktif pada PAYOUT_DATA_KEYS harus berupa base64 dari 32 byte acak');
    }
    const keyBuf = Buffer.from(encoded, 'base64');
    if (keyBuf.length !== 32) {
      throw new Error('Kunci aktif pada PAYOUT_DATA_KEYS harus tepat 32 byte');
    }
    if (midtransBuf && keyBuf.equals(midtransBuf)) {
      throw new Error('PAYOUT_DATA_KEYS harus berbeda dari MIDTRANS_SETTINGS_KEY');
    }
    if (healthBuf && keyBuf.equals(healthBuf)) {
      throw new Error('PAYOUT_DATA_KEYS harus berbeda dari HEALTH_DATA_KEYS');
    }
  }

  if (isProduction) {
    const mediaDir = env.MEDIA_STORAGE_DIR?.trim() ?? '';
    if (!mediaDir || !isAbsolute(mediaDir)) {
      throw new Error('MEDIA_STORAGE_DIR wajib berupa path absolut di luar direktori aplikasi pada produksi');
    }
  }
}

export function loadAppConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = parseNodeEnv(env.NODE_ENV);
  const isProduction = nodeEnv === 'production';

  const sessionSecret = env.SESSION_SECRET ?? '';
  if (sessionSecret.length < 32 || (isProduction && /replace-with|change-me/i.test(sessionSecret))) {
    throw new Error('SESSION_SECRET minimal 32 karakter acak dan bukan nilai placeholder');
  }

  const databaseUrl = parseDatabaseUrl(env.DATABASE_URL);
  const frontendOrigins = parseFrontendOrigins(env.FRONTEND_ORIGIN, isProduction);
  const publicAppUrl = parsePublicAppUrl(env.PUBLIC_APP_URL, frontendOrigins, isProduction);
  const trustProxy = parseTrustProxy(env.TRUST_PROXY, isProduction);
  const port = parsePort(env.PORT);
  const host = env.HOST?.trim() || '127.0.0.1';

  // Swagger /api/docs selalu dinonaktifkan di produksi.
  const enableSwagger = !isProduction && env.ENABLE_SWAGGER !== 'false';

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

  validateEncryptionKeys(env, isProduction);
  const healthSnapshotRetentionDays = getHealthSnapshotRetentionDays(env);

  return {
    nodeEnv,
    isProduction,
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
