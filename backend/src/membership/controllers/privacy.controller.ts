import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthRequest, assertRole, SessionGuard } from '../../shared/security';
import { DeleteAccountDto } from '../dto/privacy.dto';
import { PrivacyService } from '../services/privacy.service';

@ApiTags('privacy')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('me/privacy')
export class PrivacyController {
  constructor(private readonly privacy: PrivacyService) {}

  @Get('export')
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  exportMyData(@Req() req: AuthRequest) {
    return this.privacy.exportCustomerData(assertRole(req, 'customer'), req);
  }

  @Post('delete-account')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60 * 60_000 } })
  deleteAccount(
    @Req() req: AuthRequest,
    @Res({ passthrough: true }) res: Response,
    @Body() body: DeleteAccountDto,
  ) {
    return this.privacy.deleteCustomerAccount(assertRole(req, 'customer'), body, req, res);
  }
}
