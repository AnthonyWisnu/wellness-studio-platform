import { Module } from '@nestjs/common';
import { AuthController } from './controllers/auth.controller';
import { AdminAccountController } from './controllers/admin-account.controller';
import { AuthService } from './services/auth.service';
import { AdminAccountService } from './services/admin-account.service';
import { PasswordResetService } from './services/password-reset.service';

@Module({
  controllers: [AuthController, AdminAccountController],
  providers: [AuthService, AdminAccountService, PasswordResetService],
})
export class AuthModule {}
