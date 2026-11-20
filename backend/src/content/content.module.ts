import { Module } from '@nestjs/common';
import { AdminContentController } from './controllers/admin-content.controller';
import { PublicMediaController } from './controllers/public-media.controller';
import { MediaService } from './services/media.service';
import { AdminSiteController, PublicSiteController } from './site.controller';
import { SiteService } from './site.service';

@Module({
  controllers: [AdminContentController, PublicMediaController, AdminSiteController, PublicSiteController],
  providers: [SiteService, MediaService],
})
export class ContentModule {}
