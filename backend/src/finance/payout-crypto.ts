import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';

const ENVELOPE_PREFIX = 'payout:v1:';

const unavailable = () =>
  new ServiceUnavailableException('Layanan data pencairan sementara belum tersedia. Hubungi pengelola studio.');

function payoutAad(customerId: string): Buffer {
  return Buffer.from(`wellness-payout:${customerId}`);
}

function keyFor(id: string): Buffer {
  try {
    const keys = JSON.parse(process.env.PAYOUT_DATA_KEYS?.trim() || '{}') as Record<string, unknown>;
    const encoded = keys[id];
    if (typeof encoded !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(encoded)) throw unavailable();
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== 32) throw unavailable();

    const midtransKeyRaw = process.env.MIDTRANS_SETTINGS_KEY?.trim() ?? '';
    if (midtransKeyRaw && key.equals(Buffer.from(midtransKeyRaw, 'base64'))) throw unavailable();

    const healthKeysRaw = process.env.HEALTH_DATA_KEYS?.trim() || '{}';
    const healthKeys = JSON.parse(healthKeysRaw) as Record<string, unknown>;
    for (const val of Object.values(healthKeys)) {
      if (typeof val === 'string' && key.equals(Buffer.from(val, 'base64'))) throw unavailable();
    }
    return key;
  } catch {
    throw unavailable();
  }
}

export function isEncryptedPayoutAccount(value: string): boolean {
  return value.startsWith(ENVELOPE_PREFIX);
}

/** Memeriksa apakah kunci enkripsi pencairan dana aktif terpasang valid dan terpisah dari kunci lain. */
export function isPayoutEncryptionConfigured(): boolean {
  const id = process.env.PAYOUT_DATA_KEY_ID?.trim() ?? '';
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(id)) return false;
  try {
    keyFor(id);
    return true;
  } catch {
    return false;
  }
}

export function extractLast4(accountNumber: string): string {
  const compact = accountNumber.replace(/\s+/g, '');
  return compact.slice(-4);
}

export function maskAccountNumber(accountOrLast4: string): string {
  const clean = accountOrLast4.replace(/\s+/g, '');
  const last4 = clean.slice(-4);
  return `******${last4}`;
}

/** Mengenkripsi nomor rekening/e-wallet pelanggan dengan AES-256-GCM terikat customerId (AAD). */
export function encryptPayoutAccount(accountNumber: string, customerId: string): string {
  const id = process.env.PAYOUT_DATA_KEY_ID ?? '';
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(id)) throw unavailable();
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor(id), nonce);
  cipher.setAAD(payoutAad(customerId));
  const encrypted = Buffer.concat([cipher.update(accountNumber, 'utf8'), cipher.final()]);
  return [
    'payout',
    'v1',
    id,
    nonce.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

/** Mendekripsi envelope rekening/e-wallet. Data lama non-envelope dikembalikan apa adanya hingga migrasi CLI. */
export function decryptPayoutAccount(stored: string, customerId: string): string {
  if (!isEncryptedPayoutAccount(stored)) return stored;
  try {
    const [prefix, version, id, nonce, tag, ciphertext, extra] = stored.split(':');
    if (
      prefix !== 'payout' ||
      version !== 'v1' ||
      !id ||
      !nonce ||
      !tag ||
      !ciphertext ||
      extra !== undefined
    ) {
      throw unavailable();
    }
    const iv = Buffer.from(nonce, 'base64url');
    const authTag = Buffer.from(tag, 'base64url');
    if (iv.length !== 12 || authTag.length !== 16) throw unavailable();
    const decipher = createDecipheriv('aes-256-gcm', keyFor(id), iv);
    decipher.setAAD(payoutAad(customerId));
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw unavailable();
  }
}
