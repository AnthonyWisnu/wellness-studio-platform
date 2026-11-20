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
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_MAPS_HOSTS.has(host)) return false;

  if (host === 'goo.gl' && !parsed.pathname.startsWith('/maps/')) return false;
  if ((host === 'www.google.com' || host === 'google.com') && !parsed.pathname.startsWith('/maps')) {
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
