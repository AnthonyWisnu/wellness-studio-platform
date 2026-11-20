import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Db } from './db';

/**
 * Endpoint pemeriksaan kesehatan layanan untuk Docker HEALTHCHECK, Nginx, dan pemantauan uptime.
 * Tidak membocorkan versi aplikasi, nama database, maupun detail kesalahan internal.
 */
@ApiTags('healthz')
@Controller('healthz')
export class HealthCheckController {
  constructor(private readonly db: Db) {}

  @Get()
  @SkipThrottle()
  async check() {
    try {
      await this.db.query('SELECT 1');
      return { status: 'ok' };
    } catch {
      throw new ServiceUnavailableException('Layanan sementara tidak tersedia');
    }
  }
}
