import { Body, Controller, Get, HttpCode, Optional, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Db } from '../../shared/db';
import { csrf } from '../../shared/csrf';
import { AuditService } from '../../shared/audit.service';
import { MailService } from '../../mail/mail.service';
import { AuthRequest, SessionGuard, validateSessionActor } from '../../shared/security';
import { ChangePasswordDto, CompletePasswordResetDto, ForgotPasswordDto, LoginDto, RegisterDto } from '../dto/auth.dto';
import { AuthService } from '../services/auth.service';
import { PasswordResetService } from '../services/password-reset.service';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly service: AuthService;
  private readonly passwordReset: PasswordResetService;

  constructor(
    private readonly db: Db,
    @Optional() audit?: AuditService,
    @Optional() authService?: AuthService,
    @Optional() passwordResetService?: PasswordResetService,
    @Optional() mail?: MailService,
  ) {
    this.service = authService ?? new AuthService(db, audit, mail);
    this.passwordReset = passwordResetService ?? new PasswordResetService(db, audit, mail);
  }

  @Get('session')
  @ApiOkResponse({
    description: 'Pemeriksaan ringan status sesi saat muat awal agar halaman tamu tidak menghasilkan 401 di konsol.',
  })
  async session(@Req() req: AuthRequest) {
    const result = await validateSessionActor(this.db, req);
    if (result.status !== 'ok') {
      return { authenticated: false, mustChangePassword: false, user: null };
    }
    const actor = result.actor;
    const avatarUrl = actor.avatar_media_id ? `/api/v1/media/avatars/${actor.avatar_media_id}` : null;
    return {
      authenticated: true,
      mustChangePassword: actor.password_change_required,
      user: {
        id: actor.id,
        email: actor.email,
        fullName: actor.full_name,
        role: actor.role,
        permissions: actor.permissions ?? [],
        passwordChangeRequired: actor.password_change_required,
        avatarMediaId: actor.avatar_media_id ?? null,
        avatarUrl,
      },
    };
  }

  @Get('csrf')
  @ApiOkResponse({ schema: { example: { token: 'token-csrf-dari-server' } } })
  getCsrf(@Req() req: AuthRequest) {
    return { token: csrf.generateToken(req) };
  }

  @Post('register')
  @Throttle({ default: { limit: 15, ttl: 15 * 60_000, blockDuration: 15 * 60_000 } })
  @ApiCreatedResponse({
    schema: { example: { id: '562a9064-bdd6-4f74-a903-91661ba23e75', email: 'pelanggan@example.com', role: 'customer' } },
  })
  register(@Body() body: RegisterDto, @Req() req: AuthRequest) {
    return this.service.register(body, req);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 15 * 60_000, blockDuration: 15 * 60_000 } })
  @ApiOkResponse({
    schema: { example: { id: '562a9064-bdd6-4f74-a903-91661ba23e75', role: 'customer', passwordChangeRequired: false } },
  })
  login(@Body() body: LoginDto, @Req() req: AuthRequest) {
    return this.service.login(body, req);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Req() req: AuthRequest, @Res({ passthrough: true }) res: Response) {
    return this.service.logout(req, res);
  }

  @Post('change-password')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 5, ttl: 15 * 60_000, blockDuration: 15 * 60_000 } })
  @ApiCookieAuth('wellness.sid')
  changePassword(@Req() req: AuthRequest, @Body() body: ChangePasswordDto) {
    return this.service.changePassword(req, body);
  }

  @Post('forgot-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000, blockDuration: 15 * 60_000 } })
  @ApiOkResponse({
    description: 'Respons generik anti-enumerasi untuk permintaan lupa kata sandi mandiri.',
  })
  forgotPassword(@Body() body: ForgotPasswordDto, @Req() req: AuthRequest) {
    return this.passwordReset.requestReset(body.email, req);
  }

  @Post('reset-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 15 * 60_000, blockDuration: 15 * 60_000 } })
  @ApiOkResponse({
    description: 'Menyelesaikan pengaturan ulang kata sandi dengan token sekali pakai dan mencabut seluruh sesi lama.',
  })
  resetPassword(@Body() body: CompletePasswordResetDto, @Req() req: AuthRequest) {
    return this.passwordReset.completeReset(body.token, body.newPassword, req);
  }
}
