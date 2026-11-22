import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Db } from '../shared/db';
import { resolveMidtransEnvironment } from './midtrans';

type StoredSettings = {
  merchant_id: string;
  client_key: string;
  key_id?: string | null;
  server_key_nonce: Buffer;
  server_key_ciphertext: Buffer;
  server_key_tag: Buffer;
  signature_key_nonce?: Buffer | null;
  signature_key_ciphertext?: Buffer | null;
  signature_key_tag?: Buffer | null;
  has_signature_key?: boolean;
  updated_at: Date;
};

export type PaymentCredentials = {
  merchantId: string;
  clientKey: string;
  serverKey: string;
  signatureKey?: string;
};

const unavailable = () =>
  new ServiceUnavailableException('Kunci penyimpanan pembayaran belum disetel atau tidak valid');

function parseKeyBuffer(encoded: unknown): Buffer {
  if (typeof encoded !== 'string' || !encoded.trim()) throw unavailable();
  const key = Buffer.from(encoded.trim(), 'base64');
  if (key.length !== 32) throw unavailable();
  return key;
}

/**
 * Mengambil pasangan keyId aktif + kunci AES-256.
 * Mendukung rotasi multi-kunci melalui MIDTRANS_SETTINGS_KEY_ID + MIDTRANS_SETTINGS_KEYS (JSON),
 * sekaligus kompatibel penuh dengan kunci tunggal warisan MIDTRANS_SETTINGS_KEY (key_id='default').
 */
export function resolveActiveMidtransMasterKey(): { keyId: string; key: Buffer } {
  const configuredId = process.env.MIDTRANS_SETTINGS_KEY_ID?.trim();
  const keysRaw = process.env.MIDTRANS_SETTINGS_KEYS?.trim();
  if (configuredId && keysRaw) {
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(configuredId)) throw unavailable();
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(keysRaw) as Record<string, unknown>;
    } catch {
      throw unavailable();
    }
    return { keyId: configuredId, key: parseKeyBuffer(parsed[configuredId]) };
  }
  return { keyId: 'default', key: parseKeyBuffer(process.env.MIDTRANS_SETTINGS_KEY) };
}

export function resolveMidtransMasterKeyById(keyId: string | null | undefined): Buffer {
  const effectiveId = keyId?.trim() || 'default';
  const keysRaw = process.env.MIDTRANS_SETTINGS_KEYS?.trim();
  if (keysRaw) {
    try {
      const parsed = JSON.parse(keysRaw) as Record<string, unknown>;
      if (parsed[effectiveId] !== undefined) {
        return parseKeyBuffer(parsed[effectiveId]);
      }
    } catch {
      throw unavailable();
    }
  }
  if (effectiveId === 'default' && process.env.MIDTRANS_SETTINGS_KEY?.trim()) {
    return parseKeyBuffer(process.env.MIDTRANS_SETTINGS_KEY);
  }
  throw unavailable();
}

export function encryptMidtransSecret(secret: string, activeKey?: { keyId: string; key: Buffer }) {
  const { keyId, key } = activeKey ?? resolveActiveMidtransMasterKey();
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return { keyId, nonce, ciphertext, tag: cipher.getAuthTag() };
}

export function decryptMidtransSecret(
  keyId: string | null | undefined,
  nonce: Buffer,
  ciphertext: Buffer,
  tag: Buffer,
): string {
  const key = resolveMidtransMasterKeyById(keyId);
  const decipher = createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
}

export function encryptServerKey(serverKey: string) {
  return encryptMidtransSecret(serverKey);
}

export function decryptServerKey(
  row: Pick<StoredSettings, 'key_id' | 'server_key_nonce' | 'server_key_ciphertext' | 'server_key_tag'>,
): string {
  return decryptMidtransSecret(row.key_id, row.server_key_nonce, row.server_key_ciphertext, row.server_key_tag);
}

@Injectable()
export class PaymentSettings {
  constructor(private readonly db: Db) {}

  async readPublic() {
    const environment = resolveMidtransEnvironment();
    const result = await this.db.query<StoredSettings>(
      `SELECT merchant_id, client_key,
              (signature_key_ciphertext IS NOT NULL) AS has_signature_key,
              updated_at
       FROM payment_settings WHERE studio_id = 1`,
    );
    const row = result.rows[0];
    return row
      ? {
          configured: true,
          environment,
          merchantId: row.merchant_id,
          clientKey: row.client_key,
          serverKeyConfigured: true,
          signatureKeyConfigured: Boolean(row.has_signature_key),
          updatedAt: row.updated_at,
        }
      : { configured: false, environment };
  }

  async credentials(): Promise<PaymentCredentials> {
    const result = await this.db.query<StoredSettings>('SELECT * FROM payment_settings WHERE studio_id=1');
    const row = result.rows[0];
    if (!row) throw new ServiceUnavailableException('Pengaturan Midtrans belum tersedia');
    const signatureKey =
      row.signature_key_nonce && row.signature_key_ciphertext && row.signature_key_tag
        ? decryptMidtransSecret(
            row.key_id,
            row.signature_key_nonce,
            row.signature_key_ciphertext,
            row.signature_key_tag,
          )
        : undefined;
    return {
      merchantId: row.merchant_id,
      clientKey: row.client_key,
      serverKey: decryptServerKey(row),
      signatureKey,
    };
  }

  async save(value: PaymentCredentials): Promise<void> {
    const master = resolveActiveMidtransMasterKey();
    const encrypted = encryptMidtransSecret(value.serverKey, master);
    const cleanSig = value.signatureKey?.trim();
    const encryptedSig = cleanSig ? encryptMidtransSecret(cleanSig, master) : null;
    await this.db.query(
      `INSERT INTO payment_settings
         (studio_id, merchant_id, client_key, key_id,
          server_key_nonce, server_key_ciphertext, server_key_tag,
          signature_key_nonce, signature_key_ciphertext, signature_key_tag)
       VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (studio_id) DO UPDATE
         SET merchant_id = $1,
             client_key = $2,
             key_id = $3,
             server_key_nonce = $4,
             server_key_ciphertext = $5,
             server_key_tag = $6,
             signature_key_nonce = $7,
             signature_key_ciphertext = $8,
             signature_key_tag = $9,
             updated_at = now()`,
      [
        value.merchantId,
        value.clientKey,
        encrypted.keyId,
        encrypted.nonce,
        encrypted.ciphertext,
        encrypted.tag,
        encryptedSig?.nonce ?? null,
        encryptedSig?.ciphertext ?? null,
        encryptedSig?.tag ?? null,
      ],
    );
  }
}
