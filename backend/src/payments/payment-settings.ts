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
  updated_at: Date;
};

export type PaymentCredentials = { merchantId: string; clientKey: string; serverKey: string };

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

export function encryptServerKey(serverKey: string) {
  const { keyId, key } = resolveActiveMidtransMasterKey();
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const ciphertext = Buffer.concat([cipher.update(serverKey, 'utf8'), cipher.final()]);
  return { keyId, nonce, ciphertext, tag: cipher.getAuthTag() };
}

export function decryptServerKey(row: Pick<StoredSettings, 'key_id' | 'server_key_nonce' | 'server_key_ciphertext' | 'server_key_tag'>): string {
  const key = resolveMidtransMasterKeyById(row.key_id);
  const decipher = createDecipheriv('aes-256-gcm', key, row.server_key_nonce);
  decipher.setAuthTag(row.server_key_tag);
  return Buffer.concat([decipher.update(row.server_key_ciphertext), decipher.final()]).toString('utf8');
}

@Injectable()
export class PaymentSettings {
  constructor(private readonly db: Db) {}

  async readPublic() {
    const environment = resolveMidtransEnvironment();
    const result = await this.db.query<StoredSettings>(
      'SELECT merchant_id,client_key,updated_at FROM payment_settings WHERE studio_id=1',
    );
    const row = result.rows[0];
    return row
      ? {
          configured: true,
          environment,
          merchantId: row.merchant_id,
          clientKey: row.client_key,
          serverKeyConfigured: true,
          updatedAt: row.updated_at,
        }
      : { configured: false, environment };
  }

  async credentials(): Promise<PaymentCredentials> {
    const result = await this.db.query<StoredSettings>('SELECT * FROM payment_settings WHERE studio_id=1');
    const row = result.rows[0];
    if (!row) throw new ServiceUnavailableException('Pengaturan Midtrans belum tersedia');
    return { merchantId: row.merchant_id, clientKey: row.client_key, serverKey: decryptServerKey(row) };
  }

  async save(value: PaymentCredentials): Promise<void> {
    const encrypted = encryptServerKey(value.serverKey);
    await this.db.query(
      `INSERT INTO payment_settings
         (studio_id,merchant_id,client_key,key_id,server_key_nonce,server_key_ciphertext,server_key_tag)
       VALUES (1,$1,$2,$3,$4,$5,$6)
       ON CONFLICT (studio_id) DO UPDATE
         SET merchant_id=$1,client_key=$2,key_id=$3,server_key_nonce=$4,server_key_ciphertext=$5,server_key_tag=$6,updated_at=now()`,
      [
        value.merchantId,
        value.clientKey,
        encrypted.keyId,
        encrypted.nonce,
        encrypted.ciphertext,
        encrypted.tag,
      ],
    );
  }
}
