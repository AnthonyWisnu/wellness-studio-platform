const STRICT_BASE64_32_BYTES = /^[A-Za-z0-9+/]{43}=$/;
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
const PLACEHOLDER_SECRET_PATTERN = /replace-with|change-me|ganti[_-]?dengan/i;

export const MIN_AES_KEY_UNIQUE_BYTES = 16;
export const MIN_SESSION_SECRET_UNIQUE_CHARS = 12;

export function isHardenedRuntimeEnv(rawNodeEnv: string | undefined): boolean {
  const normalized = (rawNodeEnv ?? '').trim().toLowerCase();
  return normalized === 'production' || normalized === 'staging';
}

export function isPlaceholderSecret(value: string): boolean {
  return PLACEHOLDER_SECRET_PATTERN.test(value);
}

export function hasSufficientSecretEntropy(
  secret: string,
  minUniqueChars = MIN_SESSION_SECRET_UNIQUE_CHARS,
): boolean {
  return new Set(secret).size >= minUniqueChars;
}

export function hasSufficientKeyEntropy(
  keyBuffer: Buffer,
  minUniqueBytes = MIN_AES_KEY_UNIQUE_BYTES,
): boolean {
  return new Set(keyBuffer).size >= minUniqueBytes;
}

export function isValidKeyId(keyId: string): boolean {
  return KEY_ID_PATTERN.test(keyId);
}

/** Memvalidasi satu kunci AES-256 berformat base64 32-byte ketat tanpa placeholder atau entropi lemah. */
export function parseStrictAes256Key(encoded: unknown, label: string): Buffer {
  if (typeof encoded !== 'string') {
    throw new Error(`${label} harus berupa base64 dari 32 byte acak`);
  }
  const trimmed = encoded.trim();
  if (!STRICT_BASE64_32_BYTES.test(trimmed) || isPlaceholderSecret(trimmed)) {
    throw new Error(`${label} harus berupa base64 dari 32 byte acak`);
  }
  const key = Buffer.from(trimmed, 'base64');
  if (key.length !== 32) {
    throw new Error(`${label} harus tepat 32 byte`);
  }
  if (!hasSufficientKeyEntropy(key)) {
    throw new Error(`${label} terlalu lemah (entropi rendah); gunakan 32 byte acak kriptografis`);
  }
  return key;
}

/** Memvalidasi seluruh entri pada JSON map kunci rotasi AES-256 (baik kunci aktif maupun non-aktif). */
export function parseAes256KeyRing(
  rawJson: string,
  activeKeyId: string,
  idEnvName: string,
  mapEnvName: string,
): { activeKey: Buffer; allKeys: Buffer[] } {
  if (!isValidKeyId(activeKeyId)) {
    throw new Error(`${idEnvName} tidak valid`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error(`${mapEnvName} harus berupa JSON valid`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${mapEnvName} harus berupa objek JSON pasangan key_id dan kunci base64`);
  }
  const record = parsed as Record<string, unknown>;
  const entries = Object.entries(record);
  if (entries.length === 0 || !(activeKeyId in record)) {
    throw new Error(`Kunci aktif pada ${mapEnvName} harus berupa base64 dari 32 byte acak`);
  }

  let activeKey: Buffer | null = null;
  const allKeys: Buffer[] = [];
  for (const [entryId, encoded] of entries) {
    if (!isValidKeyId(entryId)) {
      throw new Error(`ID kunci '${entryId}' pada ${mapEnvName} tidak valid`);
    }
    const key = parseStrictAes256Key(encoded, `Kunci '${entryId}' pada ${mapEnvName}`);
    allKeys.push(key);
    if (entryId === activeKeyId) {
      activeKey = key;
    }
  }
  return { activeKey: activeKey!, allKeys };
}

/** Mengumpulkan seluruh buffer kunci 32-byte yang terpasang pada variabel tunggal maupun map JSON. */
export function collectConfiguredAes256Keys(
  env: NodeJS.ProcessEnv,
  options: { singleVar?: string; mapVar?: string },
): Buffer[] {
  const keys: Buffer[] = [];
  const singleRaw = options.singleVar ? env[options.singleVar]?.trim() ?? '' : '';
  if (singleRaw && STRICT_BASE64_32_BYTES.test(singleRaw)) {
    const buf = Buffer.from(singleRaw, 'base64');
    if (buf.length === 32) keys.push(buf);
  }

  const mapRaw = options.mapVar ? env[options.mapVar]?.trim() ?? '' : '';
  if (mapRaw) {
    try {
      const parsed = JSON.parse(mapRaw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const value of Object.values(parsed as Record<string, unknown>)) {
          if (typeof value === 'string' && STRICT_BASE64_32_BYTES.test(value.trim())) {
            const buf = Buffer.from(value.trim(), 'base64');
            if (buf.length === 32) keys.push(buf);
          }
        }
      }
    } catch {
      // Abaikan JSON rusak saat mengumpulkan pembanding lintas domain; validasi utama tetap berjalan.
    }
  }
  return keys;
}

/** Memastikan tidak ada satu pun kunci (aktif maupun rotasi lama) yang dipakai bersama antar domain enkripsi. */
export function assertDisjointKeyDomains(domains: ReadonlyArray<{ name: string; keys: Buffer[] }>): void {
  for (let i = 0; i < domains.length; i++) {
    for (let j = i + 1; j < domains.length; j++) {
      const left = domains[i];
      const right = domains[j];
      for (const leftKey of left.keys) {
        if (right.keys.some((rightKey) => leftKey.equals(rightKey))) {
          throw new Error(`${right.name} harus berbeda dari ${left.name}`);
        }
      }
    }
  }
}
