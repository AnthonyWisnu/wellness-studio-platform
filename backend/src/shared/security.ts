import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { Db } from './db';
import { isCompromisedDemoHash } from '../auth/utils/demo-credentials';

type ScryptParams = { N: number; r: number; p: number; maxmem: number };

// Standar OWASP scrypt: 32 MB per operasi (mengurangi risiko OOM dibanding N=131072 / 128 MB).
const CURRENT_SCRYPT_PARAMS: ScryptParams = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
// Parameter lama tetap diterima saat verifikasi untuk migrasi re-hash otomatis tanpa memutus akun eksisting.
const ALLOWED_SCRYPT_PARAMS: readonly ScryptParams[] = [
  CURRENT_SCRYPT_PARAMS,
  { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 },
];

export const MAX_CONCURRENT_SCRYPT = 4;
export const MAX_SCRYPT_QUEUE = 16;

export function createScryptLimiter(
  maxConcurrent = MAX_CONCURRENT_SCRYPT,
  maxQueue = MAX_SCRYPT_QUEUE,
) {
  let active = 0;
  const waiters: Array<() => void> = [];

  return async function runLimited<T>(work: () => Promise<T>): Promise<T> {
    if (active < maxConcurrent) {
      active++;
    } else {
      if (waiters.length >= maxQueue) {
        throw new ServiceUnavailableException(
          'Layanan autentikasi sedang sibuk. Silakan coba beberapa saat lagi.',
        );
      }
      await new Promise<void>((resolve) => {
        waiters.push(resolve);
      });
    }

    try {
      return await work();
    } finally {
      const next = waiters.shift();
      if (next) {
        next();
      } else {
        active--;
      }
    }
  };
}

const withScryptSlot = createScryptLimiter(MAX_CONCURRENT_SCRYPT, MAX_SCRYPT_QUEUE);

function scrypt(password: string, salt: string, options: ScryptParams = CURRENT_SCRYPT_PARAMS): Promise<Buffer> {
  return withScryptSlot(
    () =>
      new Promise((resolve, reject) =>
        scryptCallback(password, salt, 64, options, (error, key) => (error ? reject(error) : resolve(key))),
      ),
  );
}

function findAllowedParams(n: number, r: number, p: number): ScryptParams | undefined {
  return ALLOWED_SCRYPT_PARAMS.find((candidate) => candidate.N === n && candidate.r === r && candidate.p === p);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, CURRENT_SCRYPT_PARAMS);
  return `scrypt$${CURRENT_SCRYPT_PARAMS.N}$${CURRENT_SCRYPT_PARAMS.r}$${CURRENT_SCRYPT_PARAMS.p}$${salt}$${hash.toString('hex')}`;
}

export function needsPasswordRehash(stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  return (
    Number(parts[1]) !== CURRENT_SCRYPT_PARAMS.N ||
    Number(parts[2]) !== CURRENT_SCRYPT_PARAMS.r ||
    Number(parts[3]) !== CURRENT_SCRYPT_PARAMS.p
  );
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, salt, encoded] = parts;
  if (!/^[0-9a-f]{32}$/i.test(salt) || !/^[0-9a-f]{128}$/i.test(encoded)) return false;
  const matchedParams = findAllowedParams(Number(n), Number(r), Number(p));
  if (!matchedParams) return false;
  const actual = Buffer.from(encoded, 'hex');
  if (actual.length !== 64) return false;
  const hash = await scrypt(password, salt, matchedParams);
  return actual.length === hash.length && timingSafeEqual(actual, hash);
}

export type UserRole = 'superadmin' | 'finance' | 'admin' | 'coach' | 'customer';
export type Actor = { id: string; email: string; full_name: string; role: UserRole; password_change_required: boolean; avatar_media_id?: string | null; permissions?: string[] };
export type AuthRequest = Request & {
  session: Request['session'] & { userId?: string; createdAt?: number };
  actor?: Actor;
  correlationId?: string;
};

export const STAFF_ABSOLUTE_SESSION_MS = 24 * 60 * 60 * 1000;
export const CUSTOMER_ABSOLUTE_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

// Hash scrypt valid statis untuk menyamakan waktu respons ketika email tidak ditemukan saat login.
const DUMMY_SALT_HEX = '0123456789abcdef0123456789abcdef';
export async function verifyConstantTimeDummy(password: string): Promise<void> {
  await scrypt(password, DUMMY_SALT_HEX, CURRENT_SCRYPT_PARAMS);
}

export function isSessionExpiredAbsolute(
  role: UserRole,
  createdAt: number | undefined,
  nowMs = Date.now(),
): boolean {
  if (typeof createdAt !== 'number' || !Number.isFinite(createdAt)) return false;
  const maxAbsoluteMs = role === 'customer' ? CUSTOMER_ABSOLUTE_SESSION_MS : STAFF_ABSOLUTE_SESSION_MS;
  return nowMs - createdAt > maxAbsoluteMs;
}

export type SessionValidationResult =
  | { status: 'none' }
  | { status: 'invalid'; message: string }
  | { status: 'ok'; actor: Actor };

/** Memvalidasi cookie sesi saat ini terhadap DB tanpa melempar pengecualian HTTP. */
export async function validateSessionActor(db: Db, req: AuthRequest): Promise<SessionValidationResult> {
  if (!req.session?.userId) return { status: 'none' };
  const found = await db.query<
    Actor & { password_hash: string; disabled_at: Date | null; temporary_password_expires_at: Date | null }
  >(
    `SELECT password_hash, id, email, full_name, role, password_change_required,
            disabled_at, temporary_password_expires_at,
            avatar_media_id, COALESCE(permissions, '{}') AS permissions
     FROM app_users WHERE id = $1`,
    [req.session.userId],
  );
  const actor = found.rows[0];
  if (!actor || actor.disabled_at || isCompromisedDemoHash(actor.password_hash)) {
    await new Promise<void>((resolve) => req.session.destroy(() => resolve()));
    return { status: 'invalid', message: 'Sesi tidak valid' };
  }
  if (isSessionExpiredAbsolute(actor.role, req.session.createdAt)) {
    await new Promise<void>((resolve) => req.session.destroy(() => resolve()));
    return { status: 'invalid', message: 'Sesi telah berakhir. Silakan masuk kembali.' };
  }
  if (!req.session.createdAt) {
    req.session.createdAt = Date.now();
  }
  if (
    actor.password_change_required &&
    actor.temporary_password_expires_at &&
    actor.temporary_password_expires_at.getTime() <= Date.now()
  ) {
    await new Promise<void>((resolve) => req.session.destroy(() => resolve()));
    return { status: 'invalid', message: 'Kata sandi sementara sudah kedaluwarsa. Hubungi admin studio.' };
  }
  return {
    status: 'ok',
    actor: {
      id: actor.id,
      email: actor.email,
      full_name: actor.full_name,
      role: actor.role,
      password_change_required: actor.password_change_required,
      avatar_media_id: actor.avatar_media_id,
      permissions: actor.permissions,
    },
  };
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly db: Db) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthRequest>();
    const result = await validateSessionActor(this.db, req);
    if (result.status === 'none') throw new UnauthorizedException('Silakan login');
    if (result.status === 'invalid') throw new UnauthorizedException(result.message);
    req.actor = result.actor;
    if (
      result.actor.password_change_required &&
      !['/api/v1/auth/change-password', '/api/v1/auth/logout'].includes(req.path)
    ) {
      throw new ForbiddenException('Ganti kata sandi sementara lebih dulu');
    }
    return true;
  }
}

export function assertRole(req: AuthRequest, ...roles: UserRole[]): Actor {
  if (!req.actor) throw new ForbiddenException('Akses ditolak');
  if (
    req.actor.role === 'superadmin' &&
    roles.some((role) => ['superadmin', 'admin', 'finance'].includes(role))
  ) {
    return req.actor;
  }
  if (roles.includes(req.actor.role)) return req.actor;
  if (roles.includes('finance') && req.actor.role === 'admin' && ((req.actor.permissions || []).includes('finance_reports') || (req.actor.permissions || []).includes('finance_payouts'))) {
    return req.actor;
  }
  if (roles.includes('admin') && req.actor.role === 'admin') {
    return req.actor;
  }
  throw new ForbiddenException('Akses ditolak');
}

export function assertPermission(req: AuthRequest, permission: string): Actor {
  return assertAnyPermission(req, permission);
}

/** Ensures the caller is superadmin or holds at least one required modular permission. */
export function assertAnyPermission(req: AuthRequest, ...permissions: string[]): Actor {
  if (!req.actor) throw new ForbiddenException('Akses ditolak');
  if (req.actor.role === 'superadmin') return req.actor;
  if (
    req.actor.role === 'finance' &&
    permissions.some((p) => p === 'finance_payouts' || p === 'finance_reports')
  ) {
    return req.actor;
  }
  if (req.actor.role === 'admin' && permissions.some((p) => (req.actor!.permissions || []).includes(p))) {
    return req.actor;
  }
  throw new ForbiddenException('Akses ditolak');
}
