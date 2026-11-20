import { Global, Module } from '@nestjs/common';
import { Db } from './db';
import { SessionGuard } from './security';
import { AuditService } from './audit.service';
import { HealthCheckController } from './health-check.controller';
import { StudioSettingsService } from './studio-settings.service';

@Global()
@Module({
  controllers: [HealthCheckController],
  providers: [Db, SessionGuard, AuditService, StudioSettingsService],
  exports: [Db, SessionGuard, AuditService, StudioSettingsService],
})
export class SharedModule {}
