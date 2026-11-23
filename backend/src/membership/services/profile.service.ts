import { randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Db } from '../../shared/db';
import type { Actor } from '../../shared/security';
import {
  deleteMediaFile,
  detectRasterImage,
  readMediaFile,
  writeMediaFile,
  type Upload,
} from '../../shared/media-storage';
import { monthlyQuota, type DateRange } from '../quota';

@Injectable()
export class ProfileService {
  constructor(private readonly db: Db) {}

  readProfile(actor: Actor) {
    const avatarUrl = actor.avatar_media_id ? `/api/v1/media/avatars/${actor.avatar_media_id}` : null;
    return {
      id: actor.id,
      email: actor.email,
      fullName: actor.full_name,
      role: actor.role,
      permissions: actor.permissions ?? [],
      passwordChangeRequired: actor.password_change_required,
      avatarMediaId: actor.avatar_media_id ?? null,
      avatarUrl,
    };
  }

  async updateFullName(actorId: string, fullName: string) {
    const cleaned = fullName.trim();
    if (cleaned.length < 2 || cleaned.length > 100) {
      throw new BadRequestException('Nama lengkap harus 2-100 karakter');
    }
    await this.db.query('UPDATE app_users SET full_name=$1,updated_at=now() WHERE id=$2', [cleaned, actorId]);
    return { fullName: cleaned };
  }

  async uploadAvatar(actor: Actor, file?: Upload) {
    if (!file || file.size < 1 || file.size > 2 * 1024 * 1024) {
      throw new BadRequestException('Foto profil wajib ada dan maksimal 2 MB');
    }
    const detected = detectRasterImage(file);
    if (!detected) {
      throw new BadRequestException('Hanya gambar JPG, PNG, atau WebP yang didukung');
    }
    const id = randomUUID();
    const storagePath = `avatar-${id}.${detected.extension}`;
    const originalName = file.originalname.replace(/[\\/]/g, '_').slice(0, 255) || storagePath;
    await writeMediaFile(storagePath, file.buffer);
    let oldStoragePath: string | null = null;
    try {
      oldStoragePath = await this.db.transaction(async (client) => {
        const currentUser = await client.query<{ avatar_media_id: string | null }>(
          'SELECT avatar_media_id FROM app_users WHERE id=$1 FOR UPDATE',
          [actor.id],
        );
        const oldAvatarId = currentUser.rows[0]?.avatar_media_id ?? null;
        await client.query(
          "INSERT INTO media_assets (id, filename, mime_type, byte_size, storage_path, uploaded_by, purpose) VALUES ($1,$2,$3,$4,$5,$6,'avatar')",
          [id, originalName, detected.mime, file.size, storagePath, actor.id],
        );
        await client.query('UPDATE app_users SET avatar_media_id=$1, updated_at=now() WHERE id=$2', [id, actor.id]);
        if (oldAvatarId) {
          const oldMedia = await client.query<{ storage_path: string }>(
            "SELECT storage_path FROM media_assets WHERE id=$1 AND purpose='avatar'",
            [oldAvatarId],
          );
          await client.query("DELETE FROM media_assets WHERE id=$1 AND purpose='avatar'", [oldAvatarId]);
          return oldMedia.rows[0]?.storage_path ?? null;
        }
        return null;
      });
    } catch (error) {
      await deleteMediaFile(storagePath).catch(() => undefined);
      throw error;
    }
    if (oldStoragePath) await deleteMediaFile(oldStoragePath).catch(() => undefined);
    actor.avatar_media_id = id;
    return { avatarMediaId: id, avatarUrl: `/api/v1/media/avatars/${id}` };
  }

  async deleteAvatar(actor: Actor) {
    const oldStoragePath = await this.db.transaction(async (client) => {
      const currentUser = await client.query<{ avatar_media_id: string | null }>(
        'SELECT avatar_media_id FROM app_users WHERE id=$1 FOR UPDATE',
        [actor.id],
      );
      const oldAvatarId = currentUser.rows[0]?.avatar_media_id ?? null;
      await client.query('UPDATE app_users SET avatar_media_id=NULL, updated_at=now() WHERE id=$1', [actor.id]);
      if (oldAvatarId) {
        const oldMedia = await client.query<{ storage_path: string }>(
          "SELECT storage_path FROM media_assets WHERE id=$1 AND purpose='avatar'",
          [oldAvatarId],
        );
        await client.query("DELETE FROM media_assets WHERE id=$1 AND purpose='avatar'", [oldAvatarId]);
        return oldMedia.rows[0]?.storage_path ?? null;
      }
      return null;
    });
    if (oldStoragePath) await deleteMediaFile(oldStoragePath).catch(() => undefined);
    actor.avatar_media_id = null;
    return { deleted: true };
  }

  async getMembershipSummary(customerId: string) {
    const ranges = await this.db.query<DateRange>(
      'SELECT starts_on::text,ends_on::text FROM memberships WHERE customer_id=$1 ORDER BY starts_on',
      [customerId],
    );
    const policy = await this.db.query<{ monthly_class_quota: number; timezone: string }>(
      'SELECT p.monthly_class_quota,s.timezone FROM studio_policy p JOIN studio s ON s.id=p.studio_id WHERE s.id=1',
    );
    const months = new Set<string>();
    for (const range of ranges.rows) {
      const cursor = new Date(`${range.starts_on.slice(0, 7)}-01T00:00:00Z`);
      const last = range.ends_on.slice(0, 7);
      while (cursor.toISOString().slice(0, 7) <= last) {
        months.add(cursor.toISOString().slice(0, 7));
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      }
    }
    const quota = [];
    for (const month of [...months].sort()) {
      const used = await this.db.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM bookings b JOIN class_sessions s ON s.id=b.session_id
         WHERE b.customer_id=$1 AND b.source='quota' AND to_char(s.local_date,'YYYY-MM')=$2
           AND (b.status='confirmed' OR b.status='cancelled' AND b.quota_retained=true)`,
        [customerId, month],
      );
      quota.push({
        month,
        total: monthlyQuota(policy.rows[0].monthly_class_quota, month, ranges.rows),
        used: used.rows[0].count,
      });
    }
    return { ranges: ranges.rows, quota };
  }

  async readAuthorizedAvatar(actor: Actor, id: string) {
    const found = await this.db.query<{
      storage_path: string;
      mime_type: string;
      owner_id: string | null;
      uploaded_by: string;
    }>(
      `SELECT m.storage_path, m.mime_type, u.id AS owner_id, m.uploaded_by
       FROM media_assets m
       LEFT JOIN app_users u ON u.avatar_media_id = m.id
       WHERE m.id = $1 AND m.purpose = 'avatar'`,
      [id],
    );
    const row = found.rows[0];
    if (!row) throw new NotFoundException('Foto profil tidak ditemukan');

    const ownerId = row.owner_id ?? row.uploaded_by;
    const isOwner = ownerId === actor.id;
    const isFrontDeskOrSuperadmin =
      actor.role === 'superadmin' ||
      (actor.role === 'admin' && (actor.permissions ?? []).includes('front_desk'));

    let isAssignedCoach = false;
    if (!isOwner && !isFrontDeskOrSuperadmin && actor.role === 'coach') {
      const teaches = await this.db.query(
        `SELECT 1 FROM bookings b
         JOIN class_sessions s ON s.id = b.session_id
         WHERE b.customer_id = $1 AND s.coach_id = $2 AND b.status = 'confirmed'
         LIMIT 1`,
        [ownerId, actor.id],
      );
      isAssignedCoach = Boolean(teaches.rowCount);
    }

    if (!isOwner && !isFrontDeskOrSuperadmin && !isAssignedCoach) {
      throw new ForbiddenException('Akses ditolak');
    }

    const bytes = await readMediaFile(row.storage_path);
    return { mimeType: row.mime_type, bytes };
  }
}
