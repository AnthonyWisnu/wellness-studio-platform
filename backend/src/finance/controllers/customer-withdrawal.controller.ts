import { Body, Controller, Get, Headers, Optional, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Db } from '../../shared/db';
import { AuditService } from '../../shared/audit.service';
import { AuthRequest, assertRole, SessionGuard } from '../../shared/security';
import { setInlineImageSecurityHeaders } from '../../shared/media-storage';
import { isPayoutEncryptionConfigured } from '../payout-crypto';
import { CreateWithdrawalDto } from '../dto/withdrawal.dto';
import { WithdrawalService } from '../services/withdrawal.service';

@ApiTags('customer wallet withdrawals')
@ApiCookieAuth('wellness.sid')
@UseGuards(SessionGuard)
@Controller('me/wallet')
export class CustomerWithdrawalController {
  private readonly service: WithdrawalService;

  constructor(
    db: Db,
    @Optional() audit?: AuditService,
    @Optional() withdrawalService?: WithdrawalService,
  ) {
    this.service = withdrawalService ?? new WithdrawalService(db, audit);
  }

  @Post('withdraw')
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000 } })
  @ApiHeader({ name: 'Idempotency-Key', required: true, description: 'Kunci unik 8-128 karakter untuk mencegah penarikan ganda.' })
  request(
    @Req() req: AuthRequest,
    @Body() body: CreateWithdrawalDto,
    @Headers('idempotency-key') idempotencyKey: string | undefined,
  ) {
    return this.service.requestWithdrawal(assertRole(req, 'customer'), body, idempotencyKey, req);
  }

  @Get('withdrawals/availability')
  availability(@Req() req: AuthRequest) {
    assertRole(req, 'customer');
    return { available: isPayoutEncryptionConfigured() };
  }

  @Get('withdrawals')
  list(@Req() req: AuthRequest) {
    return this.service.listCustomerWithdrawals(assertRole(req, 'customer').id);
  }

  @Get('withdrawals/:id/proof')
  async proof(
    @Req() req: AuthRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() response: Response,
  ) {
    const actor = assertRole(req, 'customer');
    const { mimeType, bytes } = await this.service.readProof(id, actor.id);
    setInlineImageSecurityHeaders(response, mimeType, 'private, no-store');
    response.send(bytes);
  }
}
