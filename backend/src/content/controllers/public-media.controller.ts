import { Controller, Get, Param, ParseUUIDPipe, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { setInlineImageSecurityHeaders } from '../../shared/media-storage';
import { MediaService } from '../services/media.service';

@ApiTags('public')
@Controller('public/media')
export class PublicMediaController {
  constructor(private readonly media: MediaService) {}

  @Get(':id')
  @SkipThrottle()
  async image(@Param('id', ParseUUIDPipe) id: string, @Res() response: Response) {
    const { mimeType, bytes } = await this.media.readPublicImage(id);
    setInlineImageSecurityHeaders(response, mimeType, 'public, max-age=86400, immutable');
    response.send(bytes);
  }
}
