import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsString, Length } from 'class-validator';
import { AuthRequest, assertRole, SessionGuard } from '../../shared/security';
import type { Upload } from '../../shared/media-storage';
import { TrimString } from '../../shared/validators/input-helpers';
import { ProfileService } from '../services/profile.service';

export class ProfileDto {
  @TrimString()
  @IsString()
  @Length(2, 100)
  fullName!: string;
}

@ApiTags('me')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('me')
export class MeController {
  constructor(private readonly profiles: ProfileService) {}

  @Get()
  profile(@Req() req: AuthRequest) {
    return this.profiles.readProfile(req.actor!);
  }

  @Patch()
  edit(@Req() req: AuthRequest, @Body() body: ProfileDto) {
    return this.profiles.updateFullName(req.actor!.id, body.fullName);
  }

  @Post('avatar')
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, required: ['file'] },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  uploadAvatar(@Req() req: AuthRequest, @UploadedFile() file?: Upload) {
    return this.profiles.uploadAvatar(req.actor!, file);
  }

  @Delete('avatar')
  deleteAvatar(@Req() req: AuthRequest) {
    return this.profiles.deleteAvatar(req.actor!);
  }

  @Get('membership')
  membership(@Req() req: AuthRequest) {
    return this.profiles.getMembershipSummary(assertRole(req, 'customer').id);
  }
}
