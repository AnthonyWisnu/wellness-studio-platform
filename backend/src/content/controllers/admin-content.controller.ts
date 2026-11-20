import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsOptional, IsString, IsUUID, Length } from 'class-validator';
import { Db } from '../../shared/db';
import { StudioSettingsService } from '../../shared/studio-settings.service';
import { AuthRequest, assertPermission, SessionGuard } from '../../shared/security';
import { maxBytes, type Upload } from '../../shared/media-storage';
import { SiteService } from '../site.service';
import { MediaService } from '../services/media.service';

export class ContentDto {
  @ApiProperty() @IsString() @Length(2, 120) name!: string;
  @ApiProperty() @IsString() @Length(0, 3000) description!: string;
  @ApiProperty() @IsString() @Length(0, 500) address!: string;
  @ApiProperty() @IsString() @Length(0, 160) heroTitle!: string;
  @ApiProperty() @IsString() @Length(0, 300) heroSubtitle!: string;
  @ApiProperty({ nullable: true, format: 'uuid' }) @IsOptional() @IsUUID() logoMediaId!: string | null;
  @ApiProperty({ nullable: true, format: 'uuid' }) @IsOptional() @IsUUID() heroMediaId!: string | null;
  @ApiProperty({ type: [String], format: 'uuid' }) @IsArray() @ArrayMaxSize(12) @IsUUID('4', { each: true }) galleryMediaIds!: string[];
  @ApiPropertyOptional({ example: 'WEL' }) @IsOptional() @IsString() @Length(2, 6) bookingCodePrefix?: string;
}

@ApiTags('admin content')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('admin')
export class AdminContentController {
  constructor(
    private readonly db: Db,
    private readonly site: SiteService,
    private readonly media: MediaService,
    private readonly studioSettings: StudioSettingsService,
  ) {}

  @Get('content')
  async content(@Req() req: AuthRequest) {
    assertPermission(req, 'studio_content');
    const studio = (
      await this.db.query(
        `SELECT name, description, address, hero_title AS "heroTitle", hero_subtitle AS "heroSubtitle",
                logo_media_id AS "logoMediaId", hero_media_id AS "heroMediaId"
         FROM studio WHERE id = 1`,
      )
    ).rows[0];
    const bookingCodePrefix = await this.studioSettings.getBookingCodePrefix();
    const gallery = await this.db.query<{ media_id: string }>(
      'SELECT media_id FROM studio_gallery WHERE studio_id = 1 ORDER BY position',
    );
    return { ...studio, bookingCodePrefix, galleryMediaIds: gallery.rows.map((row) => row.media_id) };
  }

  @Put('content')
  async update(@Req() req: AuthRequest, @Body() body: ContentDto) {
    const admin = assertPermission(req, 'studio_content');
    if (new Set(body.galleryMediaIds).size !== body.galleryMediaIds.length) {
      throw new BadRequestException('Foto galeri tidak boleh diulang');
    }
    if (body.bookingCodePrefix) {
      await this.studioSettings.updateBookingCodePrefix(body.bookingCodePrefix);
    }
    const current = await this.site.draft();
    const document = current.document;
    document.profile = {
      name: body.name,
      description: body.description,
      address: body.address,
      logoMediaId: body.logoMediaId,
      heroMediaId: body.heroMediaId,
      galleryMediaIds: body.galleryMediaIds,
    };
    const hero = document.pages.home.find((section) => section.type === 'hero')!;
    hero.title = body.heroTitle;
    hero.body = body.heroSubtitle;
    const saved = await this.site.save(document, current.draftVersion);
    await this.site.publish(saved.draftVersion, admin.id);
    return this.content(req);
  }

  @Get('media')
  listMedia(@Req() req: AuthRequest) {
    assertPermission(req, 'studio_content');
    return this.media.listPublicMedia();
  }

  @Post('media')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, required: ['file'] },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: maxBytes, files: 1 } }))
  upload(@Req() req: AuthRequest, @UploadedFile() file?: Upload) {
    const admin = assertPermission(req, 'studio_content');
    return this.media.uploadPublicMedia(admin.id, file);
  }

  @Delete('media/:id')
  remove(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    assertPermission(req, 'studio_content');
    return this.media.removePublicMedia(id);
  }
}
