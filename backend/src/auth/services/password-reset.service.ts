import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { hashPassword, type AuthRequest } from '../../shared/security';
import { MailService, resolvePublicAppUrl } from '../../mail/mail.service';
import { isCompromisedDemoHash } from '../utils/demo-credentials';

export const DEFAULT_PASSWORD_RESET_TTL_MINUTES = 30;
export const FORGOT_PASSWORD_MIN_RESPONSE_MS = 60;
export const FORGOT_PASSWORD_GENERIC_MESSAGE =
  'Jika email tersebut terdaftar dan aktif, tautan pengaturan ulang kata sandi telah dikirim.';

function waitMinimumResponseTime(startedAt: number, minMs = FORGOT_PASSWORD_MIN_RESPONSE_MS): Promise<void> {
  const remaining = minMs - (Date.now() - startedAt);
  if (remaining <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, remaining));
}

export function getPasswordResetTtlMinutes(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.PASSWORD_RESET_TTL_MINUTES?.trim();
  if (!raw) return DEFAULT_PASSWORD_RESET_TTL_MINUTES;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 5 || parsed > 120) {
    return DEFAULT_PASSWORD_RESET_TTL_MINUTES;
  }
  return parsed;
}

export function hashResetToken(rawToken: string): string {
  return createHash('sha256').update(rawToken.trim()).digest('hex');
}

@Injectable()
export class PasswordResetService {
  private readonly audit: AuditService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
    @Optional() private readonly mail?: MailService,
  ) {
    this.audit = audit ?? new AuditService(db);
  }

  /**
   * Memulai permintaan lupa kata sandi mandiri.
   * Respons selalu generik (anti-enumerasi email) terlepas dari status akun atau pengiriman email.
   */
  async requestReset(rawEmail: string, req: AuthRequest): Promise<{ message: string }> {
    const startedAt = Date.now();
    try {
      const email = rawEmail.trim().toLowerCase();
      const userRes = await this.db.query<{
        id: string;
        full_name: string;
        password_hash: string;
        disabled_at: Date | null;
      }>(
        'SELECT id, full_name, password_hash, disabled_at FROM app_users WHERE email = $1',
        [email],
      );
      const user = userRes.rows[0];
      if (!user || user.disabled_at || isCompromisedDemoHash(user.password_hash)) {
        return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
      }

      // Cooldown ringan 60 detik per akun agar kotak masuk tidak dibanjiri permintaan ganda.
      const recent = await this.db.query(
        `SELECT 1 FROM password_reset_tokens
         WHERE user_id = $1 AND used_at IS NULL AND created_at > now() - interval '60 seconds'
         LIMIT 1`,
        [user.id],
      );
      if (recent.rowCount) {
        return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
      }

      const rawToken = randomBytes(32).toString('base64url');
      const tokenHash = hashResetToken(rawToken);
      const ttlMinutes = getPasswordResetTtlMinutes();
      const ip = typeof req.ip === 'string' ? req.ip.slice(0, 64) : null;

      await this.db.transaction(async (client) => {
        await client.query(
          'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
          [user.id],
        );
        await client.query(
          `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, requested_ip)
           VALUES ($1, $2, now() + ($3::int * interval '1 minute'), $4)`,
          [user.id, tokenHash, ttlMinutes, ip],
        );
        await this.audit.record(
          {
            targetUserId: user.id,
            action: 'password_reset_requested',
            resourceType: 'app_user',
            resourceId: user.id,
            metadata: { ttlMinutes },
            req,
          },
          client,
        );
      });

      const studioRes = await this.db.query<{ name: string }>(
        "SELECT coalesce(name, 'Wellness Studio') AS name FROM studio WHERE id = 1",
      );
      const studioName = studioRes.rows[0]?.name || 'Wellness Studio';
      const resetUrl = `${resolvePublicAppUrl()}/reset-sandi?token=${encodeURIComponent(rawToken)}`;

      // Pengiriman email dijalankan non-blocking agar latensi SMTP/API tidak menjadi timing oracle.
      if (this.mail) {
        const mailService = this.mail;
        void Promise.resolve()
          .then(() =>
            mailService.sendPasswordReset({
              to: email,
              fullName: user.full_name,
              studioName,
              resetUrl,
              ttlMinutes,
            }),
          )
          .catch(() => undefined);
      }

      return { message: FORGOT_PASSWORD_GENERIC_MESSAGE };
    } finally {
      await waitMinimumResponseTime(startedAt);
    }
  }

  /**
   * Menyelesaikan reset kata sandi dengan token sekali pakai, mencabut seluruh sesi lama,
   * dan menghapus kunci login brute-force akun tersebut.
   */
  async completeReset(
    rawToken: string,
    newPassword: string,
    req: AuthRequest,
  ): Promise<{ reset: true; message: string }> {
    const trimmed = rawToken.trim();
    if (trimmed.length < 32 || trimmed.length > 256) {
      throw new BadRequestException('Tautan pengaturan ulang kata sandi tidak valid atau sudah kedaluwarsa');
    }
    const tokenHash = hashResetToken(trimmed);

    // Pemeriksaan cepat sebelum memakan CPU scrypt pada token tidak valid/kedaluwarsa
    const probe = await this.db.query<{ id: string }>(
      'SELECT id FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()',
      [tokenHash],
    );
    if (!probe.rows[0]) {
      throw new BadRequestException('Tautan pengaturan ulang kata sandi tidak valid atau sudah kedaluwarsa');
    }

    const nextHash = await hashPassword(newPassword);

    await this.db.transaction(async (client) => {
      const claimed = await client.query<{ user_id: string }>(
        `UPDATE password_reset_tokens
         SET used_at = now()
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
         RETURNING user_id`,
        [tokenHash],
      );
      if (!claimed.rows[0]) {
        throw new BadRequestException('Tautan pengaturan ulang kata sandi tidak valid atau sudah kedaluwarsa');
      }
      const userId = claimed.rows[0].user_id;

      const user = await client.query<{ id: string; email: string; disabled_at: Date | null }>(
        'SELECT id, email, disabled_at FROM app_users WHERE id = $1 FOR UPDATE',
        [userId],
      );
      if (!user.rows[0] || user.rows[0].disabled_at) {
        throw new BadRequestException('Akun tidak aktif atau tidak ditemukan');
      }

      await client.query(
        `UPDATE app_users
         SET password_hash = $1,
             password_change_required = false,
             temporary_password_expires_at = NULL,
             updated_at = now()
         WHERE id = $2`,
        [nextHash, userId],
      );
      await client.query(`DELETE FROM "session" WHERE sess->>'userId' = $1`, [userId]);
      await client.query('DELETE FROM auth_login_attempts WHERE email = $1', [user.rows[0].email]);
      await client.query(
        'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
        [userId],
      );
      await this.audit.record(
        {
          actorId: userId,
          targetUserId: userId,
          action: 'password_reset_completed',
          resourceType: 'app_user',
          resourceId: userId,
          req,
        },
        client,
      );
    });

    return {
      reset: true,
      message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
    };
  }
}
