import { createHash } from 'node:crypto';

// Daftar fingerprint SHA-256 hash kredensial demo yang pernah dipublikasikan pada migrasi 014 dan 018.
const COMPROMISED_FINGERPRINTS = new Set([
  'b57b22e4d161066edfb8c8e1075d759dd3aa0b30ea5cbcb415542b36b629eba7',
  'a4dce0faae4323153dbbed9d1710f137825721a413d981effbbc1e8d1f88325a',
]);

export function isCompromisedDemoHash(hash: string): boolean {
  if (!hash || hash.startsWith('disabled$')) return true;
  return COMPROMISED_FINGERPRINTS.has(createHash('sha256').update(hash).digest('hex'));
}
