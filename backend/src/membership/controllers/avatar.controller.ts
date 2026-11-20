import { Controller, Get, Param, ParseUUIDPipe, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthRequest, SessionGuard } from '../../shared/security';
import { setInlineImageSecurityHeaders } from '../../shared/media-storage';
import { ProfileService } from '../services/profile.service';

/** Mengisolasi foto profil (avatar) di balik autentikasi sesi dan otorisasi peran/pemilik. */
@ApiTags('avatars')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('media/avatars')
export class AuthenticatedAvatarController {
  constructor(private readonly profiles: ProfileService) {}

  @Get(':id')
  async getAvatar(@Req() req: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Res() response: Response) {
    const { mimeType, bytes } = await this.profiles.readAuthorizedAvatar(req.actor!, id);
    setInlineImageSecurityHeaders(response, mimeType, 'private, no-store');
    response.send(bytes);
  }
}
