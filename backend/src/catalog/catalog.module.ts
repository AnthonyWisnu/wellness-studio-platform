import { Module } from '@nestjs/common';
import { BookingModule } from '../booking/booking.module';
import { AdminController } from './controllers/admin-catalog.controller';
import { CatalogAdminService } from './services/catalog-admin.service';
import { ExecutiveMetricsService } from './services/executive-metrics.service';
import { PublicController } from './public';

@Module({
  imports: [BookingModule],
  controllers: [PublicController, AdminController],
  providers: [CatalogAdminService, ExecutiveMetricsService],
})
export class CatalogModule {}
