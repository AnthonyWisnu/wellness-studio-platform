import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import type { AuthRequest } from '../../shared/security';
import {
  deleteMediaFile,
  detectRasterImage,
  maxBytes,
  readMediaFile,
  writeMediaFile,
  type Upload,
} from '../../shared/media-storage';

@Injectable()
export class MediaService {
  private readonly audit: AuditService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
  ) {
    this.audit = audit ?? new AuditService(db);
  }

  async readPublicImage(id: string) {
    const found = await this.db.query<{ storage_path: string; mime_type: string }>(
      "SELECT storage_path, mime_type FROM media_assets WHERE id = $1 AND purpose = 'public'",
      [id],
    );
    if (!found.rows[0]) throw new NotFoundException('Gambar tidak ditemukan');
    const bytes = await readMediaFile(found.rows[0].storage_path);
    return { mimeType: found.rows[0].mime_type, bytes };
  }

  async listPublicMedia() {
    return (
      await this.db.query(
        `SELECT a.id, a.filename, a.mime_type AS "mimeType", a.byte_size AS "byteSize", a.created_at AS "createdAt",
                (s.logo_media_id = a.id
                  OR s.hero_media_id = a.id
                  OR EXISTS(SELECT 1 FROM studio_gallery g WHERE g.studio_id = 1 AND g.media_id = a.id)
                  OR EXISTS(SELECT 1 FROM site_content_media cm WHERE cm.media_id = a.id)
                  OR EXISTS(SELECT 1 FROM community_events ce WHERE ce.banner_media_id = a.id)) AS used
         FROM media_assets a
         CROSS JOIN studio s
         WHERE s.id = 1 AND a.purpose = 'public'
         ORDER BY a.created_at DESC`,
      )
    ).rows.map((row) => ({ ...row, url: `/api/v1/public/media/${row.id}` }));
  }

  async uploadPublicMedia(adminId: string, file?: Upload) {
    if (!file || file.size < 1 || file.size > maxBytes) {
      throw new BadRequestException('Gambar wajib ada dan maksimal 5 MB');
    }
    const detected = detectRasterImage(file);
    if (!detected) {
      throw new BadRequestException('Hanya gambar JPG, PNG, atau WebP yang valid');
    }
    const id = randomUUID();
    const storagePath = `${id}.${detected.extension}`;
    const originalName = file.originalname.replace(/[\\/]/g, '_').slice(0, 255) || storagePath;
    await writeMediaFile(storagePath, file.buffer);
    try {
      await this.db.query(
        "INSERT INTO media_assets (id, filename, mime_type, byte_size, storage_path, purpose, uploaded_by) VALUES ($1, $2, $3, $4, $5, 'public', $6)",
        [id, originalName, detected.mime, file.size, storagePath, adminId],
      );
    } catch (error) {
      await deleteMediaFile(storagePath).catch(() => undefined);
      throw error;
    }
    return {
      id,
      filename: originalName,
      mimeType: detected.mime,
      byteSize: file.size,
      url: `/api/v1/public/media/${id}`,
      used: false,
    };
  }

  async removePublicMedia(id: string, actorId?: string, req?: AuthRequest) {
    let storagePath: string;
    try {
      storagePath = await this.db.transaction(async (client) => {
        const found = await client.query<{ storage_path: string; filename?: string }>(
          "SELECT storage_path, filename FROM media_assets WHERE id = $1 AND purpose = 'public' FOR UPDATE",
          [id],
        );
        if (!found.rows[0]) throw new NotFoundException('Gambar tidak ditemukan');
        const used = await client.query(
          `SELECT 1 FROM studio WHERE logo_media_id = $1 OR hero_media_id = $1
           UNION ALL SELECT 1 FROM studio_gallery WHERE media_id = $1
           UNION ALL SELECT 1 FROM site_content_media WHERE media_id = $1
           UNION ALL SELECT 1 FROM community_events WHERE banner_media_id = $1
           LIMIT 1`,
          [id],
        );
        if (used.rowCount) {
          throw new ConflictException('Gambar masih digunakan oleh konten publik atau banner event');
        }
        await client.query("DELETE FROM media_assets WHERE id = $1 AND purpose = 'public'", [id]);
        await this.audit.record(
          {
            actorId: actorId ?? null,
            action: 'delete_public_media',
            resourceType: 'media_asset',
            resourceId: id,
            metadata: found.rows[0].filename ? { filename: found.rows[0].filename } : undefined,
            req,
          },
          client,
        );
        return found.rows[0].storage_path;
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23503') {
        throw new ConflictException('Gambar masih digunakan oleh konten publik atau banner event');
      }
      throw error;
    }
    await deleteMediaFile(storagePath);
    return { deleted: true };
  }
}
