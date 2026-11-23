import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { escapeLike } from '../../shared/validators/input-helpers';
import { AuthRequest, hashPassword } from '../../shared/security';
import type { AccountFilter, AccountStatusDto, ResetPasswordDto, StaffDto, UpdateAccountProfileDto } from '../dto/auth.dto';
import type { UpdateStaffPermissionsDto } from '../dto/staff-permissions.dto';

@Injectable()
export class AdminAccountService {
  private readonly audit: AuditService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
  ) {
    this.audit = audit ?? new AuditService(db);
  }

  async listCoaches(filter: AccountFilter) {
    return (
      await this.db.query(
        `SELECT id, full_name AS "fullName"
         FROM app_users
         WHERE role = 'coach' AND disabled_at IS NULL
         ORDER BY id LIMIT $1 OFFSET $2`,
        [filter.limit ?? 20, ((filter.page ?? 1) - 1) * (filter.limit ?? 20)],
      )
    ).rows;
  }

  async listAccounts(filter: AccountFilter) {
    const cleanQ = filter.q?.trim() ? escapeLike(filter.q.trim()) : null;
    const cleanRole = filter.role?.trim() || null;
    const cleanPermission = filter.permission?.trim() || null;
    const found = await this.db.query(
      `SELECT id, email, full_name AS "fullName", role,
              COALESCE(permissions, '{}') AS permissions,
              password_change_required AS "passwordChangeRequired",
              disabled_at AS "disabledAt",
              anonymized_at AS "anonymizedAt",
              created_at AS "createdAt"
       FROM app_users
       WHERE ($1::text IS NULL OR email::text ILIKE '%'||$1||'%' ESCAPE '\\' OR full_name ILIKE '%'||$1||'%' ESCAPE '\\')
         AND (
           $2::text IS NULL
           OR role = $2
           OR ($2 = 'finance' AND role = 'admin' AND ('finance_reports' = ANY(COALESCE(permissions, '{}')) OR 'finance_payouts' = ANY(COALESCE(permissions, '{}'))))
         )
         AND ($3::text IS NULL OR (role = 'admin' AND $3 = ANY(COALESCE(permissions, '{}'))))
       ORDER BY created_at DESC LIMIT $4 OFFSET $5`,
      [cleanQ, cleanRole, cleanPermission, filter.limit ?? 20, ((filter.page ?? 1) - 1) * (filter.limit ?? 20)],
    );
    return found.rows;
  }

  async createStaff(admin: NonNullable<AuthRequest['actor']>, body: StaffDto, req: AuthRequest) {
    const allowedRoles = admin.role === 'superadmin' ? ['admin', 'coach', 'finance', 'superadmin'] : ['coach'];
    if (!allowedRoles.includes(body.role)) {
      throw new ForbiddenException('Peran staf tidak diizinkan untuk level akun Anda');
    }
    const hash = await hashPassword(body.password);
    const assignedRole = body.role === 'finance' ? 'admin' : body.role;
    const assignedPermissions =
      assignedRole === 'admin'
        ? Array.isArray(body.permissions)
          ? Array.from(new Set(body.permissions))
          : body.role === 'finance'
            ? ['finance_reports', 'finance_payouts']
            : []
        : [];
    try {
      return await this.db.transaction(async (client) => {
        const found = await client.query<{ id: string }>(
          `INSERT INTO app_users
            (email, full_name, role, password_hash, password_change_required, temporary_password_expires_at, permissions)
           VALUES ($1, $2, $3, $4, true, now() + interval '72 hours', $5)
           RETURNING id`,
          [body.email.trim().toLowerCase(), body.fullName.trim(), assignedRole, hash, assignedPermissions],
        );
        await this.audit.record(
          {
            actorId: admin.id,
            targetUserId: found.rows[0].id,
            action: 'create_staff',
            resourceType: 'app_user',
            resourceId: found.rows[0].id,
            metadata: { role: assignedRole, permissions: assignedPermissions },
            req,
          },
          client,
        );
        return { id: found.rows[0].id, role: assignedRole, permissions: assignedPermissions };
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') throw new ConflictException('Email sudah terdaftar');
      throw error;
    }
  }

  async updateStaffPermissions(
    adminId: string,
    id: string,
    body: UpdateStaffPermissionsDto,
    req: AuthRequest,
  ) {
    const target = await this.db.query<{ id: string; role: string; anonymized_at?: Date | null }>(
      'SELECT id, role, anonymized_at FROM app_users WHERE id = $1',
      [id],
    );
    if (!target.rows[0]) throw new NotFoundException('Akun staf tidak ditemukan');
    if (target.rows[0].anonymized_at) {
      throw new ConflictException('Akun telah dihapus dan dianonimkan secara permanen sesuai permintaan privasi');
    }
    if (target.rows[0].role !== 'admin') {
      throw new BadRequestException(
        'Pengaturan hak akses modular hanya dapat diterapkan pada akun staf dengan peran Admin',
      );
    }
    const cleanPermissions = Array.from(new Set(body.permissions));
    await this.db.query('UPDATE app_users SET permissions=$1, updated_at=now() WHERE id=$2', [cleanPermissions, id]);
    await this.audit.record({
      actorId: adminId,
      targetUserId: id,
      action: 'update_permissions',
      reason: cleanPermissions.join(','),
      resourceType: 'app_user',
      resourceId: id,
      metadata: { permissions: cleanPermissions },
      req,
    });
    return { id, permissions: cleanPermissions };
  }

  async updateAccountProfile(
    adminId: string,
    id: string,
    body: UpdateAccountProfileDto,
    req: AuthRequest,
  ) {
    const nextName = body.fullName.trim();
    const nextEmail = body.email.trim().toLowerCase();
    try {
      return await this.db.transaction(async (client) => {
        const target = await client.query<{
          id: string;
          full_name: string;
          email: string;
          role: string;
          anonymized_at?: Date | null;
        }>(
          'SELECT id, full_name, email, role, anonymized_at FROM app_users WHERE id = $1 FOR UPDATE',
          [id],
        );
        if (!target.rows[0]) throw new NotFoundException('Akun tidak ditemukan');
        if (target.rows[0].anonymized_at) {
          throw new ConflictException('Akun telah dihapus dan dianonimkan secara permanen sesuai permintaan privasi');
        }
        if (target.rows[0].role === 'superadmin' && target.rows[0].id !== adminId) {
          throw new ForbiddenException(
            'Profil akun Superadmin lain tidak dapat diubah melalui API web; gunakan CLI owner:provision di server',
          );
        }
        const emailChanged = target.rows[0].email.toLowerCase() !== nextEmail;
        const updated = await client.query<{ id: string; fullName: string; email: string; role: string }>(
          'UPDATE app_users SET full_name = $1, email = $2, updated_at = now() WHERE id = $3 RETURNING id, full_name AS "fullName", email, role',
          [nextName, nextEmail, id],
        );
        if (emailChanged) {
          await client.query(
            'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
            [id],
          );
          await client.query(`DELETE FROM "session" WHERE sess->>'userId' = $1`, [id]);
          await client.query('DELETE FROM auth_login_attempts WHERE email = $1', [target.rows[0].email]);
        }
        await this.audit.record(
          {
            actorId: adminId,
            targetUserId: id,
            action: 'update_account_profile',
            resourceType: 'app_user',
            resourceId: id,
            metadata: {
              previousName: target.rows[0].full_name,
              nextName,
              previousEmail: target.rows[0].email,
              nextEmail,
            },
            req,
          },
          client,
        );
        return updated.rows[0];
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new ConflictException('Email sudah digunakan oleh akun lain');
      }
      throw error;
    }
  }

  async updateAccountStatus(adminId: string, id: string, body: AccountStatusDto, req: AuthRequest) {
    if (id === adminId) {
      throw new ForbiddenException('Tidak dapat mengubah status aktif akun sendiri');
    }
    return this.db.transaction(async (client) => {
      const target = await client.query<{ id: string; role: string; anonymized_at?: Date | null }>(
        'SELECT id, role, anonymized_at FROM app_users WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!target.rows[0]) throw new NotFoundException('Akun tidak ditemukan');
      if (target.rows[0].anonymized_at) {
        throw new ConflictException('Akun telah dihapus dan dianonimkan secara permanen sesuai permintaan privasi');
      }
      if (target.rows[0].role === 'superadmin') {
        throw new ForbiddenException(
          'Status aktif akun Superadmin lain tidak dapat diubah melalui API web; gunakan CLI owner:provision di server',
        );
      }
      if (body.disabled && target.rows[0].role === 'coach') {
        const upcoming = await client.query(
          `SELECT 1 FROM class_sessions
           WHERE coach_id = $1 AND status = 'scheduled' AND ends_at > now()
           LIMIT 1`,
          [id],
        );
        if (upcoming.rowCount) {
          throw new ConflictException(
            'Pelatih masih memiliki sesi kelas terjadwal ke depan. Alihkan pelatih sesi tersebut terlebih dahulu sebelum menonaktifkan akun.',
          );
        }
      }
      await client.query(
        'UPDATE app_users SET disabled_at = CASE WHEN $1 THEN now() ELSE NULL END, updated_at = now() WHERE id = $2',
        [body.disabled, id],
      );
      if (body.disabled) {
        await client.query(`DELETE FROM "session" WHERE sess->>'userId' = $1`, [id]);
        await client.query(
          'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
          [id],
        );
      }
      await this.audit.record(
        {
          actorId: adminId,
          targetUserId: id,
          action: body.disabled ? 'disable_account' : 'enable_account',
          reason: body.reason?.trim() ?? null,
          resourceType: 'app_user',
          resourceId: id,
          metadata: { role: target.rows[0].role, disabled: body.disabled },
          req,
        },
        client,
      );
      return { id, disabled: body.disabled };
    });
  }

  async resetPassword(
    admin: NonNullable<AuthRequest['actor']>,
    id: string,
    body: ResetPasswordDto,
    req: AuthRequest,
  ) {
    if (id === admin.id) throw new ForbiddenException('Gunakan menu ganti kata sandi untuk akun sendiri');
    const temporaryPassword = randomBytes(18).toString('base64url');
    await this.db.transaction(async (client) => {
      const target = await client.query<{ role: string; email?: string; anonymized_at?: Date | null }>(
        'SELECT role, email, anonymized_at FROM app_users WHERE id=$1 FOR UPDATE',
        [id],
      );
      if (!target.rows[0]) throw new NotFoundException('Akun tidak ditemukan');
      if (target.rows[0].anonymized_at) {
        throw new ConflictException('Akun telah dihapus dan dianonimkan secara permanen sesuai permintaan privasi');
      }
      if (admin.role !== 'superadmin' && !['customer', 'coach'].includes(target.rows[0].role)) {
        throw new ForbiddenException('Anda tidak berhak mereset akun ini');
      }
      if (target.rows[0].role === 'superadmin') {
        throw new ForbiddenException(
          'Anda tidak berhak mereset akun Superadmin lain melalui API web; gunakan CLI owner:provision di server',
        );
      }
      const changed = await client.query(
        `UPDATE app_users
         SET password_hash=$1, password_change_required=true,
             temporary_password_expires_at=now() + interval '24 hours', updated_at=now()
         WHERE id=$2`,
        [await hashPassword(temporaryPassword), id],
      );
      if (!changed.rowCount) throw new ForbiddenException('Akun tidak ditemukan');
      await client.query(`DELETE FROM "session" WHERE sess->>'userId' = $1`, [id]);
      await client.query(
        'UPDATE password_reset_tokens SET used_at = now() WHERE user_id = $1 AND used_at IS NULL',
        [id],
      );
      if (target.rows[0].email) {
        await client.query('DELETE FROM auth_login_attempts WHERE email = $1', [target.rows[0].email]);
      }
      await this.audit.record(
        {
          actorId: admin.id,
          targetUserId: id,
          action: 'reset_password',
          reason: body.verificationNote.trim(),
          resourceType: 'app_user',
          resourceId: id,
          req,
        },
        client,
      );
    });
    return { temporaryPassword };
  }
}
