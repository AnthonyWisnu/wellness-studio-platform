import { BadRequestException, Body, Controller, Delete, Get, Injectable, Put, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Equals, IsBoolean, IsString, Length } from 'class-validator';
import { Db } from '../shared/db';
import { AuthRequest, assertRole, SessionGuard } from '../shared/security';
import { readActiveConsentVersions } from '../legal/legal.service';
import { readPolicyHealthRetentionDays } from '../shared/studio-settings.service';
import { decryptHealth, encryptHealth } from './health-crypto';

class HealthDto {
  @ApiProperty({ description: 'Catatan sederhana yang relevan untuk kelas.', maxLength: 2000 })
  @IsString()
  @Length(1, 2000)
  note!: string;
  @ApiProperty({ example: true, description: 'Persetujuan jelas pelanggan sebelum data kesehatan disimpan.' })
  @IsBoolean()
  @Equals(true)
  consent!: boolean;
}

@Injectable()
export class HealthService {
  constructor(private readonly db: Db) {}

  async read(customerId: string) {
    const found = await this.db.query<{
      note: string;
      consentedAt: Date;
      consentVersion: string;
      updatedAt: Date;
    }>(
      'SELECT note,consented_at AS "consentedAt",consent_version AS "consentVersion",updated_at AS "updatedAt" FROM health_profiles WHERE customer_id=$1',
      [customerId],
    );
    const row = found.rows[0];
    return row
      ? { ...row, note: decryptHealth(row.note, customerId) }
      : { note: null, consentedAt: null, consentVersion: null, updatedAt: null };
  }

  async save(customerId: string, note: string, req?: AuthRequest) {
    const cleaned = note.trim();
    if (!cleaned || cleaned.length > 2000) {
      throw new BadRequestException('Catatan kesehatan harus 1-2000 karakter');
    }
    const encrypted = encryptHealth(cleaned, customerId);
    const ip = req?.ip ? String(req.ip).slice(0, 64) : null;
    const ua = typeof req?.headers?.['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : null;
    await this.db.transaction(async (client) => {
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [customerId]);
      const timestamp = await client.query<{ at: Date }>('SELECT clock_timestamp() AS at');
      const at = timestamp.rows[0].at;
      const consentVersions = await readActiveConsentVersions(client);
      await client.query(
        `INSERT INTO health_profiles (customer_id,note,consented_at,consent_version,updated_at)
         VALUES ($1,$2,$3,$4,$3)
         ON CONFLICT (customer_id) DO UPDATE
           SET note=$2,consented_at=$3,consent_version=$4,updated_at=$3`,
        [customerId, encrypted, at, consentVersions.health_data],
      );
      await client.query('INSERT INTO health_profile_revisions (customer_id,note,recorded_at) VALUES ($1,$2,$3)', [
        customerId,
        encrypted,
        at,
      ]);
      await client.query(
        `INSERT INTO user_consents (user_id, document_type, document_version, ip_address, user_agent)
         VALUES ($1, 'health_data', $2, $3, $4)`,
        [customerId, consentVersions.health_data, ip, ua],
      );
    });
    return this.read(customerId);
  }

  async remove(customerId: string) {
    await this.db.transaction(async (client) => {
      await client.query('SELECT id FROM app_users WHERE id=$1 FOR UPDATE', [customerId]);
      await client.query('DELETE FROM health_snapshots WHERE customer_id=$1', [customerId]);
      await client.query('DELETE FROM health_profile_revisions WHERE customer_id=$1', [customerId]);
      await client.query('DELETE FROM health_profiles WHERE customer_id=$1', [customerId]);
    });
    return { deleted: true };
  }

  /**
   * Menghapus snapshot catatan kesehatan melewati delete_after (default 90 hari setelah kelas)
   * dan membersihkan revisi profil kesehatan kedaluwarsa yang tidak lagi aktif.
   * Terpisah sepenuhnya dari retensi data transaksi keuangan.
   */
  async cleanup() {
    const retentionDays = await readPolicyHealthRetentionDays(this.db);
    await this.db.query('DELETE FROM health_snapshots WHERE delete_after <= now()');
    await this.db.query(
      `DELETE FROM health_profile_revisions r
       WHERE r.recorded_at < now() - ($1::int * interval '1 day')
         AND NOT EXISTS (
           SELECT 1 FROM health_profiles hp
           WHERE hp.customer_id = r.customer_id
             AND r.id = (
               SELECT latest.id FROM health_profile_revisions latest
               WHERE latest.customer_id = r.customer_id
               ORDER BY latest.recorded_at DESC, latest.id DESC
               LIMIT 1
             )
         )`,
      [retentionDays],
    );
  }
}

@ApiTags('health')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('me/health')
export class HealthController {
  constructor(private readonly health: HealthService) {}
  @Get()
  read(@Req() req: AuthRequest) {
    return this.health.read(assertRole(req, 'customer').id);
  }
  @Put()
  save(@Req() req: AuthRequest, @Body() body: HealthDto) {
    return this.health.save(assertRole(req, 'customer').id, body.note, req);
  }
  @Delete()
  remove(@Req() req: AuthRequest) {
    return this.health.remove(assertRole(req, 'customer').id);
  }
}
