import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import type { Response } from 'express';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { readActiveConsentVersions } from '../../legal/legal.service';
import { MailService } from '../../mail/mail.service';
import { isHardenedRuntimeEnv } from '../../shared/utils/crypto-key-policy';
import {
  AuthRequest,
  hashPassword,
  needsPasswordRehash,
  verifyConstantTimeDummy,
  verifyPassword,
} from '../../shared/security';
import { isCompromisedDemoHash } from '../utils/demo-credentials';
import type { ChangePasswordDto, LoginDto, RegisterDto } from '../dto/auth.dto';

export const LOGIN_MAX_FAILURES = 5;
export const LOGIN_LOCK_MINUTES = 15;

function regenerateSession(req: AuthRequest): Promise<void> {
  return new Promise<void>((resolve, reject) =>
    req.session.regenerate((error) => (error ? reject(error) : resolve())),
  );
}

function destroySession(req: AuthRequest): Promise<void> {
  return new Promise<void>((resolve, reject) =>
    req.session.destroy((error) => (error ? reject(error) : resolve())),
  );
}

@Injectable()
export class AuthService {
  private readonly audit: AuditService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
    @Optional() private readonly mail?: MailService,
  ) {
    this.audit = audit ?? new AuditService(db);
  }

  private async checkEmailLock(email: string): Promise<boolean> {
    const row = await this.db.query<{ locked_until: Date | null }>(
      'SELECT locked_until FROM auth_login_attempts WHERE email = $1',
      [email],
    );
    const lockedUntil = row.rows[0]?.locked_until;
    return Boolean(lockedUntil && lockedUntil.getTime() > Date.now());
  }

  private async recordLoginFailure(email: string): Promise<{ locked: boolean; failedCount: number }> {
    const res = await this.db.query<{ failed_count: number; locked_until: Date | null }>(
      `INSERT INTO auth_login_attempts (email, failed_count, first_failed_at, locked_until, updated_at)
       VALUES ($1, 1, now(), NULL, now())
       ON CONFLICT (email) DO UPDATE SET
         failed_count = CASE
           WHEN auth_login_attempts.first_failed_at IS NULL
             OR auth_login_attempts.first_failed_at < now() - ($2::int * interval '1 minute')
             OR (auth_login_attempts.locked_until IS NOT NULL AND auth_login_attempts.locked_until <= now())
           THEN 1
           ELSE auth_login_attempts.failed_count + 1
         END,
         first_failed_at = CASE
           WHEN auth_login_attempts.first_failed_at IS NULL
             OR auth_login_attempts.first_failed_at < now() - ($2::int * interval '1 minute')
             OR (auth_login_attempts.locked_until IS NOT NULL AND auth_login_attempts.locked_until <= now())
           THEN now()
           ELSE auth_login_attempts.first_failed_at
         END,
         locked_until = CASE
           WHEN (
             CASE
               WHEN auth_login_attempts.first_failed_at IS NULL
                 OR auth_login_attempts.first_failed_at < now() - ($2::int * interval '1 minute')
                 OR (auth_login_attempts.locked_until IS NOT NULL AND auth_login_attempts.locked_until <= now())
               THEN 1
               ELSE auth_login_attempts.failed_count + 1
             END
           ) >= $3
           THEN now() + ($2::int * interval '1 minute')
           ELSE NULL
         END,
         updated_at = now()
       RETURNING failed_count, locked_until`,
      [email, LOGIN_LOCK_MINUTES, LOGIN_MAX_FAILURES],
    );
    const row = res.rows[0];
    return {
      failedCount: row?.failed_count ?? 1,
      locked: Boolean(row?.locked_until && row.locked_until.getTime() > Date.now()),
    };
  }

  async register(body: RegisterDto, req: AuthRequest) {
    const email = body.email.trim().toLowerCase();
    const hash = await hashPassword(body.password);
    try {
      const ip = req.ip ? String(req.ip).slice(0, 64) : null;
      const ua = typeof req.headers?.['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : null;
      const id = await this.db.transaction(async (client) => {
        const result = await client.query<{ id: string }>(
          'INSERT INTO app_users (email, full_name, role, password_hash) VALUES ($1, $2, $3, $4) RETURNING id',
          [email, body.fullName.trim(), 'customer', hash],
        );
        const userId = result.rows[0].id;
        await client.query('INSERT INTO wallet_accounts (customer_id) VALUES ($1)', [userId]);
        const consentVersions = await readActiveConsentVersions(client);
        await client.query(
          `INSERT INTO user_consents (user_id, guest_email, document_type, document_version, ip_address, user_agent)
           VALUES ($1, NULL, 'terms', $2, $4, $5), ($1, NULL, 'privacy', $3, $4, $5)`,
          [userId, consentVersions.terms, consentVersions.privacy, ip, ua],
        );
        await this.audit.record(
          { actorId: userId, targetUserId: userId, action: 'register', req },
          client,
        );
        return userId;
      });
      await regenerateSession(req);
      req.session.userId = id;
      req.session.createdAt = Date.now();
      return { id, email, role: 'customer' };
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Email sudah terdaftar');
      throw error;
    }
  }

  async login(body: LoginDto, req: AuthRequest) {
    const email = body.email.trim().toLowerCase();
    if (await this.checkEmailLock(email)) {
      await this.audit.record({
        action: 'login_locked',
        reason: 'Akun dikunci sementara akibat kegagalan berulang',
        metadata: { emailDomain: email.split('@')[1] ?? '' },
        req,
      });
      throw new HttpException(
        'Terlalu banyak percobaan login gagal. Silakan tunggu 15 menit dan coba lagi.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const result = await this.db.query<{
      id: string;
      role: string;
      password_hash: string;
      password_change_required: boolean;
      disabled_at: Date | null;
      temporary_password_expires_at: Date | null;
      permissions?: string[];
    }>(
      `SELECT id, role, password_hash, password_change_required, disabled_at,
              temporary_password_expires_at, COALESCE(permissions, '{}') AS permissions
       FROM app_users WHERE email = $1`,
      [email],
    );
    const user = result.rows[0];

    if (!user || user.disabled_at || isCompromisedDemoHash(user.password_hash)) {
      await verifyConstantTimeDummy(body.password);
      const failure = await this.recordLoginFailure(email);
      await this.audit.record({
        targetUserId: user?.id ?? null,
        action: failure.locked ? 'login_locked' : 'login_failed',
        reason: user?.disabled_at ? 'account_disabled' : 'invalid_credentials',
        metadata: { failedCount: failure.failedCount },
        req,
      });
      throw new ForbiddenException('Email atau kata sandi salah');
    }

    const validPassword = await verifyPassword(body.password, user.password_hash);
    if (!validPassword) {
      const failure = await this.recordLoginFailure(email);
      await this.audit.record({
        targetUserId: user.id,
        action: failure.locked ? 'login_locked' : 'login_failed',
        reason: 'invalid_credentials',
        metadata: { failedCount: failure.failedCount },
        req,
      });
      throw new ForbiddenException('Email atau kata sandi salah');
    }

    if (
      user.password_change_required &&
      user.temporary_password_expires_at &&
      user.temporary_password_expires_at.getTime() <= Date.now()
    ) {
      await this.audit.record({
        actorId: user.id,
        targetUserId: user.id,
        action: 'login_failed',
        reason: 'temporary_password_expired',
        req,
      });
      throw new ForbiddenException('Kata sandi sementara sudah kedaluwarsa. Minta reset ulang kepada admin studio.');
    }

    await this.db.query('DELETE FROM auth_login_attempts WHERE email = $1', [email]);
    if (needsPasswordRehash(user.password_hash)) {
      const upgradedHash = await hashPassword(body.password);
      await this.db.query('UPDATE app_users SET password_hash = $1, updated_at = now() WHERE id = $2', [
        upgradedHash,
        user.id,
      ]);
    }
    await regenerateSession(req);
    req.session.userId = user.id;
    req.session.createdAt = Date.now();
    await this.audit.record({
      actorId: user.id,
      targetUserId: user.id,
      action: 'login_success',
      metadata: { role: user.role },
      req,
    });
    return {
      id: user.id,
      role: user.role,
      permissions: user.permissions || [],
      passwordChangeRequired: user.password_change_required,
    };
  }

  async logout(req: AuthRequest, res: Response): Promise<void> {
    const actorId = req.session?.userId ?? null;
    await destroySession(req);
    res.clearCookie('wellness.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHardenedRuntimeEnv(process.env.NODE_ENV),
      path: '/',
    });
    if (actorId) {
      await this.audit.record({ actorId, targetUserId: actorId, action: 'logout', req });
    }
  }

  async changePassword(req: AuthRequest, body: ChangePasswordDto) {
    const actor = req.actor!;
    if (body.newPassword === body.currentPassword) {
      throw new BadRequestException('Kata sandi baru harus berbeda dari kata sandi saat ini');
    }
    const found = await this.db.query<{
      email: string;
      full_name: string;
      password_hash: string;
      password_change_required: boolean;
    }>(
      'SELECT email, full_name, password_hash, password_change_required FROM app_users WHERE id = $1 AND disabled_at IS NULL',
      [actor.id],
    );
    const user = found.rows[0];
    if (!user) {
      throw new ForbiddenException('Permintaan tidak dapat diproses');
    }

    const email = user.email.trim().toLowerCase();
    if (await this.checkEmailLock(email)) {
      await this.audit.record({
        actorId: actor.id,
        targetUserId: actor.id,
        action: 'change_password_locked',
        reason: 'Percobaan ganti kata sandi dikunci sementara akibat kegagalan berulang',
        resourceType: 'app_user',
        resourceId: actor.id,
        req,
      });
      throw new HttpException(
        'Terlalu banyak percobaan gagal. Silakan tunggu 15 menit dan coba lagi.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (!(await verifyPassword(body.currentPassword, user.password_hash))) {
      const failure = await this.recordLoginFailure(email);
      await this.audit.record({
        actorId: actor.id,
        targetUserId: actor.id,
        action: failure.locked ? 'change_password_locked' : 'change_password_failed',
        resourceType: 'app_user',
        resourceId: actor.id,
        metadata: { failedCount: failure.failedCount },
        req,
      });
      throw new ForbiddenException('Kata sandi saat ini salah');
    }

    const nextHash = await hashPassword(body.newPassword);
    await this.db.transaction(async (client) => {
      await client.query(
        `UPDATE app_users
         SET password_hash = $1, password_change_required = false, temporary_password_expires_at = NULL, updated_at = now()
         WHERE id = $2`,
        [nextHash, actor.id],
      );
      await client.query(
        'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
        [actor.id],
      );
      await client.query('DELETE FROM auth_login_attempts WHERE email = $1', [email]);
    });
    await regenerateSession(req);
    req.session.userId = actor.id;
    req.session.createdAt = Date.now();
    await this.db.query(`DELETE FROM "session" WHERE sess->>'userId' = $1 AND sid <> $2`, [actor.id, req.sessionID]);
    await this.audit.record({
      actorId: actor.id,
      targetUserId: actor.id,
      action: 'change_password',
      resourceType: 'app_user',
      resourceId: actor.id,
      metadata: { role: actor.role, wasForced: Boolean(user.password_change_required) },
      req,
    });

    if (this.mail) {
      const mailService = this.mail;
      const changedAt = new Date();
      void this.db
        .query<{ name: string; timezone: string }>(
          "SELECT coalesce(name, 'Wellness Studio') AS name, coalesce(timezone, 'Asia/Makassar') AS timezone FROM studio WHERE id = 1",
        )
        .then((studioRes) => {
          const studioName = studioRes.rows[0]?.name || 'Wellness Studio';
          const timezone = studioRes.rows[0]?.timezone || 'Asia/Makassar';
          return mailService.sendPasswordChanged({
            to: email,
            fullName: user.full_name,
            studioName,
            changedAt,
            timezone,
          });
        })
        .catch(() => undefined);
    }

    return { changed: true };
  }
}
