import { BadRequestException } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { registerDecorator, type ValidationOptions } from 'class-validator';

const ALLOWED_MAPS_HOSTS = new Set([
  'maps.app.goo.gl',
  'goo.gl',
  'www.google.com',
  'maps.google.com',
  'google.com',
]);

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function TrimString() {
  return Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
}

export function IsNotOnlyWhitespace(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isNotOnlyWhitespace',
      target: object.constructor,
      propertyName,
      options: {
        message: 'Nilai tidak boleh hanya berisi spasi',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          return typeof value === 'string' && value.trim().length > 0;
        },
      },
    });
  };
}

function hasControlOrWhitespace(value: string): boolean {
  if (/\s/.test(value)) return true;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function normalizeIdempotencyKey(rawKey: string | undefined): string {
  const key = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (key.length < 8 || key.length > 128) {
    throw new BadRequestException('Header Idempotency-Key wajib 8-128 karakter');
  }
  if (hasControlOrWhitespace(key)) {
    throw new BadRequestException('Header Idempotency-Key tidak boleh mengandung spasi atau karakter kontrol');
  }
  return key;
}

export function isValidGoogleMapsUrl(raw: unknown): boolean {
  if (raw === undefined || raw === null || raw === '') return true;
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500 || /[\r\n]/.test(trimmed)) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password || parsed.port) return false;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_MAPS_HOSTS.has(host)) return false;

  if (host === 'goo.gl' && !parsed.pathname.startsWith('/maps/')) return false;
  if ((host === 'www.google.com' || host === 'google.com') && !/^\/maps(?:\/|$)/.test(parsed.pathname)) {
    return false;
  }
  return true;
}

export function IsGoogleMapsHttpsUrl(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isGoogleMapsHttpsUrl',
      target: object.constructor,
      propertyName,
      options: {
        message: 'URL peta lokasi harus menggunakan HTTPS dari Google Maps yang valid',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown) {
          return isValidGoogleMapsUrl(value);
        },
      },
    });
  };
}
