import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ServiceUnavailableException } from '@nestjs/common';
import {
  collectConfiguredAes256Keys,
  isValidKeyId,
  parseStrictAes256Key,
} from '../shared/utils/crypto-key-policy';

const unavailable = () =>
  new ServiceUnavailableException('Catatan kesehatan sementara belum tersedia. Hubungi pengelola studio.');

function healthAad(customerId: string): Buffer {
  return Buffer.from(`wellness-health:${customerId}`);
}

function keyFor(id: string): Buffer {
  try {
    if (!isValidKeyId(id)) throw unavailable();
    const keys = JSON.parse(process.env.HEALTH_DATA_KEYS ?? '{}') as Record<string, unknown>;
    const key = parseStrictAes256Key(keys[id], 'HEALTH_DATA_KEYS');
    const foreignKeys = [
      ...collectConfiguredAes256Keys(process.env, {
        singleVar: 'MIDTRANS_SETTINGS_KEY',
        mapVar: 'MIDTRANS_SETTINGS_KEYS',
      }),
      ...collectConfiguredAes256Keys(process.env, { mapVar: 'PAYOUT_DATA_KEYS' }),
    ];
    if (foreignKeys.some((other) => key.equals(other))) {
      throw unavailable();
    }
    return key;
  } catch {
    throw unavailable();
  }
}

/** Encrypts a customer health note using AES-256-GCM bound to the owner ID via AAD. */
export function encryptHealth(note: string, customerId: string): string {
  const id = process.env.HEALTH_DATA_KEY_ID ?? '';
  if (!/^[A-Za-z0-9_-]{1,32}$/.test(id)) throw unavailable();
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyFor(id), nonce);
  cipher.setAAD(healthAad(customerId));
  const encrypted = Buffer.concat([cipher.update(note, 'utf8'), cipher.final()]);
  return [
    'health',
    'v1',
    id,
    nonce.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join(':');
}

/** Decrypts a versioned health envelope and verifies AAD ownership and tag integrity. */
export function decryptHealth(envelope: string, customerId: string): string {
  try {
    const [prefix, version, id, nonce, tag, ciphertext, extra] = envelope.split(':');
    if (
      prefix !== 'health' ||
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
    decipher.setAAD(healthAad(customerId));
    decipher.setAuthTag(authTag);
    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw unavailable();
  }
}
