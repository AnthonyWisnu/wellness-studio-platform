import { BadRequestException, Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { randomUUID } from 'node:crypto';
import { AuthRequest, assertRole, SessionGuard } from '../shared/security';
import { AuditService } from '../shared/audit.service';
import { PaymentSettings } from './payment-settings';
import { isMidtransKeyValidForEnv, MidtransClient, resolveMidtransEnvironment } from './midtrans';

class PaymentSettingsDto {
  @ApiProperty({ example: 'G123456789' }) @IsString() @MaxLength(64) merchantId!: string;
  @ApiProperty({ example: 'Mid-client-example' })
  @IsString()
  @MaxLength(128)
  @Matches(/^(SB-)?Mid-client-[A-Za-z0-9._~-]+$/, { message: 'Format Client Key Midtrans tidak valid' })
  clientKey!: string;
  @ApiProperty({ writeOnly: true, example: 'SB-Mid-server-example~key' })
  @IsString()
  @MaxLength(128)
  @Matches(/^(SB-)?Mid-server-[A-Za-z0-9._~-]+$/, { message: 'Format Server Key Midtrans tidak valid' })
  serverKey!: string;
  @ApiPropertyOptional({ writeOnly: true, example: 'Mid-server-signature-secret' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  signatureKey?: string;
}

@ApiTags('admin payment settings') @ApiCookieAuth('wellness.sid') @UseGuards(SessionGuard)
@Controller('admin/payment-settings')
export class PaymentSettingsController {
  constructor(
    private readonly settings: PaymentSettings,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async read(@Req() req: AuthRequest) { assertRole(req, 'superadmin'); return this.settings.readPublic(); }

  @Put()
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  async save(@Req() req: AuthRequest, @Body() body: PaymentSettingsDto) {
    const admin = assertRole(req, 'superadmin');
    const environment = resolveMidtransEnvironment();
    const merchantId = body.merchantId.trim();
    const clientKey = body.clientKey.trim();
    const serverKey = body.serverKey.trim();
    const signatureKey = body.signatureKey?.trim() || undefined;
    if (!merchantId) {
      throw new BadRequestException('Merchant ID Midtrans wajib diisi');
    }
    if (!isMidtransKeyValidForEnv('client', clientKey, environment)) {
      throw new BadRequestException(
        environment === 'production'
          ? 'Client Key tidak valid untuk mode produksi (kunci Sandbox SB- ditolak)'
          : 'Client Key Midtrans tidak valid',
      );
    }
    if (!isMidtransKeyValidForEnv('server', serverKey, environment)) {
      throw new BadRequestException(
        environment === 'production'
          ? 'Server Key tidak valid untuk mode produksi (kunci Sandbox SB- ditolak)'
          : 'Server Key Midtrans tidak valid',
      );
    }
    if (signatureKey && !isMidtransKeyValidForEnv('signature', signatureKey, environment)) {
      throw new BadRequestException(
        environment === 'production'
          ? 'Signature Secret Key tidak valid untuk mode produksi (kunci Sandbox SB- ditolak)'
          : 'Signature Secret Key Midtrans tidak valid',
      );
    }
    await this.settings.save({ merchantId, clientKey, serverKey, signatureKey });
    await this.audit.record({
      actorId: admin.id,
      action: 'update_payment_settings',
      resourceType: 'payment_settings',
      resourceId: 'studio:1',
      metadata: { merchantId, environment, signatureKeyConfigured: Boolean(signatureKey) },
      req,
    });
    return this.settings.readPublic();
  }

  @Post('test')
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000 } })
  async test(@Req() req: AuthRequest) {
    assertRole(req, 'superadmin');
    const environment = resolveMidtransEnvironment();
    const { serverKey } = await this.settings.credentials();
    const orderId = `wellness-check-${randomUUID().slice(0, 8)}`;
    const result = await new MidtransClient(serverKey, environment).createSnapTransaction(orderId, 10000);
    return {
      environment,
      orderId,
      tokenReceived: Boolean(result.token),
      redirectHost: new URL(result.redirect_url).hostname,
    };
  }
}
